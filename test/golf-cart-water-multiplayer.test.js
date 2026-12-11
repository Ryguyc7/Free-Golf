import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberCartSpawn,respawnWaterloggedCart} from '../server/golf-cart-water.js';
import {MultiplayerRooms} from '../server/multiplayer-rooms.js';
import {applyNetworkCart,networkCartState,createMultiplayerCarts} from '../src/multiplayer-carts.js';
import {GolfCartWaterRecovery} from '../src/golf-cart-water.js';

function setup(){
  const driver={id:'driver',connected:true},passenger={id:'passenger',connected:true};
  const cart={id:0,seq:0,controllerId:driver.id,driverId:driver.id,passengerId:passenger.id,
    state:{position:{x:5,y:0,z:8},yaw:.8,vx:0,vz:0,speed:0,
      wheels:Array.from({length:4},()=>({y:.2,spin:0,spinSpeed:0,dirt:0,contact:true}))}};
  rememberCartSpawn(cart);return {room:{carts:[cart]},cart,driver,passenger};
}

test('water respawn uses the original authority-owned parking position and brings both riders back together',()=>{
  const {room,cart,driver}=setup(),spawn=structuredClone(cart.spawnState);
  cart.state.position={x:100,y:-8,z:180};cart.state.waterBroken=true;
  rememberCartSpawn(cart);assert.deepEqual(cart.spawnState,spawn);
  const result=respawnWaterloggedCart(room,driver,0);
  assert.deepEqual(result.state.position,spawn.position);assert.equal(result.state.yaw,spawn.yaw);
  assert.equal(result.state.waterBroken,false);assert.equal(result.state.respawnVersion,1);assert.equal(result.seq,1);
  assert.equal(result.driverId,'driver');assert.equal(result.passengerId,'passenger');
  result.state.position.x=20;assert.equal(cart.spawnState.position.x,5,'future movement cannot modify the spawn snapshot');
});

test('passengers, other golfers, disconnected drivers and unbroken carts cannot request arbitrary teleports',()=>{
  const {room,cart,driver,passenger}=setup();cart.state.waterBroken=true;
  for(const member of [passenger,{id:'other',connected:true},{...driver,connected:false}]){
    assert.throws(()=>respawnWaterloggedCart(room,member,0),/driver/);
  }
  cart.state.waterBroken=false;assert.throws(()=>respawnWaterloggedCart(room,driver,0),/does not need/);
  assert.throws(()=>respawnWaterloggedCart(room,driver,99),/driver/);
});

test('repeated water damage gets a new respawn version and always returns to the same spawn',()=>{
  const {room,cart,driver}=setup();
  for(let version=1;version<=3;version++){
    cart.state.waterBroken=true;cart.state.position.x=100;
    respawnWaterloggedCart(room,driver,0);assert.equal(cart.state.position.x,5);
    assert.equal(cart.state.respawnVersion,version);
  }
});

test('real room actions keep riders, reject stale pre-respawn states, and recover on driver disconnect',()=>{
  const rooms=new MultiplayerRooms(),a=rooms.create({name:'Driver'}),b=rooms.join({code:a.code,name:'Passenger'});
  const leaveDriver=rooms.subscribe(a,()=>{});rooms.subscribe(b,()=>{});
  const pose={x:5,y:0,z:8,yaw:0,pitch:0},ball={x:0,y:.1,z:0};
  const act=(auth,type,extra={})=>rooms.act(auth,{type,holeIndex:0,...extra});
  const start=setup().cart.state;
  for(const auth of [a,b])act(auth,'ready',{pose,ball,carts:[start]});
  act(a,'cart-claim',{cartId:0,mode:'drive'});act(b,'cart-claim',{cartId:0,mode:'ride'});
  const room=rooms.authenticate(a).room;
  const broken={...room.carts[0].state,waterBroken:true,position:{x:8,y:-3,z:10}};
  act(a,'update',{pose,cart:{id:0,state:broken}});
  assert.throws(()=>act(b,'cart-water-reset',{cartId:0}),/driver/);
  act(a,'cart-water-reset',{cartId:0});
  assert.deepEqual(room.carts[0].state.position,start.position);
  assert.equal(room.carts[0].driverId,a.playerId);assert.equal(room.carts[0].passengerId,b.playerId);
  assert.throws(()=>act(a,'update',{pose,cart:{id:0,state:broken}}),/before respawning/);
  act(a,'update',{pose,cart:{id:0,state:{...room.carts[0].state,waterBroken:true,position:{x:8,y:-3,z:10}}}});
  leaveDriver();rooms.disconnect(a);
  assert.deepEqual(room.carts[0].state.position,start.position);
  assert.equal(room.carts[0].driverId,null);assert.equal(room.carts[0].passengerId,b.playerId);
  assert.equal(room.carts[0].state.waterBroken,false);
});

test('replicated respawns snap directly to spawn and reset the local damage lifecycle',()=>{
  const state={...setup().cart.state,respawnVersion:1,waterBroken:false};
  const p={...structuredClone(state),position:{x:100,y:-4,z:100},wheels:state.wheels.map(w=>({...w,x:.4,z:1}))};
  let finishes=0;
  const cart={physics:p,waterRespawnVersion:0,waterRecovery:{broken:true,reset(){this.broken=false;}},
    terrain:{height:()=>0},syncModel(){},finishWaterRecovery(){finishes++;}};
  applyNetworkCart(cart,state,1/60);
  assert.deepEqual(p.position,state.position);assert.equal(finishes,1);
  assert.equal(cart.waterRecovery.broken,false);
  const encoded=networkCartState(cart);assert.equal(encoded.respawnVersion,1);assert.equal(encoded.waterBroken,false);
  applyNetworkCart(cart,state,1/60);assert.equal(finishes,1,'normal updates do not repeatedly reset the camera');
});

test('the production cart client sends damage before requesting the room-authorized spawn',async()=>{
  const rooms=new MultiplayerRooms(),auth=rooms.create({name:'Driver'});rooms.subscribe(auth,()=>{});
  const pose={x:5,y:0,z:8,yaw:0,pitch:0},ball={x:0,y:.1,z:0};
  rooms.act(auth,{type:'ready',holeIndex:0,pose,ball,carts:[setup().cart.state]});
  rooms.act(auth,{type:'cart-claim',holeIndex:0,cartId:0,mode:'drive'});
  const room=rooms.authenticate(auth).room,calls=[],errors=[];
  const client={auth,connected:true,state:rooms.snapshot(room),listen:()=>()=>{},
    get me(){return this.state.players.find(p=>p.id===auth.playerId);},
    async send(message){calls.push(message.type);const result=rooms.act(auth,message);this.state=rooms.snapshot(room);return result;}};
  const initial=structuredClone(room.carts[0].state),waterRecovery=new GolfCartWaterRecovery();waterRecovery.broken=waterRecovery.pending=true;
  const physics={...initial,position:{x:7,y:-3,z:10},wheels:initial.wheels.map(w=>({...w,x:.4,z:1}))};
  let recovered=0;
  const cart={physics,waterRecovery,waterRespawnVersion:0,terrain:{height:()=>0},syncModel(){},
    finishWaterRecovery(){recovered++;waterRecovery.reset();}};
  const carts=createMultiplayerCarts({client,fleet:{carts:[cart]},holeIndex:0,onError:error=>errors.push(error)});
  cart.network.respawnFromWater();
  for(let i=0;i<4;i++)await new Promise(setImmediate);
  assert.deepEqual(calls,['update','cart-water-reset']);assert.deepEqual(errors,[]);
  assert.deepEqual(physics.position,initial.position);assert.equal(waterRecovery.broken,false);assert.equal(recovered,1);
  assert.equal(networkCartState(cart).respawnVersion,1);carts.destroy();
});
