import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DayNightCycle, DAY_NIGHT_SECONDS, START_TIME_HOURS, sampleDayNight, formatWorldTime, CELESTIAL_POLE } from '../src/day-night-cycle.js';
import { createNightStars, NIGHT_STAR_COUNT } from '../src/night-stars.js';
import { createSky } from '../src/sky.js';
import { createCourseShadows } from '../src/course-shadows.js';

test('the ten-minute cycle begins in late afternoon, wraps smoothly, pauses and supports manual time changes',()=>{
  const cycle=new DayNightCycle(),initial=cycle.phase;
  assert.ok(Math.abs(cycle.state.hours-START_TIME_HOURS)<1e-10);
  cycle.step(DAY_NIGHT_SECONDS);assert.ok(Math.abs(cycle.phase-initial)<1e-10);
  cycle.automatic=false;cycle.step(80);assert.ok(Math.abs(cycle.phase-initial)<1e-10);
  cycle.setTime(24);assert.equal(formatWorldTime(cycle.state.hours),'00:00');
  cycle.setTime(12);assert.equal(formatWorldTime(cycle.state.hours),'12:00');
  cycle.setTime(-1);assert.equal(formatWorldTime(cycle.state.hours),'23:00');
});

test('sunlight gives way to moonlight and stars only become visible as the sky darkens',()=>{
  const noon=sampleDayNight(.25),midnight=sampleDayNight(.75);
  assert.ok(noon.sunDirection.y>.9&&midnight.sunDirection.y<-.9);
  assert.equal(noon.starOpacity,0);assert.equal(midnight.starOpacity,1);
  assert.equal(noon.sunOpacity,1);assert.equal(midnight.sunOpacity,0);
  assert.equal(noon.moonOpacity,0);assert.equal(midnight.moonOpacity,1);
  assert.ok(noon.lightIntensity>2&&midnight.lightIntensity>.25&&midnight.lightIntensity<.5);
  assert.ok(noon.ambientIntensity>midnight.ambientIntensity);
  assert.equal(noon.nightAmount,0);assert.equal(midnight.nightAmount,1);
  assert.ok(midnight.shadowIntensity<.5);
  assert.ok(midnight.ambientIntensity>=.5);
  assert.ok(midnight.zenith.r+midnight.zenith.g+midnight.zenith.b<.02);
  for(let i=0;i<=240;i++){
    const state=sampleDayNight(i/240);
    assert.ok(Math.abs(state.sunDirection.length()-1)<1e-10);
    assert.ok(state.sunDirection.dot(state.moonDirection)<-.99999);
    assert.ok(state.lightDirection.y<=1e-8);
    assert.ok(state.starOpacity>=0&&state.starOpacity<=1);
  }
  // Switching shadow direction at the horizon happens only with zero direct
  // light; the visible illumination and sky remain continuous.
  for(const phase of [0,.5,1]){
    const before=sampleDayNight(phase-.00001),after=sampleDayNight(phase+.00001);
    assert.ok(Math.hypot(before.horizon.r-after.horizon.r,before.horizon.g-after.horizon.g,before.horizon.b-after.horizon.b)<.001);
    assert.ok(before.lightIntensity+after.lightIntensity<.001);
    assert.ok(Math.abs(before.starOpacity-after.starOpacity)<.001);
  }
});

test('the star field uses one stable seeded point draw and fades without rebuilding geometry',()=>{
  const stars=createNightStars(),geometry=stars.geometry,positions=geometry.attributes.position;
  assert.equal(positions.count,NIGHT_STAR_COUNT);assert.equal(stars.visible,false);
  let above=0,below=0;
  for(let i=0;i<positions.count;i++){
    const point=new THREE.Vector3().fromBufferAttribute(positions,i);
    assert.ok(Math.abs(point.length()-465)<.0001);if(point.y>0)above++;else below++;
  }
  assert.ok(above>1600&&below>1600,'both hemispheres remain populated as the sky rotates');
  stars.userData.update(1,1);assert.equal(stars.visible,true);assert.equal(stars.material.uniforms.night.value,1);
  stars.userData.update(1,0);assert.equal(stars.visible,false);assert.equal(stars.geometry,geometry);
  assert.equal(stars.material.depthWrite,false);
});

test('stars rotate smoothly with world time around the sun orbit pole, preserving constellations and pause behavior',()=>{
  const cycle=new DayNightCycle({hours:22}),sky=createSky(),stars=sky.getObjectByName('Night sky stars');
  const geometry=stars.geometry,positions=geometry.attributes.position;
  sky.userData.setEnvironment(cycle.state);sky.userData.update(0);
  const before=stars.quaternion.clone(),a=new THREE.Vector3().fromBufferAttribute(positions,0),b=new THREE.Vector3().fromBufferAttribute(positions,1),separation=a.distanceTo(b);
  cycle.step(20);sky.userData.setEnvironment(cycle.state);sky.userData.update(20);
  assert.ok(Math.abs(before.angleTo(stars.quaternion)-20/DAY_NIGHT_SECONDS*Math.PI*2)<1e-7);
  assert.ok(a.clone().applyQuaternion(before).distanceTo(a.clone().applyQuaternion(stars.quaternion))>1);
  assert.ok(Math.abs(a.clone().applyQuaternion(stars.quaternion).distanceTo(b.clone().applyQuaternion(stars.quaternion))-separation)<1e-8);
  assert.ok(CELESTIAL_POLE.clone().applyQuaternion(stars.quaternion).distanceTo(CELESTIAL_POLE)<1e-10);
  const held=stars.quaternion.clone();cycle.automatic=false;cycle.step(30);sky.userData.setEnvironment(cycle.state);sky.userData.update(30);
  assert.ok(stars.quaternion.angleTo(held)<1e-7);assert.equal(stars.geometry,geometry);assert.equal(stars.geometry.attributes.position,positions);
  sky.userData.setEnvironment(sampleDayNight(1-.00001));const end=stars.quaternion.clone();
  sky.userData.setEnvironment(sampleDayNight(.00001));assert.ok(end.angleTo(stars.quaternion)<.001,'midnight/day boundary never jumps');
});

test('the sky, clouds and shadow lights use the same changing environment',()=>{
  const sky=createSky(),night=sampleDayNight(.75),day=sampleDayNight(.25);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),shadows=createCourseShadows(scene,camera);
  sky.userData.setEnvironment(night);sky.userData.update(1);shadows.setLighting(night);shadows.update();
  assert.equal(sky.getObjectByName('Night sky stars').visible,true);
  assert.equal(sky.getObjectByName('Warm low sun').visible,false);
  assert.equal(sky.getObjectByName('Night moon').visible,true);
  assert.ok(sky.getObjectByName('Night moon').position.y>300);
  for(const light of shadows.csm.lights){assert.equal(light.intensity,night.lightIntensity);assert.ok(light.color.equals(night.lightColor));}
  assert.ok(shadows.csm.lightDirection.equals(night.lightDirection));
  sky.userData.setEnvironment(day);sky.userData.update(1);shadows.setLighting(day);
  assert.equal(sky.getObjectByName('Night sky stars').visible,false);
  assert.equal(sky.getObjectByName('Night moon').visible,false);
  assert.equal(sky.getObjectByName('Warm low sun').visible,true);
  const cloudMaterial=sky.children.find(node=>node.material?.uniforms?.topColor)?.material;
  assert.ok(cloudMaterial.uniforms.topColor.value.equals(day.cloudTop));
  shadows.csm.dispose();
});
