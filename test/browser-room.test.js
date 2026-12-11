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
  const t=new BrowserRoomTransport({loadPeer:async()=>Broken,timeout:30});await assert.rejects(t.request('create',{}),/unavailable/);assert.equal(t.peer,null);
});
