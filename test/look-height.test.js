import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose, STANCE_PITCH } from '../src/club-pose.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall } from '../src/club-collision.js';
import { BALL_RADIUS, CLUBS, FIXED_STEP, createBall, strikeWithClub } from '../src/physics.js';

const material=new THREE.MeshStandardMaterial();
const materials={metal:material,dark:material,shaft:material,rubber:material};
const rigs=Object.fromEntries(Object.entries(CLUBS).map(([id,profile])=>{
  const rig=createClubRig(profile,materials);return [id,{rig,collider:createClubCollider(rig)}];
}));

function swing(id,look=0){
  const profile=CLUBS[id],{rig,collider}=rigs[id];
  const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile),ball=createBall(0,-pose.addressDistance);
  motion.updatePose();pose.reset(motion,pose.stancePitch+look);
  const rotation=()=>pose.rotation.clone().multiply(rig.head.quaternion);
  motion.grab();motion.move(-150,0);
  let groundDepth=0;
  for(let i=0;i<100;i++){
    const from=new THREE.Vector3(pose.head.x,pose.head.y,pose.head.z),fromRotation=rotation();
    motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch+look,FIXED_STEP);
    groundDepth=Math.max(groundDepth,pose.groundDepth);
    const contact=sweepClubBall({collider,from,to:new THREE.Vector3(pose.head.x,pose.head.y,pose.head.z),
      fromRotation,toRotation:rotation(),ballFrom:ball,dt:FIXED_STEP});
    if(contact){
      strikeWithClub(ball,contact.velocity,id,1,{contactNormal:contact.normal,isFace:contact.localNormal.x<-.75});
      return {contact,groundDepth,ball};
    }
  }
  return {contact:null,groundDepth,ball};
}

test('default downward aim contacts the face rather than the bottom edge on every club',()=>{
  for(const id of Object.keys(CLUBS)){
    const {contact,groundDepth}=swing(id);
    assert.ok(contact,id);
    assert.ok(Math.abs(contact.localPoint.y)<.035,id);
    assert.ok(contact.localNormal.x<-.99,id);
    assert.equal(groundDepth,0,id);
  }
});

test('higher aim can top the ball; lower aim measures turf depth without slowing the swing',()=>{
  const clean=swing('driver'),top=swing('driver',.28),chunk=swing('driver',-.2);
  assert.ok(top.contact&&chunk.contact);
  assert.ok(top.contact.localPoint.y<clean.contact.localPoint.y-.05);
  assert.ok(top.ball.vy<=clean.ball.vy+.001);
  assert.equal(top.ball.shotShape,'Deflection');
  assert.equal(top.ball.y,BALL_RADIUS);
  assert.ok(chunk.groundDepth>.04);
  assert.ok(chunk.contact.velocity.length()>clean.contact.velocity.length()*.8);
  const heavyChunk=swing('iron7',-.2);
  assert.ok(heavyChunk.groundDepth>.05);
  assert.equal(heavyChunk.contact,null);
});
