import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PlayerMovement, WALK_SPEED, RUN_SPEED, BASE_FOV } from '../src/player-movement.js';
import { EYE_HEIGHT } from '../src/club-pose.js';

const dt=1/180;
function advance(movement,seconds,input={}){
  let x=0,z=0;
  for(let time=0;time<seconds-dt/2;time+=dt){movement.step(dt,input);x+=movement.dx;z+=movement.dz;}
  return {x,z};
}

test('running is faster and diagonal input cannot increase movement speed',()=>{
  const walk=new PlayerMovement(),run=new PlayerMovement(),diagonal=new PlayerMovement();
  const walking=advance(walk,2,{z:-1}),running=advance(run,2,{z:-1,run:true});
  advance(diagonal,2,{x:1,z:-1,run:true});
  assert.ok(Math.abs(walk.speed-WALK_SPEED)<.001);
  assert.ok(Math.abs(run.speed-RUN_SPEED)<.001);
  assert.ok(Math.abs(diagonal.speed-run.speed)<.001);
  assert.ok(-running.z > -walking.z*2);
});

test('jump follows a grounded arc and rejects extra jumps in the air',()=>{
  const movement=new PlayerMovement();assert.equal(movement.jump(),true);
  let apex=0;
  for(let i=0;i<180;i++){
    movement.step(dt);apex=Math.max(apex,movement.height);
    assert.ok(movement.height>=0);
    if(i===20)assert.equal(movement.jump(),false);
  }
  assert.ok(apex>.8&&apex<.85);
  assert.equal(movement.height,0);
  assert.equal(movement.grounded,true);
  assert.equal(movement.vy,0);
  assert.equal(movement.jump(),true);
});

test('movement distance and jump height are consistent across update rates',()=>{
  const run=fps=>{
    const movement=new PlayerMovement();let z=0;
    for(let i=0;i<fps;i++){movement.step(1/fps,{z:-1,run:true});z+=movement.dz;}
    movement.jump();
    for(let i=0;i<fps/4;i++)movement.step(1/fps,{z:-1,run:true});
    return {z,height:movement.height};
  };
  const slow=run(40),fast=run(120);
  assert.ok(Math.abs(slow.z-fast.z)<1e-9);
  assert.ok(Math.abs(slow.height-fast.height)<1e-9);
});

test('walking camera motion grows with running and settles after stopping',()=>{
  const measure=run=>{
    const movement=new PlayerMovement();advance(movement,1,{z:-1,run});let max=0;
    for(let i=0;i<360;i++){movement.step(dt,{z:-1,run});max=Math.max(max,Math.abs(movement.view.y));}
    return {movement,max};
  };
  const walk=measure(false),run=measure(true);
  assert.ok(run.max>walk.max*1.8);
  assert.ok(run.movement.view.fov>BASE_FOV+3);
  advance(run.movement,3);
  for(const key of ['x','y','z','roll'])assert.ok(Math.abs(run.movement.view[key])<.0001);
  assert.ok(Math.abs(run.movement.view.fov-BASE_FOV)<.001);
});

test('camera bob preserves mouse look and a reset clears movement and jumping',()=>{
  const movement=new PlayerMovement(),camera=new THREE.PerspectiveCamera(BASE_FOV);
  camera.position.y=EYE_HEIGHT;camera.rotation.set(-.78,.2,0);
  for(let i=0;i<180;i++){movement.step(dt,{x:1,z:-1,run:true});movement.applyCamera(camera,dt);}
  assert.equal(camera.rotation.x,-.78);assert.equal(camera.rotation.y,.2);
  assert.ok(Math.abs(camera.rotation.z)>.001);
  movement.jump();advance(movement,.2,{z:-1});assert.ok(movement.height>0);
  movement.reset();
  assert.equal(movement.height,0);assert.equal(movement.speed,0);assert.equal(movement.grounded,true);
  for(let i=0;i<360;i++){movement.step(dt);movement.applyCamera(camera,dt);}
  assert.ok(Math.abs(camera.position.y-EYE_HEIGHT)<.0001);
  assert.ok(Math.abs(camera.position.x)+Math.abs(camera.position.z)<.0001);
});
