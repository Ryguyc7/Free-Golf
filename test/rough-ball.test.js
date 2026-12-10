import test from 'node:test';
import assert from 'node:assert/strict';
import {createBall,stepBall,FIXED_STEP} from '../src/physics.js';
import {createCourse} from '../src/course.js';
import {grassSurfaceWeights} from '../src/grass-surface.js';

const flat=(rough=0,sand=0)=>({height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0}),roughWeight:()=>rough,sandWeight:()=>sand});
function rollout(rough,sand=0){
  const terrain=flat(rough,sand),ball=createBall(0,0,terrain);Object.assign(ball,{vx:8,moving:true});
  for(let i=0;i<180*10&&ball.moving;i++)stepBall(ball,FIXED_STEP,0,terrain);
  assert.equal(ball.moving,false);return ball.x;
}

test('rough stops a rolling ball substantially sooner than fairway, while sand still grips more strongly',()=>{
  const fairway=rollout(0),fringe=rollout(.5),rough=rollout(1),sand=rollout(1,1);
  assert.ok(rough<fairway*.5&&rough>fairway*.25,'rough noticeably reduces rollout without stopping the ball instantly');
  assert.ok(fringe>rough&&fringe<fairway,'the grass fringe blends resistance');
  assert.ok(sand<rough*.5,'sand retains its stronger resistance');
});

test('rough below a flying ball does not slow it before ground contact',()=>{
  const terrains=[flat(0),flat(1)],balls=terrains.map(terrain=>Object.assign(createBall(0,0,terrain),{y:3,vx:12,vy:2,moving:true,terrainGrounded:false}));
  for(let i=0;i<30;i++)balls.forEach((ball,j)=>stepBall(ball,FIXED_STEP,0,terrains[j]));
  for(const key of ['x','y','z','vx','vy','vz'])assert.equal(balls[0][key],balls[1][key]);
});

test('course rough resistance follows the painted turf, with short grass unchanged on the infinite fairway',()=>{
  for(const map of ['island','course18','fairway']){
    const {terrain,holes}=createCourse(2731,map);
    for(const [x,z] of [[0,-1.25],[-40,0],[20,30],[-100,-65],[holes[0].x,holes[0].z]]){
      assert.equal(terrain.roughWeight(x,z),terrain.fairwayOnly?0:grassSurfaceWeights(x,z,holes,terrain.fairwayEnd).rough);
    }
  }
});
