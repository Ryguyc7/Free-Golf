import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, BALL_RADIUS, FIXED_STEP } from '../src/physics.js';
import { CUP, interactWithCup, stepCupBall } from '../src/cup.js';
import { createCupInterior } from '../src/cup-interior.js';

const cup={...CUP,x:0,y:2,z:0,flagRemoved:true};
function nearLip(speed=.4,distance=.15,height=0){
  const ball=createBall(distance,0);Object.assign(ball,{y:cup.y+BALL_RADIUS+height,vx:-speed,moving:speed>0});
  const previous={x:distance+.002,z:0,y:ball.y,vy:0};
  return {ball,result:interactWithCup(ball,previous,cup)};
}

test('a slow ball overlapping the rounded rim tips in, including one that stops there',()=>{
  for(const speed of [0,.4,.7]){
    const {ball,result}=nearLip(speed);assert.equal(result,'captured');
    const startX=ball.x,startY=ball.y;
    stepCupBall(ball,FIXED_STEP,cup);
    assert.ok(ball.x<startX&&ball.x>startX-.002,'roll inward smoothly');
    assert.ok(ball.y<startY&&ball.y>startY-.002,'ease over the curved edge');
    let scores=0;for(let i=0;i<180;i++)if(stepCupBall(ball,FIXED_STEP,cup))scores++;
    assert.equal(scores,1);assert.equal(ball.holed,true);assert.equal(ball.moving,false);
  }
});

test('rim forgiveness does not catch fast lip-outs, outside misses or airborne balls',()=>{
  for(const [speed,distance,height] of [[1.5,.15,0],[.4,.17,0],[.4,.15,.12]]){
    const {ball,result}=nearLip(speed,distance,height);assert.equal(result,null);assert.equal(ball.inCup,false);
  }
});

test('the visual rim follows a continuous curve from turf into the cup wall',()=>{
  const rim=createCupInterior(cup).getObjectByName('Rounded recessed cup lip');
  const points=rim.geometry.parameters.points;
  assert.ok(points.length>=16);assert.equal(points[0].x,cup.radius+.0015);assert.ok(points[0].y<0&&points[0].y>-.0001);
  for(let i=1;i<points.length;i++){assert.ok(points[i].x<points[i-1].x);assert.ok(points[i].y<points[i-1].y);}
  const first=points[1].clone().sub(points[0]),last=points.at(-1).clone().sub(points.at(-2));
  assert.ok(Math.abs(first.y/first.x)<.15,'flat at turf edge');
  assert.ok(Math.abs(last.x/last.y)<.1,'vertical at wall');
});
