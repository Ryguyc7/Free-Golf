import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGolfCartHeadlights} from '../src/golf-cart-headlights.js';
import {DayNightCycle} from '../src/day-night-cycle.js';

test('the world cycle switches real headlights on at night and off in daylight',()=>{
  const chassis=new THREE.Group(),headlights=createGolfCartHeadlights(chassis),cycle=new DayNightCycle();
  headlights.setNightAmount(cycle.setTime(12).nightAmount);
  assert.ok(headlights.lights.every(light=>light.intensity===0));assert.equal(headlights.amount,0);
  headlights.setNightAmount(cycle.setTime(23).nightAmount);
  assert.ok(headlights.lights.every(light=>light.isSpotLight&&light.intensity>200&&light.distance===18));
  const bulb=headlights.root.getObjectByName('Warm projector');assert.ok(bulb.material.emissiveIntensity>4);
  headlights.setNightAmount(.5);assert.ok(headlights.lights.every(light=>light.intensity>0&&light.intensity<210));
  headlights.setNightAmount(cycle.setTime(12).nightAmount);
  assert.ok(headlights.lights.every(light=>light.intensity===0));assert.equal(bulb.material.emissiveIntensity,0);
});

test('both beams follow the sprung body and cast short-range, softly filtered shadows',()=>{
  const cart=new THREE.Group(),chassis=new THREE.Group();chassis.position.y=.55;cart.add(chassis);
  const headlights=createGolfCartHeadlights(chassis);
  cart.position.set(4,2,-7);cart.rotation.y=1.1;chassis.rotation.set(-.08,0,.14);cart.updateMatrixWorld(true);
  assert.equal(headlights.lenses.length,2);
  for(const light of headlights.lights){
    const direction=light.target.getWorldPosition(new THREE.Vector3()).sub(light.getWorldPosition(new THREE.Vector3())).normalize();
    const forward=new THREE.Vector3(0,0,1).transformDirection(chassis.matrixWorld);
    assert.ok(direction.dot(forward)>.98);assert.ok(light.target.position.y<light.position.y);
    assert.equal(light.castShadow,true);assert.ok(light.penumbra>.5);
    assert.equal(light.shadow.mapSize.x,512);assert.equal(light.shadow.mapSize.y,512);
    assert.ok(light.shadow.camera.near<=.1);assert.equal(light.shadow.camera.far,18);
    assert.ok(light.shadow.normalBias<.015&&light.shadow.radius>1);
  }
  assert.ok(headlights.root.getObjectByName('Curved glass lens').material.transparent);
});

test('headlight shadows refresh near the viewer at night and stop extra passes in daylight or far away',()=>{
  const chassis=new THREE.Group(),headlights=createGolfCartHeadlights(chassis),camera=new THREE.PerspectiveCamera();
  camera.position.set(0,1.3,4);
  headlights.setNightAmount(1);headlights.updateShadows(camera);
  assert.ok(headlights.lights.every(light=>light.shadow.autoUpdate));
  camera.position.z=40;headlights.updateShadows(camera);
  assert.ok(headlights.lights.every(light=>!light.shadow.autoUpdate));
  camera.position.z=31;headlights.updateShadows(camera);
  assert.ok(headlights.lights.every(light=>!light.shadow.autoUpdate),'hysteresis prevents boundary flicker');
  camera.position.z=20;headlights.updateShadows(camera);
  assert.ok(headlights.lights.every(light=>light.shadow.autoUpdate&&light.shadow.needsUpdate));
  headlights.setNightAmount(0);
  assert.ok(headlights.lights.every(light=>!light.shadow.autoUpdate&&light.intensity===0));
});
