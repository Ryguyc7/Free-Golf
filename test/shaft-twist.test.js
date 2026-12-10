import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLUBS } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose, STANCE_PITCH } from '../src/club-pose.js';
import { createClubRig } from '../src/club-rig.js';

const material=new THREE.MeshStandardMaterial();
const materials={metal:material,dark:material,shaft:material,rubber:material};
const up=new THREE.Vector3(0,1,0);

test('face adjustment twists every club around a stationary shaft and grip in any stance',()=>{
  for(const profile of Object.values(CLUBS)){
    const rig=createClubRig(profile,materials),motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    motion.channels.lift.value=1; // Keep this axis test clear of ground correction.
    for(const swing of [-1,0,1])for(const tilt of [-.3,0,.3])for(const pitch of [STANCE_PITCH,-.3,.3]){
      motion.channels.angle.value=swing;motion.channels.tilt.value=tilt;motion.updatePose();pose.reset(motion,pitch);
      const place=angle=>{
        pose.update(motion,pitch,0,angle);
        rig.root.position.set(pose.head.x,pose.head.y,pose.head.z);rig.root.quaternion.copy(pose.rotation);rig.root.updateMatrixWorld(true);
        return {
          grip:rig.grip.getWorldPosition(new THREE.Vector3()),
          bottom:new THREE.Vector3(0,-profile.length/2,0).applyMatrix4(rig.shaft.matrixWorld),
          top:new THREE.Vector3(0,profile.length/2,0).applyMatrix4(rig.shaft.matrixWorld),
          axis:up.clone().applyQuaternion(rig.shaft.getWorldQuaternion(new THREE.Quaternion())),
          normal:new THREE.Vector3(-1,0,0).applyQuaternion(rig.head.getWorldQuaternion(new THREE.Quaternion())),
        };
      };
      const square=place(0);
      for(const angle of [-.49,.49]){
        const twisted=place(angle);
        for(const key of ['grip','bottom','top','axis'])assert.ok(twisted[key].distanceTo(square[key])<1e-9,`${profile.name}: ${key}`);
        const expected=square.normal.clone().applyAxisAngle(square.axis,-angle);
        assert.ok(twisted.normal.distanceTo(expected)<1e-9,profile.name);
      }
      assert.ok(place(0).normal.distanceTo(square.normal)<1e-9);
    }
  }
});

test('Q closes and E opens the face while X can restore square',()=>{
  for(const profile of Object.values(CLUBS)){
    const rig=createClubRig(profile,materials),motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    motion.channels.angle.value=0;motion.channels.lift.value=.3;motion.updatePose();pose.reset(motion);
    const face=angle=>{
      pose.update(motion,STANCE_PITCH,0,angle);
      return new THREE.Vector3(-1,0,0).applyQuaternion(rig.head.quaternion).applyQuaternion(pose.rotation);
    };
    const square=face(0),closed=face(-.2),open=face(.2);
    assert.ok(closed.z>square.z&&open.z<square.z,profile.name);
    assert.ok(face(0).distanceTo(square)<1e-10);
  }
});
