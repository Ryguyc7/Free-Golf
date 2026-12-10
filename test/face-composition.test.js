import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStickFace } from '../src/characters/stick-face.js';
import { FACE_CATALOGS } from '../src/characters/face-expressions.js';

const head=new THREE.Mesh(new THREE.SphereGeometry(.28),new THREE.MeshStandardMaterial());
const face=createStickFace(head);
function bounds(kind,withoutBrows=false){
  const mesh=face.groups[kind][face.style[kind]].children[0];
  if(!mesh)return null;
  const box=withoutBrows?mesh.geometry.userData.withoutBrows:mesh.geometry.boundingBox;
  const offset=face.materials[kind].userData.faceOffset.value;
  return {top:box.max.y+offset.y,bottom:box.min.y+offset.y};
}
function mouthEnvelope(){
  const box=face.groups.mouth[face.style.mouth].children[0].geometry.boundingBox,dy=face.materials.mouth.userData.faceOffset.value.y;
  return {top:-.09+(box.max.y+.09)*1.18+dy,bottom:-.09+(box.min.y+.09)*1.18+dy};
}

test('independent brows replace built-in brows and stay above every eye style',()=>{
  for(const eyes of Object.keys(FACE_CATALOGS.eyes))for(const brows of Object.keys(FACE_CATALOGS.brows)){
    face.apply({eyes,brows,skin:'tan'});
    assert.equal(face.uniforms.faceIndependentBrows.value,brows==='none'?0:1);
    if(eyes!=='none'&&brows!=='none')assert.ok(bounds('brows').bottom-bounds('eyes',true).top>=.014-1e-7,`${eyes} and ${brows} stay separated`);
  }
  face.apply({eyes:'worried',brows:'none',skin:'tan'});
  assert.ok(face.groups.eyes.worried.children[0].geometry.attributes.faceBrow.array.some(value=>value===1));
});

test('all noses and animated mouths leave room for each other with large eyes',()=>{
  for(const eyes of ['wide','wonky','glasses','daydream'])for(const nose of Object.keys(FACE_CATALOGS.nose))for(const mouth of Object.keys(FACE_CATALOGS.mouth)){
    face.apply({eyes,nose,mouth,skin:'tan'});
    if(nose!=='none')assert.ok(bounds('eyes').bottom-bounds('nose').top>=.010-1e-7);
    if(nose!=='none'&&mouth!=='none')assert.ok(bounds('nose').bottom-mouthEnvelope().top>=.014-1e-7,`${nose} and ${mouth} leave animation clearance`);
  }
});

test('facial hair and tears attach to the appropriate feature instead of crossing the mouth or eyes',()=>{
  for(const mouth of Object.keys(FACE_CATALOGS.mouth).filter(id=>id!=='none')){
    face.apply({eyes:'mellow',nose:'curl',mouth,detail:'stubble',skin:'tan'});
    assert.ok(mouthEnvelope().bottom-bounds('detail').top>=.008-1e-7,`${mouth} clears stubble`);
    face.apply({eyes:'mellow',nose:'curl',mouth,detail:'moustache',skin:'tan'});
    assert.ok(bounds('nose').bottom-bounds('detail').top>=.010-1e-7);
    assert.ok(bounds('detail').bottom-mouthEnvelope().top>=.008-1e-7,`${mouth} clears moustache`);
  }
  for(const eyes of Object.keys(FACE_CATALOGS.eyes).filter(id=>id!=='none')){
    face.apply({eyes,detail:'tear',skin:'tan'});
    assert.ok(bounds('eyes').bottom-bounds('detail').top>=.006-1e-7);
  }
});

test('pupil clipping, eye patches and brow overrides survive material compilation and selection changes',()=>{
  face.apply({eyes:'sideeye',brows:'bold',detail:'eyePatch',skin:'tan'});
  const mesh=face.groups.eyes.sideeye.children[0],clip=mesh.geometry.attributes.faceClip;
  assert.ok(Array.from({length:clip.count},(_,i)=>clip.getZ(i)).some(radius=>radius>0),'pupils carry eye-white clipping bounds');
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <clipping_planes_fragment>'};
  face.materials.eyes.onBeforeCompile(shader);
  assert.equal(shader.uniforms.faceEyePatch.value,1);assert.equal(shader.uniforms.faceIndependentBrows.value,1);
  assert.ok(shader.fragmentShader.includes('dot(faceClipPoint,faceClipPoint)>1.0'));
  assert.ok(shader.fragmentShader.includes('faceEyePatch>.5&&faceSide<0.0'));
  face.apply({eyes:'sideeye',brows:'none',detail:'none',skin:'tan'});
  assert.equal(face.uniforms.faceEyePatch.value,0);assert.equal(face.uniforms.faceIndependentBrows.value,0);
  assert.equal(face.groups.eyes.sideeye.children[0],mesh,'changing combinations reuses artwork');
});
