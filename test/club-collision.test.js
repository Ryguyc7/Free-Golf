import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall, clubBallOverlap, separateClubBall } from '../src/club-collision.js';
import { BALL_RADIUS, CLUBS, FIXED_STEP, createBall, strikeWithClub } from '../src/physics.js';
import { measureClubImpact } from '../src/club-impact.js';

const material=new THREE.MeshStandardMaterial();
const materials={metal:material,dark:material,shaft:material,rubber:material};
const colliders=Object.fromEntries(Object.entries(CLUBS).map(([id,profile])=>[id,createClubCollider(createClubRig(profile,materials))]));
const identity=new THREE.Quaternion();
const sweep=(id,options={})=>sweepClubBall({collider:colliders[id],from:new THREE.Vector3(.8,0,0),to:new THREE.Vector3(-.8,0,0),
  fromRotation:identity,toRotation:identity,ballFrom:{x:0,y:0,z:-.02},dt:FIXED_STEP,...options});

test('every visible club face catches a high-speed sweep at its actual surface',()=>{
  for(const id of Object.keys(CLUBS)){
    const contact=sweep(id);
    assert.ok(contact&&contact.time>0&&contact.time<1,id);
    assert.ok(contact.localNormal.x<-.999,id);
    assert.ok(Math.abs(contact.localNormal.y)<.001,id);
    assert.ok(contact.depth<.00002,id);
    assert.ok(Math.abs(contact.ballPosition.distanceTo(contact.point)-BALL_RADIUS)<.00002,id);
    const mark=measureClubImpact({contact,profile:CLUBS[id]});
    assert.equal(mark.point.z,contact.localPoint.z);
    assert.equal(mark.normal.x,contact.localNormal.x);
  }
});

test('iron toe and heel overlap is caught outside the old small head sphere',()=>{
  for(const z of [-.15,.13]){
    const ball={x:0,y:-.02,z};
    assert.ok(Math.hypot(ball.x,ball.y,ball.z)>BALL_RADIUS+CLUBS.iron7.radius);
    assert.ok(clubBallOverlap(colliders.iron7,new THREE.Vector3(),identity,ball));
  }
});

test('a resting overlap or incoming moving ball cannot pass through the head',()=>{
  const overlap=clubBallOverlap(colliders.iron7,new THREE.Vector3(),identity,{x:0,y:0,z:-.02});
  assert.ok(overlap&&overlap.depth>0);
  const contact=sweep('putter',{from:new THREE.Vector3(),to:new THREE.Vector3(),ballFrom:{x:-1,y:0,z:0},ballTo:{x:1,y:0,z:0}});
  assert.ok(contact&&contact.normal.x<-.99);
  assert.deepEqual(contact.velocity,new THREE.Vector3());
});

test('overlap correction separates every club, including passive recovery and ground traps',()=>{
  for(const id of Object.keys(CLUBS))for(const moveBall of [false,true]){
    const position=new THREE.Vector3(0,.12,0),ball=createBall(0,-.02);ball.y=.12;
    const before={...ball};
    assert.ok(clubBallOverlap(colliders[id],position,identity,ball),id);
    assert.equal(separateClubBall({collider:colliders[id],position,rotation:identity,ball,moveBall}),true,id);
    assert.equal(clubBallOverlap(colliders[id],position,identity,ball),null,id);
    assert.ok(ball.y>=BALL_RADIUS,id);
    if(!moveBall)assert.deepEqual(ball,before,id);
  }
  const position=new THREE.Vector3(0,.13,0),ball=createBall(0,-.02);
  assert.ok(clubBallOverlap(colliders.iron7,position,identity,ball));
  assert.equal(separateClubBall({collider:colliders.iron7,position,rotation:identity,ball}),true);
  assert.equal(ball.y,BALL_RADIUS);
  assert.ok(position.y>.13);
});

test('rotation-only sweeps detect contact between clear endpoint poses',()=>{
  const position=new THREE.Vector3(),rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
  const ball={x:0,y:0,z:-.23};
  assert.equal(clubBallOverlap(colliders.putter,position,identity,ball),null);
  assert.equal(clubBallOverlap(colliders.putter,position,rotation,ball),null);
  const contact=sweep('putter',{from:position,to:position,fromRotation:identity,toRotation:rotation,ballFrom:ball});
  assert.ok(contact&&contact.time>0&&contact.time<1);
  assert.ok(contact.velocity.length()>1);
});

test('world heading and location preserve the measured contact and normal',()=>{
  const reference=sweep('iron7'),rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.4,1.2,-.3)),offset=new THREE.Vector3(20,3,-12);
  const transform=v=>v.clone().applyQuaternion(rotation).add(offset);
  const contact=sweep('iron7',{from:transform(new THREE.Vector3(.8,0,0)),to:transform(new THREE.Vector3(-.8,0,0)),
    fromRotation:rotation,toRotation:rotation,ballFrom:transform(new THREE.Vector3(0,0,-.02))});
  assert.ok(contact);
  assert.ok(Math.abs(contact.time-reference.time)<1e-6);
  assert.ok(contact.localPoint.distanceTo(reference.localPoint)<1e-6);
  assert.ok(contact.normal.distanceTo(reference.normal.clone().applyQuaternion(rotation))<1e-6);
});

test('measured contact normals control loft, side hits and backhand response',()=>{
  for(const id of Object.keys(CLUBS)){
    const ball=createBall();
    strikeWithClub(ball,{x:-8,y:0,z:0},id,1,{contactNormal:{x:-1,y:0,z:0}});
    assert.ok(ball.vx<0,id);assert.equal(ball.vy,0,id);
  }
  for(const [normal,velocity,axis,sign] of [
    [{x:1,y:0,z:0},{x:8,y:0,z:0},'vx',1],
    [{x:0,y:0,z:1},{x:0,y:0,z:8},'vz',1],
    [{x:0,y:1,z:0},{x:0,y:8,z:0},'vy',1],
    [{x:0,y:-1,z:0},{x:0,y:-8,z:0},'vy',-1],
  ]){
    const ball=createBall();ball.y=1;
    strikeWithClub(ball,velocity,'driver',1,{contactNormal:normal,isFace:false});
    assert.ok(ball[axis]*sign>0);
    assert.equal(ball.sideSpin,0);
    assert.equal(ball.shotShape,'Deflection');
  }
});

test('glancing and off-centre contact lose power; toe and heel curve oppositely',()=>{
  const hit=(velocity,offset=0)=>{const ball=createBall();strikeWithClub(ball,velocity,'driver',1,{contactNormal:{x:-1,y:.2,z:0},offset});return ball;};
  const centre=hit({x:-10,y:0,z:0}),toe=hit({x:-10,y:0,z:0},-.6),heel=hit({x:-10,y:0,z:0},.6);
  assert.ok(toe.sideSpin*heel.sideSpin<0);
  assert.ok(Math.hypot(toe.vx,toe.vy)<Math.hypot(centre.vx,centre.vy));
  const glance=hit({x:-1,y:0,z:10});
  assert.ok(Math.hypot(glance.vx,glance.vy,glance.vz)<Math.hypot(centre.vx,centre.vy)*.25);
  assert.ok(centre.vy>0);
});

test('separating contacts add no energy and incoming balls bounce from a stationary face',()=>{
  const ball=createBall(),normal={x:-1,y:0,z:0};
  assert.equal(strikeWithClub(ball,{x:5,y:0,z:0},'driver',1,{contactNormal:normal}),false);
  assert.equal(ball.moving,false);
  ball.vx=5;ball.moving=true;
  assert.ok(strikeWithClub(ball,{x:0,y:0,z:0},'driver',1,{contactNormal:normal})>0);
  assert.ok(ball.vx<0);
});
