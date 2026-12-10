import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, stepBall, strikeWithClub, FIXED_STEP, BALL_RADIUS } from '../src/physics.js';
import { sampleWind, windDirection, windWispCount, applyWindToBall, createWindTrail, stepWindTrail } from '../src/wind.js';
import { CUP, interactWithCup, stepCupBall } from '../src/cup.js';

test('calm wind is zero and compass directions describe where it blows',()=>{
  const calm=sampleWind(12,0,115);
  assert.equal(calm.speed,0);
  assert.equal(Math.hypot(calm.x,calm.z),0);
  const east=sampleWind(0,12,90),north=sampleWind(0,12,0);
  assert.ok(east.x>0&&Math.abs(east.z)<1e-10);
  assert.ok(north.z<0&&Math.abs(north.x)<1e-10);
  assert.equal(windDirection(90),'E');assert.equal(windDirection(360),'N');
});

test('wind strength and heading shift noticeably within a few seconds without jumps',()=>{
  const samples=Array.from({length:601},(_,index)=>sampleWind(index/100,24,115));
  const speeds=samples.map(wind=>wind.speed),headings=samples.map(wind=>wind.heading);
  assert.ok(Math.max(...speeds)-Math.min(...speeds)>2);
  assert.ok(Math.max(...headings)-Math.min(...headings)>30);
  for(let i=1;i<samples.length;i++){
    assert.ok(Math.hypot(samples[i].x-samples[i-1].x,samples[i].z-samples[i-1].z)<.12);
    assert.ok(samples[i].speed>0);
  }
});

test('stronger wind creates more wisps and each trail follows its moving head',()=>{
  assert.equal(windWispCount(0),0);
  assert.ok(windWispCount(8)<windWispCount(20));
  assert.ok(windWispCount(20)<windWispCount(36));
  const trail=createWindTrail(),wind={x:4,z:0,speed:4},focus={x:0,y:2,z:0};
  for(let i=0;i<120;i++)stepWindTrail(trail,1/120,wind,focus,()=>.5);
  assert.ok(trail.history.length>10&&trail.history.length<=28);
  assert.ok(trail.history.at(-1).x>trail.history[0].x+2);
  assert.ok(Math.abs(trail.x-trail.history.at(-1).x)<.2);
});

test('crosswind changes airborne shots while grounded putts stay unaffected',()=>{
  const fly=(wind)=>{
    const ball=createBall();strikeWithClub(ball,{x:-15,z:0},'wedge');
    for(let i=0;i<180;i++){applyWindToBall(ball,wind,FIXED_STEP);stepBall(ball,FIXED_STEP);}
    return ball;
  };
  const calm=fly({x:0,z:0}),breeze=fly({x:0,z:3}),strong=fly({x:0,z:8});
  assert.ok(breeze.z>calm.z+.2);
  assert.ok(strong.z>breeze.z+.3);
  const putt=createBall();Object.assign(putt,{moving:true,vx:-2});
  applyWindToBall(putt,{x:20,z:20},.1);
  assert.equal(putt.vx,-2);assert.equal(putt.vz,0);
});

test('a slow putt enters the cup, falls below the turf, and scores only once',()=>{
  const ball=createBall(CUP.x+.12,CUP.z),previous={x:CUP.x+.17,y:BALL_RADIUS,z:CUP.z,vy:0};
  Object.assign(ball,{vx:-1,vy:0,moving:true});
  assert.equal(interactWithCup(ball,previous),'captured');
  assert.equal(ball.inCup,true);
  let scores=0;
  for(let i=0;i<180;i++)if(stepCupBall(ball,FIXED_STEP))scores++;
  assert.equal(scores,1);assert.equal(ball.holed,true);assert.equal(ball.moving,false);
  assert.ok(ball.y<-.2);
  assert.ok(Math.hypot(ball.x-CUP.x,ball.z-CUP.z)<CUP.radius-BALL_RADIUS);
  const y=ball.y;stepBall(ball,FIXED_STEP);assert.equal(ball.y,y);
  assert.equal(strikeWithClub(ball,{x:-10,z:0},'putter'),false);
});

test('airborne flyovers and fast shots at the rim are not pulled into the hole',()=>{
  const air=createBall(CUP.x-.03,CUP.z);
  Object.assign(air,{y:1,vx:-4,vy:-1,moving:true});
  assert.equal(interactWithCup(air,{x:CUP.x+.03,y:1,z:CUP.z,vy:-1}),'pole');
  assert.equal(air.inCup,false);
  const high=createBall(CUP.x-.1,CUP.z);Object.assign(high,{y:4,vx:-3,vy:-1,moving:true});
  assert.equal(interactWithCup(high,{x:CUP.x+.1,y:4,z:CUP.z,vy:-1}),null);
  const fast=createBall(CUP.x-.1,CUP.z+.12);Object.assign(fast,{vx:-8,moving:true});
  assert.equal(interactWithCup(fast,{x:CUP.x+.1,y:BALL_RADIUS,z:CUP.z+.12,vy:0}),null);
  assert.equal(fast.inCup,false);
});

test('a complete physical putt from nearby is holed without a position shortcut',()=>{
  const ball=createBall(CUP.x+.75,CUP.z);
  strikeWithClub(ball,{x:-2.55,z:0},'putter');
  for(let i=0;i<180*8&&!ball.holed;i++){
    if(ball.inCup)stepCupBall(ball,FIXED_STEP);
    else{
      const previous={x:ball.x,y:ball.y,z:ball.z,vy:ball.vy};
      stepBall(ball,FIXED_STEP);interactWithCup(ball,previous);
    }
  }
  assert.equal(ball.holed,true);
});
