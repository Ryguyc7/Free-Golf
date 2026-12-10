import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLUBS, BALL_RADIUS, FIXED_STEP, createBall } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose } from '../src/club-pose.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall } from '../src/club-collision.js';
import { forgivingClubContact, golfStrikeHeight, strikeArcadeGolf } from '../src/arcade-golf.js';
import { golfSwingPath } from '../src/shot-path.js';

const material=new THREE.MeshStandardMaterial(),materials={metal:material,dark:material,shaft:material,rubber:material};
const rigs=Object.fromEntries(Object.entries(CLUBS).map(([id,profile])=>{
  const rig=createClubRig(profile,materials);return [id,{rig,collider:createClubCollider(rig)}];
}));

function stroke({id='driver',aim=0,elevation=0,tee=0,face=0}={}){
  const profile=CLUBS[id],{rig,collider}=rigs[id];
  const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
  pose.reset(motion,pose.stancePitch+aim);
  const ball=createBall(0,-pose.addressDistance);ball.y+=elevation+tee;ball.groundHeight=elevation;
  const point=()=>new THREE.Vector3(pose.head.x,pose.head.y+elevation,pose.head.z);
  const rotation=()=>pose.rotation.clone().multiply(rig.head.quaternion);
  motion.grab();motion.move(-250,0);
  for(let i=0;i<180;i++){
    const from=point(),fromRotation=rotation(),fromAngle=motion.swingAngle;
    motion.step(FIXED_STEP);pose.update(motion,pose.pitch,FIXED_STEP,face);
    const options={collider,from,to:point(),fromRotation,toRotation:rotation(),ballFrom:ball,dt:FIXED_STEP};
    const physical=sweepClubBall(options),forgiving=forgivingClubContact(options);
    const contact=forgiving&&(!physical||forgiving.time<=physical.time)?forgiving:physical;
    if(!contact||contact.part!=='head')continue;
    const path=golfSwingPath({contact,pose,fromAngle,toAngle:motion.swingAngle,headRotation:rig.head.quaternion,
      playerRotation:new THREE.Quaternion(),bodyVelocity:new THREE.Vector3()});
    const strikeHeight=golfStrikeHeight({contact,addressHeight:pose.addressHeight,groundDepth:pose.groundDepth});
    const launch=strikeArcadeGolf(ball,contact.velocity,id,1,{faceNormal:{x:-Math.cos(face),z:-Math.sin(face)},pathVelocity:path,strikeHeight});
    if(launch)return {ball,launch,strikeHeight,power:launch/Math.hypot(contact.velocity.x,contact.velocity.z)};
  }
  return null;
}

test('looking higher raises each club vertically near address without changing its reach',()=>{
  for(const profile of Object.values(CLUBS)){
    const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
    const neutral={...pose.head};
    pose.reset(motion,pose.stancePitch+.12);
    assert.ok(pose.head.y>neutral.y+.06,profile.name);
    assert.ok(Math.abs(pose.head.z-neutral.z)<1e-10,profile.name);
    const high=pose.head.y;pose.reset(motion,pose.stancePitch-.2);
    assert.ok(pose.head.y<high-.06,profile.name);
    assert.ok(pose.groundDepth>0,profile.name);
  }
});

test('look height turns real clean contact into a progressively lower, weaker topped shot',()=>{
  for(const id of ['driver','iron7','wedge']){
    const clean=stroke({id}),high=stroke({id,aim:.16}),higher=stroke({id,aim:.23});
    assert.ok(clean&&high&&higher,id);
    assert.equal(clean.ball.strikeQuality,'Clean',id);
    assert.equal(high.ball.strikeQuality,'Top',id);
    assert.ok(higher.ball.vy<high.ball.vy&&high.ball.vy<clean.ball.vy*.7,id);
    assert.ok(higher.power<high.power&&high.power<clean.power,id);
  }
});

test('looking low produces a steeper pop-up with less power while keeping the club motion free',()=>{
  const clean=stroke(),low=stroke({aim:-.15}),lower=stroke({aim:-.22});
  assert.ok(low&&lower);
  assert.equal(low.ball.strikeQuality,'Chunk');assert.equal(lower.ball.strikeQuality,'Chunk');
  assert.ok(low.launch<clean.launch*.8);
  assert.ok(lower.launch<low.launch);
  const loft=ball=>Math.atan2(ball.vy,Math.hypot(ball.vx,ball.vz));
  assert.ok(loft(low.ball)>loft(clean.ball)+.2);
  assert.ok(loft(lower.ball)>loft(low.ball));
  assert.ok(low.ball.vy>clean.ball.vy);
  assert.ok(lower.ball.vy>clean.ball.vy);
});

test('extremely high swings miss instead of receiving an automatic clean launch',()=>{
  assert.equal(stroke({aim:.45}),null);
});

test('height judgement follows terrain and the ball on a tee, while clean shots retain shaping',()=>{
  const level=stroke({aim:.16}),hill=stroke({aim:.16,elevation:5}),tee=stroke({aim:.16,tee:.09});
  assert.ok(level&&hill&&tee);
  assert.equal(level.ball.strikeQuality,'Top');assert.equal(hill.ball.strikeQuality,'Top');
  assert.ok(Math.abs(level.strikeHeight.top-hill.strikeHeight.top)<1e-9);
  assert.equal(tee.ball.strikeQuality,'Clean');
  const fade=stroke({face:.1}),draw=stroke({face:-.1});
  assert.equal(fade.ball.strikeQuality,'Clean');assert.equal(draw.ball.strikeQuality,'Clean');
  assert.ok(fade.ball.sideSpin>0&&draw.ball.sideSpin<0);
  assert.ok(fade.ball.y>=BALL_RADIUS);
});
