import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createClouds } from '../src/clouds.js';
import { CloudMotion } from '../src/cloud-motion.js';
import { CLOUD_COUNT, CLOUD_SKY_RADIUS, CLOUD_ANGULAR_GAP, cloudAngularSeparation, createCloudLayout } from '../src/cloud-layout.js';

const clouds=createClouds(new THREE.Vector3(-1,1,0).normalize());
function checkSpacing(){
  for(let i=0;i<clouds.length;i++)for(let j=0;j<i;j++){
    const a=clouds[i],b=clouds[j];
    assert.ok(cloudAngularSeparation(a.position,b.position)>=a.userData.angularRadius+b.userData.angularRadius+CLOUD_ANGULAR_GAP-1e-6,'complete silhouettes have a visible angular gap');
  }
}

test('the cloud field fills the middle and overhead sky as well as the horizon',()=>{
  assert.equal(clouds.length,CLOUD_COUNT);
  assert.ok(clouds.filter(c=>c.position.y>35).length>=24);
  assert.ok(clouds.some(c=>c.position.y>320),'overhead clouds remain present');
  for(let sector=0;sector<8;sector++)assert.ok(clouds.some(c=>c.position.y>0&&Math.floor(((Math.atan2(c.position.z,c.position.x)+Math.PI)/(Math.PI*2))*8)===sector));
  for(const cloud of clouds){
    assert.ok(Math.abs(cloud.position.length()-CLOUD_SKY_RADIUS)<1e-6);
    const vertices=cloud.geometry.attributes.position,point=new THREE.Vector3();
    cloud.updateMatrix();
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(cloud.matrix);
      assert.ok(cloudAngularSeparation(point,cloud.position)<=cloud.userData.angularRadius+1e-6,'every actual mesh vertex fits inside its protected silhouette');
    }
  }
  checkSpacing();
});

test('cloud outlines cannot overlap through hours of changing wind',()=>{
  const motion=new CloudMotion(clouds);
  for(let i=0;i<180;i++){
    motion.update(60,{x:Math.sin(i*.4)*18,z:Math.cos(i*.3)*15},{storm:1});checkSpacing();
  }
});

test('angular clearance rejects separated clouds sharing the same view direction',()=>{
  assert.ok(cloudAngularSeparation({x:0,y:80,z:40},{x:0,y:240,z:120})<1e-7);
  const families=[{size:32,radius:1.2},{size:47,radius:1.4}];
  for(const seed of [1,42,9331]){
    const layout=createCloudLayout(families,{seed});assert.ok(layout.length>=48&&layout.length<=CLOUD_COUNT,'crowded families keep gaps rather than forcing overlaps');
    assert.deepEqual(layout,createCloudLayout(families,{seed}));
    for(let i=0;i<layout.length;i++)for(let j=0;j<i;j++)assert.ok(cloudAngularSeparation(layout[i],layout[j])>=layout[i].angularRadius+layout[j].angularRadius+CLOUD_ANGULAR_GAP-1e-6);
  }
});
