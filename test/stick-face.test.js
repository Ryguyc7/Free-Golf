import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStickFace } from '../src/characters/stick-face.js';
import { FACE_CATALOGS, FACE_PRESETS, shuffledFaceStyle, expressionSvg } from '../src/characters/face-expressions.js';
import { cleanStickStyle, readStickStyle, saveStickStyle, STICK_STYLE_OPTIONS } from '../src/characters/stick-style.js';

function setup(){const head=new THREE.Mesh(new THREE.SphereGeometry(.28,16,12),new THREE.MeshStandardMaterial());return {head,face:createStickFace(head,{blinkInterval:1})};}

test('every eye, mouth, brow, nose and detail produces finite flat decals and preserves saved selections',()=>{
  const {head,face}=setup();assert.ok(STICK_STYLE_OPTIONS.eyes.length>30);assert.ok(STICK_STYLE_OPTIONS.mouth.length>30);
  let saved;const storage={setItem:(key,value)=>saved=value,getItem:()=>saved};
  for(const [kind,catalog] of Object.entries(FACE_CATALOGS))for(const id of Object.keys(catalog)){
    const style=cleanStickStyle({eyes:'round',mouth:'smile',[kind]:id,skin:'tan'});face.apply(style);saveStickStyle(storage,style);
    assert.equal(readStickStyle(storage)[kind],id);assert.ok(expressionSvg(kind,id).startsWith('<svg'));
    const group=face.groups[kind][id];assert.equal(group.visible,true);
    const visible=Object.values(face.groups[kind]).filter(group=>group.visible);assert.equal(visible.length,1);
    for(const mesh of group.children){
      assert.equal(mesh.material.isMeshStandardMaterial,true);assert.equal(mesh.castShadow,false);assert.equal(mesh.receiveShadow,true);assert.equal(mesh.material.vertexColors,true);
      assert.equal(mesh.material.depthWrite,false,'flat ink layers render in drawing order without z fighting');
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const point=new THREE.Vector3().fromBufferAttribute(p,i);assert.ok(point.toArray().every(Number.isFinite));
        assert.ok(point.length()>.28&&point.length()<.283,'ink hugs the head without protruding eyeballs or tubes');
        const normal=new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,i);
        assert.ok(normal.dot(point.clone().normalize())>.999,'paint follows the rounded head lighting');
      }
    }
  }
  const drawingCount=Object.values(FACE_CATALOGS).reduce((sum,catalog)=>sum+Object.values(catalog).filter(item=>item.art.length).length,0);
  assert.equal(face.root.parent,head);assert.equal(face.meshes.length,drawingCount);
  face.apply({eyes:'none',mouth:'none',skin:'tan'});assert.equal(face.root.children.filter(group=>group.visible&&group.children.length).length,0);
});

test('natural blinks ease closed and reopen, with gentle pupil and mouth animation',()=>{
  const {face}=setup();face.apply({eyes:'round',mouth:'laugh',skin:'tan'});
  const eyes=face.groups.eyes.round.children[0],geometry=eyes.geometry,vertices=geometry.attributes.position.array.slice();
  let minimum=1,maximum=0,mouthMin=Infinity,mouthMax=-Infinity;
  for(let i=0;i<180;i++){
    face.update(1/60,{z:-2});minimum=Math.min(minimum,face.uniforms.faceBlink.value);maximum=Math.max(maximum,face.uniforms.faceBlink.value);
    mouthMin=Math.min(mouthMin,face.uniforms.faceMouth.value);mouthMax=Math.max(mouthMax,face.uniforms.faceMouth.value);
  }
  assert.ok(face.blinkCount>=2);assert.ok(minimum<.1&&maximum===1);assert.ok(mouthMax-mouthMin>.1);
  assert.ok(face.uniforms.faceGaze.value.length()>0);assert.equal(eyes.geometry,geometry);assert.deepEqual(geometry.attributes.position.array,vertices,'animation changes GPU uniforms rather than rebuilding artwork');
  const gaze=face.uniforms.faceGaze.value.clone(),blink=face.uniforms.faceBlink.value;face.update(0);assert.ok(face.uniforms.faceGaze.value.equals(gaze));assert.equal(face.uniforms.faceBlink.value,blink);
});

test('face categories share their animation uniforms and retain a single ink material per feature',()=>{
  const {face}=setup();face.apply({eyes:'glasses',mouth:'grin',skin:'tan'});
  for(const material of Object.values(face.materials)){
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:''};material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.faceBlink,face.uniforms.faceBlink);assert.equal(shader.uniforms.faceGaze,face.uniforms.faceGaze);
    assert.ok(shader.vertexShader.includes('sqrt'));
  }
  const first=face.groups.eyes.glasses.children[0],before=first.geometry.attributes.color.array.slice();
  face.apply({eyes:'glasses',mouth:'grin',skin:'darkBrown'});assert.ok(first.geometry.attributes.color.array.some((value,index)=>value!==before[index]),'frames change for contrast on dark skin');
  face.apply({eyes:'hearts',mouth:'tongue',skin:'peach'});assert.equal(face.groups.eyes.hearts.children[0].material,first.material);
  assert.deepEqual(Object.keys(face.materials),Object.keys(FACE_CATALOGS));
});

test('independent brows, nose and cheek details stay still when the eyes blink or mouth moves',()=>{
  const {face}=setup();face.apply({eyes:'buttons',mouth:'littleFang',brows:'oneUp',nose:'button',detail:'freckles',skin:'tan'});
  for(const kind of ['brows','nose','detail']){
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:''};face.materials[kind].onBeforeCompile(shader);
    assert.ok(!shader.vertexShader.includes('facePoint.y=.042'));
    assert.ok(!shader.vertexShader.includes('facePoint.y=-.09'));
    assert.equal(Object.values(face.groups[kind]).filter(group=>group.visible).length,1);
  }
});

test('face shuffle mixes compatible features while preserving skin, clothes and hat, and old saves keep optional features off',()=>{
  const original=cleanStickStyle({skin:'brown',shirt:'red',pants:'cream',hat:'cap'});
  for(let i=0;i<FACE_PRESETS.length;i++){
    const next=shuffledFaceStyle(original,()=>i/FACE_PRESETS.length+.001);
    for(const [kind,catalog] of Object.entries(FACE_CATALOGS))assert.ok(catalog[next[kind]],`${kind} selection exists`);
    for(const key of ['skin','shirt','pants','hat','outfit'])assert.equal(next[key],original[key]);
    assert.deepEqual(cleanStickStyle(next),next);
  }
  const saved=readStickStyle({getItem:()=>JSON.stringify({eyes:'happy',mouth:'smile',skin:'tan'})});
  assert.equal(saved.eyes,'happy');assert.equal(saved.mouth,'smile');
  for(const key of ['brows','nose','detail'])assert.equal(saved[key],'none');
});

test('toothy and open mouths retain dark cavities on every natural skin tone',()=>{
  const {face}=setup();
  for(const skin of STICK_STYLE_OPTIONS.skin)for(const mouth of ['grin','crooked','littleFang','laugh']){
    face.apply({skin,eyes:'round',mouth});
    const colors=face.groups.mouth[mouth].children[0].geometry.attributes.color,used=new Set();
    for(let i=0;i<colors.count;i++)used.add(new THREE.Color().fromBufferAttribute(colors,i).getHexString());
    assert.ok(used.has('14202d'),'the open mouth stays dark rather than turning into a white patch');
    assert.ok(used.has('fff9ea'),'teeth stay warm white and distinct from the mouth');
  }
});
