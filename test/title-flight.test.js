import test from 'node:test';
import assert from 'node:assert/strict';
import {createTitleFlight,TITLE_FLIGHT_SECONDS,TITLE_HOLE} from '../src/title-flight.js';
import {titleCameraLayout} from '../src/title-layout.js';
import {createTitleTerrain,createTitleTreeLayout} from '../src/title-landscape.js';
import {grassSurfaceWeights} from '../src/grass-surface.js';

test('opening travels above the fairway from the cup to the complete sign framing',()=>{
  for(const [w,h] of [[1920,1080],[390,844],[844,390]]){
    const flight=createTitleFlight(w,h),terrain=createTitleTerrain();let previous=flight.sample(0);
    assert.ok(previous.position.distanceTo(previous.target)<8);
    assert.equal(previous.target.z,TITLE_HOLE.z);
    for(let seconds=.02;seconds<=TITLE_FLIGHT_SECONDS;seconds+=.02){
      const view=flight.sample(seconds);
      assert.ok(view.position.y>terrain.height(view.position.x,view.position.z)+1);
      assert.ok(view.position.distanceTo(previous.position)<.3,'no camera jumps');
      assert.ok(view.target.distanceTo(previous.target)<.3,'no abrupt look changes');
      assert.ok(view.position.z>view.target.z,'keep facing along the fairway');
      if(view.position.z<74)assert.ok(grassSurfaceWeights(view.position.x,view.position.z,[TITLE_HOLE],terrain.fairwayEnd).rough<.05);
      previous=view;
    }
    const end=flight.sample(TITLE_FLIGHT_SECONDS),layout=titleCameraLayout(w,h);
    for(const axis of ['x','y','z']){
      assert.ok(Math.abs(end.position[axis]-layout.position[axis])<1e-12);
      assert.ok(Math.abs(end.target[axis]-layout.target[axis])<1e-12);
    }
    assert.deepEqual(flight.sample(100),end,'hold the final view instead of looping');
  }
});

test('reduced motion shows the resting menu immediately',()=>{
  const flight=createTitleFlight(1920,1080,{reducedMotion:true});
  assert.equal(flight.sample(0).complete,true);assert.deepEqual(flight.sample(0),flight.sample(10));
});

test('trees frame the opening hole and keep the camera corridor clear',()=>{
  const trees=createTitleTreeLayout(createTitleTerrain());
  assert.ok(trees.filter(tree=>tree.z>30).length>60);
  assert.ok(trees.filter(tree=>tree.z>0).every(tree=>Math.abs(tree.x)>=13));
});
