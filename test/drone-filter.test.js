import test from 'node:test';
import assert from 'node:assert/strict';
import { createDroneFilter } from '../src/drone-filter.js';

test('the CCTV pass is off for ordinary play and stops animating when the drone closes',()=>{
  const filter=createDroneFilter();
  assert.equal(filter.pass.enabled,false);filter.update(.05);assert.equal(filter.pass.uniforms.time.value,0);
  filter.setActive(true);filter.update(.05);assert.equal(filter.pass.enabled,true);assert.equal(filter.pass.uniforms.time.value,.05);
  filter.setActive(false);filter.update(.05);assert.equal(filter.pass.enabled,false);assert.equal(filter.pass.uniforms.time.value,.05);
});

test('the filter follows viewport resizing and reduced motion keeps signal noise still',()=>{
  const filter=createDroneFilter({width:1920,height:1080,reducedMotion:true});
  assert.deepEqual(filter.pass.uniforms.resolution.value.toArray(),[1920,1080]);
  filter.resize(900,720);assert.deepEqual(filter.pass.uniforms.resolution.value.toArray(),[900,720]);
  filter.resize(0,0);assert.deepEqual(filter.pass.uniforms.resolution.value.toArray(),[1,1]);
  filter.setActive(true);filter.update(.05);assert.equal(filter.pass.uniforms.time.value,0);
});
