import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWaterSplash,SPLASH_DURATION} from '../src/water-splash.js';

test('impact has a rising crown, ballistic droplets and surface-ripple animation data',()=>{
  let wave=0;const surface=(x,z)=>-6+x*.04+z*.02+wave,splash=createWaterSplash(surface);
  splash.userData.launch(12,4,{vx:20,vy:-14,vz:2});
  assert.equal(splash.visible,true);
  const crown=splash.getObjectByName('Splash crown'),drops=splash.getObjectByName('Splash droplets'),matrix=new THREE.Matrix4();
  assert.ok(drops.isInstancedMesh&&drops.count===28);
  assert.ok(crown.geometry.attributes.position.count<150);
  splash.userData.update(.12);
  assert.ok(crown.geometry.attributes.position.array.every(Number.isFinite));
  let crest=0;
  const p=crown.geometry.attributes.position;
  for(let i=0;i<p.count;i++)crest=Math.max(crest,p.getY(i)-surface(12+p.getX(i),4+p.getZ(i)));
  assert.ok(crest>.25&&crest<.7);
  drops.getMatrixAt(5,matrix);const first=matrix.elements[13];
  splash.userData.update(.08);drops.getMatrixAt(5,matrix);assert.ok(matrix.elements[13]>first,'the droplets initially rise');
  wave=.15;splash.userData.update(.30);
  const uniforms=splash.userData.rippleUniforms;
  assert.deepEqual(uniforms.waterSplashOrigin.value.toArray(),[12,4]);
  assert.equal(uniforms.waterSplashAge.value,.5);assert.ok(uniforms.waterSplashPower.value>1);
  assert.equal(splash.children.length,2,'only the crown and droplets need separate geometry; rings cannot intersect the water');
  splash.userData.update(SPLASH_DURATION);assert.equal(splash.visible,false);
  assert.equal(uniforms.waterSplashAge.value,SPLASH_DURATION,'the water pass disables expired rings');
  splash.userData.launch(-4,6);assert.equal(splash.visible,true);assert.equal(splash.position.x,-4);
  assert.deepEqual(uniforms.waterSplashOrigin.value.toArray(),[-4,6]);assert.equal(uniforms.waterSplashAge.value,0);
  splash.userData.dispose();
});

test('splash size responds to impact speed and its animation is independent of frame rate',()=>{
  const run=(fps,speed)=>{
    const splash=createWaterSplash(()=>0);splash.userData.launch(0,0,{vy:-speed});
    for(let i=0;i<fps*.2;i++)splash.userData.update(1/fps);
    return splash;
  };
  const slow=run(30,3),strong=run(30,45),fast=run(120,45);
  const height=s=>Math.max(...s.getObjectByName('Splash crown').geometry.attributes.position.array.filter((_,i)=>i%3===1));
  assert.ok(height(strong)>height(slow)*1.2);
  const a=strong.getObjectByName('Splash droplets').instanceMatrix.array,b=fast.getObjectByName('Splash droplets').instanceMatrix.array;
  assert.ok(a.every((value,i)=>Math.abs(value-b[i])<1e-6));
  assert.ok(strong.userData.rippleUniforms.waterSplashPower.value>slow.userData.rippleUniforms.waterSplashPower.value);
  assert.ok(Math.abs(strong.userData.rippleUniforms.waterSplashAge.value-fast.userData.rippleUniforms.waterSplashAge.value)<1e-9);
  for(const splash of [slow,strong,fast])splash.userData.dispose();
});
