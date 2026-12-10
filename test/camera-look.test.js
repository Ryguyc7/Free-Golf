import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyPlayerLook, CAMERA_PITCH_LIMIT } from '../src/camera-look.js';

test('first-person look reaches straight up and down while keeping yaw stable at either pole',()=>{
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera();player.add(camera);
  for(const [mouseY,y] of [[-100000,1],[100000,-1]]){
    applyPlayerLook(player,camera,0,mouseY);
    assert.equal(camera.rotation.x,y*CAMERA_PITCH_LIMIT);
    for(let i=0;i<20;i++)applyPlayerLook(player,camera,80,mouseY);
    player.updateMatrixWorld(true);const direction=camera.getWorldDirection(new THREE.Vector3());
    assert.ok(direction.y*y>.999999);assert.ok(camera.quaternion.toArray().every(Number.isFinite));
    applyPlayerLook(player,camera,0,y*10);
    assert.ok(Math.abs(camera.rotation.x)<CAMERA_PITCH_LIMIT,'opposite input immediately moves away from the limit');
  }
});
