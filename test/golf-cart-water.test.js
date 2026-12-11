import test from 'node:test';
import assert from 'node:assert/strict';
import {GolfCartWaterRecovery,cartTouchesWater,CART_WATER_REPAIR_SECONDS} from '../src/golf-cart-water.js';
import {GolfCartPhysics} from '../src/golf-cart-physics.js';
import {GolfCart} from '../src/golf-cart.js';

const terrain={height:()=>-4};
const physics=(y=-1.5)=>({position:{x:4,y,z:12},vx:3,vy:-2,vz:5,speed:6,pushTime:.1,
  acceleration:2,steer:.3,wheels:Array.from({length:4},()=>({spinSpeed:4,dirt:1}))});

test('water damage follows actual body immersion rather than submerged terrain under a cliff',()=>{
  assert.equal(cartTouchesWater(physics(-1.5),terrain,-1),true);
  for(const body of [physics(0),physics(-1),physics(-1.2)])assert.equal(cartTouchesWater(body,terrain,-1),false);
  assert.equal(cartTouchesWater(physics(-1.5),{height:()=>0},-1),false);
  for(const level of [null,undefined,NaN])assert.equal(cartTouchesWater(physics(),terrain,level),false);
});

test('driving into water breaks the motor and wheels, then requests exactly one respawn after the delay',()=>{
  const recovery=new GolfCartWaterRecovery(),p=physics(),origin={...p.position};
  assert.equal(recovery.step(.01,p,terrain,-1,{driving:true}),'broken');
  assert.equal(recovery.broken,true);assert.equal(recovery.remaining,CART_WATER_REPAIR_SECONDS);
  for(const key of ['vx','vy','vz','speed','pushTime','acceleration','steer'])assert.equal(p[key],0);
  assert.ok(p.wheels.every(w=>w.spinSpeed===0&&w.dirt===0));
  assert.deepEqual(p.position,origin,'the damage does not teleport occupants before the recovery');
  assert.equal(recovery.step(CART_WATER_REPAIR_SECONDS-.01,p,terrain,-1),null);
  assert.equal(recovery.step(.01,p,terrain,-1),'respawn');
  assert.equal(recovery.step(10,p,terrain,-1),null,'wait for authoritative respawn acknowledgement');
  recovery.reset();assert.equal(recovery.broken,false);assert.equal(recovery.pending,false);
});

test('parked carts and non-authoritative clients cannot trigger or advance water recovery',()=>{
  const recovery=new GolfCartWaterRecovery(),p=physics();
  assert.equal(recovery.step(1,p,terrain,-1),null);
  assert.equal(recovery.step(1,p,terrain,-1,{enabled:false,driving:true}),null);
  recovery.step(.01,p,terrain,-1,{driving:true});
  const remaining=recovery.remaining;
  assert.equal(recovery.step(4,p,terrain,-1,{enabled:false,driving:true}),null);
  assert.equal(recovery.remaining,remaining);
});

test('a driven cart can leave shore and fall into water while pushing retains the shore safeguard',()=>{
  const shore={height:(x,z)=>z<4?0:-4,sample:()=>({slopeX:0,slopeZ:0})};
  const wheels=[[-.443,-.9],[.443,-.9],[-.443,.9],[.443,.9]].map(([x,z])=>({x,z,radius:.235,front:z>0}));
  const cart=new GolfCartPhysics({terrain:shore,wheels,waterLevel:-1,waterDamage:true}),recovery=new GolfCartWaterRecovery();
  let broke=false;
  for(let i=0;i<4*180;i++){
    cart.step(1/180,{throttle:1},true);
    if(recovery.step(1/180,cart,shore,-1,{driving:true})==='broken'){broke=true;break;}
  }
  assert.equal(broke,true);assert.ok(cart.position.z>4);assert.equal(cart.speed,0);
  const pushed=new GolfCartPhysics({terrain:shore,wheels,waterLevel:-1});
  for(let i=0;i<5*180;i++)pushed.step(1/180,{pushZ:1},false);
  assert.ok(pushed.position.z<3.2);
});

test('the actual cart integration disables physics then restores its original parking spot',()=>{
  const shore={height:(x,z)=>z<4?0:-4,sample:()=>({slopeX:0,slopeZ:0})};
  const wheels=[[-.443,-.9],[.443,-.9],[-.443,.9],[.443,.9]].map(([x,z])=>({x,z,radius:.235,front:z>0}));
  const p=new GolfCartPhysics({terrain:shore,wheels,waterLevel:-1,waterDamage:true});
  p.position={x:7,y:-2,z:9};p.vx=2;p.vz=3;
  let toasts=0,cameraResets=0,trackBreaks=0;
  const cart=Object.assign(Object.create(GolfCart.prototype),{physics:p,waterRecovery:new GolfCartWaterRecovery(),
    waterRespawnVersion:0,terrain:shore,waterLevel:-1,driving:true,park:{x:0,z:0,yaw:.3},
    effects:{breakTracks(){trackBreaks++;}},toast(){toasts++;},syncModel(){},syncRider(){},updateCamera(){cameraResets++;}});
  cart.updateWater(.01);assert.equal(cart.waterRecovery.broken,true);assert.equal(toasts,1);
  const stopped={...p.position};cart.step(.1,new Set(['KeyW']));assert.deepEqual(p.position,stopped);
  cart.updateWater(CART_WATER_REPAIR_SECONDS);
  assert.equal(cart.waterRecovery.broken,false);assert.equal(cart.waterRespawnVersion,1);
  assert.equal(p.position.x,0);assert.equal(p.position.z,0);assert.equal(p.yaw,.3);assert.equal(p.speed,0);
  assert.equal(cameraResets,1);assert.ok(trackBreaks>=2);
});
