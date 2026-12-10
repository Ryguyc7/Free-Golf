import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCourse } from '../src/course.js';
import { createGrassGround } from '../src/grass.js';
import { bunkerRadius } from '../src/bunkers.js';

test('the bunker joins the course without deforming the base mesh or casting a rectangular shadow',()=>{
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({
    fillRect(){},beginPath(){},moveTo(){},quadraticCurveTo(){},fill(){},
  })})};
  let ground;
  try{
    const {terrain,holes}=createCourse(73,'island');
    ground=createGrassGround({capabilities:{getMaxAnisotropy:()=>1}},holes,null,terrain);
    const patch=ground.getObjectByName('Practice bunker bowl');
    assert.ok(patch);assert.equal(patch.castShadow,false);assert.equal(patch.receiveShadow,true);
    assert.equal(ground.castShadow,false);
    const basePositions=ground.geometry.attributes.position,baseNormals=ground.geometry.attributes.normal;
    const positions=patch.geometry.attributes.position,normals=patch.geometry.attributes.normal;
    for(let i=0;i<basePositions.count;i++){
      const x=basePositions.getX(i),z=basePositions.getZ(i);
      assert.ok(Math.abs(basePositions.getY(i)-terrain.baseHeight(x,z))<1e-5);
    }
    let checked=0;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),z=positions.getZ(i);
      if(terrain.bunkers.some(bunker=>bunkerRadius(x,z,bunker)<1.4))continue;
      const col=(x+terrain.size/2)/terrain.step,row=(z+terrain.size/2)/terrain.step;
      if(!Number.isInteger(col)||!Number.isInteger(row))continue;
      const j=row*(terrain.segments+1)+col;
      const expected=new THREE.Vector3().fromBufferAttribute(baseNormals,j);
      const actual=new THREE.Vector3().fromBufferAttribute(normals,i);
      assert.ok(actual.distanceTo(expected)<1e-6);checked++;
    }
    assert.ok(checked>30,'the unchanged apron shares the course lighting');
  }finally{
    ground?.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
