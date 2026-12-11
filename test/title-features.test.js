import test from 'node:test';
import assert from 'node:assert/strict';
import {createTitleFeatures} from '../src/title-features.js';
import {createTitleTerrain,TITLE_POND,TITLE_TEE} from '../src/title-landscape.js';
import {TITLE_HOLE} from '../src/title-flight.js';
import {createFlagHole} from '../src/flag-hole.js';

test('opening flag omits the floating badge while gameplay flags keep their hole number badge',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},clearRect(){},beginPath(){},arc(){},fill(){}})})};
  try{
    for(const [cup,count] of [[TITLE_HOLE,0],[{...TITLE_HOLE,showBadge:undefined},1]]){
      const {root}=createFlagHole(cup);let sprites=0;
      root.traverse(node=>{if(node.isSprite)sprites++;});
      assert.equal(sprites,count);assert.ok(root.getObjectByName('Red number flag'));
      root.traverse(node=>{node.geometry?.dispose();node.material?.map?.dispose();node.material?.dispose();});
    }
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('opening pond is one upward-facing mesh, and tee markers frame the ball toward the hole',()=>{
  const features=createTitleFeatures(createTitleTerrain()),pond=features.root.getObjectByName('Opening water feature');
  assert.ok(pond.geometry.attributes.normal.array.every(Number.isFinite));
  assert.ok(pond.geometry.attributes.normal.getY(0)>.99);
  assert.equal(pond.geometry.attributes.position.getY(0),Math.fround(TITLE_POND.waterLevel));
  assert.ok(pond.geometry.index.count/3<2000,'small cached water mesh');
  const markers=features.root.getObjectByName('Tee box markers').children;
  assert.ok(Math.abs(markers[0].position.z-markers[1].position.z)<1e-10);
  assert.ok(markers.every(marker=>marker.position.z>TITLE_TEE.z));
  assert.ok(markers[0].position.x<0&&markers[1].position.x>0);
  assert.ok(features.root.getObjectByName('Short-cut starting tee box'));
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  pond.material.onBeforeCompile(shader);features.update(.5);assert.equal(shader.uniforms.titleWaterTime.value,.5);
  features.root.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});
});
