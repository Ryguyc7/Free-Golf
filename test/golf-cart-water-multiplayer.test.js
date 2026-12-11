import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberCartSpawn,respawnWaterloggedCart} from '../server/golf-cart-water.js';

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
