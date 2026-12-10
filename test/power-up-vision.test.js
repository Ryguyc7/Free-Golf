import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {createPowerUpFilter,withPowerUpFov} from '../src/power-up-filter.js';

test('weed smoothly widens the rendered view without changing the underlying camera',()=>{
  const camera=new PerspectiveCamera(72,16/9,.025,750),original=camera.projectionMatrix.clone();
  const filter=createPowerUpFilter();
  filter.setActive('weed');filter.update(1/60);
  filter.render(camera,()=>assert.ok(camera.fov>72&&camera.fov<73));
  filter.update(3);
  for(let i=0;i<100;i++){
    filter.render(camera,()=>{assert.equal(camera.fov,78);assert.ok(camera.projectionMatrix.elements[5]<original.elements[5]);});
    assert.equal(camera.fov,72);assert.deepEqual(camera.projectionMatrix,original);
  }
  filter.setActive(null);filter.update(1/60);
  filter.render(camera,()=>assert.ok(camera.fov>77&&camera.fov<78));
  filter.update(3);filter.render(camera,()=>assert.equal(camera.fov,72));
  filter.pass.dispose();
});

test('other power-ups preserve camera FOV, including drone zoom values',()=>{
  const camera=new PerspectiveCamera(35),filter=createPowerUpFilter();
  for(const id of ['beer','cigar','cigarette','mushroom','coffee']){
    filter.setActive(id);filter.update(3);
    filter.render(camera,()=>assert.equal(camera.fov,35));assert.equal(camera.fov,35);
  }
  filter.pass.dispose();
});

test('a failed render restores the original camera projection',()=>{
  const camera=new PerspectiveCamera(60),original=camera.projectionMatrix.clone();
  assert.throws(()=>withPowerUpFov(camera,1,()=>{throw new Error('Interrupted');}),/Interrupted/);
  assert.equal(camera.fov,60);assert.deepEqual(camera.projectionMatrix,original);
});
