import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBallTee, createTeeBall, setBallTee, TEE_HEIGHT } from '../src/ball-tee.js';
import { createBall, BALL_RADIUS, FIXED_STEP, stepBall, strikeWithClub } from '../src/physics.js';
import { createCourse } from '../src/course.js';
import { applyWindToBall } from '../src/wind.js';

test('fresh balls spawn on a level dry pad and stay on their tee across maps and terrain seeds',()=>{
  for(const map of ['fairway','island','woodland'])for(const seed of [1,74231,2147483646]){
    const {terrain,waterLevel}=createCourse(seed,map),ball=createTeeBall(terrain),start={...ball};
    for(const [dx,dz] of [[0,0],[.5,0],[-.5,0],[0,.5],[0,-.5]]){
      const ground=terrain.sample(ball.x+dx,ball.z+dz);
      assert.equal(ground.ny,1);
      assert.equal(ground.height,ball.groundHeight);
      if(Number.isFinite(waterLevel))assert.ok(ground.height>waterLevel);
    }
    for(let i=0;i<180*10;i++){
      applyWindToBall(ball,{x:20,z:-20},FIXED_STEP);
      stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    }
    assert.deepEqual(ball,start);
    assert.equal(ball.onTee,true);
    assert.equal(ball.y,ball.groundHeight+BALL_RADIUS+TEE_HEIGHT);
    // Removing the tee deliberately still leaves a stable, level starting lie.
    setBallTee(ball,false);
    for(let i=0;i<180;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    assert.equal(ball.x,start.x);assert.equal(ball.z,start.z);assert.equal(ball.moving,false);
  }
});

test('tee holds a fresh ball above the turf and off restores its ground lie',()=>{
  const ball=createBall();setBallTee(ball,true);
  assert.equal(ball.y,BALL_RADIUS+TEE_HEIGHT);
  for(let i=0;i<180;i++)stepBall(ball,FIXED_STEP);
  assert.equal(ball.y,BALL_RADIUS+TEE_HEIGHT);
  assert.equal(ball.moving,false);
  setBallTee(ball,false);
  assert.equal(ball.y,BALL_RADIUS);
  assert.equal(ball.onTee,false);
});

test('a water recovery tee holds its dry drop on a slope until struck',()=>{
  const terrain={height:(x,z)=>2+x*.4+z*.2,sample(x,z){
    const inverse=1/Math.hypot(.4,1,.2);
    return {height:this.height(x,z),slopeX:.4,slopeZ:.2,nx:-.4*inverse,ny:inverse,nz:-.2*inverse};
  }};
  const drop={x:12,z:-7},ball=createTeeBall(terrain,drop),start={...ball};
  assert.equal(ball.x,drop.x);assert.equal(ball.z,drop.z);
  assert.equal(ball.y,terrain.height(drop.x,drop.z)+BALL_RADIUS+TEE_HEIGHT);
  for(let i=0;i<180*10;i++){
    applyWindToBall(ball,{x:20,z:-20},FIXED_STEP);
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);
  }
  assert.deepEqual(ball,start);
  assert.ok(strikeWithClub(ball,{x:-12,y:0,z:0},'driver'));
  stepBall(ball,FIXED_STEP,ball.restitution,terrain);
  assert.equal(ball.onTee,false);
  assert.ok(ball.x<drop.x);
});

test('a teed ball launches normally and lands on turf without tee support',()=>{
  const ball=createBall();setBallTee(ball,true);
  assert.ok(strikeWithClub(ball,{x:-12,y:0,z:0},'driver'));
  const airborne={...ball};
  assert.equal(setBallTee(ball,false),false);
  assert.deepEqual(ball,airborne);
  let apex=ball.y;
  for(let i=0;i<180*90&&ball.moving;i++){
    stepBall(ball,FIXED_STEP);apex=Math.max(apex,ball.y);
  }
  assert.ok(apex>BALL_RADIUS+TEE_HEIGHT);
  assert.equal(ball.y,BALL_RADIUS);
  assert.equal(ball.moving,false);
  assert.ok(ball.x<-1);
  ball.inCup=true;
  assert.equal(setBallTee(ball,true),false);
});

test('the visible tee reaches the raised ball and casts a shadow',()=>{
  const tee=createBallTee(),bounds=new THREE.Box3().setFromObject(tee);
  assert.ok(Math.abs(bounds.min.y)<1e-6);
  assert.ok(bounds.max.y>=TEE_HEIGHT&&bounds.max.y<TEE_HEIGHT+.01);
  assert.ok(bounds.getSize(new THREE.Vector3()).x<BALL_RADIUS);
  tee.traverse(node=>{if(node.isMesh)assert.equal(node.castShadow,true);});
});
