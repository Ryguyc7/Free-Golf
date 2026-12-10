import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGolferPortraitLighting } from '../src/golfer-portrait-lighting.js';
import { createCourseShadows } from '../src/course-shadows.js';
import { createStickFace } from '../src/characters/stick-face.js';

test('portrait lighting preserves golfer shader patches and course shadows without changing world materials',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(72,1,.025,950);
  const shadows=createCourseShadows(scene,camera),golfer=new THREE.Group();scene.add(golfer);
  const material=new THREE.MeshStandardMaterial(),worldMaterial=new THREE.MeshStandardMaterial();
  material.customProgramCacheKey=()=> 'test-clothes';
  material.onBeforeCompile=shader=>{shader.uniforms.clothingColor={value:7};};
  golfer.add(new THREE.Mesh(new THREE.SphereGeometry(),material));
  // Shared clothes are patched once; flat face decals keep their own shader.
  golfer.add(new THREE.Mesh(new THREE.BoxGeometry(),material));
  const faceMaterial=new THREE.MeshBasicMaterial();golfer.add(new THREE.Mesh(new THREE.PlaneGeometry(),faceMaterial));
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(),worldMaterial));
  const worldCompile=worldMaterial.onBeforeCompile,faceCompile=faceMaterial.onBeforeCompile;
  const originalCompile=material.onBeforeCompile,originalKey=material.customProgramCacheKey;
  const portrait=createGolferPortraitLighting([golfer]);
  const shader={uniforms:{},fragmentShader:'#include <lights_fragment_end>'};material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.clothingColor.value,7);assert.equal(shader.uniforms.shadowFar.value,300);
  assert.equal(shader.uniforms.golferPortraitAmount,portrait.uniforms.golferPortraitAmount);
  assert.ok(shader.fragmentShader.includes('reflectedLight.directDiffuse+=golferPortraitAmount'));
  assert.equal(material.customProgramCacheKey(),'test-clothes|golfer-portrait-v1');
  assert.equal(worldMaterial.onBeforeCompile,worldCompile);assert.equal(faceMaterial.onBeforeCompile,faceCompile);
  const versions=[material.version,worldMaterial.version],key=material.customProgramCacheKey();
  const lights=[];scene.traverse(node=>{if(node.isLight)lights.push(node);});
  for(let frame=0;frame<120;frame++){
    portrait.setAmount(Math.sin(frame*.1)*.5+.5);camera.rotation.y=frame*.01;camera.updateMatrixWorld(true);
    portrait.setCamera(camera,new THREE.Quaternion());shadows.update();
    assert.deepEqual([material.version,worldMaterial.version],versions);
    assert.equal(material.customProgramCacheKey(),key);
    assert.ok(Math.abs(portrait.uniforms.golferPortraitKey.value.length()-1)<1e-7);
  }
  const after=[];scene.traverse(node=>{if(node.isLight)after.push(node);});assert.deepEqual(after,lights);
  portrait.destroy();assert.equal(material.onBeforeCompile,originalCompile);assert.equal(material.customProgramCacheKey,originalKey);
  assert.equal(portrait.amount,0);
});

test('newly selected painted features share portrait lighting without losing blink animation',()=>{
  const head=new THREE.Mesh(new THREE.SphereGeometry(.28),new THREE.MeshStandardMaterial());
  const face=createStickFace(head);face.apply({eyes:'round',mouth:'tiny',skin:'tan'});
  const portrait=createGolferPortraitLighting([head]);
  face.apply({eyes:'glasses',mouth:'grin',brows:'soft',nose:'button',detail:'freckles',skin:'tan'});
  for(const material of Object.values(face.materials)){
    const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>',fragmentShader:'#include <lights_fragment_end>'};
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.golferPortraitAmount,portrait.uniforms.golferPortraitAmount);
    assert.equal(shader.uniforms.faceBlink,face.uniforms.faceBlink);
    assert.ok(shader.vertexShader.includes('objectNormal=normalize'));
    assert.ok(shader.fragmentShader.includes('portraitLight'));
  }
  portrait.destroy();
});
