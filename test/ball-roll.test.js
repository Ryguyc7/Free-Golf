import test from 'node:test';
import assert from 'node:assert/strict';
import {createBall,stepBall,FIXED_STEP} from '../src/physics.js';
import {smoothRollResistance} from '../src/ball-roll.js';

const plane=(slope=0,rough=0,sand=0)=>({height:x=>x*slope,roughWeight:()=>rough,sandWeight:()=>sand,
  sample:x=>({height:x*slope,nx:-slope/Math.hypot(slope,1),ny:1/Math.hypot(slope,1),nz:0})});
function roll(speed,{terrain=plane(),dt=FIXED_STEP}={}){
  const ball=createBall(0,0,terrain);Object.assign(ball,{vx:speed,vy:terrain?speed*(-terrain.sample(0).nx/terrain.sample(0).ny):0,moving:true});
  let time=0,lastSpeed=speed;
  while(ball.moving&&time<15){lastSpeed=Math.hypot(ball.vx,ball.vy,ball.vz);stepBall(ball,dt,0,terrain);time+=dt;}
  return {ball,time,lastSpeed};
}

test('the last centimetres of a short-turf roll ease out instead of snapping at the old cutoff',()=>{
  for(const terrain of [null,plane()]){
    const {ball,time,lastSpeed}=roll(.045,{terrain});
    assert.equal(ball.moving,false);assert.ok(time>.20&&time<1);
    assert.ok(ball.x>.003&&ball.x<.02,'only a small natural runout is added');
    assert.ok(lastSpeed<.009,'the final cutoff is below a visibly moving roll');
  }
  assert.ok(smoothRollResistance(.05,2.3)<smoothRollResistance(.3,2.3));
});

test('normal putt range stays close while only the slow finish softens',()=>{
  assert.equal(smoothRollResistance(3,2.354),2.354);
  const {ball}=roll(3);assert.equal(ball.moving,false);
  assert.ok(Math.abs(ball.x-1.92503)<.08,'normal-speed rollout stays within eight centimetres of its previous range');
  const fine=roll(.3),coarse=roll(.3,{dt:1/60});
  assert.ok(Math.abs(fine.ball.x-coarse.ball.x)<.004,'the finish is consistent across timestep sizes');
});

test('slow putts still settle on mild slopes, and resting balls stay still',()=>{
  for(const slope of [-.10,-.03,0,.03,.10]){
    const terrain=plane(slope),{ball,time}=roll(.3,{terrain});
    assert.equal(ball.moving,false,`slope ${slope} must not produce an endless creep`);assert.ok(time<3);
    const atRest={x:ball.x,y:ball.y,z:ball.z};
    for(let i=0;i<180;i++)stepBall(ball,FIXED_STEP,0,terrain);
    assert.equal(ball.moving,false);assert.deepEqual({x:ball.x,y:ball.y,z:ball.z},atRest);
  }
});

test('rough and sand retain their stronger low-speed stopping behaviour',()=>{
  for(const terrain of [plane(0,1),plane(0,0,1)]){
    const {ball,time}=roll(.045,{terrain});assert.equal(ball.moving,false);assert.equal(time,FIXED_STEP);
  }
  assert.equal(smoothRollResistance(.1,6.5,0),6.5);
});
