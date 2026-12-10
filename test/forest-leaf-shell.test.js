import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createReferenceTree, REFERENCE_TREE_VARIANTS } from '../src/reference-tree.js';
import { createOuterLeafShell, leafBuriedInCanopy } from '../src/forest-leaf-shell.js';

test('far tree shells remove only leaves completely buried inside opaque cores and retain every outside leaf exactly',()=>{
  for(const variant of REFERENCE_TREE_VARIANTS){
    const tree=createReferenceTree({variant}),leaves=tree.getObjectByName('Small individual tree leaves');
    const clumps=tree.userData.model.clumps,shell=createOuterLeafShell(leaves,clumps),kept=new Set(shell.sourceIndices);
    assert.ok(shell.count<leaves.count*.96&&shell.count>leaves.count*.75);
    const matrix=new THREE.Matrix4(),sphere=new THREE.Sphere();
    for(let i=0;i<leaves.count;i++)if(!kept.has(i)){
      leaves.getMatrixAt(i,matrix);sphere.copy(leaves.geometry.boundingSphere).applyMatrix4(matrix);
      assert.equal(leafBuriedInCanopy(sphere.center,sphere.radius,clumps),true);
      // Even the leaf's full bounding sphere fits inside the conservative core,
      // so removing it cannot open a hole or change an outside silhouette.
      assert.ok(clumps.some(c=>{
        const radius=Math.hypot((sphere.center.x-c.x)/c.rx,(sphere.center.y-c.y)/c.ry,(sphere.center.z-c.z)/c.rz);
        return radius+sphere.radius/Math.min(c.rx,c.ry,c.rz)<.70;
      }));
    }
    shell.sourceIndices.forEach((source,slot)=>{
      assert.deepEqual(shell.instanceMatrix.array.subarray(slot*16,slot*16+16),leaves.instanceMatrix.array.subarray(source*16,source*16+16));
      assert.deepEqual(shell.instanceColor.array.subarray(slot*3,slot*3+3),leaves.instanceColor.array.subarray(source*3,source*3+3));
      assert.deepEqual(shell.geometry.attributes.leafCanopyNormal.array.subarray(slot*3,slot*3+3),leaves.geometry.attributes.leafCanopyNormal.array.subarray(source*3,source*3+3));
    });
    assert.deepEqual(shell.geometry.attributes.position.array,leaves.geometry.attributes.position.array);
    assert.deepEqual(shell.geometry.index.array,leaves.geometry.index.array);
  }
});
