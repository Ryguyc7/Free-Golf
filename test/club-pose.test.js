import test from 'node:test';
import assert from 'node:assert/strict';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose, STANCE_PITCH, EYE_HEIGHT } from '../src/club-pose.js';
import * as THREE from 'three';
import { BALL_OFFSET_Z, BALL_RADIUS, CLUBS, FIXED_STEP, createBall, sweptContact } from '../src/physics.js';

test('the club starts beside the ball and can make a normal sideways swing',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion),ball=createBall(0,-pose.addressDistance);
  assert.ok(Math.abs(pose.head.z+pose.addressDistance)<.04);
  motion.grab();motion.move(-160,0);motion.release();
  let contact=false;
  for(let i=0;i<90;i++){
    const previous={...pose.head};motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch,FIXED_STEP);
    contact ||= sweptContact(previous,pose.head,ball,BALL_RADIUS+.09);
  }
  assert.equal(contact,true);
});

test('tilting the club up can raise the head enough for a swing to miss',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion),ball=createBall(0,-pose.addressDistance);
  motion.grab();motion.move(0,-150);
  for(let i=0;i<180;i++){motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch,FIXED_STEP);}
  motion.stop();motion.grab();motion.move(-150,0);motion.release();
  let contact=false;
  for(let i=0;i<90;i++){
    const previous={...pose.head};motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch,FIXED_STEP);
    contact ||= sweptContact(previous,pose.head,ball,BALL_RADIUS+.09);
  }
  assert.equal(contact,false);
});

test('normal vertical input tilts around a fixed grip and both buttons still control height',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion);
  const initial={...pose.head},hand={...pose.hand};motion.grab();motion.move(0,-50);
  for(let i=0;i<180;i++){motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch,FIXED_STEP);}
  assert.ok(pose.head.z<initial.z-.05);
  assert.ok(pose.head.y>initial.y+.08);
  for(const axis of ['x','y','z'])assert.ok(Math.abs(pose.hand[axis]-hand[axis])<1e-6);
  const depth=pose.head.z,tilt=motion.tiltAngle,height=pose.head.y;motion.move(0,-80,1,true);
  for(let i=0;i<180;i++){motion.step(FIXED_STEP);pose.update(motion,pose.stancePitch,FIXED_STEP);}
  assert.ok(pose.head.y>height+.2);
  assert.ok(Math.abs(pose.head.z-depth)<.002);
  assert.ok(Math.abs(motion.tiltAngle-tilt)<.002);
});

test('looking up smoothly carries the actual club head and hands with the view',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion);
  const initial={...pose.head};
  pose.update(motion,-.3,FIXED_STEP);
  assert.ok(pose.head.y>initial.y);
  const firstY=pose.head.y;
  for(let i=0;i<180;i++)pose.update(motion,-.3,FIXED_STEP);
  assert.ok(pose.head.y>firstY+.2);
  assert.ok(pose.head.z<initial.z);
  assert.ok(pose.hand.y>motion.hand.y);
  assert.equal(motion.position.z,BALL_OFFSET_Z+.02);
});

test('looking toward the sky keeps every club in view and preserves the chosen wrist tilt',()=>{
  const axis=new THREE.Vector3(1,0,0);
  for(const profile of Object.values(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    motion.channels.tilt.value=.12;motion.updatePose();
    let referenceHead,referenceHand,referenceRotation,previousHeight=-Infinity;
    for(const pitch of [-.3,0,.3,.6]){
      pose.reset(motion,pitch);
      const inverseView=new THREE.Quaternion().setFromAxisAngle(axis,-pitch);
      const relative=point=>new THREE.Vector3(point.x,point.y-EYE_HEIGHT,point.z).applyQuaternion(inverseView);
      const head=relative(pose.head),hand=relative(pose.hand);
      const rotation=inverseView.clone().multiply(pose.rotation);
      if(referenceHead){
        assert.ok(head.distanceTo(referenceHead)<1e-9,profile.name);
        assert.ok(hand.distanceTo(referenceHand)<1e-9,profile.name);
        assert.ok(rotation.angleTo(referenceRotation)<1e-7,profile.name);
      }else{referenceHead=head;referenceHand=hand;referenceRotation=rotation;}
      assert.ok(head.z<0,profile.name);
      assert.ok(Math.abs(Math.atan2(head.y,-head.z))<Math.PI/5,profile.name);
      assert.ok(pose.head.y>previousHeight,profile.name);
      assert.equal(motion.tiltAngle,.12);
      previousHeight=pose.head.y;
    }
    assert.ok(pose.head.y>EYE_HEIGHT,profile.name);
  }
});

test('every normal held grip stays close throughout looking down and up',()=>{
  const ranges={};
  for(const [id,profile] of Object.entries(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    ranges[id]=pose.addressDistance;
    for(let pitch=-1.35;pitch<=.9;pitch+=.05){
      pose.reset(motion,pitch);
      const distance=Math.hypot(pose.hand.x,pose.hand.y-EYE_HEIGHT,pose.hand.z);
      assert.ok(distance<1.05,`${id}: ${distance}`);
      assert.ok(distance>.25,id);
      assert.ok(Number.isFinite(pose.head.y),id);
      assert.equal(motion.tiltAngle,0);
    }
  }
  assert.ok(ranges.putter<ranges.driver-.1);
});

test('the shortened club reaches the grounded ball from a low, close grip',()=>{
  for(const profile of Object.values(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    assert.ok(pose.hand.y>=.48&&pose.hand.y<=.67,profile.name);
    assert.ok(pose.head.y<.13,profile.name);
    assert.ok(Math.abs(pose.head.z+pose.addressDistance)<.04,profile.name);
    const offset=pose.gripOffset.clone().applyQuaternion(pose.rotation);
    assert.ok(offset.z>profile.length*.4,profile.name);
    assert.ok(Math.abs(offset.length()-pose.gripOffset.length())<1e-10,profile.name);
    const grip=new THREE.Vector3(pose.head.x,pose.head.y,pose.head.z).add(offset);
    assert.ok(grip.distanceTo(new THREE.Vector3(pose.hand.x,pose.hand.y,pose.hand.z))<1e-10,profile.name);
  }
});

test('looking down lowers the swing into turf without changing reach',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion);
  const initialY=pose.head.y;
  for(let i=0;i<180;i++)pose.update(motion,-1.35,FIXED_STEP);
  assert.ok(Math.abs(pose.head.z+pose.addressDistance)<.1);
  assert.ok(pose.head.y<initialY);
  assert.ok(pose.head.y<.005);
  assert.ok(pose.groundDepth>.02);
  for(const point of [pose.head,pose.hand])assert.ok(Number.isFinite(point.x+point.y+point.z));
});

test('returning to the stance restores the view-relative pose without changing wrist tilt',()=>{
  const motion=new ClubMotion(),pose=new ClubPose(motion);
  motion.grab();motion.move(0,-40);motion.step(.5);motion.stop();
  pose.reset(motion,pose.stancePitch);const expected={...pose.head},tilt=motion.tiltAngle;
  pose.update(motion,.3,.3);pose.reset(motion,pose.stancePitch);
  for(const axis of ['x','y','z'])assert.ok(Math.abs(pose.head[axis]-expected[axis])<1e-10);
  assert.equal(motion.tiltAngle,tilt);
});

test('each club keeps calibrated address height and adjustable look height at a chosen tilt',()=>{
  for(const profile of Object.values(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    assert.ok(pose.head.y<.13,profile.name);
    pose.reset(motion,pose.stancePitch+.15);
    const height=pose.head.y;
    motion.channels.tilt.value=.15;motion.updatePose();pose.update(motion,pose.pitch,0);
    assert.ok(pose.head.y>height);
    const tiltedHeight=pose.head.y;
    pose.update(motion,pose.pitch-.1,.5);
    assert.ok(pose.head.y<tiltedHeight);
    assert.equal(motion.tiltAngle,.15);
    pose.setProfile(CLUBS.putter);pose.reset(motion,pose.stancePitch);
    assert.equal(pose.addressHeight,new ClubPose(motion,CLUBS.putter).addressHeight);
  }
});

test('ground depth never stops the circle, raises the hands or changes swing momentum',()=>{
  const motion=new ClubMotion(),clean=new ClubPose(motion),low=new ClubPose(motion);
  motion.grab();motion.move(-150,0);
  const pitch=clean.stancePitch,lower=-.12;
  let crossedTurf=false;
  for(let i=0;i<100;i++){
    motion.step(FIXED_STEP);
    const channels=structuredClone(motion.channels);
    clean.reset(motion,pitch);low.reset(motion,pitch+lower);
    assert.deepEqual(motion.channels,channels);
    for(const point of ['head','hand']){
      assert.ok(Math.abs(low[point].x-clean[point].x)<1e-10);
      assert.ok(Math.abs(low[point].z-clean[point].z)<1e-10);
      assert.ok(Math.abs(low[point].y-clean[point].y-lower*.58)<1e-10);
    }
    crossedTurf||=low.groundDepth>0;
  }
  assert.ok(crossedTurf);
});
