import test from 'node:test';
import assert from 'node:assert/strict';
import { grassSurfaceWeights, teeBoxWeight } from '../src/grass-surface.js';

const holes=[{x:-80,z:-1.25,radius:.16},{x:-28,z:-18,radius:.16}];

test('the tee circle is short-cut turf with no fairway passing through it',()=>{
  for(const [x,z] of [[0,-1.25],[-.85,-2.65],[-.85,.15],[3,-1.25],[-3,-1.25]]){
    const weights=grassSurfaceWeights(x,z,holes);
    assert.equal(weights.fairway,0);assert.equal(weights.green,1);assert.equal(weights.rough,0);
    assert.equal(teeBoxWeight(x,z),1);
  }
});

test('a strip of rough separates the tee from the outgoing fairway',()=>{
  assert.deepEqual(grassSurfaceWeights(-5.5,-1.25,holes),{rough:1,fairway:0,green:0});
  assert.ok(grassSurfaceWeights(-10,-1.25,holes).fairway>.99);
  for(let x=-9;x<5;x+=.025){
    const weights=grassSurfaceWeights(x,-1.25,holes);
    assert.ok(Math.abs(weights.rough+weights.fairway+weights.green-1)<1e-12);
  }
});

test('the tee fringe blends gradually into rough over a broad continuous band',()=>{
  for(const angle of [0,.7,2.1,4.3]){
    let previous=1;
    for(let radius=3.2;radius<=5.5;radius+=.025){
      const x=Math.cos(angle)*radius,z=-1.25+Math.sin(angle)*radius,weight=teeBoxWeight(x,z);
      assert.ok(weight<=previous+1e-12&&previous-weight<.025);
      const weights=grassSurfaceWeights(x,z,holes);
      assert.ok(Math.abs(weights.rough+weights.fairway+weights.green-1)<1e-12);
      previous=weight;
    }
  }
  assert.ok(teeBoxWeight(4.35,-1.25)>.49&&teeBoxWeight(4.35,-1.25)<.51);
});
