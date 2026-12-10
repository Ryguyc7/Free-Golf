import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, stepBall, BALL_RADIUS, FIXED_STEP } from '../src/physics.js';
import { CUP, interactWithCup, stepCupBall } from '../src/cup.js';

const cup={...CUP,x:0,y:0,z:0,flagRemoved:true};
function putt(speed,offset,dt=FIXED_STEP){
  const ball=createBall(.3,offset);
  Object.assign(ball,{vx:-speed,moving:true});
  let inwardSpeed=0,scores=0;
  for(let time=0;time<3;time+=dt){
    if(ball.inCup){if(stepCupBall(ball,dt,cup))scores++;}
    else{
      const previous={...ball};
      stepBall(ball,dt);interactWithCup(ball,previous,cup,dt);
      inwardSpeed=Math.max(inwardSpeed,-Math.sign(offset)*ball.vz);
    }
  }
  return {ball,inwardSpeed,scores};
}

test('glancing putts bend around either side of the rim and can lip out',()=>{
  for(const side of [-1,1]){
    const {ball,inwardSpeed}=putt(2,.145*side);
    assert.equal(ball.inCup,false);
    assert.ok(ball.x<-.2,'ball escapes past the far rim');
    assert.ok(inwardSpeed>.08,'rim visibly changes its direction');
    assert.ok(Math.abs(ball.z)<.12,'exit line follows the curved contact');
  }
});

test('a softer edge putt turns inward and drops, scoring exactly once',()=>{
  const {ball,inwardSpeed,scores}=putt(1.5,.15);
  assert.ok(inwardSpeed>.05);
  assert.equal(ball.holed,true);assert.equal(scores,1);
  assert.ok(ball.y<0);
});

test('rim contact slows and turns a roll without adding kinetic energy',()=>{
  const ball=createBall(.015,.15);
  Object.assign(ball,{vx:-2,moving:true});
  const speed=Math.hypot(ball.vx,ball.vz),previous={...ball,x:.025};
  assert.equal(interactWithCup(ball,previous,cup),null);
  assert.ok(ball.vz<0);
  assert.ok(Math.hypot(ball.vx,ball.vz)<speed);
});

test('outside misses and airborne flyovers keep their heading',()=>{
  for(const [offset,height] of [[.17,0],[.145,.2]]){
    const ball=createBall(-.02,offset);
    Object.assign(ball,{y:BALL_RADIUS+height,vx:-2,moving:true});
    interactWithCup(ball,{...ball,x:.02},cup);
    assert.equal(ball.inCup,false);assert.equal(ball.vx,-2);assert.equal(ball.vz,0);
  }
  const {ball}=putt(8,.12);
  assert.equal(ball.inCup,false,'fast rolls are not forced to drop');
});

test('a captured glancing ball follows its incoming side around the lip before falling',()=>{
  const ball=createBall(.02,.15);
  Object.assign(ball,{vx:-.6,moving:true});
  assert.equal(interactWithCup(ball,{...ball,x:.023},cup),'captured');
  const startAngle=Math.atan2(ball.z,ball.x),startRadius=Math.hypot(ball.x,ball.z);
  stepCupBall(ball,ball.cupLipDuration*.5,cup);
  assert.ok(Math.atan2(ball.z,ball.x)>startAngle+.1);
  assert.ok(Math.hypot(ball.x,ball.z)<startRadius);
  assert.ok(ball.y<BALL_RADIUS&&ball.y>-.05);
});

test('rim exit is stable across simulation step sizes',()=>{
  const coarse=putt(2,.145,1/120).ball,fine=putt(2,.145,1/360).ball;
  assert.equal(coarse.inCup,false);assert.equal(fine.inCup,false);
  assert.ok(Math.hypot(coarse.x-fine.x,coarse.z-fine.z)<.025);
});
