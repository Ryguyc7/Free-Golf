import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {FreeLookCamera,HEAD_TURN_LIMIT} from '../src/free-look-camera.js';
import {CAMERA_PITCH_LIMIT,applyPlayerLook} from '../src/camera-look.js';

function setup(){
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72),club=new THREE.Group();
  scene.add(player);player.add(camera,club);player.position.set(4,2,-7);player.rotation.y=.6;
  camera.position.set(.01,1.65,.02);camera.rotation.set(-1.03,0,.005);
  return {scene,player,camera,club,look:new FreeLookCamera(scene,player,camera,club,{height:()=>0})};
}
const settle=(look,count=120)=>{for(let i=0;i<count;i++)look.update(1/60);};

test('holding turns only the head at eye level without moving the body, club, or aim',()=>{
  const {player,camera,club,look}=setup(),position=player.position.clone(),body=player.quaternion.clone();
  const eye=camera.position.clone(),view=camera.quaternion.clone(),clubPose=club.matrix.clone(),pitch=camera.rotation.x;
  look.open();look.update(1/60);
  assert.equal(camera.parent,player);assert.equal(club.visible,true);
  assert.ok(camera.quaternion.angleTo(view)<1e-7,'holding alone does not change the view');
  look.look(500,-200);settle(look);
  assert.ok(camera.quaternion.angleTo(view)>.5);assert.equal(look.aimPitch,pitch);
  assert.deepEqual(camera.position,eye);assert.equal(camera.fov,72);
  assert.deepEqual(player.position,position);assert.ok(player.quaternion.angleTo(body)<1e-7);
  assert.deepEqual(club.matrix,clubPose);
});

test('release smoothly returns to the exact original view while walking stays in place',()=>{
  const {player,camera,club,look}=setup(),eye=camera.position.clone(),view=camera.quaternion.clone();
  look.open();look.look(700,-200);settle(look);player.position.add(new THREE.Vector3(3,1,-2));
  const walkingPosition=player.position.clone(),before=camera.quaternion.clone(),distance=before.angleTo(view);
  look.release();look.update(1/60);
  assert.equal(look.active,true);assert.ok(camera.quaternion.angleTo(view)<distance);
  assert.ok(camera.quaternion.angleTo(before)>0.01);assert.ok(camera.quaternion.angleTo(view)>.1,'return is animated');
  settle(look);assert.equal(look.active,false);assert.equal(camera.parent,player);assert.equal(club.visible,true);
  assert.deepEqual(camera.position,eye);assert.ok(camera.quaternion.angleTo(view)<1e-7);
  assert.deepEqual(player.position,walkingPosition,'return does not teleport the player');
});

test('re-holding preserves the original aim and starts from the current return pose',()=>{
  const {camera,look}=setup(),view=camera.quaternion.clone(),pitch=camera.rotation.x;
  look.open();look.look(-400,100);settle(look);look.release();look.update(.08);
  const before=camera.quaternion.clone();look.open();look.update(1/60);
  assert.ok(camera.quaternion.angleTo(before)<1e-7);assert.equal(look.aimPitch,pitch);
  look.reset();look.reset();assert.ok(camera.quaternion.angleTo(view)<1e-7);
});

test('head rotation uses normal mouse directions and stays clear of pitch flips',()=>{
  const {player,camera,look}=setup();look.open();look.look(100,100);
  assert.ok(look.yaw<0);assert.ok(look.pitch<look.saved.aimPitch);
  look.look(1e6,-1e6);settle(look);
  assert.equal(look.yaw,-HEAD_TURN_LIMIT);assert.equal(look.pitch,CAMERA_PITCH_LIMIT);
  look.look(-2e6,2e6);settle(look);
  assert.equal(look.yaw,HEAD_TURN_LIMIT);assert.equal(look.pitch,-CAMERA_PITCH_LIMIT);
  look.release();settle(look);const pitch=camera.rotation.x,yaw=player.rotation.y;
  applyPlayerLook(player,camera,10,10);
  assert.ok(player.rotation.y<yaw&&camera.rotation.x<pitch,'normal look remains uninverted after returning');
});

test('head return easing is frame-rate independent and never changes the lens',()=>{
  const results=[];
  for(const hz of [30,60,180]){
    const {camera,look}=setup();look.open();look.look(-500,150);settle(look);
    look.release();for(let i=0;i<hz/5;i++)look.update(1/hz);
    assert.equal(camera.fov,72);results.push(camera.quaternion.clone());
  }
  assert.ok(results[0].angleTo(results[1])<1e-7&&results[0].angleTo(results[2])<1e-7);
});
