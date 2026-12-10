import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cleanStickStyle, readStickStyle, saveStickStyle } from '../src/characters/stick-style.js';
import { DEFAULT_FACE_ADJUSTMENTS, cleanFaceAdjustments } from '../src/characters/face-adjustments.js';
import { createStickFace } from '../src/characters/stick-face.js';

test('feature positions and sizes survive saving while older saves keep the original proportions',()=>{
  let saved;const storage={setItem:(_,value)=>saved=value,getItem:()=>saved};
  const style=cleanStickStyle({eyes:'wide',nose:'button',mouth:'smile',eyesSize:1.3,eyesX:.02,eyesY:-.016,noseSize:.8,noseX:-.01,noseY:.024,mouthSize:1.15,mouthX:.012,mouthY:-.02});
  saveStickStyle(storage,style);assert.deepEqual(readStickStyle(storage),style);
  const old=cleanStickStyle({eyes:'happy',skin:'brown'});
  for(const [key,value] of Object.entries(DEFAULT_FACE_ADJUSTMENTS))assert.equal(old[key],value);
  assert.equal(old.eyes,'happy');assert.equal(old.skin,'brown');
  const invalid=cleanFaceAdjustments({eyesSize:Infinity,noseX:'wrong',mouthY:NaN,noseSize:99,eyesX:-99,mouthY:99});
  assert.equal(invalid.eyesSize,1);assert.equal(invalid.noseX,0);assert.equal(invalid.noseSize,1.45);assert.equal(invalid.eyesX,-.04);assert.equal(invalid.mouthY,.04);
});

test('adjusting one feature updates its projected surface uniforms without rebuilding artwork or moving other features',()=>{
  const head=new THREE.Mesh(new THREE.SphereGeometry(.28),new THREE.MeshStandardMaterial()),face=createStickFace(head);
  face.apply({eyes:'round',nose:'button',mouth:'smile'});
  const original=face.groups.eyes.round.children[0].geometry;
  face.apply({eyes:'round',nose:'button',mouth:'smile',eyesSize:1.4,eyesX:.03,eyesY:-.02});
  assert.equal(face.groups.eyes.round.children[0].geometry,original);
  const eyes=face.materials.eyes.userData.faceAdjustment.uniforms;
  assert.equal(eyes.faceFeatureSize.value,1.4);assert.deepEqual(eyes.faceFeatureOffset.value.toArray(),[.03,-.02]);
  for(const kind of ['nose','mouth','brows','detail']){
    const uniforms=face.materials[kind].userData.faceAdjustment.uniforms;
    assert.equal(uniforms.faceFeatureSize.value,1);assert.equal(uniforms.faceFeatureOffset.value.length(),0);
  }
  const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>',fragmentShader:''};face.materials.eyes.onBeforeCompile(shader);
  assert.equal(shader.uniforms.faceFeatureSize,eyes.faceFeatureSize);
  assert.equal(shader.vertexShader.match(/faceDistance=length\(facePoint\)/g).length,2,'surface positions and lighting normals use the same fitted coordinates');
  assert.ok(shader.vertexShader.includes('facePoint*=0.2604/faceDistance'),'extreme adjustments stay on the front of the head');
  face.apply({eyes:'round',nose:'button',mouth:'smile'});assert.equal(eyes.faceFeatureSize.value,1);assert.equal(eyes.faceFeatureOffset.value.length(),0);
});
