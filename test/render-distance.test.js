import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRenderDistance, renderDistanceValue } from '../src/render-distance.js';

function view(storage){
  const scene=new THREE.Scene();scene.fog=new THREE.Fog('#e9b691',260,750);
  const camera=new THREE.PerspectiveCamera(72,16/9,.025,950),sky=new THREE.Group();
  return {scene,camera,sky,setting:createRenderDistance({scene,camera,sky,storage})};
}

test('render distance changes actual clipping and fog while retaining a visible sky',()=>{
  const {scene,camera,sky,setting}=view(),projection=camera.projectionMatrix.clone();
  assert.equal(setting.value,750);assert.equal(camera.far,750);
  setting.set(100);
  assert.equal(camera.far,100);assert.equal(scene.fog.far,100);
  assert.ok(Math.abs(scene.fog.near-100*260/750)<1e-9);
  assert.ok(480*sky.scale.x<camera.far&&sky.scale.x>0);
  assert.ok(!camera.projectionMatrix.equals(projection));
  setting.set(1500);assert.equal(camera.far,1500);assert.equal(sky.scale.x,1);
});

test('distance survives reload and stays selected when a visual preset changes',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const first=view(storage);first.setting.set(350);
  const next=view(storage);assert.equal(next.setting.value,350);
  next.scene.fog.near=210;next.scene.fog.far=650;next.scene.fog.color.set('#d5b8a1');
  next.setting.refreshFog();
  assert.equal(next.scene.fog.far,350);assert.equal(next.camera.far,350);
  assert.ok(Math.abs(next.scene.fog.near-350*210/650)<1e-9);
  assert.equal(next.scene.fog.color.getHexString(),'d5b8a1');
});

test('invalid saved values and unavailable storage cannot break the setting',()=>{
  for(const value of [null,undefined,'','nonsense',Infinity])assert.equal(renderDistanceValue(value),750);
  assert.equal(renderDistanceValue(20),100);assert.equal(renderDistanceValue(5000),1500);
  assert.equal(renderDistanceValue(524),500);assert.equal(renderDistanceValue(526),550);
  const {setting}=view({getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
  assert.equal(setting.value,750);assert.equal(setting.set(500),500);
});
