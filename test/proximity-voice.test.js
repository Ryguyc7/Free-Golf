import test from 'node:test';
import assert from 'node:assert/strict';
import {createProximityVoice,proximityVoiceGain} from '../src/proximity-voice.js';
import {roomVoiceSignal} from '../server/proximity-voice-relay.js';

const param=()=>({value:0,setValueAtTime(value){this.value=value;},setTargetAtTime(value){this.value=value;}});
function audioNode(extra={}){return {disconnected:false,connect(){},disconnect(){this.disconnected=true;},...extra};}
function setup({localId='a',capture,secureContext=true,createAudioElement}={}){
  const signals=[],pcs=[],contexts=[];let captureCalls=0,contextCalls=0;
  const track={enabled:true,stopped:false,stop(){this.stopped=true;}},stream={getAudioTracks:()=>[track],getTracks:()=>[track]};
  const makeContext=()=>{
    contextCalls++;const context={state:'running',currentTime:1,destination:{},listener:{},nodes:[],
      async resume(){},async close(){this.state='closed';},
      createGain(){const node=audioNode({gain:param()});this.nodes.push(node);return node;},
      createPanner(){const node=audioNode({positionX:param(),positionY:param(),positionZ:param()});this.nodes.push(node);return node;},
      createMediaStreamSource(){const node=audioNode();this.nodes.push(node);return node;}};
    for(const key of ['position','forward','up'])for(const axis of ['X','Y','Z'])context.listener[key+axis]=param();
    contexts.push(context);return context;
  };
  const createPeerConnection=()=>{
    const pc={connectionState:'new',signalingState:'stable',remoteDescription:null,localDescription:null,candidates:[],tracks:[],closed:false,
      addTrack(track){this.tracks.push(track);},close(){this.closed=true;this.signalingState='closed';},
      async setLocalDescription(){this.localDescription={type:this.signalingState==='have-remote-offer'?'answer':'offer',sdp:'audio-sdp'};this.signalingState=this.localDescription.type==='offer'?'have-local-offer':'stable';},
      async setRemoteDescription(value){this.remoteDescription=value;this.signalingState=value.type==='offer'?'have-remote-offer':'stable';},
      async addIceCandidate(value){this.candidates.push(value);},restartIce(){this.restarted=true;}};
    pcs.push(pc);return pc;
  };
  const voice=createProximityVoice({localId,secureContext,sendSignal:async(to,payload)=>signals.push({to,...payload}),
    mediaDevices:{async getUserMedia(options){captureCalls++;assert.equal(options.video,false);return capture?capture():stream;}},
    createAudioContext:makeContext,createPeerConnection,createMediaStream:tracks=>({tracks}),...(createAudioElement?{createAudioElement}:{})});
  return {voice,signals,pcs,contexts,track,stream,get captureCalls(){return captureCalls;},get contextCalls(){return contextCalls;}};
}

test('proximity volume fades smoothly from two metres to silence at 24 metres',()=>{
  assert.equal(proximityVoiceGain(0),1);assert.equal(proximityVoiceGain(2),1);assert.equal(proximityVoiceGain(24),0);
  assert.equal(proximityVoiceGain(50),0);assert.equal(proximityVoiceGain(NaN),0);
  let previous=1;for(let distance=2;distance<=24;distance+=.1){const gain=proximityVoiceGain(distance);assert.ok(gain<=previous&&gain>=0);assert.ok(previous-gain<.01);previous=gain;}
});

test('voice is opt-in, push-to-talk never transmits by default and disable releases microphone and connections',async()=>{
  const env=setup(),{voice,track}=env;voice.syncPeers([{id:'a',connected:true},{id:'b',connected:true}]);
  assert.equal(env.captureCalls,0);assert.equal(env.contextCalls,0);voice.setTalking(true);assert.equal(voice.state.talking,false);
  assert.equal(await voice.enable(),true);assert.equal(env.captureCalls,1);assert.equal(track.enabled,false);assert.equal(env.pcs.length,1);
  await voice.enable();assert.equal(env.captureCalls,1);
  voice.setTalking(true);assert.equal(track.enabled,true);assert.equal(voice.state.talking,true);
  voice.setDeafened(true);assert.equal(track.enabled,false);assert.equal(voice.state.talking,false);voice.setTalking(true);assert.equal(track.enabled,false);
  voice.setDeafened(false);voice.setTalking(true);voice.setTalking(false);assert.equal(track.enabled,false);
  voice.disable();assert.equal(track.stopped,true);assert.equal(env.pcs[0].closed,true);assert.equal(env.contexts[0].state,'closed');assert.equal(voice.state.enabled,false);
  voice.dispose();
});

test('remote audio follows golfer positions and look direction, and missing/far golfers are silent',async()=>{
  const env=setup(),{voice}=env;voice.syncPeers([{id:'b',name:'Bea',connected:true}]);await voice.enable();
  env.pcs[0].ontrack({streams:[env.stream]});
  const listener={x:0,y:1.4,z:0,forward:{x:1,y:0,z:0},up:{x:0,y:1,z:0}};
  voice.updateSpatial({listener,players:[{id:'b',x:-1,y:1.4,z:0}]});await voice.receiveSignal({from:'b',talking:true});
  const panner=env.contexts[0].nodes.find(node=>node.positionX);
  assert.equal(panner.positionX.value,-1);assert.equal(voice.state.peers[0].gain,1);assert.equal(voice.state.peers[0].talking,true);
  assert.equal(env.contexts[0].listener.forwardX.value,1);
  voice.updateSpatial({listener,players:[{id:'b',x:25,y:1.4,z:0}]});assert.equal(voice.state.peers[0].gain,0);assert.equal(voice.state.peers[0].talking,false);
  voice.updateSpatial({listener,players:[]});assert.equal(voice.state.peers[0].gain,0);
  voice.syncPeers([{id:'b',connected:false}]);assert.equal(env.pcs[0].closed,true);assert.equal(voice.state.peers.length,0);voice.dispose();
});

test('perfect negotiation handles simultaneous offers and queues early ICE without trusting strangers',async()=>{
  for(const localId of ['a','c']){
    const env=setup({localId}),{voice}=env;voice.syncPeers([{id:'b',connected:true}]);await voice.enable();
    assert.equal(await voice.receiveSignal({from:'stranger',description:{type:'offer',sdp:'bad'}}),false);
    await voice.receiveSignal({from:'b',candidate:{candidate:'early'}});assert.equal(env.pcs[0].candidates.length,0);
    if(localId==='a')await env.pcs[0].onnegotiationneeded();else await env.pcs[0].setLocalDescription();
    assert.equal(env.pcs[0].signalingState,'have-local-offer');
    await voice.receiveSignal({from:'b',description:{type:'offer',sdp:'collision'}});
    if(localId==='a')assert.equal(env.pcs[0].remoteDescription,null,'impolite peer ignores colliding offer');
    else{
      assert.equal(env.pcs[0].remoteDescription.sdp,'collision');assert.equal(env.pcs[0].signalingState,'stable');
      assert.deepEqual(env.pcs[0].candidates,[{candidate:'early'}]);assert.ok(env.signals.some(value=>value.description?.type==='answer'));
    }
    voice.dispose();
  }
});

test('cancelled microphone permission cannot leave a live microphone or re-enable a departed room',async()=>{
  let resolveCapture;const pending=new Promise(resolve=>{resolveCapture=resolve;}),env=setup({capture:()=>pending});
  const enabling=env.voice.enable();await Promise.resolve();env.voice.disable();resolveCapture(env.stream);await enabling;
  assert.equal(env.track.stopped,true);assert.equal(env.voice.state.enabled,false);assert.equal(env.pcs.length,0);env.voice.dispose();
  const insecure=setup({secureContext:false});assert.equal(await insecure.voice.enable(),false);assert.equal(insecure.captureCalls,0);assert.match(insecure.voice.state.error,/HTTPS/);insecure.voice.dispose();
});

test('a golfer enabling voice later can recover an offer sent while their microphone was off',async()=>{
  const a=setup({localId:'a'}),b=setup({localId:'b'});
  a.voice.syncPeers([{id:'b',connected:true}]);b.voice.syncPeers([{id:'a',connected:true}]);await a.voice.enable();
  await a.pcs[0].onnegotiationneeded();
  const original=a.signals.find(value=>value.description?.type==='offer');
  assert.equal(await b.voice.receiveSignal({from:'a',...original}),false);
  await b.voice.enable();await b.pcs[0].onnegotiationneeded();
  const ready=b.signals.find(value=>value.ready===true);await a.voice.receiveSignal({from:'b',...ready});
  assert.equal(a.signals.filter(value=>value.description?.type==='offer').length,2,'late readiness re-sends the unanswered offer');
  await b.voice.receiveSignal({from:'a',...a.signals.at(-1)});
  const answer=b.signals.find(value=>value.description?.type==='answer');assert.ok(answer);
  await a.voice.receiveSignal({from:'b',...answer});
  assert.equal(a.pcs[0].signalingState,'stable');assert.equal(b.pcs[0].signalingState,'stable');a.voice.dispose();b.voice.dispose();
});

test('failed voice connections expose a useful status and recover without reopening the microphone',async()=>{
  const env=setup();env.voice.syncPeers([{id:'b',connected:true}]);await env.voice.enable();
  env.pcs[0].connectionState='failed';env.pcs[0].onconnectionstatechange();
  assert.match(env.voice.state.error,/could not connect/);assert.equal(env.pcs[0].restarted,true);
  env.pcs[0].connectionState='connected';env.pcs[0].onconnectionstatechange();
  assert.equal(env.voice.state.error,'');assert.equal(env.voice.state.peers[0].connected,true);assert.equal(env.captureCalls,1);env.voice.dispose();
});

test('re-sent negotiation answers do not fail an already established connection',async()=>{
  const env=setup();env.voice.syncPeers([{id:'b',connected:true}]);await env.voice.enable();await env.pcs[0].onnegotiationneeded();
  const pc=env.pcs[0],original=pc.setRemoteDescription.bind(pc);let answers=0;
  pc.setRemoteDescription=async value=>{if(value.type==='answer'){assert.equal(pc.signalingState,'have-local-offer');answers++;}await original(value);};
  const event={from:'b',description:{type:'answer',sdp:'accepted-answer'}};
  assert.equal(await env.voice.receiveSignal(event),true);assert.equal(await env.voice.receiveSignal(event),true);
  assert.equal(answers,1);assert.equal(env.voice.state.error,'');env.voice.dispose();
});

test('only one peer initiates ICE gathering when both golfers enable voice together',async()=>{
  const a=setup({localId:'a'}),b=setup({localId:'b'});a.voice.syncPeers([{id:'b',connected:true}]);b.voice.syncPeers([{id:'a',connected:true}]);
  await Promise.all([a.voice.enable(),b.voice.enable()]);await Promise.all([a.pcs[0].onnegotiationneeded(),b.pcs[0].onnegotiationneeded()]);
  assert.equal(a.signals.filter(value=>value.description?.type==='offer').length,1);
  assert.equal(b.signals.filter(value=>value.description?.type==='offer').length,0);
  assert.equal(b.pcs[0].signalingState,'stable');a.voice.dispose();b.voice.dispose();
});

test('Chromium remote stream consumers stay muted and are cleaned up on replacement and leave',async()=>{
  const elements=[];const env=setup({createAudioElement:()=>{
    const element={muted:false,played:0,paused:0,removed:0,async play(){this.played++;},pause(){this.paused++;},remove(){this.removed++;}};elements.push(element);return element;
  }});
  assert.equal(elements.length,0);env.voice.syncPeers([{id:'b',connected:true}]);await env.voice.enable();
  env.pcs[0].ontrack({streams:[env.stream]});assert.equal(elements.length,1);assert.equal(elements[0].muted,true);
  assert.equal(elements[0].played,1);assert.equal(elements[0].srcObject,env.stream);
  env.pcs[0].ontrack({streams:[env.stream]});assert.equal(elements[0].paused,1);assert.equal(elements[0].srcObject,null);assert.equal(elements[0].removed,1);
  env.voice.dispose();assert.equal(elements[1].paused,1);assert.equal(elements[1].srcObject,null);assert.equal(elements[1].removed,1);
});

test('voice relay is room-scoped, targeted, bounded and independent of whose golf turn it is',()=>{
  const room={turnId:'a',players:[{id:'a',connected:true},{id:'b',connected:true},{id:'c',connected:false}]};
  const event=roomVoiceSignal(room,'b',{to:'a',from:'forged',description:{type:'offer',sdp:'audio'},talking:true});
  assert.deepEqual(event,{type:'voice',from:'b',to:'a',description:{type:'offer',sdp:'audio'},talking:true});
  for(const to of ['b','c','other-room'])assert.throws(()=>roomVoiceSignal(room,'b',{to,talking:true}));
  assert.throws(()=>roomVoiceSignal(room,'stranger',{to:'a',talking:true}));
  assert.throws(()=>roomVoiceSignal(room,'a',{to:'b',description:{type:'offer',sdp:'x'.repeat(12001)}}));
  assert.throws(()=>roomVoiceSignal(room,'a',{to:'b',candidate:{candidate:'ice',sdpMLineIndex:-1}}));
  assert.throws(()=>roomVoiceSignal(room,'a',{to:'b'}));
});
