import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareTreePack, importedLayout, importedClumps, TREE_PACK_SCALE } from '../src/tree-pack.js';
import { createSceneryFromLayout } from '../src/scenery.js';
import { sceneryBallContact, rockSurfaceAt } from '../src/scenery-collision.js';

// Geometry tests parse the supplied binary directly; images are inspected in
// the browser, while Node does not provide the browser's image decoder.
const file=await readFile(new URL('../public/models/low_poly_trees.glb',import.meta.url));
const jsonLength=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+jsonLength));
for(const material of json.materials)delete material.pbrMetallicRoughness.baseColorTexture;
delete json.images;delete json.textures;delete json.samplers;
const encoded=Buffer.from(JSON.stringify(json)),padded=Math.ceil(encoded.length/4)*4,bin=file.subarray(28+jsonLength);
const buffer=Buffer.alloc(28+padded+bin.length,0x20);
buffer.writeUInt32LE(0x46546c67,0);buffer.writeUInt32LE(2,4);buffer.writeUInt32LE(buffer.length,8);
buffer.writeUInt32LE(padded,12);buffer.writeUInt32LE(0x4e4f534a,16);encoded.copy(buffer,20);
buffer.writeUInt32LE(bin.length,20+padded);buffer.writeUInt32LE(0x004e4942,24+padded);bin.copy(buffer,28+padded);
const asset=await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');
const pack=prepareTreePack(asset.scene);

test('the supplied pack keeps all twelve tree/prop variants and its rock with original proportions and UVs',()=>{
  assert.equal(pack.models.length,13);
  asset.scene.updateMatrixWorld(true);
  for(const model of pack.models){
    const original=asset.scene.getObjectByName(model.name),authored=original.geometry.clone().applyMatrix4(original.matrixWorld);
    authored.computeBoundingBox();const source=authored.boundingBox.getSize(new THREE.Vector3());authored.dispose();
    const size=model.bounds.getSize(new THREE.Vector3());
    for(const axis of ['x','y','z'])assert.ok(Math.abs(size[axis]-source[axis]*TREE_PACK_SCALE)<1e-5);
    assert.ok(Math.abs(model.bounds.min.y)<1e-5);
    assert.deepEqual(model.geometry.attributes.uv.array,original.geometry.attributes.uv.array);
    const count=g=>g?.index.count??0;
    assert.equal(count(model.wood)+count(model.leaves),model.geometry.index.count);
    assert.ok(model.geometry.attributes.position.array.every(Number.isFinite));
  }
  assert.equal(pack.byId.get(11).leaves,null);assert.equal(pack.byId.get(12).leaves,null);
  assert.ok(pack.byId.get(12).height<pack.byId.get(2).height*.2,'stumps stay stump-sized');
});

const trees=Array.from({length:90},(_,i)=>({kind:'tree',species:['pine','oak','birch'][i%3],
  x:i*12,y:0,z:0,scale:1,rotation:.3,seed:(i%10)/10,trunkHeight:7,radius:.2}));
const rocks=Array.from({length:20},(_,i)=>({kind:'rock',x:i*12,y:0,z:20,rx:1,ry:1,rz:1,variant:0,rotation:.4}));

test('the course instances imported trees and props and derives foliage collisions from their geometry',()=>{
  const root=createSceneryFromLayout({trees,rocks},pack),layout=root.userData.layout,meshes=[];
  root.traverse(node=>{if(node.isInstancedMesh)meshes.push(node);});
  assert.ok(layout.trees.every(tree=>tree.importedModel));
  assert.ok(layout.trees.some(tree=>tree.importedModel.id===11));assert.ok(layout.trees.some(tree=>tree.importedModel.id===12));
  assert.ok(layout.rocks.some(rock=>rock.importedRock));
  assert.ok(!meshes.some(mesh=>mesh.name==='Layered pine boughs'||mesh.name.startsWith('Angular broadleaf')));
  assert.equal(meshes.filter(m=>m.name.startsWith('Imported wood')).reduce((n,m)=>n+m.count,0),trees.length);
  const tree=layout.trees.find(tree=>tree.importedModel.clumps.length),crown=importedClumps(tree)[0];
  const hit=sceneryBallContact({x:crown.x-10,y:crown.y,z:crown.z},{x:crown.x+10,y:crown.y,z:crown.z},tree);
  assert.ok(hit);assert.ok(Number.isFinite(hit.time));
});

test('an imported tree with several crown components fades each leaf instance only once',()=>{
  const root=createSceneryFromLayout({trees:[trees[0]],rocks:[]},pack),tree=root.userData.layout.trees[0];
  const crown=importedClumps(tree)[0],camera=new THREE.PerspectiveCamera();
  root.updateMatrixWorld(true);camera.position.set(crown.x,crown.y,crown.z);camera.updateMatrixWorld();root.userData.updateFoliage(camera,1/60);
  const ghosts=[];root.traverse(node=>{if(node.name==='See-through tree leaves')ghosts.push(node);});
  assert.equal(ghosts.length,1);
  assert.ok(root.children.flatMap(p=>p.children).filter(n=>n.name.startsWith('Imported wood')).every(n=>n.material.opacity===1));
});

test('imported rock outcrops use the same normalized shape for ball impacts and walking support',()=>{
  const shape=pack.outcrop,[w,h,d]=shape.sourceSize;
  const rock={kind:'rock',x:0,y:0,z:0,rx:w/4,ry:h/3.3,rz:d/4,rotation:.4,importedRock:shape};
  const top=rockSurfaceAt(rock,0,0);assert.ok(top&&top.height>0);
  const hit=sceneryBallContact({x:-20,y:h*.2,z:0},{x:20,y:h*.2,z:0},rock);
  assert.ok(hit&&hit.kind==='rock');
  const p=shape.geometry.attributes.position;
  for(const plane of shape.planes)for(let i=0;i<p.count;i++)assert.ok(plane.x*p.getX(i)+plane.y*p.getY(i)+plane.z*p.getZ(i)<=plane.constant+1e-5);
});
