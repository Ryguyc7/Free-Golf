import test from 'node:test';
import assert from 'node:assert/strict';
import { grassSurfaceWeights } from '../src/grass-surface.js';

const route=[{x:0,z:65,radius:.16}],end={z:-.7,transition:2};

test('the menu fairway reaches the golfer and board, then becomes rough behind them',()=>{
  for(const [x,z] of [[0,5],[0,0],[2.83,.45],[-2.85,-.7]]){
    assert.ok(grassSurfaceWeights(x,z,route,end).fairway>.99);
  }
  for(const [x,z] of [[0,-4],[2.83,-5],[-2.85,-5]]){
    assert.deepEqual(grassSurfaceWeights(x,z,route,end),{rough:1,fairway:0,green:0});
  }
  assert.ok(grassSurfaceWeights(0,12,route).fairway>.99,'course fairways continue beyond the tee area');
});

test('the end of the fairway blends continuously into rough without a hard color seam',()=>{
  let previous=grassSurfaceWeights(0,-3,route,end).fairway;
  for(let z=-3;z<0;z+=.01){
    const weights=grassSurfaceWeights(0,z,route,end);
    assert.ok(Math.abs(weights.rough+weights.fairway+weights.green-1)<1e-12);
    assert.ok(weights.fairway>=previous&&weights.fairway-previous<.01);
    previous=weights.fairway;
  }
});
