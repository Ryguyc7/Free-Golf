import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMirrorScenery } from '../src/mirror-scenery.js';
import { leafBuffers } from '../src/forest-leaf-shell.js';

test('mirror scenery reduces leaf and grass work and restores all main-view state even after an error',()=>{
  const scene=new THREE.Scene(),leaves=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),100);
  leaves.userData.outerLeaves={geometry:new THREE.PlaneGeometry(),instanceMatrix:new THREE.InstancedBufferAttribute(new Float32Array(20*16),16),instanceColor:null,count:20};
  const near=new THREE.Group(),middle=new THREE.Group(),far=new THREE.Group(),avatar=new THREE.Group();
  near.name='Dense blended grass';middle.name='Middle blended grass';far.name='Distant grass to 200 m';far.visible=false;
  scene.add(leaves,near,middle,far,avatar);const before=leafBuffers(leaves),scenery=createMirrorScenery(scene);
  for(const fail of [false,true]){
    const draw=()=>{
      assert.equal(leaves.count,20);assert.equal(near.visible,true);assert.equal(middle.visible,false);assert.equal(far.visible,false);assert.equal(avatar.visible,true);
      if(fail)throw new Error('render interrupted');return 'rendered';
    };
    if(fail)assert.throws(()=>scenery.render(draw),/render interrupted/);else assert.equal(scenery.render(draw),'rendered');
    assert.deepEqual(leafBuffers(leaves),before);assert.equal(middle.visible,true);assert.equal(far.visible,false);
  }
});
