import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInfiniteTerrain } from '../src/infinite-terrain.js';
import { createCourse } from '../src/course.js';
import { recenterGrassGround } from '../src/grass.js';

test('infinite hills are seeded, remain finite far away and report their actual triangle slopes',()=>{
  const terrain=createInfiniteTerrain(73),same=createInfiniteTerrain(73),other=createInfiniteTerrain(42);
  let differs=false;
  for(const [x,z] of [[-73.1,42.3],[1803.1,-2402.4],[-100003.1,200002.3]]){
    const sample=terrain.sample(x,z);
    assert.ok(Number.isFinite(sample.height));assert.equal(sample.height,same.height(x,z));
    differs||=Math.abs(sample.height-other.height(x,z))>.1;
    assert.ok(Math.abs(Math.hypot(sample.nx,sample.ny,sample.nz)-1)<1e-10);
    assert.ok(Math.abs((terrain.height(x+.0001,z)-sample.height)/.0001-sample.slopeX)<1e-6);
    assert.ok(Math.abs((terrain.height(x,z+.0001)-sample.height)/.0001-sample.slopeZ)<1e-6);
  }
  assert.ok(differs);
});

test('recentered fairway triangles keep matching collisions without moving the world-anchored bunker',()=>{
  const {terrain}=createCourse(73,'fairway');
  const geometry=new THREE.PlaneGeometry(terrain.size,terrain.size,terrain.segments,terrain.segments);
  geometry.rotateX(-Math.PI/2);
  const ground=new THREE.Mesh(geometry),child=new THREE.Object3D();ground.add(child);
  const positions=geometry.attributes.position,index=geometry.index;
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  try{
    for(const focus of [{x:640,z:-400},{x:-550,z:300},{x:1900,z:-2400}]){
      recenterGrassGround(ground,terrain,focus);ground.updateMatrixWorld(true);
      assert.ok(child.getWorldPosition(a).length()<1e-6);
      for(let i=0;i<index.count;i+=3273){
        a.fromBufferAttribute(positions,index.getX(i));b.fromBufferAttribute(positions,index.getX(i+1));c.fromBufferAttribute(positions,index.getX(i+2));
        const centre=a.add(b).add(c).divideScalar(3).add(ground.position);
        assert.ok(Math.abs(centre.y-terrain.height(centre.x,centre.z))<1e-5);
      }
      const version=positions.version;
      recenterGrassGround(ground,terrain,focus);assert.equal(positions.version,version);
    }
  }finally{geometry.dispose();ground.material.dispose();}
});
