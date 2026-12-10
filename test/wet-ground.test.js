import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGrassGround} from '../src/grass.js';
import {createWetGround} from '../src/wet-ground.js';

test('wet ground preserves grass shading and adds a subtle sheen without changing blade materials',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},beginPath(){},moveTo(){},quadraticCurveTo(){},fill(){},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})};
  let ground,wet;
  try{
    const terrain={size:32,segments:4,height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0})};
    ground=createGrassGround({capabilities:{getMaxAnisotropy:()=>1}},[{x:0,z:-10,radius:.1}],null,terrain);wet=createWetGround(ground);
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
    ground.material.onBeforeCompile(shader);
    assert.ok(shader.fragmentShader.includes('fairwayMowing'));assert.ok(shader.fragmentShader.includes('roughnessFactor=mix'));
    assert.ok(shader.vertexShader.includes('vGrassWorld'));assert.equal(shader.uniforms.weatherWetness.value,0);
    const bladeMaterial=ground.children[0].material,roughness=bladeMaterial.roughness;
    wet.update({wetness:1});assert.equal(shader.uniforms.weatherWetness.value,1);assert.ok(ground.material.clearcoat>0&&ground.material.clearcoat<.3);assert.ok(ground.material.envMapIntensity>0);
    const dayReflection=ground.material.envMapIntensity;wet.update({wetness:1},1);assert.ok(ground.material.envMapIntensity<dayReflection*.25);
    assert.equal(bladeMaterial.roughness,roughness);wet.update({wetness:0});assert.equal(ground.material.clearcoat,0);assert.equal(ground.material.envMapIntensity,0);
  }finally{
    wet?.destroy();ground?.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  }
});
