import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTitleFeatures,createTitleWaterTerrain} from '../src/title-features.js';
import {createTitleTerrain,TITLE_POND,TITLE_TEE} from '../src/title-landscape.js';
import {TITLE_HOLE} from '../src/title-flight.js';
import {createFlagHole} from '../src/flag-hole.js';
import {oceanWaveHeight} from '../src/water-shading.js';
import {grassSurfaceWeights,teeBoxWeight} from '../src/grass-surface.js';
import {courseTeeWeight} from '../src/course-surfaces.js';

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

test('opening uses actual gameplay water waves and depth shading on a bounded pond mesh',()=>{
  const features=createTitleFeatures(createTitleTerrain()),pond=features.root.getObjectByName('Opening water feature');
  assert.ok(pond.geometry.attributes.normal.array.every(Number.isFinite));
  assert.ok(pond.geometry.attributes.normal.getY(0)>.99);
  assert.equal(pond.position.y,TITLE_POND.waterLevel);
  assert.ok(pond.geometry.index.count/3<4000,'pond never builds horizon ocean geometry');
  const markers=features.root.getObjectByName('Tee box markers').children;
  assert.ok(Math.abs(markers[0].position.z-markers[1].position.z)<1e-10);
  assert.ok(markers.every(marker=>marker.position.z>TITLE_TEE.z));
  assert.ok(markers[0].position.x<0&&markers[1].position.x>0);
  assert.equal(features.root.getObjectByName('Short-cut starting tee box'),undefined,'tee is shared terrain turf, not a flat rectangle');
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  pond.material.onBeforeCompile(shader);features.update(.5);assert.equal(shader.uniforms.oceanTime.value,.5);
  assert.ok(shader.vertexShader.includes('transformed.y+=wave'));
  assert.ok(shader.fragmentShader.includes('float contactFoam='));
  assert.ok(shader.fragmentShader.includes('oceanBedHeight(vOceanWorld.xz)'));
  assert.equal(pond.material.customProgramCacheKey(),'smooth-turquoise-ocean-v8-surface-ripples');
  assert.equal(pond.parent.userData.surfaceHeight(10,34),TITLE_POND.waterLevel+oceanWaveHeight(10,34,.5*TITLE_POND.waveSpeed)*TITLE_POND.waveAmplitude);
  for(let time=0;time<20;time+=.1){features.update(.1);assert.ok(pond.parent.userData.surfaceHeight(10,34)<0,'waves stay below the surrounding turf');}
  let disposedDepth=0;shader.uniforms.oceanHeightMap.value.addEventListener('dispose',()=>disposedDepth++);
  features.root.traverse(node=>{node.geometry?.dispose();node.material?.map?.dispose();node.material?.dispose();});
  assert.equal(disposedDepth,1,'depth texture is freed when the title is destroyed');
});

test('title water depth map samples the same fine banks and the tee uses gameplay circular turf weights',()=>{
  const terrain=createTitleTerrain(),water=createTitleWaterTerrain(terrain),stride=water.segments+1;
  for(let row=0;row<=water.segments;row+=12)for(let col=0;col<=water.segments;col+=12){
    assert.equal(water.heights[row*stride+col],Math.fround(terrain.height(col*.5-48,row*.5-48)));
  }
  for(let distance=0;distance<=6;distance+=.1)for(const angle of [0,.7,2.3,4.4]){
    const x=TITLE_TEE.x+Math.cos(angle)*distance,z=TITLE_TEE.z+Math.sin(angle)*distance;
    const expected=courseTeeWeight(x,z,[TITLE_HOLE]);
    assert.equal(teeBoxWeight(x,z,[TITLE_HOLE]),expected);
    assert.ok(grassSurfaceWeights(x,z,[TITLE_HOLE]).green>=expected);
    if(distance<3.2)assert.equal(terrain.sandWeight(x,z),0,'tee grass is not suppressed by an artificial rectangle');
  }
});

test('sheltered menu pond ripples gently without ocean-sized surges or frame-to-frame jumps',()=>{
  const features=createTitleFeatures(createTitleTerrain()),pond=features.root.getObjectByName('Opening water feature'),surface=pond.parent.userData.surfaceHeight;
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  pond.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.oceanWaveAmplitude.value,TITLE_POND.waveAmplitude);
  assert.equal(shader.uniforms.oceanWaveSpeed.value,TITLE_POND.waveSpeed);
  let maxMovement=0;
  for(let frame=0;frame<600;frame++){
    const before=[];
    for(let x=6;x<=15;x+=1.5)for(let z=27;z<=41;z+=2)before.push([x,z,surface(x,z)]);
    features.update(1/60);
    for(const [x,z,y] of before){
      const next=surface(x,z);
      assert.ok(Math.abs(next-TITLE_POND.waterLevel)<.055,'pond stays within 5.5cm of its level');
      assert.ok(Math.abs(next-y)<.0006,'no sudden lifting of the shoreline');
      maxMovement=Math.max(maxMovement,Math.abs(next-y));
    }
  }
  assert.ok(maxMovement>.00001,'water still moves');
  features.root.traverse(node=>{node.geometry?.dispose();node.material?.map?.dispose();node.material?.dispose();});
});
