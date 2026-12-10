import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCupInterior } from '../src/cup-interior.js';
import { CUP } from '../src/cup.js';
import { GRASS_COLORS } from '../src/grass-surface.js';

test('the visual well leaves the opening clear and ends black beyond the physical cup',()=>{
  const original={...CUP},root=createCupInterior(original);
  const wall=root.getObjectByName('Recessed cup wall'),end=root.getObjectByName('Cup floor');
  assert.deepEqual(original,{...CUP});
  assert.equal(wall.geometry.parameters.openEnded,true);
  const bevel=root.getObjectByName('Rounded recessed cup lip');
  assert.ok(bevel);
  assert.equal(wall.geometry.parameters.radiusTop,CUP.radius*.94);
  assert.ok(wall.geometry.parameters.radiusBottom<wall.geometry.parameters.radiusTop);
  assert.ok(Math.abs(wall.position.y+wall.geometry.parameters.height/2+CUP.radius*.18)<1e-12);
  bevel.geometry.computeBoundingBox();
  assert.ok(bevel.geometry.boundingBox.max.y<0&&bevel.geometry.boundingBox.max.y>-.0001);
  assert.ok(Math.abs(bevel.geometry.boundingBox.min.y+CUP.radius*.18)<1e-7);
  assert.ok(Math.abs(bevel.geometry.boundingBox.min.x+CUP.radius+.0015)<1e-7);
  assert.ok(end.position.y<-CUP.depth*4);
  assert.equal(end.material.color.getHex(),0);
  assert.equal(end.material.toneMapped,false);
  assert.equal(wall.material.side,THREE.BackSide);
  assert.equal(wall.material.isMeshStandardMaterial,true,'earth walls follow the scene lighting');
  const colors=wall.geometry.attributes.color;
  const top=new THREE.Color().fromBufferAttribute(colors,0),bottom=new THREE.Color().fromBufferAttribute(colors,colors.count-1);
  assert.ok(top.r>.2&&top.r>top.b,'warm soil is visible just inside the opening');
  assert.equal(bottom.getHex(),0,'the lower wall fades completely into the deep well');
  assert.ok(root.children.every(part=>part.isMesh&&!part.isLight));
  assert.equal(root.children.length,3,'beveled lip, recessed wall and black termination only');
});

test('the rim matches the green and responds to lighting without a white emissive border',()=>{
  const root=createCupInterior(CUP),lip=root.getObjectByName('Rounded recessed cup lip');
  assert.equal(lip.material.isMeshStandardMaterial,true);assert.equal(lip.material.emissive.getHex(),0);
  assert.equal(lip.material.roughness,1);assert.equal(lip.receiveShadow,true);
  const edge=new THREE.Color().fromBufferAttribute(lip.geometry.attributes.color,0);
  const grass=new THREE.Color(GRASS_COLORS.green);
  assert.ok(Math.hypot(edge.r-grass.r,edge.g-grass.g,edge.b-grass.b)<.003);
  assert.ok(root.children.every(part=>part.position.y<=0),'nothing floats above the turf as an outline');
});
