import test from 'node:test';
import assert from 'node:assert/strict';
import { moveInClubhouse } from '../src/clubhouse-movement.js';
import { grassSurfaceWeights, grassSurfaceGLSL } from '../src/grass-surface.js';

test('hub walking follows the view and does not speed up diagonally or cross the clearing boundary',()=>{
  const run=(yaw,keys)=>{const p={x:0,z:6};for(let i=0;i<20;i++)moveInClubhouse(p,yaw,new Set(keys),.05);return p;};
  const forward=run(0,['KeyW']),side=run(Math.PI/2,['KeyW']),diagonal=run(0,['KeyW','KeyD']);
  assert.ok(forward.z<4&&Math.abs(forward.x)<1e-8);assert.ok(side.x< -2&&Math.abs(side.z-6)<1e-8);
  assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.z-6)-Math.hypot(forward.x,forward.z-6))<1e-8);
  const edge={x:10.79,z:0};assert.equal(moveInClubhouse(edge,0,new Set(['KeyD']),.05),false);
  const golfer={x:3,z:-.45};assert.equal(moveInClubhouse(golfer,0,new Set(['KeyW']),.05),false);
});

test('the clubhouse lawn is a circle blending into rough in every direction',()=>{
  const clearing={radius:11,transition:1.5};
  assert.equal(grassSurfaceWeights(0,0,[],clearing).fairway,1);
  for(let angle=0;angle<6.28;angle+=.2){
    assert.equal(grassSurfaceWeights(Math.cos(angle)*14,Math.sin(angle)*14,[],clearing).rough,1);
    const weights=grassSurfaceWeights(Math.cos(angle)*11,Math.sin(angle)*11,[],clearing);
    assert.ok(Math.abs(weights.rough-.5)<1e-12);
  }
  assert.ok(!grassSurfaceGLSL(1,clearing).includes('NaN'));
});
