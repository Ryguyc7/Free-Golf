import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLUBS, FIXED_STEP, createBall } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose } from '../src/club-pose.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall } from '../src/club-collision.js';
import { createClubGrounding, CLUB_SWING_DEPTH } from '../src/club-ground.js';
import { forgivingClubContact, golfStrikeHeight, strikeArcadeGolf } from '../src/arcade-golf.js';
import { golfSwingPath } from '../src/shot-path.js';

const material=new THREE.MeshStandardMaterial(),materials={metal:material,dark:material,shaft:material,rubber:material};
const rigs=Object.fromEntries(Object.entries(CLUBS).map(([id,profile])=>{
  const rig=createClubRig(profile,materials);return [id,{rig,ground:createClubGrounding(rig),collider:createClubCollider(rig)}];
}));
const flat={height:()=>0};
const lowest=(pose,ground,terrain=flat,parent=new THREE.Matrix4())=>Math.min(...ground.points.map(point=>{
  const world=point.clone().applyQuaternion(pose.rotation).add(pose.head).applyMatrix4(parent);
  return world.y-terrain.height(world.x,world.z);
}));

test('resting, stationary held and released clubs remain above terrain at low look/wrist angles',()=>{
  const terrain={height:(x,z)=>2+x*.08+z*.13};
  const parent=new THREE.Matrix4().makeRotationY(.7);parent.setPosition(10,terrain.height(10,-4),-4);
  for(const [id,profile] of Object.entries(CLUBS))for(const held of [false,true])for(const tilt of [-.55,0,.55]){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile),{ground}=rigs[id];
    motion.held=held;motion.channels.tilt.value=tilt;motion.updatePose();pose.reset(motion,-1.35);
    ground.apply(pose,motion,terrain,parent);
    assert.ok(lowest(pose,ground,terrain,parent)>=-.000001,id);
    assert.equal(pose.turfActive,false,id);
  }
});

test('a low active swing can dip only shallowly and never changes swing momentum or face rotation',()=>{
  for(const [id,profile] of Object.entries(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile),{ground}=rigs[id];
    motion.grab();motion.move(-250,0);let dipped=false;
    for(let i=0;i<90;i++){
      motion.step(FIXED_STEP);pose.reset(motion,pose.stancePitch-.2);
      const channels=structuredClone(motion.channels),rotation=pose.rotation.clone();
      ground.apply(pose,motion,flat);
      const clearance=lowest(pose,ground);
      assert.ok(clearance>=-CLUB_SWING_DEPTH-1e-8,id);
      assert.deepEqual(motion.channels,channels,id);
      assert.ok(rotation.angleTo(pose.rotation)<1e-7,id);
      dipped||=clearance<0;
    }
    assert.ok(dipped,id);
    motion.release();pose.reset(motion,pose.stancePitch-.2);ground.apply(pose,motion,flat);
    assert.ok(lowest(pose,ground)>=0,id);assert.equal(pose.turfActive,false,id);
  }
});

function shot(id,aim=0){
  const profile=CLUBS[id],{rig,ground,collider}=rigs[id],motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
  const ball=createBall(0,-pose.addressDistance);
  const update=()=>{pose.reset(motion,pose.stancePitch+aim);ground.apply(pose,motion,flat);};
  const point=()=>new THREE.Vector3(pose.head.x,pose.head.y,pose.head.z),rotation=()=>pose.rotation.clone().multiply(rig.head.quaternion);
  update();motion.grab();motion.move(-250,0);
  for(let i=0;i<90;i++){
    const from=point(),fromRotation=rotation(),fromAngle=motion.swingAngle;
    motion.step(FIXED_STEP);update();
    const options={collider,from,to:point(),fromRotation,toRotation:rotation(),ballFrom:ball,dt:FIXED_STEP};
    const physical=sweepClubBall(options),forgiving=forgivingClubContact(options);
    const contact=forgiving&&(!physical||forgiving.time<=physical.time)?forgiving:physical;
    if(!contact||contact.part!=='head')continue;
    const path=golfSwingPath({contact,pose,fromAngle,toAngle:motion.swingAngle,headRotation:rig.head.quaternion,
      playerRotation:new THREE.Quaternion(),bodyVelocity:new THREE.Vector3()});
    strikeArcadeGolf(ball,contact.velocity,id,1,{faceNormal:{x:-1,z:0},pathVelocity:path,
      strikeHeight:golfStrikeHeight({contact,addressHeight:pose.addressHeight,groundDepth:pose.groundDepth,groundLift:pose.groundLift})});
    return ball;
  }
  assert.fail(`${id}: bounded swing should contact the ball`);
}

test('ground clearance preserves clean contact on every club and low swings still chunk at impact',()=>{
  for(const id of Object.keys(CLUBS)){
    const clean=shot(id);assert.equal(clean.strikeQuality,'Clean',id);
    assert.equal(clean.shotShape,id==='putter'?'Putt':'Straight',id);
  }
  const clean=shot('driver'),low=shot('driver',-.2);
  assert.equal(low.strikeQuality,'Chunk');
  assert.ok(Math.hypot(low.vx,low.vy,low.vz)<Math.hypot(clean.vx,clean.vy,clean.vz)*.7);
});
