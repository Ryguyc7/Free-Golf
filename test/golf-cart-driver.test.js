import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareGolfCartModel} from '../src/golf-cart-model.js';
import {createGolfCartDriver} from '../src/golf-cart-driver.js';
import {createSiegeStickGolfer} from '../src/characters/siege-stick-golfer.js';

test('the seated driver clears the actual cushion and front edge without floating or touching the roof',async()=>{
  const bytes=await fs.readFile(new URL('../public/models/golf-cart.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const cart=prepareGolfCartModel(gltf.scene),driver=createGolfCartDriver({hat:'cap'},cart.chassis);
  cart.root.updateMatrixWorld(true);
  const skin=driver.character.parts.body,point=new THREE.Vector3(),cushions=[],canopies=[];
  cart.root.traverse(part=>{
    if(!part.isMesh)return;
    if(part.userData.parts?.includes('Rounded bench cushion')||part.name.includes('Pele'))cushions.push(part);
    if(part.userData.parts?.includes('Rounded canopy')||part.name.includes('Pele'))canopies.push(part);
  });
  let samples=0,clearance=Infinity;
  for(let i=0;i<skin.geometry.attributes.position.count;i++){
    skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld);
    if(point.y>1.1||point.z<-.42||point.z>.06||Math.abs(point.x)>.48)continue;
    const surface=new THREE.Raycaster(new THREE.Vector3(point.x,1.65,point.z),new THREE.Vector3(0,-1,0)).intersectObjects(cushions)[0];
    if(!surface||surface.point.y>.85)continue;
    samples++;const gap=point.y-surface.point.y;clearance=Math.min(clearance,gap);
    assert.ok(gap>.003,'the hips and thighs remain above the cushion');
  }
  assert.ok(samples>500,'check the actual skinned pelvis and thighs');
  assert.ok(clearance<.02,'the driver sits against the cushion instead of floating');
  const roofHits=new THREE.Raycaster(new THREE.Vector3(.22,3,-.18),new THREE.Vector3(0,-1,0)).intersectObjects(canopies);
  const roofBottom=Math.min(...roofHits.filter(hit=>hit.point.y>1.5).map(hit=>hit.point.y));
  driver.character.parts.head.traverseVisible(part=>{
    if(!part.isMesh)return;part.geometry.computeBoundingBox();
    assert.ok(part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld).max.y<roofBottom-.008,'the head and cap fit under the roof');
  });
});

test('the seated pose restores the original standing body when returning to walking',()=>{
  const character=createSiegeStickGolfer(),skin=character.parts.body,point=new THREE.Vector3();
  character.root.updateMatrixWorld(true);
  const standing=Array.from({length:skin.geometry.attributes.position.count},(_,i)=>skin.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(skin.matrixWorld));
  const headY=character.parts.head.position.y;
  character.updateLocomotion(1/60,{seated:true});character.updateLocomotion(1/60,{});character.root.updateMatrixWorld(true);
  assert.equal(character.parts.head.position.y,headY);
  standing.forEach((position,i)=>assert.ok(skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld).distanceTo(position)<1e-7));
});

test('sitting keeps the short legs at their normal length and carries the feet forward',()=>{
  const character=createSiegeStickGolfer(),bones=character.parts.body.skeleton.bones;
  const rest=bones.slice(30,54).map(bone=>({position:bone.position.clone(),scale:bone.scale.clone()}));
  character.updateLocomotion(1/60,{seated:true});
  for(let leg=0;leg<2;leg++){
    const first=30+leg*12,hip=bones[first].position;
    for(let i=first;i<first+12;i++){
      assert.ok(Math.abs(bones[i].scale.y-1)<1e-7,'no thigh or shin bone stretches');
      assert.ok(Math.abs(bones[i].position.distanceTo(hip)-rest[i-30].position.distanceTo(rest[first-30].position))<1e-7,'hip-to-leg distances remain unchanged');
    }
    const ankle=bones[first+11].position;
    assert.ok(ankle.z<hip.z-.25,'the feet point forward');
    assert.ok(Math.abs(ankle.y-hip.y)<.09,'the lower legs do not hang down');
  }
});
