export const VOICE_NEAR_DISTANCE=2;
export const VOICE_MAX_DISTANCE=24;

export function proximityVoiceGain(distance,near=VOICE_NEAR_DISTANCE,far=VOICE_MAX_DISTANCE){
  if(!Number.isFinite(distance)||distance>=far)return 0;
  if(distance<=near)return 1;
  const t=(distance-near)/(far-near);return 1-t*t*(3-2*t);
}

const finitePosition=p=>p&&['x','y','z'].every(key=>Number.isFinite(p[key])&&Math.abs(p[key])<=10000);
const audioParam=(node,key,value,time)=>{if(node[key])node[key].setValueAtTime(value,time);};
const micError=error=>error?.name==='NotAllowedError'?'Microphone permission was not granted. Enable it in your browser to use voice.':
  error?.name==='NotFoundError'?'No microphone was found. Connect one and try again.':
  error?.name==='NotReadableError'?'Your microphone is unavailable or in use by another app.':'Voice could not start. Check your microphone and try again.';

// Audio and microphone access are created only by enable(), called from an
// explicit UI gesture. The room transports SDP/ICE; audio travels over WebRTC.
export function createProximityVoice({localId,sendSignal,rtcConfig={iceServers:[]},onChange,
  mediaDevices=globalThis.navigator?.mediaDevices,secureContext=globalThis.isSecureContext!==false,
  createPeerConnection=config=>new RTCPeerConnection(config),
  createAudioContext=()=>new (globalThis.AudioContext??globalThis.webkitAudioContext)(),
  createMediaStream=tracks=>new MediaStream(tracks),
  createAudioElement=()=>globalThis.document?.createElement('audio')}={}){
  const peers=new Map(),roster=new Map(),listeners=new Set(onChange?[onChange]:[]);
  let enabled=false,requesting=false,talking=false,deafened=false,error='',stream=null,context=null,master=null;
  let generation=0,disposed=false,enabling=null,lastSpatial=null,volume=.85;
  const state=()=>({enabled,requesting,talking,deafened,volume,error,
    peers:[...peers.values()].map(peer=>({id:peer.id,name:peer.name,connected:peer.pc.connectionState==='connected',
      talking:peer.talking&&peer.gain>0&&!deafened,gain:peer.gain}))});
  const emit=()=>{const value=state();for(const listener of listeners)listener(value);};
  const signal=async(peer,value)=>{if(enabled&&peers.get(peer.id)===peer)await sendSignal(peer.id,value);};
  function releaseAudio(peer){
    if(peer.element){peer.element.pause();peer.element.srcObject=null;peer.element.remove?.();peer.element=null;}
    peer.source?.disconnect();peer.panner?.disconnect();peer.output?.disconnect();
  }
  function closePeer(peer){
    peers.delete(peer.id);peer.pc.onnegotiationneeded=peer.pc.onicecandidate=peer.pc.ontrack=peer.pc.onconnectionstatechange=null;
    peer.pc.close();releaseAudio(peer);
  }
  function bindAudio(peer,event){
    if(!enabled||!context||peers.get(peer.id)!==peer)return;
    releaseAudio(peer);
    const incoming=event.streams?.[0]??createMediaStream([event.track]);
    // Chromium needs a media-element consumer to start decoding some remote
    // WebRTC streams. Keep that consumer muted: the spatial Web Audio graph
    // below is the only audible path, including distance/mute/volume controls.
    const element=createAudioElement();
    if(element){
      peer.element=element;element.muted=true;element.autoplay=true;element.playsInline=true;element.srcObject=incoming;
      try{element.play()?.catch(()=>{});}catch{/* Web Audio still gets a source if the browser rejects autoplay. */}
    }
    peer.source=context.createMediaStreamSource(incoming);peer.panner=context.createPanner();peer.output=context.createGain();
    peer.panner.panningModel='HRTF';peer.panner.distanceModel='linear';peer.panner.refDistance=VOICE_NEAR_DISTANCE;
    peer.panner.maxDistance=VOICE_MAX_DISTANCE;peer.panner.rolloffFactor=0;
    peer.output.gain.value=0;peer.source.connect(peer.panner);peer.panner.connect(peer.output);peer.output.connect(master);
    if(lastSpatial)voice.updateSpatial(lastSpatial);
  }
  function addPeer(person){
    const pc=createPeerConnection(rtcConfig),peer={id:person.id,name:person.name??'Golfer',pc,
      polite:String(localId)>String(person.id),initiator:String(localId)<String(person.id),makingOffer:false,settingAnswer:false,ignoreOffer:false,
      candidates:[],receiveQueue:Promise.resolve(),talking:false,gain:0,restarts:0};
    peers.set(peer.id,peer);
    pc.onicecandidate=event=>{if(event.candidate)signal(peer,{candidate:event.candidate.toJSON?.()??event.candidate}).catch(()=>{});};
    pc.ontrack=event=>bindAudio(peer,event);
    pc.onconnectionstatechange=()=>{
      if(peers.get(peer.id)!==peer)return;
      if(pc.connectionState==='failed'){
        if(peer.restarts++===0){if(peer.initiator)pc.restartIce?.();else signal(peer,{ready:true}).catch(()=>{});}
        error='Voice could not connect. Try again or ask the host to check voice setup.';
      }else if(pc.connectionState==='connected'){
        peer.restarts=0;if([...peers.values()].every(value=>value.pc.connectionState!=='failed'))error='';
      }
      emit();
    };
    pc.onnegotiationneeded=async()=>{
      // A fixed offerer avoids starting two ICE gathers then rolling one back.
      // The polite collision path below still handles in-flight renegotiation.
      if(!peer.initiator||peer.makingOffer||pc.signalingState!=='stable')return;
      try{
        peer.makingOffer=true;await pc.setLocalDescription();
        await signal(peer,{description:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
      }catch{if(enabled&&peers.get(peer.id)===peer){error='Voice connection interrupted. Try turning voice off and on.';emit();}}
      finally{peer.makingOffer=false;}
    };
    for(const track of stream.getAudioTracks())pc.addTrack(track,stream);
    signal(peer,{ready:true,talking}).catch(()=>{});return peer;
  }
  const voice={
    get state(){return state();},
    subscribe(listener){listeners.add(listener);listener(state());return ()=>listeners.delete(listener);},
    syncPeers(players=[]){
      let changed=false;
      roster.clear();
      for(const person of players)if(person.id&&person.id!==localId&&person.connected!==false)roster.set(person.id,person);
      for(const peer of peers.values())if(!roster.has(peer.id)){closePeer(peer);changed=true;}
      if(enabled)for(const person of roster.values()){
        const peer=peers.get(person.id);
        if(peer){const name=person.name??peer.name;if(name!==peer.name){peer.name=name;changed=true;}}
        else{addPeer(person);changed=true;}
      }
      if(changed)emit();
    },
    async enable(){
      if(disposed)return false;if(enabled)return true;if(enabling)return enabling;
      if(!secureContext){error='Voice needs HTTPS or localhost. Open this game over a secure connection.';emit();return false;}
      if(!mediaDevices?.getUserMedia){error='This browser does not support microphone access here.';emit();return false;}
      const attempt=++generation;requesting=true;error='';emit();
      enabling=(async()=>{
        let capture=null,audio=null;
        try{
          audio=createAudioContext();context=audio;await audio.resume();
          capture=await mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
          if(disposed||generation!==attempt){for(const track of capture.getTracks())track.stop();await audio.close();return false;}
          stream=capture;for(const track of stream.getAudioTracks())track.enabled=false;
          master=context.createGain();master.gain.value=deafened?0:volume;master.connect(context.destination);
          enabled=true;requesting=false;for(const person of roster.values())addPeer(person);emit();return true;
        }catch(cause){
          for(const track of capture?.getTracks()??[])track.stop();
          if(audio?.state!=='closed')await audio?.close().catch(()=>{});
          if(generation===attempt){for(const peer of [...peers.values()])closePeer(peer);context=stream=master=null;enabled=requesting=false;error=micError(cause);emit();}
          return false;
        }finally{if(generation===attempt)enabling=null;}
      })();return enabling;
    },
    setTalking(value){
      const next=!!value&&enabled&&!deafened;if(next===talking)return;
      talking=next;for(const track of stream?.getAudioTracks()??[])track.enabled=talking;
      for(const peer of peers.values())signal(peer,{talking}).catch(()=>{});emit();
    },
    setDeafened(value){deafened=!!value;if(deafened)voice.setTalking(false);if(master)master.gain.setValueAtTime(deafened?0:volume,context.currentTime);emit();},
    setVolume(value){volume=Math.max(0,Math.min(1,Number(value)||0));if(master)master.gain.setValueAtTime(deafened?0:volume,context.currentTime);emit();},
    receiveSignal(event={}){
      const {from}=event,message=event.signal??event;
      if(!enabled||!roster.has(from)||!message)return Promise.resolve(false);
      const peer=peers.get(from)??addPeer(roster.get(from)),pc=peer.pc;
      peer.receiveQueue=peer.receiveQueue.then(async()=>{
        if(!enabled||peers.get(from)!==peer)return false;
        // Someone may enable voice later, after ignoring our original offer
        // while their microphone was off. Re-send the pending offer so two
        // opposing offers cannot both wait forever for a missing answer.
        if(message.ready===true&&pc.localDescription?.type==='offer'&&!pc.remoteDescription){
          await signal(peer,{description:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
        }else if(message.ready===true&&peer.initiator&&pc.remoteDescription&&pc.signalingState==='stable'){
          pc.restartIce?.();
        }
        if(typeof message.talking==='boolean'){peer.talking=message.talking;emit();}
        if(message.description){
          const description=message.description;
          if(pc.remoteDescription?.type===description.type&&pc.remoteDescription.sdp===description.sdp){
            if(description.type==='offer'&&pc.localDescription?.type==='answer')await signal(peer,{description:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
            return true;
          }
          const ready=!peer.makingOffer&&(pc.signalingState==='stable'||peer.settingAnswer);
          const collision=description.type==='offer'&&!ready;peer.ignoreOffer=!peer.polite&&collision;
          if(peer.ignoreOffer)return false;
          peer.settingAnswer=description.type==='answer';
          try{await pc.setRemoteDescription(description);}finally{peer.settingAnswer=false;}
          for(const candidate of peer.candidates.splice(0))await pc.addIceCandidate(candidate);
          if(description.type==='offer'){
            await pc.setLocalDescription();await signal(peer,{description:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
          }
        }
        if(message.candidate&&!peer.ignoreOffer){
          if(pc.remoteDescription)await pc.addIceCandidate(message.candidate);
          else if(peer.candidates.length<64)peer.candidates.push(message.candidate);
        }
        return true;
      }).catch(()=>{if(enabled&&peers.get(from)===peer){error='A voice connection could not be established. Check the game connection.';emit();}return false;});
      return peer.receiveQueue;
    },
    updateSpatial({listener,players=[]}={}){
      lastSpatial={listener,players};if(!enabled||!context)return;
      const time=context.currentTime,audioListener=context.listener;
      if(finitePosition(listener)){
        if(audioListener.positionX){for(const axis of ['x','y','z'])audioParam(audioListener,`position${axis.toUpperCase()}`,listener[axis],time);}
        else audioListener.setPosition?.(listener.x,listener.y,listener.z);
        const forward=finitePosition(listener.forward)?listener.forward:{x:0,y:0,z:-1},up=finitePosition(listener.up)?listener.up:{x:0,y:1,z:0};
        if(audioListener.forwardX){for(const axis of ['x','y','z']){audioParam(audioListener,`forward${axis.toUpperCase()}`,forward[axis],time);audioParam(audioListener,`up${axis.toUpperCase()}`,up[axis],time);}}
        else audioListener.setOrientation?.(forward.x,forward.y,forward.z,up.x,up.y,up.z);
      }
      let changed=false;
      for(const peer of peers.values()){
        const position=players.find(person=>person.id===peer.id),distance=finitePosition(listener)&&finitePosition(position)?Math.hypot(position.x-listener.x,position.y-listener.y,position.z-listener.z):Infinity;
        const gain=proximityVoiceGain(distance);if((peer.gain>0)!==(gain>0)&&peer.talking)changed=true;peer.gain=gain;
        if(peer.output){
          if(gain===0)peer.output.gain.setValueAtTime(0,time);else peer.output.gain.setTargetAtTime(gain,time,.06);
          if(finitePosition(position)){
            if(peer.panner.positionX)for(const axis of ['x','y','z'])audioParam(peer.panner,`position${axis.toUpperCase()}`,position[axis],time);
            else peer.panner.setPosition?.(position.x,position.y,position.z);
          }
        }
      }
      if(changed)emit();
    },
    disable(){
      voice.setTalking(false);generation++;enabling=null;
      for(const peer of [...peers.values()])closePeer(peer);
      for(const track of stream?.getTracks()??[])track.stop();stream=null;master?.disconnect();master=null;
      if(context?.state!=='closed')context?.close().catch(()=>{});context=null;
      enabled=requesting=false;error='';emit();
    },
    dispose(){voice.disable();disposed=true;roster.clear();listeners.clear();},
  };
  return voice;
}
