import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPineTree,PINE_BOUGHS,PINE_COLORS} from '../src/pine-tree.js';
import {createReferenceTree,REFERENCE_TREE_SCALE,REFERENCE_TREE_VARIANTS,createReferenceScenery} from '../src/reference-tree.js';
import {createCourse} from '../src/course.js';

test('the pine has five overlapping tapered boughs, teal needles, and a grounded trunk',()=>{
  const tree=createReferenceTree({variant:'pine'}),model=tree.userData.model;
  assert.ok(REFERENCE_TREE_VARIANTS.includes('pine'));assert.equal(tree.userData.variant,'pine');
  assert.equal(tree.scale.x,REFERENCE_TREE_SCALE);assert.equal(model.clumps.length,5);
  assert.ok(model.bounds.min.y<0&&model.bounds.min.y>-.1);assert.ok(model.bounds.max.y>4.8&&model.bounds.max.y<5.1);
  for(let i=1;i<PINE_BOUGHS.length;i++){
    assert.ok(PINE_BOUGHS[i].radius<PINE_BOUGHS[i-1].radius);
    assert.ok(PINE_BOUGHS[i].base<PINE_BOUGHS[i-1].base+PINE_BOUGHS[i-1].height,'the crown has no gaps between skirts');
  }
  const core=tree.children.filter(node=>node.name==='Solid leafy canopy interior');assert.equal(core.length,5);
  const color=new THREE.Color(PINE_COLORS.needles);assert.ok(color.g>color.r&&color.b>color.r,'foliage uses the requested blue-green family');
  for(const mesh of core){
    assert.ok(mesh.castShadow&&mesh.receiveShadow);assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));
    const ray=new THREE.Raycaster(new THREE.Vector3(5,PINE_BOUGHS[core.indexOf(mesh)].base+.45,0),new THREE.Vector3(-1,0,0));
    assert.ok(ray.intersectObject(mesh).length,'the outside of every foliage skirt renders');
  }
  const leaves=tree.getObjectByName('Small individual tree leaves');assert.equal(leaves.count,960);
  assert.ok(leaves.geometry.attributes.leafCanopyNormal);assert.ok(leaves.instanceColor);assert.equal(leaves.castShadow,false);
});

test('pine rendering is deterministic, shares the forest transitions, and keeps normal trunks on dry land',()=>{
  const a=createPineTree(),b=createPineTree();
  assert.deepEqual(a.getObjectByName('Small individual tree leaves').instanceMatrix.array,b.getObjectByName('Small individual tree leaves').instanceMatrix.array);
  const {terrain,holes}=createCourse(73,'island'),scenery=createReferenceScenery(terrain,holes,73,{rocks:false});
  const forest=scenery.getObjectByName('Three leafy tree varieties'),pines=forest.userData.treeObjects.filter(object=>object.tree.userData.variant==='pine');
  assert.ok(pines.length>50,'pines are planted among the existing tree varieties');
  assert.ok(pines.length<forest.userData.treeObjects.length*.35,'the original forest stays mixed');
  const object=pines[0],camera=new THREE.PerspectiveCamera();
  assert.equal(object.record.y,terrain.height(object.record.x,object.record.z));
  camera.position.set(10000,100,10000);camera.updateMatrixWorld();forest.userData.updateFoliage(camera);
  assert.equal(object.leaves.count,object.leaves.userData.outerLeaves.count);
  assert.ok(object.leaves.count>300);assert.equal(object.tree.children.length,3);
});
