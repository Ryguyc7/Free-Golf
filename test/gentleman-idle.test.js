import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGentlemanGolfer} from '../src/characters/gentleman-golfer.js';
import {createGentlemanIdle} from '../src/characters/gentleman-idle.js';

test('the hat stays hidden and the floating hands remain clear throughout a breath',()=>{
  const character=createGentlemanGolfer(),idle=createGentlemanIdle(character),root=character.root;
  root.position.set(2.83,.025,.45);const origin=root.position.clone();
  const torso=new THREE.Box3(),left=new THREE.Box3(),right=new THREE.Box3();
  for(let i=0;i<=120;i++){
    idle.update(i/120*4.4);root.updateMatrixWorld(true);
    torso.setFromObject(character.parts['Knitted vest']);
    left.setFromObject(character.parts['Left hand']);right.setFromObject(character.parts['Right hand']);
    assert.ok(torso.min.x-left.max.x>.12);assert.ok(right.min.x-torso.max.x>.12);
    assert.equal(character.parts.Hat.visible,false);assert.ok(root.position.equals(origin));
    for(const name of ['Body skin','Shirt collar','Vest V trim','Nose','Bow tie','Left moustache','Right moustache']){
      assert.equal(character.parts[name].parent,idle.body);
    }
  }
});

test('breathing is smooth and cyclic, and reduced motion restores a neutral pose',()=>{
  const character=createGentlemanGolfer(),idle=createGentlemanIdle(character);
  idle.update(0);const start=idle.body.scale.clone();
  idle.update(2.2);assert.ok(idle.body.scale.y>start.y+.01);
  idle.update(2.2+.001);assert.ok(Math.abs(idle.body.scale.y-1.013)<.00001);
  idle.update(4.4);assert.ok(idle.body.scale.distanceTo(start)<1e-12);
  idle.update(2.2,true);assert.deepEqual(idle.body.scale.toArray(),[1,1,1]);
  for(const name of ['Left hand','Right hand']){
    assert.equal(character.parts[name].position.y,1.025);assert.equal(character.parts[name].rotation.z,0);
  }
});
