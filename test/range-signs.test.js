import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRangeSign } from '../src/range-signs.js';

test('distance sign faces the tee at placement and stays fixed as the camera moves around it',()=>{
  const sign=createRangeSign(25,{x:-25,z:-13,terrain:{height:()=>2}});
  const rotation=sign.quaternion.clone(),camera=new THREE.PerspectiveCamera();
  const normal=new THREE.Vector3(0,0,1).applyQuaternion(rotation);
  const towardTee=new THREE.Vector3(25,0,11.75).normalize();
  assert.ok(normal.distanceTo(towardTee)<1e-10);
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    camera.position.set(sign.position.x+Math.sin(angle)*5,i*3,sign.position.z+Math.cos(angle)*5);
    camera.lookAt(sign.position);camera.updateMatrixWorld();sign.updateMatrixWorld();
    assert.ok(sign.quaternion.equals(rotation));
    assert.equal(sign.rotation.x,0);assert.equal(sign.rotation.z,0);
  }
  assert.equal(sign.position.y,3.1);
});

test('sign has a thick solid board, low-poly wooden supports and a correctly oriented label',()=>{
  const sign=createRangeSign(150,{x:-150,z:-13,labelTexture:new THREE.Texture()});
  const frame=sign.getObjectByName('Thick clipped-corner wooden frame');frame.geometry.computeBoundingBox();
  const size=frame.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.ok(size.z>.15&&size.x>2);
  assert.equal(sign.children.filter(mesh=>mesh.name==='Tapered wooden post').length,2);
  assert.ok(sign.getObjectByName('Solid wooden back'));
  const label=sign.getObjectByName('Painted distance in game font');
  assert.ok(label.position.z>frame.geometry.boundingBox.max.z);
  assert.ok(sign.children.filter(mesh=>mesh.name!=='Painted distance in game font').every(mesh=>mesh.castShadow&&mesh.receiveShadow));
  const boardBounds=frame.geometry.boundingBox.clone().translate(frame.position);
  const face=sign.getObjectByName('Inset green sign board');face.geometry.computeBoundingBox();
  const frontSurface=face.position.z+face.geometry.boundingBox.max.z;
  for(const support of sign.children.filter(mesh=>['Tapered wooden post','Wooden post cap'].includes(mesh.name))){
    support.geometry.computeBoundingBox();
    const bounds=support.geometry.boundingBox.clone().translate(support.position);
    assert.ok(boardBounds.intersectsBox(bounds),'supports must connect inside the board');
    assert.ok(bounds.max.z<frontSurface,'supports must not poke through the sign face');
    if(support.name==='Wooden post cap')assert.ok(boardBounds.containsBox(bounds),'post caps stay inside the board');
  }
});
