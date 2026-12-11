const PROTOCOL='free-golf-peer-v1',PREFIX='free-golf-v1-',TIMEOUT=15000;
export const BROWSER_RTC_CONFIG={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
const roomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(3)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
const connectionError=()=>new Error('Could not connect to the host. Check the room code and keep the host’s game open. Some networks need a TURN relay.');
const cancelled=()=>Object.assign(new Error('Room closed.'),{type:'cancelled'});
const signalingError=cause=>{
  const type=String(cause?.type??'unknown'),details={
    network:'The browser lost its connection to the room service.',
    'socket-error':'The browser could not open a secure connection to the room service.',
    'server-error':'The room service returned an error.',
    timeout:'The room service did not respond in time.',
    'browser-incompatible':'This browser does not support the required multiplayer connection.',
    'invalid-id':'The room service rejected the room ID.',
    'invalid-key':'The room service rejected its connection key.',
    'ssl-unavailable':'The room service could not establish a secure connection.'
  };
  if(type==='unavailable-id')return Object.assign(new Error('Room code is in use.',{cause}),{type,collision:true});
  // Retain the original exception for debugging without displaying URLs/tokens.
  return Object.assign(new Error(`${details[type]??'The room connection failed.'} (${Object.hasOwn(details,type)?type:'unknown'}). ${['network','socket-error','server-error','timeout'].includes(type)?'Automatic retries failed. Try again, or check whether your network blocks the connection service.':''}`.trim(),{cause}),{type});
};

// PeerServer Cloud only introduces browsers. The host runs the same validated
// room rules as the Node server; game messages travel on encrypted data channels.
export class BrowserRoomTransport{
  constructor({loadPeer=async()=>(await import('peerjs')).Peer,
    loadRooms=async()=>(await import('../server/multiplayer-rooms.js')).MultiplayerRooms,
    rtcConfig=BROWSER_RTC_CONFIG,timeout=TIMEOUT,retryDelay=350}={}){
    Object.assign(this,{loadPeer,loadRooms,rtcConfig,timeout,retryDelay});this.pending=new Map();this.connections=new Set();this.sequence=0;this.generation=0;
  }
  async openPeer(id){
    const generation=this.generation,Peer=await this.loadPeer();
    const current=()=>!this.closing&&generation===this.generation;
    for(let attempt=0;attempt<3;attempt++){
      if(!current())throw cancelled();
      const peer=new Peer(id,{secure:true,debug:0,config:this.rtcConfig});this.peer=peer;
      const life={peer,stopped:false,openedId:null,retries:0};this.peerLife=life;
      const live=()=>current()&&!life.stopped&&this.peer===peer&&!peer.destroyed;
      const reconnect=()=>{
        // PeerJS clears id during disconnect, including inside destroy(). Only
        // reconnect a previously registered peer, and defer until destroy ends.
        if(!live()||!life.openedId||life.timer)return;
        if(life.retries>=3){this.emit({type:'error',message:'The room connection service is unreachable. Existing players may keep playing, but new players cannot join. Leave and host again to retry.'});return;}
        life.timer=setTimeout(()=>{
          life.timer=null;if(!live()||!peer.disconnected)return;
          life.retries++;try{peer.reconnect();}catch{reconnect();}
        },this.retryDelay*2**life.retries);
      };
      peer.on('connection',conn=>{if(live())this.incoming(conn);else conn.close();});
      peer.on('open',openedId=>{if(live()&&typeof openedId==='string'&&openedId){life.openedId=openedId;life.retries=0;clearTimeout(life.timer);life.timer=null;}});
      peer.on('disconnected',reconnect);
      peer.on('close',()=>{life.stopped=true;clearTimeout(life.timer);life.timer=null;});
      peer.on('error',error=>{if(live()&&life.openedId&&this.connection&&!this.connection.open)this.rejectPending(signalingError(error));});
      try{
        await new Promise((resolve,reject)=>{
          const finish=error=>{
            clearTimeout(timer);peer.off('open',opened);peer.off('error',failed);peer.off('close',closed);life.cancel=null;
            error?reject(error):resolve();
          };
          const opened=openedId=>finish(typeof openedId==='string'&&openedId?null:signalingError({type:'invalid-id'}));
          const failed=error=>finish(signalingError(error)),closed=()=>finish(signalingError({type:'network'}));
          const timer=setTimeout(()=>failed({type:'timeout'}),this.timeout);
          life.cancel=()=>finish(cancelled());peer.once('open',opened);peer.once('error',failed);peer.once('close',closed);
        });
        if(!live())throw cancelled();return peer;
      }catch(error){
        this.stopPeer(peer);if(this.peer===peer)this.peer=null;
        if(!current())throw cancelled();
        if(!['network','socket-error','server-error','timeout'].includes(error.type)||attempt===2)throw error;
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{this.retryWait=null;resolve();},this.retryDelay*2**attempt);
          this.retryWait=()=>{clearTimeout(timer);this.retryWait=null;reject(cancelled());};
        });
      }
    }
  }
  stopPeer(peer,destroy=true){
    const life=this.peerLife;
    if(life&&life.peer===peer){life.stopped=true;clearTimeout(life.timer);life.timer=null;life.cancel?.();}
    if(destroy)peer?.destroy();
  }
  emit(event){this.stream?.onmessage?.({data:JSON.stringify(event)});}
  status(connected){if(connected)this.stream?.onopen?.();else this.stream?.onerror?.();}
  reply(conn,id,value,error){if(conn.open)conn.send({kind:'reply',id,...(error?{error}:{value})});}
  incoming(conn){
    if(!this.rooms||this.closing||this.connections.size>=8||conn.metadata?.protocol!==PROTOCOL){conn.close();return;}
    const session={conn,auth:null,off:null,requests:0,window:Date.now()};this.connections.add(session);
    const hello=setTimeout(()=>{if(!session.auth)conn.close();},10000);hello.unref?.();
    conn.on('data',packet=>{
      if(!packet||packet.kind!=='request'||typeof packet.id!=='number')return;
      try{
        if(Date.now()-session.window>1000){session.window=Date.now();session.requests=0;}
        if(++session.requests>100||JSON.stringify(packet).length>16384)throw new Error('Too many room messages.');
        const {action,body={}}=packet;let value;
        if(action==='join'&&!session.auth){
          value=this.rooms.join(body);this.bindSession(session,value);value.state=this.rooms.snapshot(this.rooms.authenticate(session.auth).room);
        }else if(action==='state'&&!session.auth){
          const {room}=this.rooms.authenticate(body.auth);this.bindSession(session,body.auth);value={state:this.rooms.snapshot(room)};
        }else if(action==='action'&&session.auth){
          value={state:this.rooms.act(session.auth,body.message)};
        }else if(action==='ping'&&session.auth)value={serverNow:Date.now()};
        else throw new Error('Join this room before sending game actions.');
        this.reply(conn,packet.id,value);
      }catch(error){this.reply(conn,packet.id,null,error.message);}
    });
    conn.on('error',()=>{});
    conn.on('close',()=>{
      clearTimeout(hello);this.connections.delete(session);session.off?.();session.off=null;
      if(session.auth&&!this.closing){const timer=setTimeout(()=>this.rooms?.disconnect(session.auth),8000);timer.unref?.();}
    });
  }
  bindSession(session,auth){
    // Never use per-message player IDs as authority. Once authenticated, every
    // action on this connection belongs to this golfer, including voice signals.
    session.auth={code:auth.code,playerId:auth.playerId,token:auth.token};
    for(const previous of this.connections)if(previous!==session&&previous.auth?.playerId===auth.playerId){previous.off?.();previous.off=null;previous.conn.close();}
    session.off=this.rooms.subscribe(session.auth,event=>{
      if(event.type==='voice'&&event.to!==session.auth.playerId)return;
      if(session.conn.open)session.conn.send({kind:'event',event});
    });
  }
  async connect(code){
    if(!/^[A-F0-9]{6}$/.test(code))throw new Error('Enter the six-character room code.');
    if(!this.peer)await this.openPeer();
    const conn=this.peer.connect(PREFIX+code,{reliable:true,serialization:'json',metadata:{protocol:PROTOCOL}});this.connection=conn;
    conn.on('data',packet=>{
      if(this.connection!==conn)return;
      if(packet?.kind==='reply'){
        const request=this.pending.get(packet.id);if(!request)return;clearTimeout(request.timer);this.pending.delete(packet.id);
        if(packet.error)request.reject(new Error(packet.error));else request.resolve(packet.value);
      }else if(packet?.kind==='event')this.emit(packet.event);
      else if(packet?.kind==='ended'){this.ended=true;this.status(false);this.emit({type:'host-ended'});}
    });
    conn.on('error',()=>this.rejectPending(connectionError()));
    conn.on('close',()=>{if(this.connection!==conn||this.closing)return;this.status(false);this.rejectPending(connectionError());if(!this.ended)void this.reconnect();});
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(connectionError()),this.timeout);
      conn.once('open',()=>{clearTimeout(timer);resolve();});conn.once('error',()=>{clearTimeout(timer);reject(connectionError());});
    });return conn;
  }
  rpc(action,body){
    if(!this.connection?.open)return Promise.reject(connectionError());
    const id=++this.sequence;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(connectionError());},this.timeout);
      this.pending.set(id,{resolve,reject,timer});this.connection.send({kind:'request',id,action,body});
    });
  }
  rejectPending(error){for(const request of this.pending.values()){clearTimeout(request.timer);request.reject(error);}this.pending.clear();}
  async reconnect(){
    if(this.reconnecting||this.closing||!this.auth)return;this.reconnecting=true;const generation=this.generation;
    try{
      for(let attempt=0;attempt<3&&!this.closing&&generation===this.generation;attempt++){
        try{await this.connect(this.auth.code);const value=await this.rpc('state',{auth:this.auth});this.lastState=value.state;this.emit({type:'state',state:value.state});this.status(true);return;}catch{}
      }
      this.emit({type:'error',message:'The host is no longer reachable. Leave the room to host or join another.'});
    }finally{this.reconnecting=false;}
  }
  async request(action,body){
    if(action==='create'){
      this.close();this.closing=false;this.ended=false;
      const generation=this.generation;
      for(let attempt=0;attempt<3;attempt++){
        const code=roomCode();
        try{
          await this.openPeer(PREFIX+code);const Rooms=await this.loadRooms();if(this.closing||generation!==this.generation)throw cancelled();this.rooms=new Rooms({createCode:()=>code});
          const value=this.rooms.create(body);this.auth={code,playerId:value.playerId,token:value.token,transport:'peer'};
          this.lastState=value.state;return {...value,transport:'peer',hosting:true};
        }catch(error){if(generation!==this.generation)throw cancelled();this.stopPeer(this.peer);this.peer=null;if(!error.collision||attempt===2){this.close();throw error;}}
      }
    }
    if(action==='join'){
      this.close();this.closing=false;this.ended=false;
      const generation=this.generation;
      try{const code=String(body.code??'').trim().toUpperCase();await this.connect(code);const value=await this.rpc('join',{...body,code});
        this.auth={code,playerId:value.playerId,token:value.token,transport:'peer'};this.lastState=value.state;return {...value,transport:'peer'};
      }catch(error){if(generation===this.generation)this.close();throw error;}
    }
    if(action==='state'&&!this.auth){
      if(body.auth?.transport!=='peer')throw new Error('This room used the old local server.');
      if(body.auth.hosting)throw new Error('The host’s room ends when their browser is reloaded.');
      this.closing=false;this.ended=false;
      const generation=this.generation;
      try{await this.connect(body.auth.code);const value=await this.rpc('state',body);this.auth=body.auth;this.lastState=value.state;return value;}
      catch(error){if(generation===this.generation)this.close();throw error;}
    }
    if(this.rooms){
      if(action==='state'){const {room}=this.rooms.authenticate(this.auth);return {state:this.rooms.snapshot(room)};}
      const value={state:this.rooms.act(this.auth,body.message)};if(body.message.type==='leave')this.close();return value;
    }
    const value=await this.rpc(action,{...body,auth:this.auth});if(value?.state)this.lastState=value.state;return value;
  }
  events(auth){
    this.stream?.close();const transport=this;
    const stream={close(){this.closed=true;this.off?.();if(transport.stream===this){transport.stream=null;if(!transport.rooms)transport.close();}}};this.stream=stream;
    queueMicrotask(()=>{
      if(stream.closed)return;
      if(this.rooms){stream.off=this.rooms.subscribe(this.auth,event=>{if(event.type!=='voice'||event.to===auth.playerId)this.emit(event);});}
      else if(this.lastState)this.emit({type:'state',state:this.lastState});
      this.status(true);
    });return stream;
  }
  close(){
    this.closing=true;this.generation++;this.rejectPending(new Error('Room closed.'));
    this.retryWait?.();this.stopPeer(this.peer,false);
    const rooms=this.rooms;this.rooms=null;
    const sessions=[...this.connections],peer=this.peer;
    for(const session of sessions){if(session.conn.open)session.conn.send({kind:'ended'});session.off?.();}
    this.connections.clear();
    for(const room of rooms?.rooms.values()??[])clearTimeout(room.resetVote?.timer);
    if(this.stream){this.stream.closed=true;this.stream.off?.();this.stream=null;}
    this.connection?.close();
    // Let the reliable channel deliver the room-ended notice before its peer
    // is destroyed. Closing immediately can discard the final queued message.
    if(sessions.length){const timer=setTimeout(()=>{for(const session of sessions)session.conn.close();peer?.destroy();},250);timer.unref?.();}else peer?.destroy();
    this.peer=null;this.connection=null;this.auth=null;this.lastState=null;
  }
}
