import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCourseShadows, COURSE_SHADOW_DISTANCE } from '../src/course-shadows.js';

function view(){
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(72,16/9,.025,950);
  camera.position.set(0,60,10);camera.lookAt(0,0,-90);scene.add(camera);
  return {scene,camera,shadows:createCourseShadows(scene,camera)};
}

test('shadow quality changes map resolution and can stop all repeated shadow rendering without changing sunlight',()=>{
  const {shadows}=view();shadows.setQuality('low');
  assert.ok(shadows.csm.lights.every(light=>light.shadow.mapSize.x===512));
  shadows.setQuality('off');shadows.setLighting({lightDirection:new THREE.Vector3(0,-1,0),lightColor:new THREE.Color('#fff'),lightIntensity:2,shadowIntensity:.8});
  assert.ok(shadows.csm.lights.every(light=>light.intensity===2&&light.shadow.intensity===0&&light.shadow.autoUpdate===false));
  shadows.setQuality('medium');assert.ok(shadows.csm.lights.every(light=>light.shadow.mapSize.x===1024&&light.shadow.autoUpdate));
});

test('near and distant course shadow regions cover the ground during elevated ball follow',()=>{
  const {scene,camera,shadows}=view();shadows.update();scene.updateMatrixWorld(true);
  assert.equal(shadows.csm.maxFar,300);assert.equal(shadows.csm.fade,true);
  const frustums=shadows.csm.lights.map(light=>{
    light.shadow.updateMatrices(light);return light.shadow.getFrustum();
  });
  for(const point of [[0,0,-30],[25,0,-130],[-35,0,-245]]){
    assert.ok(frustums.some(frustum=>frustum.containsPoint(new THREE.Vector3(...point))),`visible ground ${point} gets a shadow map`);
  }
  assert.ok(shadows.csm.lights[0].shadow.camera.right<shadows.csm.lights[2].shadow.camera.right);
  camera.fov=76;camera.aspect=1.25;camera.updateProjectionMatrix();shadows.update();
  assert.equal(shadows.csm.mainFrustum.vertices.far[0].z,-COURSE_SHADOW_DISTANCE);
});

test('cascades preserve custom material shader patches and register late scene additions once',()=>{
  const {scene,shadows}=view(),material=new THREE.MeshStandardMaterial();let originalCalls=0;
  material.onBeforeCompile=shader=>{originalCalls++;shader.uniforms.customGrass={value:1};shader.fragmentShader+='\n// original grass patch';};
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(),material));shadows.setup();shadows.setup();
  const shader={uniforms:{},fragmentShader:''};material.onBeforeCompile(shader);
  assert.equal(originalCalls,1);assert.equal(shader.uniforms.customGrass.value,1);
  assert.equal(shader.uniforms.shadowFar.value,300);assert.equal(shader.uniforms.CSM_cascades.value.length,3);
  assert.ok(shader.fragmentShader.includes('original grass patch'));
  const flagMaterial=new THREE.MeshStandardMaterial();scene.add(new THREE.Mesh(new THREE.BoxGeometry(),flagMaterial));
  shadows.update();assert.equal(flagMaterial.defines.USE_CSM,1);
  const basic=new THREE.MeshBasicMaterial();scene.add(new THREE.Mesh(new THREE.BoxGeometry(),basic));
  shadows.setup();assert.equal(basic.defines?.USE_CSM,undefined);
});

test('steady shadow updates do not scan the scene and replacement materials keep their shader hooks',()=>{
  const {scene,camera,shadows}=view(),group=new THREE.Group();scene.add(group);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  let originalDraws=0;mesh.onBeforeRender=()=>{originalDraws++;};group.add(mesh);
  assert.equal(mesh.material.defines.USE_CSM,1,'nested additions register immediately');
  let traversals=0;const originalTraverse=scene.traverse;
  scene.traverse=function(...args){traversals++;return originalTraverse.apply(this,args);};
  for(let i=0;i<60;i++)shadows.update();
  assert.equal(traversals,0,'the large forest is not revisited every frame');
  const replacement=new THREE.MeshStandardMaterial();
  replacement.onBeforeCompile=shader=>{shader.uniforms.replacement={value:7};};
  mesh.material=replacement;
  mesh.onBeforeRender(null,scene,camera,mesh.geometry,mesh.material,null);
  assert.equal(originalDraws,1);assert.equal(replacement.defines.USE_CSM,1);
  const shader={uniforms:{},fragmentShader:''};replacement.onBeforeCompile(shader);
  assert.equal(shader.uniforms.replacement.value,7);assert.equal(shader.uniforms.shadowFar.value,300);
  group.remove(mesh);group.add(mesh);
  mesh.onBeforeRender(null,scene,camera,mesh.geometry,mesh.material,null);
  assert.equal(originalDraws,2,'reparenting does not wrap the draw hook twice');
});

test('spawn warmup prepares cascades for each temporary look camera and restores the player view',()=>{
  const {camera,shadows}=view(),temporary=camera.clone(false);
  temporary.position.set(10,2,-20);temporary.rotation.y=Math.PI;
  shadows.update(temporary);assert.equal(shadows.csm.camera,temporary);
  shadows.update();assert.equal(shadows.csm.camera,camera);
});
