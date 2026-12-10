import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {courseMapData,placeCourseMapSign} from '../src/course-map-sign.js';
import {createCourse} from '../src/course.js';
import {createGroundskeeperChair} from '../src/groundskeeper-chair.js';
import {createChampionshipLayout} from '../src/championship-course.js';

test('the hub board shows the full 18-hole championship and par before the keeper record',()=>{
  const course=createCourse(2731,'island'),data=courseMapData(course);
  assert.equal(data.holes.length,18);assert.equal(data.par,72);
  assert.deepEqual(data.holes.map(h=>[h.id,h.x,h.z,h.par]),createChampionshipLayout().holes.map(h=>[h.id,h.x,h.z,h.par]));
  assert.equal(data.record.holder,'The Groundskeeper');assert.equal(data.record.strokes,50);assert.equal(data.record.underPar,-22);
  assert.equal(data.record.scores.length,18);assert.equal(data.record.scores.reduce((a,b)=>a+b,0),50);
  assert.equal(courseMapData(createCourse(18072,'course18')).holes.length,18,'one active island must not reduce the board to one hole');
  for(const point of [data.tee,...data.holes]){
    assert.ok(point.x>data.bounds.minX&&point.x<data.bounds.maxX);assert.ok(point.z>data.bounds.minZ&&point.z<data.bounds.maxZ);
  }
});

test('the two wooden boards stand left of the keeper, face the tee and keep their posts grounded',()=>{
  const scene=new THREE.Scene(),chair=createGroundskeeperChair(),terrain={height:(x,z)=>2+x*.1-z*.05};
  chair.position.set(8,terrain.height(8,-2),-2);chair.rotation.y=-1.2;scene.add(chair);
  const tee={x:0,z:-1.25};terrain.tees=[tee];
  const course={name:'Island Course',terrain,holes:[{id:1,x:-80,z:-1.25,par:3}]};
  const sign=placeCourseMapSign(scene,chair,course,{texture:new THREE.Texture()});
  assert.equal(sign.parent,scene);const right=new THREE.Vector3(1,0,0).applyQuaternion(chair.quaternion);
  assert.ok(sign.position.clone().sub(chair.position).dot(right)<-1.9);
  const boards=sign.userData.boards;assert.equal(boards.length,2);
  assert.deepEqual(boards[0].userData.courseMap.holes.map(h=>h.id),[1,2,3,4,5,6,7,8,9]);
  assert.deepEqual(boards[1].userData.courseMap.holes.map(h=>h.id),[10,11,12,13,14,15,16,17,18]);
  assert.ok(boards[0].getWorldPosition(new THREE.Vector3()).distanceTo(boards[1].getWorldPosition(new THREE.Vector3()))>2.6,'the frames do not overlap');
  for(const board of boards){
    const centre=board.getWorldPosition(new THREE.Vector3()),toTee=new THREE.Vector3(tee.x-centre.x,0,tee.z-centre.z).normalize();
    const normal=new THREE.Vector3(0,0,1).applyQuaternion(board.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(normal.dot(toTee)>.99999,'each board aims toward the tee, not parallel with the porch');
    const frame=board.getObjectByName('Rounded solid wooden map frame');frame.geometry.computeBoundingBox();
    assert.ok(frame.geometry.boundingBox.max.z-frame.geometry.boundingBox.min.z>.14);
    const face=board.getObjectByName('Painted hole map and course record');assert.ok(face.position.z>frame.geometry.boundingBox.max.z);
    for(const post of board.children.filter(part=>part.name==='Round map sign post')){
      const bottom=new THREE.Vector3(0,-post.geometry.parameters.height/2,0);post.localToWorld(bottom);
      assert.ok(Math.abs(bottom.y-terrain.height(bottom.x,bottom.z)+.025)<1e-7);
    }
  }
  assert.equal(sign.userData.obstacles.length,6);assert.ok(sign.userData.clearing.radius>2.6);
  for(const obstacle of sign.userData.obstacles)assert.ok([obstacle.x,obstacle.y,obstacle.z,obstacle.rx,obstacle.ry,obstacle.rz].every(Number.isFinite));
  sign.userData.dispose();assert.equal(sign.parent,null);
});

test('each nine has its own par and keeper scores while retaining the full-course record',()=>{
  const front=courseMapData(null,0),back=courseMapData(null,1),all=courseMapData();
  assert.equal(front.name,'Front Nine');assert.equal(back.name,'Back Nine');
  assert.equal(front.par+back.par,all.par);assert.equal(front.record.strokes+back.record.strokes,50);
  for(const data of [front,back]){
    assert.equal(data.holes.length,9);assert.equal(data.record.scores.length,9);
    assert.equal(data.coursePar,72);assert.equal(data.record.courseStrokes,50);assert.equal(data.record.courseUnderPar,-22);
    assert.equal(data.record.underPar,data.record.strokes-data.par);
  }
});

test('maps without the groundskeeper do not receive a floating orphan board',()=>{
  assert.equal(placeCourseMapSign(new THREE.Scene(),null,{}),null);
});
