import test from 'node:test';
import assert from 'node:assert/strict';
import {MultiplayerRooms} from '../server/multiplayer-rooms.js';
import {RoomEnvironmentTimeline,createRoomEnvironment,changeRoomEnvironment} from '../src/multiplayer-environment.js';
import {networkCartState,applyNetworkCart} from '../src/multiplayer-carts.js';
import {roomWorldUrl} from '../src/multiplayer-world.js';

const pose={x:0,y:0,z:0,yaw:0,pitch:0,clubId:'driver'},ball={x:0,y:.16,z:0};
const cart=(x=1)=>({position:{x,y:0,z:0},yaw:0,wheels:Array.from({length:4},()=>({y:.3,spin:0,spinSpeed:0,contact:true,dirt:0})),speed:0});
function lobby(){let now=100000;const rooms=new MultiplayerRooms({now:()=>now}),a=rooms.create({name:'A'}),b=rooms.join({code:a.code,name:'B'});
  const off=[rooms.subscribe(a,()=>{}),rooms.subscribe(b,()=>{})],act=(auth,type,extra={})=>rooms.act(auth,{type,holeIndex:0,...extra});
  for(const auth of [a,b])act(auth,'ready',{pose,ball,carts:[cart(),cart(-1)]});
  return {rooms,a,b,off,act,state:()=>rooms.snapshot(rooms.authenticate(a).room),time:n=>now=n};}

test('joining immediately supports playground presence, shared carts, and correct navigation before starting',()=>{
  const g=lobby();assert.equal(g.state().status,'lobby');assert.ok(g.state().players.every(p=>p.ready));assert.equal(g.state().carts.length,2);
  g.act(g.b,'update',{pose:{...pose,x:2}});assert.equal(g.state().players[1].pose.x,2);
  const url=new URL(roomWorldUrl('http://game/?map=course18&hole=8&admin=1',g.state()));assert.equal(url.searchParams.get('map'),'island');assert.equal(url.searchParams.get('hole'),null);assert.equal(url.searchParams.get('mp'),g.a.code);
  g.act(g.a,'start');assert.equal(g.state().carts.length,0);assert.ok(g.state().players.every(p=>!p.ready));
  assert.equal(new URL(roomWorldUrl(url.href,g.state())).searchParams.get('map'),'course18');
});

test('weather and daylight match across frame rates, pauses, loads, and clock offsets',()=>{
  const spec=createRoomEnvironment(100000),a=new RoomEnvironmentTimeline(),b=new RoomEnvironmentTimeline();
  for(let t=100000;t<349013;t+=17)a.sample(spec,t);
  const x=a.sample(spec,349013),y=b.sample(structuredClone(spec),349013);
  assert.deepEqual(x,y);assert.ok(x.phase!==spec.phase);assert.equal(x.type,'partlyCloudy');
  const rain=changeRoomEnvironment(spec,349013,{weatherType:'storm',hours:21,dayAutomatic:false});
  const r=a.sample(rain,369013),s=b.sample(structuredClone(rain),369013);assert.deepEqual(r,s);assert.equal(r.phase,.625);assert.ok(r.weather.rain>.99);
  const wetness=r.weather.wetness,later=a.sample(rain,500000);assert.equal(later.phase,.625);assert.ok(later.weather.wetness>wetness);
});

test('shared settings are host-only, validated, and persist into the round and next hole',()=>{
  const g=lobby(),before=g.state().environment;assert.throws(()=>g.act(g.b,'environment',{patch:{hours:2}}),/host/);
  assert.throws(()=>g.act(g.a,'environment',{patch:{weatherType:'bad'}}),/weather/);assert.throws(()=>g.act(g.a,'environment',{patch:{hours:NaN}}),/Invalid/);
  g.time(140000);g.act(g.a,'environment',{patch:{hours:14,weatherType:'rain'}});const env=g.state().environment;assert.equal(env.weather.type,'rain');assert.equal(env.weather.automatic,false);assert.equal(env.version,before.version+1);
  g.act(g.a,'start');assert.deepEqual(g.state().environment,env);
  for(const auth of [g.a,g.b])g.act(auth,'ready',{pose,ball});
  g.act(g.a,'pickup');g.act(g.b,'pickup');g.act(g.a,'next');assert.deepEqual(g.state().environment,env);
});

test('cart ownership is exclusive, works outside your golf turn, and cannot be forged remotely',()=>{
  const g=lobby();g.act(g.b,'cart-claim',{cartId:0,mode:'drive'});assert.equal(g.state().carts[0].driverId,g.b.playerId);
  assert.throws(()=>g.act(g.a,'cart-claim',{cartId:0,mode:'drive'}),/Another/);
  assert.throws(()=>g.act(g.a,'update',{pose,cart:{id:0,state:cart(4)}}),/control/);
  g.act(g.b,'update',{pose:{...pose,x:3},cart:{id:0,state:{...cart(3),speed:4}}});assert.equal(g.state().carts[0].state.position.x,3);
  assert.throws(()=>g.act(g.b,'cart-claim',{cartId:1,mode:'drive'}),/current/);
  g.act(g.b,'cart-release',{cartId:0,cart:cart(3)});assert.equal(g.state().carts[0].driverId,null);assert.equal(g.state().carts[0].state.position.x,3);
  g.act(g.a,'cart-claim',{cartId:0,mode:'push'});assert.equal(g.state().carts[0].driverId,null);assert.equal(g.state().carts[0].controllerId,g.a.playerId);
  assert.throws(()=>g.act(g.a,'update',{pose,cart:{id:0,state:cart(999)}}),/too far/);
});

test('leaving, disconnecting, disabling carts, and host migration release occupied carts',()=>{
  const g=lobby();g.act(g.b,'cart-claim',{cartId:0,mode:'drive'});g.off[1]();g.rooms.disconnect(g.b);assert.equal(g.state().carts[0].driverId,null);
  g.act(g.a,'cart-claim',{cartId:0,mode:'drive'});g.act(g.a,'environment',{patch:{cartsEnabled:false}});assert.equal(g.state().carts[0].controllerId,null);
  assert.throws(()=>g.act(g.a,'cart-claim',{cartId:0,mode:'drive'}),/unavailable/);
  g.act(g.a,'environment',{patch:{cartsEnabled:true}});g.act(g.a,'cart-claim',{cartId:0,mode:'drive'});
  g.act(g.a,'leave');const room=g.rooms.authenticate(g.b).room;assert.equal(room.carts[0].driverId,null);assert.equal(room.hostId,g.b.playerId);
});

test('replicated cart transforms, wheel rotation, steering and driver movement use one state without sharing objects',()=>{
  const state={...cart(5),yaw:1,vx:2,vy:0,vz:3,pitch:.1,roll:.1,steer:.3,speed:4,slip:0,acceleration:1,distance:20,pushTime:0};
  state.wheels.forEach((w,i)=>{w.spin=i+1;});
  const model={physics:{...structuredClone(state),position:{x:0,y:0,z:0},wheels:state.wheels.map(w=>({...w,x:.5,z:1}))},terrain:{height:()=>0},syncModel(){this.synced=true;}};
  applyNetworkCart(model,state,0,true);assert.equal(model.synced,true);assert.equal(model.physics.position.x,5);assert.equal(model.physics.steer,.3);assert.equal(model.physics.wheels[3].spin,4);
  const encoded=networkCartState(model);encoded.position.x=99;assert.equal(model.physics.position.x,5);assert.equal(encoded.wheels.length,4);
});

test('two golfers share a cart while only its driver can move it',()=>{
  const g=lobby();g.act(g.a,'cart-claim',{cartId:0,mode:'drive'});g.act(g.b,'cart-claim',{cartId:0,mode:'ride'});
  let value=g.state().carts[0];assert.equal(value.driverId,g.a.playerId);assert.equal(value.passengerId,g.b.playerId);assert.equal(value.controllerId,g.a.playerId);
  assert.throws(()=>g.act(g.b,'update',{pose,cart:{id:0,state:cart(2)}}),/control/);
  assert.throws(()=>g.act(g.b,'cart-claim',{cartId:1,mode:'drive'}),/current/);
  g.act(g.a,'update',{pose,cart:{id:0,state:{...cart(2),speed:4}}});
  g.act(g.b,'cart-release',{cartId:0,cart:cart(999)});
  value=g.state().carts[0];assert.equal(value.passengerId,null);assert.equal(value.driverId,g.a.playerId);
  assert.equal(value.state.position.x,2);assert.equal(value.state.speed,4,'a passenger leaving cannot brake or teleport the cart');
});

test('passenger capacity and driver requirement are enforced by the room authority',()=>{
  const g=lobby();assert.throws(()=>g.act(g.b,'cart-claim',{cartId:0,mode:'ride'}),/driver/);
  const c=g.rooms.join({code:g.a.code,name:'C'});g.rooms.subscribe(c,()=>{});g.act(c,'ready',{pose,ball});
  g.act(g.a,'cart-claim',{cartId:0,mode:'drive'});g.act(g.b,'cart-claim',{cartId:0,mode:'ride'});
  assert.throws(()=>g.act(c,'cart-claim',{cartId:0,mode:'ride'}),/taken/);
  assert.throws(()=>g.act(g.a,'cart-claim',{cartId:0,mode:'ride'}),/current/);
  g.act(g.a,'cart-release',{cartId:0});assert.equal(g.state().carts[0].passengerId,g.b.playerId);
  g.act(c,'cart-claim',{cartId:0,mode:'drive'});assert.equal(g.state().carts[0].driverId,c.playerId);
});

test('disconnection and disabling carts release passenger seats without ejecting the other golfer',()=>{
  const g=lobby();g.act(g.a,'cart-claim',{cartId:0,mode:'drive'});g.act(g.b,'cart-claim',{cartId:0,mode:'ride'});
  g.off[1]();g.rooms.disconnect(g.b);assert.equal(g.state().carts[0].passengerId,null);assert.equal(g.state().carts[0].driverId,g.a.playerId);
  const reconnect=g.rooms.subscribe(g.b,()=>{});g.act(g.b,'cart-claim',{cartId:0,mode:'ride'});
  g.act(g.a,'environment',{patch:{cartsEnabled:false}});assert.equal(g.state().carts[0].driverId,null);assert.equal(g.state().carts[0].passengerId,null);reconnect();
});

test('equipment packets preserve owned clubs and variants without accepting unknown inventory',()=>{
  const g=lobby();g.act(g.a,'update',{pose:{...pose,equipmentAvailable:true,bagClubs:['driver','driver','putter','wedge','bad'],bagVariants:{driver:'skipper',putter:'velvet',bad:'bad',wedge:'x'.repeat(100)}}});
  const p=g.state().players[0].pose;assert.equal(p.equipmentAvailable,true);assert.deepEqual(p.bagClubs,['driver','putter','wedge']);assert.equal(p.bagVariants.driver,'skipper');assert.equal(p.bagVariants.wedge,null);assert.equal(p.bagVariants.bad,undefined);
});
