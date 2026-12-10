import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGrassWorkQueue} from '../src/grass-work-queue.js';
import {forEachEnteringGrassCell} from '../src/grass-recycle.js';
import {createGrassBlades} from '../src/grass-blades.js';

test('grass jobs respect a frame budget and replace stale slots through reversals and teleports',()=>{
  const side=16,slots=new Map();let clock=0;
  const queue=createGrassWorkQueue(side,(x,z)=>{clock+=.2;slots.set(`${(x%side+side)%side},${(z%side+side)%side}`,[x,z]);},{now:()=>clock});
  let px=Infinity,pz=Infinity;
  for(const [x,z] of [[0,0],[4,4],[-4,0],[300,-400],[302,-398],[300,-400]]){
    forEachEnteringGrassCell(side,x,z,px,pz,(cx,cz)=>queue.add(cx,cz));px=x;pz=z;
    const before=clock;queue.drain(1);assert.ok(clock-before<=1.61,'work stops at the next small cell batch');
    assert.ok(queue.size<=side*side,'rapid movement never grows the queue beyond the grid');
  }
  queue.drain();assert.equal(queue.size,0);
  for(let x=px-side/2;x<px+side/2;x++)for(let z=pz-side/2;z<pz+side/2;z++){
    assert.deepEqual(slots.get(`${(x%side+side)%side},${(z%side+side)%side}`),[x,z]);
  }
});

test('deferred grass preparation matches the original complete grass at the same camera position',async()=>{
  const cups=[{x:-80,z:0,radius:.05}],terrain={sample:(x,z)=>({height:x*.02,nx:-.02,ny:Math.sqrt(1-.02**2),nz:0})};
  const original=createGrassBlades(cups,null,terrain),deferred=createGrassBlades(cups,null,terrain,null,{deferInitialization:true});
  const camera=new THREE.PerspectiveCamera();let yields=0;
  await deferred.userData.prepare(camera,async()=>{yields++;});assert.ok(yields>0);
  const layers=root=>{const result=[];root.traverse(m=>{if(m.isInstancedMesh)result.push(m);});return result;};
  layers(original).forEach((layer,i)=>{
    const other=layers(deferred)[i];assert.deepEqual(other.instanceMatrix.array,layer.instanceMatrix.array);
    assert.deepEqual(other.instanceColor.array,layer.instanceColor.array);
  });
  for(const root of [original,deferred])root.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
});
