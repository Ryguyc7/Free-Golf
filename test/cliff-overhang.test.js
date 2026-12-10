import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCourse} from '../src/course.js';
import {createCliffOverhangGeometry,withCliffOverhang} from '../src/cliff-overhang.js';
import {pondCliffRadius} from '../src/cliff-rock.js';
import {createCliffOutcrops} from '../src/cliff-outcrops.js';

function pointAt(pond,angle,target){
  const dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;let low=0,high=2;
  for(let j=0;j<40;j++){const middle=(low+high)/2;if(pondCliffRadius(pond.x+dx*middle,pond.z+dz*middle,pond)<target)low=middle;else high=middle;}
  const radius=(low+high)/2;
  return {x:pond.x+dx*radius,z:pond.z+dz*radius};
}

test('the grassy overhang and its walking/ball surface use the exact same triangles',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex}),geometry=createCliffOverhangGeometry(terrain);
    const material=new THREE.MeshBasicMaterial(),mesh=new THREE.Mesh(geometry.top,material),ray=new THREE.Raycaster();mesh.updateMatrixWorld(true);
    assert.ok(geometry.top.attributes.position.count<35000,'only the local cliff edge is refined');
    for(const {pond,lips,angles} of terrain.cliffOverhangs)for(let i=0;i<96;i++)for(const fraction of [.06,.2,.5,.8,.97]){
      const angle=(i+.37)/96*Math.PI*2,sector=angles.findLastIndex(a=>a<=angle);
      const lip=Math.max(lips[sector].radius,lips[(sector+1)%lips.length].radius);
      const radius=lip+(1.38-lip)*fraction;
      const {x,z}=pointAt(pond,angle,radius),sample=terrain.sample(x,z);
      ray.set(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObject(mesh)[0];
      assert.ok(hit&&sample.cliffCap,'continuous grass reaches the actual lip');
      assert.ok(Math.abs(hit.point.y-sample.height)<1e-5,'the rendered cap and collision height agree');
      assert.ok(Math.abs(hit.face.normal.y-sample.ny)<1e-5);
      assert.ok(Number.isFinite(sample.height),'the fitted lip has a solid walking surface');
    }
    geometry.top.dispose();geometry.soil.dispose();material.dispose();
  }
});

test('the dirt underside joins the grass without a seam and returns inland into the stone',()=>{
  const {terrain}=createCourse(18072,'course18',{holeIndex:1});
  for(const field of terrain.cliffOverhangs){
    const segments=field.sectors.length;
    for(let i=0;i<segments;i++){
      assert.deepEqual(field.top.slice(i*3,i*3+3),field.soil.slice(i*3,i*3+3),'soil starts at the grass lip');
      const last=field.soil.length-segments*3+i*3;
      assert.ok(field.soil[last+1]<field.soil[i*3+1]-2.9);
      assert.ok(pondCliffRadius(field.soil[last],field.soil[last+2],field.pond)>1.29,'the bottom returns back into the wall');
    }
  }
  const rocks=createCliffOutcrops(terrain),matrix=new THREE.Matrix4(),vertex=new THREE.Vector3();
  for(const mesh of rocks.children)for(let instance=0;instance<mesh.count;instance++){
    mesh.getMatrixAt(instance,matrix);
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      vertex.fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(matrix);
      assert.ok(vertex.y<terrain.landHeight(vertex.x,vertex.z)-.74,'no stone top protrudes through the grass shelf');
      const floor=terrain.sample(vertex.x,vertex.z);
      if(floor.cliffCap)assert.ok(vertex.y<floor.height-.04,'grass covers the fitted stone crowns');
    }
  }
  rocks.userData.dispose();
});

test('the entire walkable top of every cliff rock is covered by a smooth continuous turf cap',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex});
    for(const field of terrain.cliffOverhangs)for(let i=0;i<field.lips.length;i++){
      const a=field.lips[i],b=field.lips[(i+1)%field.lips.length],c=field.lips[(i+2)%field.lips.length];
      assert.ok(Math.abs(a.radius-b.radius)<.012,'the outline has no radial spikes');
      assert.ok(Math.abs(a.height-b.height)<.10,'no sudden height wall between neighbouring rocks');
      assert.ok(Math.abs(a.height-2*b.height+c.height)<.025,'the cap rounds off height transitions');
      const [x,,z]=field.top.slice(i*3,i*3+3);
      assert.ok(Math.abs(pondCliffRadius(x,z,field.pond)-a.radius)<1e-7,'curved rings cannot fold due to an unconverged warp');
    }
    const rocks=createCliffOutcrops(terrain),matrix=new THREE.Matrix4(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),point=new THREE.Vector3();
    let checked=0;
    for(const mesh of rocks.children)for(let instance=0;instance<mesh.count;instance++){
      mesh.getMatrixAt(instance,matrix);
      for(let i=0;i<mesh.geometry.index.count;i+=3){
        const p=mesh.geometry.attributes.position,indices=mesh.geometry.index;
        a.fromBufferAttribute(p,indices.getX(i)).applyMatrix4(matrix);b.fromBufferAttribute(p,indices.getX(i+1)).applyMatrix4(matrix);c.fromBufferAttribute(p,indices.getX(i+2)).applyMatrix4(matrix);
        if(b.clone().sub(a).cross(c.clone().sub(a)).normalize().y<=.5)continue;
        for(const weights of [[.8,.1,.1],[.1,.8,.1],[.1,.1,.8],[1/3,1/3,1/3]]){
          point.copy(a).multiplyScalar(weights[0]).addScaledVector(b,weights[1]).addScaledVector(c,weights[2]);
          const floor=terrain.sample(point.x,point.z);
          assert.ok(floor.cliffCap||terrain.ponds.every(pond=>pondCliffRadius(point.x,point.z,pond)>=1.379),'even the front of an upper rock face is underneath grass');
          assert.ok(floor.height>point.y+.025,'stone cannot break through the turf');checked++;
        }
      }
    }
    assert.ok(checked>1000,'cover entire faces, not just their highest point');rocks.userData.dispose();
  }
});

test('maps without pond cliffs retain their original terrain surface',()=>{
  const terrain={ponds:[],height:()=>3};assert.equal(withCliffOverhang(terrain),terrain);
  assert.equal(createCliffOverhangGeometry(terrain),null);
});

test('the rounded underside seals the grass to the stone around the entire rim',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex}),root=createCliffOutcrops(terrain),geometry=createCliffOverhangGeometry(terrain);
    const material=new THREE.MeshBasicMaterial();root.add(new THREE.Mesh(geometry.soil,material));root.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(),direction=new THREE.Vector3();
    for(const field of terrain.cliffOverhangs)for(let i=0;i<field.angles.length;i+=2){
      const angle=field.angles[i],lip=field.lips[i],p=pointAt(field.pond,angle,lip.radius-.035);
      direction.set(Math.cos(angle)*field.pond.rx,0,Math.sin(angle)*field.pond.rz).normalize();
      for(const depth of [.04,.15,.4,.8,1.5]){
        ray.set(new THREE.Vector3(p.x,lip.height-depth,p.z),direction);ray.far=Math.max(field.pond.rx,field.pond.rz)*.5;
        assert.ok(ray.intersectObject(root,true).length,`no opening under the lip: hole ${holeIndex+1}, sector ${i}, depth ${depth}`);
      }
    }
    root.userData.dispose();geometry.top.dispose();material.dispose();
  }
});
