import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mirrorPlacement,nearDressingMirror } from '../src/mirror-placement.js';
import { createSiegeStickGolfer } from '../src/characters/siege-stick-golfer.js';
import { createStickStyling,cleanStickStyle,readStickStyle,saveStickStyle,DEFAULT_STICK_STYLE,STICK_STYLE_OPTIONS } from '../src/characters/stick-style.js';

test('the mirror stands to the left of the tee sign and only offers customization from nearby in front',()=>{
  const sign=new THREE.Group();sign.position.set(8.5,0,-1.25);sign.rotation.y=-Math.PI/2;sign.scale.setScalar(.7);
  const terrain={height:()=>.3},placement=mirrorPlacement(sign,terrain),mirror=new THREE.Group();
  mirror.position.copy(placement.position);mirror.quaternion.copy(placement.quaternion);mirror.updateMatrixWorld(true);
  assert.ok(sign.worldToLocal(placement.position.clone()).x<-4);
  assert.equal(placement.position.y,.3);
  assert.equal(nearDressingMirror(mirror,mirror.localToWorld(new THREE.Vector3(0,0,1.75))),true);
  for(const local of [[0,0,-1],[3,0,1],[0,0,5],[0,4,1]])assert.equal(nearDressingMirror(mirror,mirror.localToWorld(new THREE.Vector3(...local))),false);
});

test('face and outfit choices update the existing armless golfer without changing its pose',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),head=character.parts.head;
  styling.apply(DEFAULT_STICK_STYLE);assert.equal(head.material.color.getHexString(),'be8a60');
  const position=character.root.position.clone();
  styling.apply({eyes:'round',mouth:'smile',skin:'tan',outfit:'striped',shirt:'forest',pants:'cream',hat:'cap'});
  assert.equal(head.getObjectByName('round eyes').visible,true);assert.equal(head.getObjectByName('happy eyes').visible,false);
  assert.equal(head.getObjectByName('smile mouth').visible,true);assert.equal(head.getObjectByName('cap hat').visible,true);
  assert.equal(head.material.color.getHexString(),'be8a60');assert.ok(character.root.position.equals(position));
  const {shirt,shorts,collar}=character.clothing;
  assert.equal(shirt.material.color.getHexString(),'487b56');assert.equal(shorts.material.color.getHexString(),'d7caa5');assert.equal(collar.visible,false);
  assert.ok(character.parts.body.material.color.equals(head.material.color),'exposed legs match the face');
  styling.apply({...styling.style,skin:'peach',pants:'blue'});
  assert.ok(character.parts.body.material.color.equals(head.material.color),'changing skin updates the body material');
  assert.equal(shorts.material.color.getHexString(),'497d9d','shorts keep their independent fabric color');
  character.updateLocomotion(1/60,{z:-3});assert.equal(head.getObjectByName('round eyes').parent.parent,head);
});

test('appearance is saved and restored with safe defaults for invalid or unavailable storage',()=>{
  let value;const storage={setItem:(key,text)=>value=text,getItem:()=>value};
  saveStickStyle(storage,{eyes:'happy',shirt:'red'});assert.equal(readStickStyle(storage).eyes,'happy');assert.equal(readStickStyle(storage).shirt,'red');
  value='invalid';assert.deepEqual(readStickStyle(storage),DEFAULT_STICK_STYLE);
  assert.deepEqual(cleanStickStyle({skin:'invalid',hat:true}),DEFAULT_STICK_STYLE);
  assert.doesNotThrow(()=>saveStickStyle({setItem(){throw Error();}},{}));
});

test('old black skin saves become a natural tone without losing face or clothing choices',()=>{
  const saved={skin:'black',eyes:'happy',mouth:'grin',shirt:'red',pants:'forest',hat:'cap'};
  const style=readStickStyle({getItem:()=>JSON.stringify(saved)});
  assert.equal(style.skin,'tan');assert.equal(style.eyes,'happy');assert.equal(style.mouth,'grin');
  assert.equal(style.shirt,'red');assert.equal(style.pants,'forest');assert.equal(style.hat,'cap');
  assert.equal(STICK_STYLE_OPTIONS.skin.includes('black'),false);
  for(const skin of STICK_STYLE_OPTIONS.skin){
    let text;const storage={setItem:(_key,value)=>text=value,getItem:()=>text};
    saveStickStyle(storage,{...style,skin});assert.equal(readStickStyle(storage).skin,skin);
  }
});
