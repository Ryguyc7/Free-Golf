import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareFlagModel } from '../src/flag-model.js';
import { CUP } from '../src/cup.js';

test('supplied animated flag fits the cup collider and animates with the wind',async()=>{
  const file=await readFile(new URL('../public/models/golf-flag.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const originalCloth=gltf.scene.getObjectByName('Plane');
  const morphs=originalCloth.geometry.morphAttributes.position;
  const originalMorphs=morphs.map(morph=>morph.array.slice());
  const flag=prepareFlagModel(gltf,CUP);
  assert.equal(flag.cloth.geometry.morphAttributes.position,morphs);
  const uvs=flag.cloth.geometry.attributes.uv;
  assert.ok(uvs.array.some(value=>value>.8));
  for(let i=0;i<uvs.count;i++){
    assert.ok(uvs.getX(i)>=0&&uvs.getY(i)>=0);
    assert.ok(uvs.getX(i)+uvs.getY(i)<=1.00001);
  }
  assert.ok(flag.cloth.material.map&&flag.cloth.material.bumpMap);
  assert.ok(flag.pole.material.map);
  const freeVertex=Array.from({length:uvs.count},(_,i)=>i).find(i=>uvs.getX(i)>.99);
  for(let target=0;target<morphs.length;target++)for(let axis=0;axis<3;axis++){
    assert.equal(morphs[target].array[freeVertex*3+axis],originalMorphs[target][freeVertex*3+axis]);
  }
  flag.root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(flag.pole),size=bounds.getSize(new THREE.Vector3()),centre=bounds.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(bounds.min.y)<1e-6);
  assert.ok(Math.abs(bounds.max.y-CUP.poleHeight)<1e-6);
  assert.ok(Math.abs(size.x-CUP.poleRadius*2)<1e-6);
  assert.ok(Math.abs(size.z-CUP.poleRadius*2)<1e-6);
  assert.ok(Math.hypot(centre.x,centre.z)<1e-6);
  const before=[...flag.cloth.morphTargetInfluences];
  flag.update(.5,{speed:4},.4);
  assert.notDeepEqual(flag.cloth.morphTargetInfluences,before);
  const blowing=[...flag.cloth.morphTargetInfluences];
  flag.update(1,{speed:0},.4);
  assert.deepEqual(flag.cloth.morphTargetInfluences,blowing);
  assert.ok(flag.cloth.castShadow);
});

test('the complete animated hoist stays connected to the pole throughout the wind loop',async()=>{
  const file=await readFile(new URL('../public/models/golf-flag.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const flag=prepareFlagModel(gltf,CUP),uvs=flag.cloth.geometry.attributes.uv;
  const hoist=Array.from({length:uvs.count},(_,index)=>index).filter(index=>uvs.getX(index)<1e-6);
  assert.ok(hoist.length>2);
  const point=new THREE.Vector3();let freeMoved=false,previous=null;
  for(let frame=0;frame<36;frame++){
    flag.update(.3,{speed:4},frame*.07);flag.root.updateMatrixWorld(true);
    const axis=new THREE.Box3().setFromObject(flag.pole).getCenter(new THREE.Vector3());
    for(const index of hoist){
      flag.cloth.getVertexPosition(index,point);point.applyMatrix4(flag.cloth.matrixWorld);
      assert.ok(Math.hypot(point.x-axis.x,point.z-axis.z)<CUP.poleRadius*.8);
      assert.ok(point.y>0&&point.y<=CUP.poleHeight+.001);
    }
    const free=Array.from({length:uvs.count},(_,index)=>index).find(index=>uvs.getX(index)>.99);
    flag.cloth.getVertexPosition(free,point);
    if(previous&&point.distanceTo(previous)>.001)freeMoved=true;
    previous=point.clone();
  }
  assert.equal(freeMoved,true);
});

test('each course flag prints its own hole number',async()=>{
  const file=await readFile(new URL('../public/models/golf-flag.glb',import.meta.url));
  const original=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const make=id=>{
    const scene=original.scene.clone(true);scene.traverse(node=>{if(node.isMesh)node.geometry=node.geometry.clone();});
    return prepareFlagModel({...original,scene},{...CUP,id});
  };
  const first=make(1),sixth=make(6);
  assert.equal(first.cloth.material.map.userData.holeNumber,1);
  assert.equal(sixth.cloth.material.map.userData.holeNumber,6);
  const a=first.cloth.material.map.image.data,b=sixth.cloth.material.map.image.data;
  assert.ok(a.some((value,index)=>value!==b[index]));
  assert.notEqual(first.cloth.geometry,sixth.cloth.geometry);
});
