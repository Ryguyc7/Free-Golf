import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSiegeStickGolfer } from '../src/characters/siege-stick-golfer.js';
import { createStickStyling, readStickStyle, saveStickStyle } from '../src/characters/stick-style.js';
import { CLOTH_PATTERNS, SHIRT_CUTS, SHORTS_CUTS } from '../src/characters/cloth-material-detail.js';
import { createGolferPortraitLighting } from '../src/golfer-portrait-lighting.js';

test('new cuts, fabric prints and muted colors survive saves while older looks retain plain fabric',()=>{
  let saved;const storage={setItem:(_,value)=>saved=value,getItem:()=>saved};
  for(const outfit of SHIRT_CUTS)for(const shirtPattern of CLOTH_PATTERNS)for(const pantsStyle of SHORTS_CUTS){
    saveStickStyle(storage,{outfit,shirtPattern,pantsStyle,shortsPattern:'checks',shirt:'ochre',pants:'sage'});
    const look=readStickStyle(storage);
    for(const [key,value] of Object.entries({outfit,shirtPattern,pantsStyle,shortsPattern:'checks',shirt:'ochre',pants:'sage'}))assert.equal(look[key],value);
  }
  const old=readStickStyle({getItem:()=>JSON.stringify({outfit:'striped',shirt:'blue',pants:'cream'})});
  assert.equal(old.outfit,'striped');assert.equal(old.shirtPattern,'solid');assert.equal(old.pantsStyle,'classic');
});

test('changing fabrics reuses cloth meshes and composes with portrait lighting',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),{shirt,shorts}=character.clothing;
  const portrait=createGolferPortraitLighting([character.root]);
  const key=shirt.material.customProgramCacheKey(),geometry=shirt.geometry;
  for(const pattern of CLOTH_PATTERNS){
    styling.apply({...styling.style,outfit:'camp',shirtPattern:pattern,pantsStyle:'chino',shortsPattern:'checks'});
    assert.equal(shirt.material.userData.clothDetail.uniforms.clothPattern.value,CLOTH_PATTERNS.indexOf(pattern));
    assert.equal(shirt.material.customProgramCacheKey(),key);assert.equal(shirt.geometry,geometry);
  }
  for(const mesh of [shirt,shorts]){
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <lights_fragment_end>'};
    mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.golferPortraitAmount,portrait.uniforms.golferPortraitAmount);
    assert.ok(shader.uniforms.clothPattern);assert.ok(shader.fragmentShader.includes('fabricMark'));
    assert.equal(mesh.geometry.attributes.clothPoint.count,mesh.geometry.attributes.position.count);
    assert.equal(mesh.material.roughness>=.9,true);
  }
  portrait.destroy();
});

test('rolled cuffs keep their rounded shape and printed fabric stays fixed while walking and seated',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),{shorts}=character.clothing;
  const classic=shorts.geometry;
  styling.apply({...styling.style,pantsStyle:'rolled',shortsPattern:'dots'});
  const rolled=shorts.geometry,cloth=rolled.attributes.clothPoint.array.slice();assert.notEqual(rolled,classic);
  character.root.updateMatrixWorld(true);
  for(const movement of [{grounded:true,z:-3},{grounded:true,x:3},{grounded:true,seated:true}]){
    for(let frame=0;frame<40;frame++)character.updateLocomotion(1/60,movement);
    character.root.updateMatrixWorld(true);
    const vertices=[];
    for(let i=0;i<rolled.attributes.position.count;i+=24){
      const point=shorts.getVertexPosition(i,new THREE.Vector3());assert.ok(point.toArray().every(Number.isFinite));vertices.push(point);
    }
    assert.ok(vertices.length>100);assert.deepEqual(rolled.attributes.clothPoint.array,cloth,'the fabric print does not rebuild or slide in animation');
  }
  styling.apply({...styling.style,pantsStyle:'classic'});assert.equal(shorts.geometry,classic);
  styling.apply({...styling.style,pantsStyle:'rolled'});assert.equal(shorts.geometry,rolled);
});
