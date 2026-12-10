import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGentlemanGolfer } from '../src/characters/gentleman-golfer.js';
import { createClubhouseAvatar } from '../src/clubhouse-avatar.js';

test('lobby customization keeps hands visible and the torso shadow-only in first person',()=>{
  const preview=createGentlemanGolfer(),avatar=createClubhouseAvatar(preview);
  avatar.apply({outfit:'forest',skin:'brown',hat:true});
  assert.equal(avatar.character.materials.knit.color.getHexString(),'4f8058');
  assert.equal(avatar.character.materials.skin.color.getHexString(),'8d5c40');
  assert.notEqual(avatar.character.materials.knit,preview.materials.knit);
  for(const name of ['Hat','Body skin','Left eye','Right eye','Custom mouth'])assert.equal(avatar.character.parts[name].visible,false,name);
  for(const name of ['Knitted vest','Left hand','Right hand'])assert.equal(avatar.character.parts[name].visible,true,name);
  avatar.apply({outfit:'red',skin:'tan',hat:true});
  assert.equal(avatar.character.parts.Hat.visible,false);
  assert.equal(avatar.character.materials.knit.color.getHexString(),'bd6658');
  for(const name of ['Brown base','Knitted vest','Shirt collar','Vest V trim','Bow tie','Shirt button']){
    avatar.character.parts[name].traverse(node=>{
      if(!node.isMesh)return;
      assert.equal(node.material.colorWrite,false,name);
      assert.equal(node.material.depthWrite,false,name);
      assert.equal(node.castShadow,true,name);
    });
  }
  for(const name of ['Left hand','Right hand']){
    const hand=avatar.character.parts[name].children[0];
    assert.equal(hand.material.colorWrite,true,name);
    assert.equal(hand.material.depthWrite,true,name);
  }
  assert.equal(preview.materials.knit.colorWrite,true);
});

test('lobby body follows ground position and heading and hides for the customization camera',()=>{
  const avatar=createClubhouseAvatar(createGentlemanGolfer(),{reducedMotion:true});
  avatar.update(new THREE.Vector3(4,1.65,7),Math.PI/2,.05,true,true);
  assert.deepEqual(avatar.root.position.toArray(),[4,0,7]);
  assert.equal(avatar.root.rotation.y,Math.PI/2);
  assert.equal(avatar.character.root.position.y,0);
  avatar.update(new THREE.Vector3(),0,.05,false,false);
  assert.equal(avatar.root.visible,false);
});
