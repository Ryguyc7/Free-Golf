import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { forgivingClubContact, strikeArcadeGolf } from '../src/arcade-golf.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, sweepClubBall } from '../src/club-collision.js';
import { CLUBS, createBall } from '../src/physics.js';

const square={x:-1,z:0};
function shot(id='driver',extra={}){
  const ball=createBall();
  strikeArcadeGolf(ball,{x:-15,y:extra.vertical??0,z:extra.arcDepth??0},id,1,{faceNormal:square,pathVelocity:square,...extra});
  return ball;
}

test('square arcade hits launch at the selected club loft despite vertical swing or contact noise',()=>{
  for(const [id,club] of Object.entries(CLUBS))for(const vertical of [-12,0,12]){
    const ball=shot(id,{vertical,offset:.9,verticalOffset:-.9,contactNormal:{x:0,y:1,z:0}});
    const loft=Math.atan2(ball.vy,Math.hypot(ball.vx,ball.vz))*180/Math.PI;
    assert.ok(Math.abs(loft-(id==='putter'?0:club.loft))<1e-8,id);
    assert.ok(ball.vx<0,id);assert.equal(ball.vz,0,id);assert.equal(ball.sideSpin,0,id);
  }
});

test('minor alignment errors keep full power and do not add accidental curve',()=>{
  const centre=shot(),offset=shot('driver',{offset:1,verticalOffset:1});
  assert.deepEqual([offset.vx,offset.vy,offset.vz,offset.sideSpin],[centre.vx,centre.vy,centre.vz,centre.sideSpin]);
  const tiny=shot('driver',{pathVelocity:{x:-Math.cos(.02),z:-Math.sin(.02)}});
  assert.equal(tiny.sideSpin,0);assert.equal(tiny.vz,0);
});

test('intentional face adjustment still produces mirrored draws and fades',()=>{
  const angle=.15,open=shot('driver',{faceNormal:{x:-Math.cos(angle),z:-Math.sin(angle)}});
  const closed=shot('driver',{faceNormal:{x:-Math.cos(angle),z:Math.sin(angle)}});
  assert.ok(open.vz<0&&closed.vz>0);
  assert.ok(open.sideSpin>0&&closed.sideSpin<0);
  assert.ok(Math.abs(open.vz+closed.vz)<1e-10);
  assert.ok(Math.abs(open.vy-closed.vy)<1e-10);
});

test('putting rolls cleanly and faster swings and run-ups still add bounded power',()=>{
  const putt=shot('putter');assert.equal(putt.vy,0);assert.equal(putt.sideSpin,0);assert.equal(putt.shotShape,'Putt');
  const soft=createBall(),hard=createBall();
  strikeArcadeGolf(soft,{x:-5,y:0,z:0},'driver',1,{faceNormal:square});
  strikeArcadeGolf(hard,{x:-20,y:0,z:0},'driver',1,{faceNormal:square});
  assert.ok(Math.hypot(hard.vx,hard.vy)>Math.hypot(soft.vx,soft.vy)*3);
  const power=shot('driver',{runUpPower:1});assert.ok(Math.hypot(power.vx,power.vy)>Math.hypot(shot().vx,shot().vy));
});

test('chunking reduces ball power even on a capped full-speed swing',()=>{
  const launch=chunk=>{
    const ball=createBall();
    const speed=strikeArcadeGolf(ball,{x:-300,y:0,z:0},'driver',1,
      {faceNormal:square,strikeHeight:{top:0,chunk},runUpPower:1});
    return {speed,loft:Math.atan2(ball.vy,Math.hypot(ball.vx,ball.vz))};
  };
  const clean=launch(0),light=launch(.3),deep=launch(1);
  assert.ok(deep.speed<light.speed&&light.speed<clean.speed);
  assert.ok(Math.abs(deep.speed-clean.speed*.4)<1e-10);
});

test('near-miss head strokes are forgiven while clear misses, idle and receding strokes are not',()=>{
  const material=new THREE.MeshStandardMaterial(),rig=createClubRig(CLUBS.iron7,{metal:material,dark:material,shaft:material,rubber:material});
  const collider=createClubCollider(rig),rotation=new THREE.Quaternion();
  const base={collider,from:new THREE.Vector3(.6,0,0),to:new THREE.Vector3(-.6,0,0),fromRotation:rotation,toRotation:rotation,dt:.02};
  let found=false;
  for(let y=.10;y<.18;y+=.005){
    const ball={x:0,y,z:-.04,vx:0,vy:0,vz:0},options={...base,ballFrom:ball,ballTo:ball};
    if(!sweepClubBall(options)&&forgivingClubContact(options)){found=true;break;}
  }
  assert.ok(found);
  assert.equal(forgivingClubContact({...base,ballFrom:{x:0,y:1,z:1}}),null);
  const ball={x:0,y:0,z:0};
  assert.equal(forgivingClubContact({...base,from:new THREE.Vector3(.3,0,0),to:new THREE.Vector3(.3,0,0),ballFrom:ball}),null);
  assert.equal(forgivingClubContact({...base,from:new THREE.Vector3(.1,0,0),to:new THREE.Vector3(.5,0,0),ballFrom:ball}),null);
});
