import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSceneryFromLayout } from '../src/scenery.js';
import { createLeafGeometry } from '../src/scenery-shapes.js';

test('distant foliage reuses the same leaf positions and crown outline with fewer small lobes',()=>{
  const near=createLeafGeometry(),far=createLeafGeometry({detailed:false});
  const key=(points,i)=>[points.getX(i),points.getY(i),points.getZ(i)].join(',');
  const nearPoints=near.attributes.position,farPoints=far.attributes.position;
  const vertices=new Set(Array.from({length:nearPoints.count},(_,i)=>key(nearPoints,i)));
  for(let i=0;i<farPoints.count;i++)assert.ok(vertices.has(key(farPoints,i)),'far leaves stay in the existing leaf clusters');
  near.computeBoundingBox();far.computeBoundingBox();
  assert.ok(near.boundingBox.min.distanceTo(far.boundingBox.min)<.01);
  assert.ok(near.boundingBox.max.distanceTo(far.boundingBox.max)<.01);
  assert.ok(farPoints.count<nearPoints.count*.6);
  near.dispose();far.dispose();
});

test('full tree detail remains during elevated views and only simplifies very far away without boundary flicker',()=>{
  const root=createSceneryFromLayout({trees:[{x:0,y:0,z:0,species:'oak',scale:1,rotation:.3,seed:.5,trunkHeight:4.9,radius:.29}],rocks:[]});
  root.updateMatrixWorld(true);
  const crown=root.getObjectByName('Angular broadleaf crown 1'),camera=new THREE.PerspectiveCamera(72,16/9,.025,950);
  const atDistance=distance=>{
    camera.position.copy(crown.boundingSphere.center).add(new THREE.Vector3(0,0,crown.boundingSphere.radius+distance));
    camera.updateMatrixWorld();root.userData.updateFoliage(camera,1/60);return crown.geometry.userData.foliageDetail;
  };
  camera.position.set(0,90,120);camera.updateMatrixWorld();root.userData.updateFoliage(camera,1/60);
  assert.equal(crown.geometry.userData.foliageDetail,'layered');
  assert.equal(atDistance(200),'layered');
  assert.equal(atDistance(265),'distant');
  assert.equal(atDistance(240),'distant');
  assert.equal(atDistance(210),'layered');
  assert.equal(atDistance(240),'layered');
});
