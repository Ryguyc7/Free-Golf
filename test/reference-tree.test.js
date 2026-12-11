import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createReferenceScenery, createReferenceTree, REFERENCE_TREE_SCALE, REFERENCE_TREE_VARIANTS } from '../src/reference-tree.js';
import { grassSurfaceWeights } from '../src/grass-surface.js';
import { bunkerRadius } from '../src/bunkers.js';
import { createCourse } from '../src/course.js';
import { sceneryBallContact } from '../src/scenery-collision.js';

test('the course forest mixes all grounded tree variants while leaving golf lanes and bunkers clear',()=>{
  for(const map of ['fairway','island']){
    const {terrain,holes}=createCourse(73,map),root=createReferenceScenery(terrain,holes,73,{rocks:false});
    const trees=root.userData.layout.trees;
    assert.ok(trees.length>1000&&trees.length<1800);
    assert.equal(new Set(trees.map(tree=>tree.variant)).size,REFERENCE_TREE_VARIANTS.length);
    for(const tree of trees){
      assert.equal(tree.y,terrain.height(tree.x,tree.z));
      assert.equal(tree.radius,.125*tree.scale);assert.ok(tree.importedModel.clumps.length>=3);
    }
    for(const tree of trees.slice(1)){
      assert.ok(grassSurfaceWeights(tree.x,tree.z,holes).rough>.82);
      assert.ok(holes.every(hole=>Math.hypot(tree.x-hole.x,tree.z-hole.z)>8));
      assert.ok(terrain.bunkers.every(bunker=>bunkerRadius(tree.x,tree.z,bunker)>1.4));
    }
    const tree=root.userData.layout.trees[0];assert.equal(tree.y,terrain.height(tree.x,tree.z));
    assert.ok(tree.scale>=REFERENCE_TREE_SCALE*.84&&tree.scale<=REFERENCE_TREE_SCALE*1.28,'a legal seeded tree replaces the showcase tree when its spot is on playing turf');
    assert.equal(tree.radius,.125*tree.scale);assert.equal(tree.trunkHeight,2.3*tree.scale);
    const height=y=>tree.y+y*tree.scale/REFERENCE_TREE_SCALE;
    assert.ok(sceneryBallContact({x:tree.x-1,y:height(1),z:tree.z},{x:tree.x+1,y:height(1),z:tree.z},tree));
    assert.ok(sceneryBallContact({x:tree.x-4,y:height(3),z:tree.z},{x:tree.x+4,y:height(3),z:tree.z},tree));
    assert.equal(sceneryBallContact({x:tree.x-4,y:height(6),z:tree.z},{x:tree.x+4,y:height(6),z:tree.z},tree),null);
  }
});

test('round and spreading variants have fewer, substantially broader leaf clusters than the original',()=>{
  const trees=REFERENCE_TREE_VARIANTS.filter(variant=>variant!=='pine').map(variant=>createReferenceTree({variant}));
  const [spire,round,spreading]=trees.map(tree=>tree.userData.model);
  assert.equal(spire.clumps.length,8);assert.equal(round.clumps.length,3);assert.equal(spreading.clumps.length,4);
  for(const model of [round,spreading]){
    assert.ok(Math.max(...model.clumps.map(c=>c.rx))>.9);
    assert.ok(model.bounds.max.y<spire.bounds.max.y);
    assert.ok(model.bounds.max.x-model.bounds.min.x>spire.bounds.max.x-spire.bounds.min.x);
  }
  for(const tree of trees){
    const leaves=tree.getObjectByName('Small individual tree leaves');assert.equal(leaves.count,27600);
    assert.equal(leaves.castShadow,false);assert.equal(leaves.receiveShadow,true);
  }
});

test('distant trees remain visible and keep their normal outer leaf geometry with shared buffers',()=>{
  const {terrain,holes}=createCourse(73,'island'),scenery=createReferenceScenery(terrain,holes,73,{rocks:false});
  const forest=scenery.getObjectByName('Three leafy tree varieties'),camera=new THREE.PerspectiveCamera();
  const objects=forest.userData.treeObjects;
  assert.equal(objects.length,scenery.userData.layout.trees.length);
  const original=objects.map(object=>({geometry:object.leaves.geometry,matrix:object.leaves.instanceMatrix,color:object.leaves.instanceColor}));
  assert.equal(new Set(original.map(item=>item.geometry.attributes.position)).size,REFERENCE_TREE_VARIANTS.length);
  assert.equal(new Set(original.map(item=>item.matrix)).size,REFERENCE_TREE_VARIANTS.length);
  assert.equal(new Set(original.map(item=>item.color)).size,REFERENCE_TREE_VARIANTS.length);
  for(const [x,y,z] of [[0,1.65,0],[-80,5,0],[-180,12,-30],[10000,100,10000],[0,1.65,0]]){
    camera.position.set(x,y,z);camera.updateMatrixWorld();scenery.userData.updateFoliage(camera);
    for(const [index,object] of objects.entries()){
      assert.equal(object.tree.position.y,terrain.height(object.record.x,object.record.z));
      assert.equal(object.tree.children.length,3);assert.equal(object.tree.visible,true);
      assert.equal(object.tree.userData.detail,'normal');
      const expected=object.leaves.userData[object.shell?'outerLeaves':'normalLeaves'];
      assert.equal(object.leaves.count,expected.count);
      assert.ok(object.leaves.count>(object.tree.userData.variant==='pine'?300:20000));
      assert.equal(object.leaves.frustumCulled,true);
      assert.deepEqual(object.leaves.geometry.attributes.position.array,original[index].geometry.attributes.position.array);
      assert.deepEqual(object.leaves.geometry.index.array,original[index].geometry.index.array);
      assert.equal(object.leaves.instanceMatrix,expected.instanceMatrix);
      assert.equal(object.leaves.instanceColor,expected.instanceColor);
    }
    for(const object of objects)for(const {batch,index} of object.normalBatches){
      if(object.coreHidden&&batch===object.batch)continue; // Existing camera-inside-canopy transparency.
      const matrix=new THREE.Matrix4();batch.getMatrixAt(index,matrix);
      assert.ok(matrix.elements[0]!==0||matrix.elements[2]!==0,'the solid 3D tree remains visible even when distant fine leaves are reduced');
    }
    for(const batch of forest.children.filter(node=>node.name.startsWith('Normal tree batch:')))assert.equal(batch.visible,true);
  }
});

test('tree surfaces stay opaque at distance without the disappearing-tree dither shader',()=>{
  const {terrain,holes}=createCourse(73,'island'),scenery=createReferenceScenery(terrain,holes,73,{rocks:false});
  const forest=scenery.getObjectByName('Three leafy tree varieties');
  const finishes=new Set();forest.traverse(node=>{if(node.material)finishes.add(node.material);});
  for(const material of finishes){
    const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(shader);
    assert.ok(!shader.fragmentShader.includes('forestFade'));
    assert.ok(!shader.fragmentShader.includes('forestDither'));
    assert.equal(material.transparent,false);
  }
});

test('entering a forest canopy fades only that tree and restores its normal appearance on exit',()=>{
  const {terrain,holes}=createCourse(73,'island'),scenery=createReferenceScenery(terrain,holes,73,{rocks:false});
  const forest=scenery.getObjectByName('Three leafy tree varieties'),camera=new THREE.PerspectiveCamera();
  const object=forest.userData.treeObjects[0],other=forest.userData.treeObjects[3],clump=object.record.importedModel.clumps[0];
  const position=object.tree.localToWorld(new THREE.Vector3(clump.x,clump.y,clump.z));
  camera.position.copy(position);camera.updateMatrixWorld();
  for(let i=0;i<90;i++)scenery.userData.updateFoliage(camera);
  assert.ok(object.leaves.material.opacity<.25);assert.equal(object.interior.material.opacity,0);
  assert.notEqual(object.leaves.material,other.leaves.material);assert.equal(other.leaves.material.opacity,1);
  camera.position.set(10000,100,10000);camera.updateMatrixWorld();
  for(let i=0;i<90;i++)scenery.userData.updateFoliage(camera);
  assert.equal(object.leaves.material.opacity,1);assert.equal(object.interior.material.opacity,1);
  assert.equal(object.leaves.count,object.leaves.userData.outerLeaves.count);
});

test('approaching keeps the leafy canopy opaque and entering never exposes its solid filler',()=>{
  const tree=createReferenceTree(),camera=new THREE.PerspectiveCamera();
  const leaves=tree.getObjectByName('Small individual tree leaves');
  const interior=tree.getObjectByName('Solid leafy canopy interior');assert.ok(interior);
  assert.equal(leaves.count,27600);assert.ok(tree.userData.model.bounds.max.y<5);
  camera.position.set(-1.65,2.1,0);camera.updateMatrixWorld(true);
  for(let i=0;i<90;i++)tree.userData.updateFoliage(camera,1/60);
  assert.equal(leaves.material.opacity,1);assert.equal(leaves.material.transparent,false);
  assert.equal(interior.material.opacity,1);
  camera.position.set(-.42*REFERENCE_TREE_SCALE,1.85*REFERENCE_TREE_SCALE,.10*REFERENCE_TREE_SCALE);camera.updateMatrixWorld(true);
  tree.userData.updateFoliage(camera,1/60);
  assert.ok(leaves.material.opacity<1);assert.equal(interior.material.opacity,0);
  for(let i=0;i<90;i++)tree.userData.updateFoliage(camera,1/60);
  assert.ok(leaves.material.opacity<.25);
  assert.equal(interior.material.opacity,0);assert.equal(interior.material.depthWrite,false);
  camera.position.set(0,3.1,10);camera.updateMatrixWorld(true);
  for(let i=0;i<90;i++)tree.userData.updateFoliage(camera,1/60);
  assert.equal(leaves.material.opacity,1);assert.equal(leaves.material.transparent,false);
  assert.equal(interior.material.opacity,1);assert.equal(interior.material.transparent,false);
});
