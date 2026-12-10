import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLUBS, FIXED_STEP, BALL_RADIUS, createBall, stepBall } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose } from '../src/club-pose.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall } from '../src/club-collision.js';
import { forgivingClubContact, strikeArcadeGolf } from '../src/arcade-golf.js';
import { golfSwingPath, correctedSwingPath, neutralSwingTangent } from '../src/shot-path.js';

const material=new THREE.MeshStandardMaterial(),materials={metal:material,dark:material,shaft:material,rubber:material};
const rigs=Object.fromEntries(Object.entries(CLUBS).map(([id,profile])=>{
  const rig=createClubRig(profile,materials);return [id,{rig,collider:createClubCollider(rig)}];
}));
const flat={height:()=>0,sample:()=>({height:0,slopeX:0,slopeZ:0,nx:0,ny:1,nz:0})};

// Use the live club geometry, pose, forgiving contact and path calculation.
// Test the arcade launch path actually used by the game, not only strikeBall.
function swing({id='driver',face=0,dx=-250,dy=0,yaw=0}={}){
  const profile=CLUBS[id],{rig,collider}=rigs[id],motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
  const playerRotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
  const faceAngle=face*Math.PI/180,ball=createBall(0,-pose.addressDistance,flat);
  const ballWorld=new THREE.Vector3(ball.x,ball.y,ball.z).applyQuaternion(playerRotation);Object.assign(ball,{x:ballWorld.x,z:ballWorld.z});
  const point=()=>new THREE.Vector3(pose.head.x,pose.head.y,pose.head.z).applyQuaternion(playerRotation);
  const rotation=()=>playerRotation.clone().multiply(pose.rotation).multiply(rig.head.quaternion);
  pose.update(motion,pose.pitch,0,faceAngle);motion.grab();motion.move(dx,dy);
  for(let i=0;i<100;i++){
    const from=point(),fromRotation=rotation(),fromAngle=motion.swingAngle;
    motion.step(FIXED_STEP);pose.update(motion,pose.pitch,FIXED_STEP,faceAngle);
    const options={collider,from,to:point(),fromRotation,toRotation:rotation(),ballFrom:ball,ballTo:ball,dt:FIXED_STEP};
    const physical=sweepClubBall(options),forgiving=forgivingClubContact(options);
    const contact=forgiving&&(!physical||forgiving.time<=physical.time)?forgiving:physical;
    if(!contact)continue;
    const path=golfSwingPath({contact,pose,fromAngle,toAngle:motion.swingAngle,headRotation:rig.head.quaternion,playerRotation,bodyVelocity:new THREE.Vector3()});
    const normal=new THREE.Vector3(-Math.cos(faceAngle),0,-Math.sin(faceAngle)).applyQuaternion(playerRotation);
    assert.ok(strikeArcadeGolf(ball,contact.velocity,id,1,{faceNormal:normal,pathVelocity:path}));
    return ball;
  }
  assert.fail(`${id}: stroke should contact the ball`);
}

function flightBreak(ball){
  const origin={x:ball.x,z:ball.z},vx=ball.vx,vz=ball.vz,speed=Math.hypot(vx,vz);
  for(let i=0;i<180*15;i++){
    stepBall(ball,FIXED_STEP,0,flat);
    if(ball.terrainGrounded)break;
  }
  assert.ok(ball.y>=BALL_RADIUS);
  // Signed displacement away from the initial launch line, excluding aim.
  return ((ball.x-origin.x)*-vz+(ball.z-origin.z)*vx)/speed;
}

test('live face controls produce fades, draws, slices and hooks with real curved flight',()=>{
  for(const id of ['driver','iron7']){
    const fade=swing({id,face:4}),draw=swing({id,face:-4}),slice=swing({id,face:12}),hook=swing({id,face:-12});
    assert.equal(fade.shotShape,'Fade',id);assert.equal(draw.shotShape,'Draw',id);
    assert.equal(slice.shotShape,'Slice',id);assert.equal(hook.shotShape,'Hook',id);
    assert.ok(fade.sideSpin>0&&draw.sideSpin<0,id);
    const fadeBreak=flightBreak(fade),drawBreak=flightBreak(draw),sliceBreak=flightBreak(slice),hookBreak=flightBreak(hook);
    assert.ok(fadeBreak>BALL_RADIUS*.05&&drawBreak< -BALL_RADIUS*.05,id);
    assert.ok(sliceBreak>fadeBreak*2&&hookBreak<drawBreak*2,id);
  }
});

test('diagonal mouse strokes retain intentional wrist-path changes in both directions',()=>{
  const draw=swing({dy:-60}),hook=swing({dy:-140}),fade=swing({dy:60}),slice=swing({dy:140});
  assert.equal(draw.shotShape,'Draw');assert.equal(hook.shotShape,'Hook');
  assert.equal(fade.shotShape,'Fade');assert.equal(slice.shotShape,'Slice');
  assert.ok(hook.sideSpin<draw.sideSpin&&slice.sideSpin>fade.sideSpin);
});

test('neutral circular swings stay straight at different speeds and player headings',()=>{
  for(const id of Object.keys(CLUBS))for(const dx of [-60,-250,-900])for(const yaw of [0,1.3]){
    const ball=swing({id,dx,yaw});
    assert.equal(ball.shotShape,id==='putter'?'Putt':'Straight',`${id}: ${dx}`);
    assert.ok(Math.abs(ball.sideSpin)<1e-7,id);
  }
});

test('arc correction removes only the neutral circle, preserving body and deliberate cross-path velocity',()=>{
  const tangent=neutralSwingTangent({axis:new THREE.Vector3(0,-.5,Math.sqrt(.75)),gripOffset:new THREE.Vector3(0,1,1),angle:.15});
  const body=new THREE.Vector3(-3,0,2),neutral=tangent.clone().multiplyScalar(12).add(body);
  const straight=correctedSwingPath(neutral,body,tangent);
  assert.ok(Math.abs(straight.z-2)<1e-10);
  assert.equal(straight.x,neutral.x);
  const deliberate=correctedSwingPath(neutral.clone().add(new THREE.Vector3(0,0,-4)),body,tangent);
  assert.ok(Math.abs(deliberate.z+2)<1e-10);
});

test('matching the face to the path stays straight and putting never gains airborne side spin',()=>{
  const angle=.15,path={x:-Math.cos(angle)*20,z:-Math.sin(angle)*20},ball=createBall();
  strikeArcadeGolf(ball,path,'driver',1,{faceNormal:path,pathVelocity:path});
  assert.equal(ball.shotShape,'Straight');assert.equal(ball.sideSpin,0);
  const putt=swing({id:'putter',face:12,dy:60});
  assert.equal(putt.shotShape,'Putt');assert.equal(putt.sideSpin,0);assert.equal(putt.vy,0);
});
