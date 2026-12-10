import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, BALL_RADIUS } from '../src/physics.js';
import { CUP, interactWithCup } from '../src/cup.js';

test('a high speed shot cannot tunnel through the flagstick',()=>{
  const ball=createBall(CUP.x-.4,CUP.z);
  Object.assign(ball,{vx:-65,moving:true});
  assert.equal(interactWithCup(ball,{x:CUP.x+.4,y:BALL_RADIUS,z:CUP.z,vy:0}),'pole');
  assert.ok(ball.vx>0&&ball.vx<65);
  assert.ok(ball.x>CUP.x+CUP.poleRadius+BALL_RADIUS);
  assert.equal(ball.inCup,false);
  assert.equal(ball.poleImpactSpeed,65);
});

test('glancing contact deflects sideways using the point of entry',()=>{
  const ball=createBall(CUP.x-.2,CUP.z+.06);
  Object.assign(ball,{y:1,vx:-12,moving:true});
  assert.equal(interactWithCup(ball,{x:CUP.x+.2,y:1,z:CUP.z+.06,vy:0}),'pole');
  assert.ok(ball.vz>1);
  assert.ok(ball.vx<0);
  assert.ok(Math.hypot(ball.vx,ball.vz)<12);
});

test('a descending ball can bounce off the top of the flagstick',()=>{
  const ball=createBall(CUP.x+.01,CUP.z);
  Object.assign(ball,{y:CUP.poleHeight-.2,vy:-8,moving:true});
  assert.equal(interactWithCup(ball,{x:CUP.x+.01,y:CUP.poleHeight+.4,z:CUP.z,vy:-8}),'pole');
  assert.ok(ball.vy>0);
  assert.ok(ball.y>CUP.poleHeight);
});

test('a near miss clears the pole and a ball moving away does not bounce twice',()=>{
  const miss=createBall(CUP.x-.2,CUP.z+.11);
  Object.assign(miss,{y:1,vx:-12,moving:true});
  assert.equal(interactWithCup(miss,{x:CUP.x+.2,y:1,z:CUP.z+.11,vy:0}),null);
  const away=createBall(CUP.x+.12,CUP.z);
  Object.assign(away,{y:1,vx:4,moving:true});
  assert.equal(interactWithCup(away,{x:CUP.x+.09,y:1,z:CUP.z,vy:0}),null);
});

test('a soft centred putt can still drop into the cup',()=>{
  const ball=createBall(CUP.x+.08,CUP.z);
  Object.assign(ball,{vx:-1,moving:true});
  assert.equal(interactWithCup(ball,{x:CUP.x+.14,y:BALL_RADIUS,z:CUP.z,vy:0}),'captured');
  assert.equal(ball.inCup,true);
});
