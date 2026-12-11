import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createSiegeStickGolfer} from '../src/characters/siege-stick-golfer.js';
import {createStickStyling,DEFAULT_STICK_STYLE} from '../src/characters/stick-style.js';
import {createMouthSmoking,smokingMouthAnchor} from '../src/power-up-smoking.js';
import {powerUpUsePose,POWER_UP_USE} from '../src/power-up-use.js';

function setup(options={}){
  const character=createSiegeStickGolfer(),styling=createStickStyling(character);styling.apply(DEFAULT_STICK_STYLE);
  const camera=new THREE.PerspectiveCamera(72,16/9,.025,100);
  const smoking=createMouthSmoking({camera,character,...options});return {camera,character,styling,smoking};
}

test('cigar and cigarette stay at the mouth across walking, camera turns and view changes',()=>{
  const {camera,character,smoking}=setup();
  for(const id of ['cigar','cigarette']){
    smoking.update({id,elapsed:3});const model=smoking.viewRoot.getObjectByName(`Mouth-held ${id}`);
    const geometries=[];model.traverse(part=>{if(part.geometry)geometries.push(part.geometry);});
    assert.equal(smoking.viewRoot.visible,true);assert.equal(smoking.worldRoot.visible,false);
    for(let i=0;i<100;i++){
      camera.rotation.set(Math.sin(i)*1.5,i*.1,0);character.updateLocomotion(1/60,{x:1,z:2});
      smoking.update({id,elapsed:3+i/60});assert.equal(model.visible,true);
      assert.equal(smoking.viewRoot.parent,camera);assert.equal(model.getObjectByName('Unlit soft ash tip').material.emissiveIntensity>=.35,true);
    }
    smoking.update({id,elapsed:5,firstPerson:false});
    assert.equal(smoking.viewRoot.visible,false);assert.equal(smoking.worldRoot.visible,true);
    assert.equal(smoking.worldRoot.parent,character.parts.head);
    assert.equal(smoking.worldRoot.getObjectByName(`Mouth-held ${id}`).visible,true);
    assert.ok(smoking.worldRoot.children.some(part=>part.isSprite&&part.material.opacity>0));
    assert.ok(geometries.every(geometry=>geometry.isBufferGeometry));
  }
  for(const id of [null,'beer','weed','mushroom']){
    smoking.update({id});assert.equal(smoking.viewRoot.visible,false);assert.equal(smoking.worldRoot.visible,false);
  }
  smoking.destroy();assert.equal(smoking.viewRoot.parent,null);assert.equal(smoking.worldRoot.parent,null);
});

test('mouth mount follows adjusted faces and stays on the skin surface',()=>{
  const {character,styling,smoking}=setup(),before=smokingMouthAnchor(character);
  styling.apply({...DEFAULT_STICK_STYLE,mouthX:.04,mouthY:-.04,mouthSize:1.4,mouth:'gasp'});
  const anchor=smokingMouthAnchor(character);assert.ok(anchor.x>before.x);assert.ok(anchor.y<before.y);
  const radius=character.parts.head.geometry.parameters.radius;
  assert.ok(Math.abs(new THREE.Vector3(anchor.x,anchor.y,anchor.z+.0015).length()-radius)<1e-9);
  const driver=createSiegeStickGolfer(),driverStyling=createStickStyling(driver);driverStyling.apply(DEFAULT_STICK_STYLE);
  smoking.update({id:'cigar',firstPerson:false,character:driver});assert.equal(smoking.worldRoot.parent,driver.parts.head);
  smoking.destroy();
});

test('the first puff ends exactly at the persistent model pose without a pop or a near-plane cut',()=>{
  const {camera,smoking}=setup();
  for(const id of ['cigar','cigarette']){
    smoking.update({id,elapsed:3});camera.updateMatrixWorld(true);
    const model=smoking.viewRoot.getObjectByName(`Mouth-held ${id}`).children[0];
    const pose=powerUpUsePose(id,POWER_UP_USE[id].duration),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
    model.matrixWorld.decompose(position,rotation,scale);
    assert.ok(position.distanceTo(new THREE.Vector3(pose.x,pose.y,pose.z))<1e-9);
    assert.ok(rotation.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.rx,pose.ry,pose.rz)))<1e-7);
    assert.ok(Math.abs(scale.x-pose.scale)<1e-9);
    assert.ok(new THREE.Box3().setFromObject(model).max.z<-.025);
  }
  smoking.destroy();
});

test('mouth smoke freezes when elapsed time freezes, respects reduced motion and warms cached resources',async()=>{
  const {camera,smoking}=setup();const original=camera.quaternion.clone();let prepared=0;
  const geometryIds=new Set(),materialIds=new Set();
  smoking.viewRoot.traverse(part=>{if(part.geometry)geometryIds.add(part.geometry.uuid);if(part.material)materialIds.add(part.material.uuid);});
  await smoking.warmup(async()=>{prepared++;assert.equal(smoking.viewRoot.visible,true);assert.equal(smoking.worldRoot.visible,true);});
  assert.equal(prepared,2);assert.equal(smoking.viewRoot.visible,false);
  for(let i=0;i<3;i++){
    smoking.update({id:'cigarette',elapsed:10});
    const puffs=smoking.viewRoot.children.filter(part=>part.isSprite),positions=puffs.map(part=>part.position.clone());
    smoking.update({id:'cigarette',elapsed:10});puffs.forEach((part,index)=>assert.ok(part.position.equals(positions[index])));
    smoking.viewRoot.traverse(part=>{if(part.geometry)assert.ok(geometryIds.has(part.geometry.uuid));if(part.material)assert.ok(materialIds.has(part.material.uuid));assert.ok(!part.isLight);});
  }
  assert.ok(camera.quaternion.equals(original));smoking.destroy();
  const reduced=setup({reducedMotion:true}).smoking;reduced.update({id:'cigar',elapsed:10});
  assert.equal(reduced.viewRoot.visible,true);assert.ok(reduced.viewRoot.children.filter(part=>part.isSprite).every(part=>!part.visible));reduced.destroy();
});
