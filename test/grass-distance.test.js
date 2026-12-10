import test from 'node:test';
import assert from 'node:assert/strict';
import { GRASS_DISTANCE_LAYERS, grassLayerCoverage } from '../src/grass-distance.js';

test('grass layers crossfade without a missing band throughout both detail changes',()=>{
  for(let distance=0;distance<=100;distance+=.125){
    const coverage=GRASS_DISTANCE_LAYERS.map(layer=>grassLayerCoverage(distance,layer));
    assert.ok(coverage.every(value=>value>=0&&value<=1));
    assert.ok(Math.abs(coverage.reduce((sum,value)=>sum+value,0)-1)<1e-12);
    // The vertex shader scales both dimensions by sqrt(coverage).
    assert.ok(Math.abs(coverage.reduce((sum,value)=>sum+Math.sqrt(value)**2,0)-1)<1e-12);
  }
});

test('outer grass fades over a wide band and every grid covers its whole fade radius',()=>{
  for(const layer of GRASS_DISTANCE_LAYERS){
    const margin=Math.max(4,layer.cellSize)/2;
    assert.ok(layer.side*layer.cellSize/2-margin>layer.fadeEnd);
  }
  const far=GRASS_DISTANCE_LAYERS.at(-1);
  assert.equal(grassLayerCoverage(100,far),1);
  assert.ok(grassLayerCoverage(150,far)>.49&&grassLayerCoverage(150,far)<.51);
  assert.equal(grassLayerCoverage(200,far),0);
});
