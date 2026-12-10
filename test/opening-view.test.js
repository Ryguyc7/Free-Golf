import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { openingTeeSignView,applyOpeningTeeSignView } from '../src/tee-title-sign.js';
import { EYE_HEIGHT } from '../src/club-pose.js';
import { createCourse } from '../src/course.js';

test('the opening camera stands in front of the sign, grounded, with the logo centered slightly above eye line',()=>{
  for(const map of ['island','fairway'])for(const seed of [73,42,241]){
    const {terrain}=createCourse(seed,map),sign=new THREE.Group();
    sign.position.set(8.5,terrain.height(8.5,-1.25),-1.25);sign.rotation.y=-Math.PI/2;sign.scale.setScalar(.7);
    const logo=new THREE.Object3D();logo.name='Free Golf logo';logo.position.set(0,2.2725,.115);sign.add(logo);
    const view=openingTeeSignView(sign,terrain),player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,1920/917,.025,750);
    player.position.copy(view.position);player.rotation.y=view.yaw;player.add(camera);camera.position.y=EYE_HEIGHT;camera.rotation.x=view.pitch;
    player.updateMatrixWorld(true);
    assert.equal(view.position.y,terrain.height(view.position.x,view.position.z));
    assert.ok(Math.abs(view.yaw+Math.PI/2)<1e-8);
    assert.ok(view.position.x>3&&view.position.x<4.5);
    const point=logo.getWorldPosition(new THREE.Vector3()).project(camera);
    assert.ok(Math.abs(point.x)<1e-8);assert.ok(point.y>.1&&point.y<.25);
    assert.ok(point.z>-1&&point.z<1);
  }
});

test('returning to the playground restores the opening sign framing after a different camera view',()=>{
  const terrain={height:()=>1},sign=new THREE.Group(),logo=new THREE.Object3D();
  sign.position.set(8.5,1,-1.25);sign.rotation.y=-Math.PI/2;sign.scale.setScalar(.7);
  logo.name='Free Golf logo';logo.position.set(0,2.2725,.115);sign.add(logo);
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,16/9,.025,750);player.add(camera);
  const first=applyOpeningTeeSignView(sign,terrain,player,camera);
  player.position.set(-100,20,70);player.rotation.set(.2,2,.1);
  camera.position.set(.4,1.1,-.3);camera.rotation.set(-1.2,.5,.3);
  const returned=applyOpeningTeeSignView(sign,terrain,player,camera);
  assert.ok(returned.position.equals(first.position));
  const point=logo.getWorldPosition(new THREE.Vector3()).project(camera);
  assert.ok(Math.abs(point.x)<1e-8&&point.y>.1&&point.y<.25,'the Free Golf logo returns to the same opening framing');
  assert.equal(camera.position.y,EYE_HEIGHT);
  assert.equal(applyOpeningTeeSignView(null,terrain,player,camera),null,'round islands keep their tee camera');
});
