import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_RADIUS, FIXED_STEP, createBall, stepBall } from '../src/physics.js';
import { createCourse } from '../src/course.js';
import { TEST_BUNKER } from '../src/bunkers.js';

const surface=(height,slopeX,sandWeight=()=>0)=>({height,sandWeight,sample(x,z){
  const slope=slopeX(x,z),inverse=1/Math.hypot(slope,1);
  return {height:height(x,z),slopeX:slope,slopeZ:0,nx:-slope*inverse,ny:inverse,nz:0};
}});
const roll=(terrain,x,speed)=>{
  const ball=createBall(x,0,terrain);ball.vx=speed;ball.vy=terrain.sample(x,0).slopeX*speed;ball.moving=true;return ball;
};

test('a rolling ball loses enough speed in a sand strip to stop inside it',()=>{
  const terrain=surface(()=>0,()=>0,x=>x>=1&&x<=5?1:0),ball=roll(terrain,0,10);
  for(let i=0;i<1800&&ball.moving;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
  assert.equal(ball.moving,false);assert.ok(ball.x>1&&ball.x<5,`sand must catch the roll, stopped at ${ball.x}`);
});

test('a moderate rolling shot enters the real bunker and settles in the sand',()=>{
  const {terrain}=createCourse(73,'fairway'),b=TEST_BUNKER;
  const ball=createBall(b.x+b.rx*1.6,b.z,terrain);ball.vx=-7;ball.vy=terrain.sample(ball.x,ball.z).slopeX*ball.vx;ball.moving=true;
  let entered=false;
  for(let i=0;i<2400&&ball.moving;i++){
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);entered||=terrain.sandWeight(ball.x,ball.z)>.8;
  }
  assert.ok(entered);assert.equal(ball.moving,false);assert.ok(terrain.sandWeight(ball.x,ball.z)>.8);
});

test('a fast ball keeps its upward momentum over a crest and lands again',()=>{
  const terrain=surface(x=>-.2*Math.abs(x),x=>x<0?.2:-.2),ball=roll(terrain,-1,6);
  let clearance=0,launched=false,landed=false;
  for(let i=0;i<1800&&ball.moving;i++){
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    clearance=Math.max(clearance,ball.y-terrain.height(ball.x,ball.z)-BALL_RADIUS/terrain.sample(ball.x,ball.z).ny);
    if(ball.x>0&&!ball.terrainGrounded&&ball.vy>0)launched=true;
    if(launched&&ball.terrainGrounded)landed=true;
  }
  assert.ok(launched,'the crest must not snap the velocity onto the downhill face');
  assert.ok(clearance>.04);assert.ok(landed);
});

test('a ball leaving a drop falls through the air instead of snapping down to the lower ground',()=>{
  const terrain=surface(x=>x<0?0:-.75,()=>0),ball=roll(terrain,-.12,3);
  let fell=false;
  for(let i=0;i<180;i++){
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    if(ball.x>0&&!ball.terrainGrounded&&ball.y>-.5&&ball.vy<0)fell=true;
  }
  assert.ok(fell);
});

test('a slow ball follows a gentle crest without a visible artificial hop',()=>{
  const terrain=surface(x=>-.03*Math.abs(x),x=>x<0?.03:-.03),ball=roll(terrain,-.02,1);
  let clearance=0;
  for(let i=0;i<360&&ball.moving;i++){
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    clearance=Math.max(clearance,ball.y-terrain.height(ball.x,ball.z)-BALL_RADIUS/terrain.sample(ball.x,ball.z).ny);
  }
  assert.ok(clearance<.01);assert.equal(ball.moving,false);
});

test('landing in sand absorbs much more forward speed and rebound than landing on turf',()=>{
  const land=sand=>{
    const terrain=surface(()=>0,()=>0,()=>sand),ball=createBall(0,0,terrain);
    ball.y=1;ball.vx=8;ball.vy=-3;ball.moving=true;ball.terrainGrounded=false;
    for(let i=0;i<180;i++){
      stepBall(ball,FIXED_STEP,ball.restitution,terrain);
      if(ball.y<.08&&(ball.vy>0||ball.terrainGrounded))return {horizontal:Math.abs(ball.vx),rebound:ball.vy};
    }
    assert.fail('the ball must land');
  };
  const grass=land(0),sand=land(1);
  assert.ok(sand.horizontal<grass.horizontal*.55);
  assert.ok(sand.rebound<grass.rebound*.3);
});

test('sand below an airborne ball does not apply rolling drag before contact',()=>{
  const grass=surface(()=>0,()=>0),sand=surface(()=>0,()=>0,()=>1);
  const a=createBall(0,0,grass),b=createBall(0,0,sand);
  for(const ball of [a,b])Object.assign(ball,{y:2,vx:12,vy:3,moving:true,terrainGrounded:false});
  for(let i=0;i<30;i++){stepBall(a,FIXED_STEP,a.restitution,grass);stepBall(b,FIXED_STEP,b.restitution,sand);}
  for(const axis of ['x','y','z','vx','vy','vz'])assert.equal(a[axis],b[axis]);
});

test('a fast roll cannot skip sampling a narrow raised lip in one simulation step',()=>{
  const terrain=surface(x=>Math.max(0,.18-Math.abs(x)*3),x=>Math.abs(x)<.06?(x<0?3:-3):0);
  const ball=roll(terrain,-.12,90);
  stepBall(ball,FIXED_STEP,ball.restitution,terrain);
  assert.ok(ball.y>BALL_RADIUS+.1,'the ball must interact with the lip instead of tunnelling through it');
  assert.ok(ball.vx<80,'the impact must change its momentum');
});
