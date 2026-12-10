import test from 'node:test';
import assert from 'node:assert/strict';
import {BallTrail} from '../src/ball-trail.js';

function trail(){
  const trace=new BallTrail();trace.reset({x:0,y:1,z:0});trace.sample({x:1,y:1,z:0});trace.update();return trace;
}

test('a captured ball fades the existing path smoothly and clears it after one second',()=>{
  const trace=trail();assert.equal(trace.geometry.instanceCount,1);
  trace.update(0,{inCup:true});assert.equal(trace.trailMaterial.opacity,1);
  let previous=1;
  for(let i=0;i<120;i++){
    trace.update(1/120,{inCup:true});assert.ok(trace.trailMaterial.opacity<=previous);
    previous=trace.trailMaterial.opacity;
    if(i===59)assert.ok(Math.abs(previous-.5)<1e-8);
  }
  trace.update(.001,{inCup:true});
  assert.equal(trace.trailMaterial.opacity,0);assert.equal(trace.geometry.instanceCount,0);assert.equal(trace.points.length,0);
  trace.update(1,{inCup:true});assert.equal(trace.geometry.instanceCount,0,'remaining in the cup does not restart the trail');
});

test('ordinary shots keep their trail and a new shot resets an interrupted fade',()=>{
  const trace=trail();trace.update(10);assert.equal(trace.trailMaterial.opacity,1);assert.equal(trace.geometry.instanceCount,1);
  trace.visible=false;trace.update(.4,{inCup:true});assert.ok(trace.trailMaterial.opacity<1,'a hidden trace still fades');
  trace.reset({x:4,y:1,z:0});trace.sample({x:5,y:1,z:0});trace.update(.1);
  assert.equal(trace.trailMaterial.opacity,1);assert.equal(trace.trailMaterial.transparent,false);assert.equal(trace.geometry.instanceCount,1);
  assert.equal(trace.points[0].x,4,'only the new shot is retained');
});

test('the trail fade has the same timing at different rendering rates',()=>{
  const opacity=rate=>{const trace=trail();for(let i=0;i<rate/2;i++)trace.update(1/rate,{inCup:true});return trace.trailMaterial.opacity;};
  assert.ok(Math.abs(opacity(30)-opacity(144))<1e-8);
});
