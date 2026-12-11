import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {BrowserRoomTransport} from '../src/browser-room-transport.js';
import {MultiplayerClient} from '../src/multiplayer-client.js';
import {MultiplayerRooms} from '../server/multiplayer-rooms.js';

function network(){
  const peers=new Map();let ids=0;
  class Connection extends EventEmitter{
    send(data){if(!this.open)throw new Error('Closed');queueMicrotask(()=>{if(this.other.open)this.other.emit('data',structuredClone(data));});}
    close(){if(!this.open)return;this.open=false;this.emit('close');if(this.other.open){this.other.open=false;this.other.emit('close');}}
  }
  class Peer extends EventEmitter{
    constructor(id){super();this.id=id??`random-${++ids}`;this.links=[];peers.set(this.id,this);queueMicrotask(()=>this.emit('open',this.id));}
    connect(id,options){
      const a=new Connection(),b=new Connection();Object.assign(a,{other:b,peer:id,metadata:options.metadata});Object.assign(b,{other:a,peer:this.id,metadata:options.metadata});this.links.push(a);
      queueMicrotask(()=>{
        const target=peers.get(id);if(!target){a.emit('error',new Error('Unavailable'));return;}
        target.links.push(b);target.emit('connection',b);a.open=b.open=true;a.emit('open');b.emit('open');
      });return a;
    }
    destroy(){this.destroyed=true;peers.delete(this.id);for(const conn of this.links)conn.close();}
    reconnect(){}
  }
  const client=()=>new MultiplayerClient({storage:null,transport:new BrowserRoomTransport({loadPeer:async()=>Peer,loadRooms:async()=>MultiplayerRooms,timeout:100})});
  return {client,peers};
}
const pose={x:0,y:0,z:0,yaw:0,pitch:0,clubId:'driver'},ball={x:0,y:.16,z:0};
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('browser hosting and joining need no HTTP API and retain the same turn, ball, cart, and environment rules',async()=>{
  const n=network(),host=n.client(),guest=n.client();
  try{
    await host.enter('create',{name:'Host',holes:9});await guest.enter('join',{code:host.auth.code,name:'Guest'});await flush();
    assert.equal(host.auth.hosting,true);assert.equal(host.connected,true);assert.equal(guest.connected,true);assert.equal(guest.state.players.length,2);assert.ok(guest.state.players.every(p=>p.connected));
    const carts=[{position:{x:1,y:0,z:0},wheels:Array.from({length:4},()=>({y:.3,spin:0,contact:true}))}];
    await host.send({type:'ready',holeIndex:0,ball,pose,carts});await guest.send({type:'ready',holeIndex:0,ball,pose});
    await guest.send({type:'update',holeIndex:0,pose:{...pose,x:1}});await flush();assert.equal(host.state.players[1].pose.x,1);
    await guest.send({type:'cart-claim',holeIndex:0,cartId:0,mode:'drive'});await flush();assert.equal(host.state.carts[0].driverId,guest.auth.playerId);
    await host.send({type:'environment',patch:{weatherType:'storm',hours:12}});await flush();assert.equal(guest.state.environment.weather.type,'storm');
    await assert.rejects(guest.send({type:'environment',patch:{hours:3}}),/host/);
    await host.send({type:'start'});await host.send({type:'ready',holeIndex:0,ball,pose});await guest.send({type:'ready',holeIndex:0,ball,pose});await flush();
    assert.equal(guest.state.phase,'aiming');assert.equal(guest.state.turnId,host.auth.playerId);
    await assert.rejects(guest.send({type:'shot',holeIndex:0,ball}),/turn/);
    await host.send({type:'shot',holeIndex:0,ball:{...ball,moving:true,vx:5}});await host.send({type:'settle',holeIndex:0,ball:{...ball,x:4},strokes:1});await flush();
    assert.equal(guest.state.turnId,guest.auth.playerId);
  }finally{await guest.leave();await host.leave();}
});

test('connections cannot impersonate another golfer and voice signaling is delivered only to its recipient',async()=>{
  const n=network(),host=n.client(),guest=n.client(),third=n.client();
  try{
    await host.enter('create',{name:'Host'});await guest.enter('join',{code:host.auth.code,name:'Guest'});await third.enter('join',{code:host.auth.code,name:'Third'});
    let from=null,leaked=false;host.listen(event=>{if(event.type==='voice')from=event.from;});third.listen(event=>{if(event.type==='voice')leaked=true;});
    await guest.transport.rpc('action',{auth:host.auth,message:{type:'voice',to:host.auth.playerId,talking:true}});await flush();
    assert.equal(from,guest.auth.playerId);assert.equal(leaked,false);
    await assert.rejects(guest.transport.rpc('action',{auth:host.auth,message:{type:'start'}}),/host/);
    const wire=JSON.stringify(host.state);assert.ok(!wire.includes(host.auth.token));assert.ok(!wire.includes(guest.auth.token));
  }finally{await third.leave();await guest.leave();await host.leave();}
});

test('guests can resume with their private session and host exit closes the room without pretending to migrate it',async()=>{
  const n=network(),host=n.client(),guest=n.client(),restored=n.client();
  try{
    await host.enter('create',{name:'Host'});await guest.enter('join',{code:host.auth.code,name:'Guest'});
    const auth={...guest.auth},oldId=guest.auth.playerId;guest.transport.closing=true;guest.transport.close();
    const value=await restored.transport.request('state',{auth});restored.auth=auth;restored.accept(value.state);restored.events();await flush();
    assert.equal(restored.me.id,oldId);assert.equal(host.state.players.length,2);assert.equal(restored.connected,true);
    await host.leave();await flush();assert.equal(restored.connected,false);assert.equal(restored.ended,true);assert.ok(restored.state.players.every(p=>!p.connected));
    const hostRestore=new BrowserRoomTransport();await assert.rejects(hostRestore.request('state',{auth:{...auth,hosting:true}}),/reloaded/);
  }finally{await restored.leave();await guest.leave();await host.leave();}
});

test('invalid room codes and failed connection service startups leave no live peer or pending request',async()=>{
  const n=network(),guest=n.client();await assert.rejects(guest.enter('join',{code:'../bad'}),/six-character/);assert.equal(n.peers.size,0);assert.equal(guest.transport.pending.size,0);
  class Broken extends EventEmitter{constructor(){super();queueMicrotask(()=>this.emit('error',{type:'network'}));}destroy(){this.destroyed=true;}}
  const t=new BrowserRoomTransport({loadPeer:async()=>Broken,timeout:30,retryDelay:1});await assert.rejects(t.request('create',{}),/network/);assert.equal(t.peer,null);
});

function signalingPeer(behavior){
  const instances=[];
  class Peer extends EventEmitter{
    constructor(id){super();this.id=this.requestedId=id;this.reconnects=0;instances.push(this);queueMicrotask(()=>behavior(this,instances.length));}
    disconnect(){this.disconnected=true;this.id=null;this.emit('disconnected');}
    reconnect(){this.reconnects++;this.disconnected=false;}
    destroy(){if(this.destroyed)return;this.disconnect();this.destroyed=true;this.emit('close');}
  }
  return {Peer,instances};
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('startup failures never reconnect an unregistered/null ID; fresh retries preserve the host room ID',async()=>{
  const n=signalingPeer((p,index)=>{
    if(index<3){p.emit('error',{type:'network',message:'Lost connection to server.'});p.destroy();}
    else p.emit('open',p.id);
  });
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,loadRooms:async()=>MultiplayerRooms,retryDelay:1});
  try{
    const room=await t.request('create',{name:'Host'});
    assert.equal(n.instances.length,3);assert.ok(n.instances.slice(0,2).every(p=>p.destroyed&&p.reconnects===0));
    assert.equal(n.instances[2].id,`free-golf-v1-${room.code}`);
    assert.ok(n.instances.every(p=>p.requestedId===n.instances[2].id));
    assert.ok(n.instances.every(p=>p.reconnects===0));
  }finally{t.close();}
  await wait(5);assert.ok(n.instances.every(p=>p.reconnects===0));
});

test('exhausted startup retries retain the real cause and show a safe diagnostic category',async()=>{
  const cause={type:'socket-error',message:'wss://example.invalid/?token=private'};
  const n=signalingPeer(p=>{p.emit('error',cause);p.destroy();});
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,retryDelay:1});
  await assert.rejects(t.request('create',{}),error=>{
    assert.equal(error.type,'socket-error');assert.equal(error.cause,cause);
    assert.match(error.message,/secure connection.*socket-error/);assert.ok(!error.message.includes('private'));return true;
  });
  assert.equal(n.instances.length,3);assert.equal(t.peer,null);assert.ok(n.instances.every(p=>p.destroyed&&p.reconnects===0));
});

test('permanent signaling errors do not retry and hanging startups time out with cleanup',async()=>{
  const n=signalingPeer(p=>p.emit('error',{type:'browser-incompatible'}));
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,retryDelay:1});
  await assert.rejects(t.request('create',{}),/browser-incompatible/);assert.equal(n.instances.length,1);assert.equal(n.instances[0].destroyed,true);
  const hanging=signalingPeer(()=>{}),other=new BrowserRoomTransport({loadPeer:async()=>hanging.Peer,timeout:3,retryDelay:1});
  await assert.rejects(other.request('create',{}),/timeout/);assert.equal(hanging.instances.length,3);
  for(const p of hanging.instances){assert.ok(p.destroyed);assert.equal(p.listenerCount('open'),1);}
});

test('registered signaling reconnects are delayed and bounded, and shutdown cannot resurrect a peer',async()=>{
  const n=signalingPeer(p=>p.emit('open',p.id));
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,retryDelay:1});
  const p=await t.openPeer('registered-host');
  p.disconnect();assert.equal(p.reconnects,0);await wait(5);assert.equal(p.reconnects,1);
  p.disconnect();await wait(5);assert.equal(p.reconnects,2);
  p.disconnect();await wait(10);assert.equal(p.reconnects,3);
  p.disconnect();await wait(10);assert.equal(p.reconnects,3);
  t.close();await wait(5);assert.equal(p.reconnects,3);assert.equal(p.destroyed,true);
  const fresh=new BrowserRoomTransport({loadPeer:async()=>n.Peer,retryDelay:1});
  const destroyed=await fresh.openPeer('other-host');destroyed.destroy();await wait(5);
  assert.equal(destroyed.reconnects,0);fresh.close();
});

test('a room code collision gets a new code without reconnecting the rejected peer',async()=>{
  const n=signalingPeer((p,index)=>{if(index===1){p.emit('error',{type:'unavailable-id'});p.destroy();}else p.emit('open',p.id);});
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,loadRooms:async()=>MultiplayerRooms,retryDelay:1});
  try{
    const room=await t.request('create',{});
    assert.equal(n.instances.length,2);assert.notEqual(n.instances[0].requestedId,n.instances[1].requestedId);
    assert.equal(n.instances[1].id,`free-golf-v1-${room.code}`);assert.equal(n.instances[0].reconnects,0);
  }finally{t.close();}
});

test('cancelling startup or a retry delay stops immediately and does not close a later host attempt',async()=>{
  const n=signalingPeer((p,index)=>{if(index>1)p.emit('open',p.id);});
  const t=new BrowserRoomTransport({loadPeer:async()=>n.Peer,loadRooms:async()=>MultiplayerRooms,retryDelay:1});
  const old=t.request('create',{});const rejected=assert.rejects(old,/closed/);await flush();
  const replacement=t.request('create',{});await rejected;const room=await replacement;
  assert.equal(t.auth.code,room.code);assert.equal(n.instances[0].destroyed,true);assert.equal(n.instances[1].destroyed,undefined);
  t.close();
  const broken=signalingPeer(p=>p.emit('error',{type:'network'}));
  const other=new BrowserRoomTransport({loadPeer:async()=>broken.Peer,retryDelay:1000});
  const pending=other.request('create',{}),closed=assert.rejects(pending,/closed/);await flush();other.close();await closed;
  assert.equal(broken.instances.length,1);assert.equal(other.retryWait,null);assert.equal(other.peer,null);
});
