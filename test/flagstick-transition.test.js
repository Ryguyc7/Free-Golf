import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlagstickTransition, createFlagstickFade } from '../src/flagstick-transition.js';

test('flag removal and replacement coordinate a fade and vertical travel, with no pop',()=>{
  const animation=new FlagstickTransition();
  const hiding=animation.step(true,.12);
  assert.ok(hiding.visible&&hiding.opacity>0&&hiding.opacity<1);
  assert.ok(hiding.lift>0&&hiding.lift<1);
  const hidden=animation.step(true,1);
  assert.equal(hidden.visible,false);assert.equal(hidden.opacity,0);
  const returning=animation.step(false,1/60);
  assert.ok(returning.visible&&returning.opacity>0&&returning.opacity<.1);
  assert.ok(returning.lift>.9);
  assert.deepEqual(animation.step(false,1),{opacity:1,lift:0,visible:true});
});

test('reversing a transition preserves its current pose and is independent of frame rate',()=>{
  const animation=new FlagstickTransition();animation.step(true,.15);
  const before=animation.amount;animation.step(false,0);assert.equal(animation.amount,before);
  animation.step(false,1/120);assert.ok(Math.abs(animation.amount-before)<.05);
  assert.equal(animation.step(false,1).opacity,1);
  const at=rate=>{const state=new FlagstickTransition();for(let i=0;i<rate/4;i++)state.step(true,1/rate);return state.amount;};
  assert.ok(Math.abs(at(40)-at(120))<1e-9);
});

test('fading isolates shared materials, preserves the fixed cup and restores original opacity and shadows',()=>{
  const material=new THREE.MeshStandardMaterial({opacity:.8});
  const fixed=new THREE.Mesh(new THREE.BoxGeometry(),material),pole=new THREE.Mesh(new THREE.BoxGeometry(),material);
  pole.castShadow=true;
  const moving=new THREE.Group();moving.add(pole);const fade=createFlagstickFade();fade.track(moving);
  assert.notEqual(pole.material,fixed.material);
  fade.apply(.4);assert.ok(Math.abs(pole.material.opacity-.32)<1e-10);
  assert.equal(pole.material.transparent,true);assert.equal(pole.material.depthWrite,false);assert.equal(pole.castShadow,false);
  assert.equal(fixed.material.opacity,.8);assert.equal(fixed.material.transparent,false);
  const incoming=new THREE.Mesh(new THREE.BoxGeometry(),material);fade.track(incoming);fade.apply(.4);
  assert.equal(incoming.material,pole.material);
  fade.apply(1);assert.equal(pole.material.opacity,.8);assert.equal(pole.material.transparent,false);
  assert.equal(pole.material.depthWrite,true);assert.equal(pole.castShadow,true);
});
