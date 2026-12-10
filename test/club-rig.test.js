import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createClubRig } from '../src/club-rig.js';
import { CLUBS, CLUB_ORDER } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose, EYE_HEIGHT } from '../src/club-pose.js';

const material = new THREE.MeshStandardMaterial();
const materials = { metal:material, dark:material, shaft:material, rubber:material };
const up = new THREE.Vector3(0,1,0);
const relativeTo = (part,head) => head.matrixWorld.clone().invert().multiply(part.matrixWorld);
const nearMatrix = (actual,expected) => actual.elements.forEach((value,index)=>assert.ok(Math.abs(value-expected.elements[index])<1e-10));

test('compact clubs have shorter real shafts and stay below the golfer face at address',()=>{
  for(const profile of Object.values(CLUBS)){
    const rig=createClubRig(profile,materials),motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    assert.ok(profile.length>=.45&&profile.length<=.64);
    rig.root.position.copy(pose.head);rig.root.quaternion.copy(pose.rotation);rig.root.updateMatrixWorld(true);
    const grip=rig.grip.getWorldPosition(new THREE.Vector3());
    // Judge the waist-level grip against the shorter golfer's proportions,
    // rather than reserving the old tall stance's fixed 60 cm eye clearance.
    assert.ok(grip.y<EYE_HEIGHT*.55&&grip.y>.48,profile.name);
    assert.ok(grip.distanceTo(rig.head.getWorldPosition(new THREE.Vector3()))<.76,profile.name);
  }
  assert.ok(CLUBS.driver.length>CLUBS.iron5.length&&CLUBS.iron5.length>CLUBS.iron7.length);
  assert.ok(CLUBS.iron7.length>CLUBS.wedge.length&&CLUBS.wedge.length>CLUBS.putter.length);
});

test('every club stays rigid through backswing, follow-through, tilt, lift and looking',()=>{
  for(const id of CLUB_ORDER) {
    const profile=CLUBS[id],rig=createClubRig(profile,materials);
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    rig.root.updateMatrixWorld(true);
    const shaftRelative=relativeTo(rig.shaft,rig.head),gripRelative=relativeTo(rig.grip,rig.head);
    for(const angle of [-2.75,-1,0,1,2.75])for(const pitch of [-1.35,-.78,.3])for(const face of [-.2,0,.2]) {
      motion.channels.angle.value=angle;
      motion.channels.tilt.value=angle*.1;
      motion.channels.lift.value=.3;
      motion.updatePose();pose.reset(motion,pitch);
      pose.update(motion,pitch,0,face);
      rig.root.position.set(pose.head.x,pose.head.y,pose.head.z);
      rig.root.quaternion.copy(pose.rotation);
      rig.root.updateMatrixWorld(true);
      nearMatrix(relativeTo(rig.shaft,rig.head),shaftRelative);
      nearMatrix(relativeTo(rig.grip,rig.head),gripRelative);
      assert.ok(rig.head.getWorldPosition(new THREE.Vector3()).distanceTo(rig.root.position)<1e-10);
    }
  }
});

test('vertical swing input tilts every complete club around its actual fixed grip',()=>{
  for(const id of CLUB_ORDER)for(const pitch of [-1.1,-.9,-.3])for(const face of [-.2,0,.2]){
    const profile=CLUBS[id],rig=createClubRig(profile,materials);
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    motion.channels.lift.value=.65;motion.updatePose();pose.reset(motion,pitch);pose.update(motion,pitch,0,face);
    const hand=new THREE.Vector3(pose.hand.x,pose.hand.y,pose.hand.z);
    for(const tilt of [-.35,0,.35]){
      motion.channels.tilt.value=tilt;motion.updatePose();pose.update(motion,pitch,0,face);
      rig.root.position.set(pose.head.x,pose.head.y,pose.head.z);rig.root.quaternion.copy(pose.rotation);rig.root.updateMatrixWorld(true);
      assert.ok(rig.grip.getWorldPosition(new THREE.Vector3()).distanceTo(hand)<1e-9,id);
      assert.ok(Math.abs(rig.shaft.geometry.parameters.height-profile.length)<1e-10,id);
    }
  }
});

test('the hosel and fixed-length shaft share one continuous axis on every club',()=>{
  for(const id of CLUB_ORDER) {
    const profile=CLUBS[id],rig=createClubRig(profile,materials);
    rig.root.updateMatrixWorld(true);
    const neck=rig.head.getObjectByName('hosel');
    const neckAxis=up.clone().applyQuaternion(neck.getWorldQuaternion(new THREE.Quaternion()));
    const shaftAxis=up.clone().applyQuaternion(rig.shaft.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(neckAxis.distanceTo(shaftAxis)<1e-10,id);
    const socket=new THREE.Vector3(0,.12,0).applyMatrix4(neck.matrixWorld);
    const shaftBottom=new THREE.Vector3(0,-profile.length/2,0).applyMatrix4(rig.shaft.matrixWorld);
    const shaftTop=new THREE.Vector3(0,profile.length/2,0).applyMatrix4(rig.shaft.matrixWorld);
    assert.ok(socket.distanceTo(shaftBottom)<1e-10,id);
    assert.ok(Math.abs(shaftBottom.distanceTo(shaftTop)-profile.length)<1e-10,id);
  }
});

test('rigid assembly preserves the striking face loft and intentional face angle',()=>{
  for(const id of CLUB_ORDER)for(const face of [-.2,0,.2]) {
    const profile=CLUBS[id],rig=createClubRig(profile,materials);
    rig.root.rotation.y=-face;rig.root.updateMatrixWorld(true);
    const normal=new THREE.Vector3(-1,0,0).applyQuaternion(rig.head.getWorldQuaternion(new THREE.Quaternion()));
    const reference=new THREE.Vector3(-1,0,0).applyEuler(new THREE.Euler(0,-face,-THREE.MathUtils.degToRad(profile.loft),'YXZ'));
    assert.ok(normal.distanceTo(reference)<1e-10,id);
  }
});
