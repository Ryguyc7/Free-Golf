import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBallGeometry, rollBall, BallRotation } from '../src/ball-visuals.js';
import { BALL_RADIUS } from '../src/physics.js';
import {rockSurfaceAt} from '../src/rock-surface.js';

const position=(x=0,z=0,y=BALL_RADIUS)=>({x,y,z});

test('the simpler golf ball retains broad shallow dimples with far fewer triangles',()=>{
  const geometry=createBallGeometry(),positions=geometry.attributes.position,normals=geometry.attributes.normal;
  let minimum=Infinity,maximum=0,recessed=0;
  const used=new Set(geometry.index.array);
  for(const index of used){
    const vertex=new THREE.Vector3().fromBufferAttribute(positions,index),normal=new THREE.Vector3().fromBufferAttribute(normals,index);
    const radius=vertex.length();minimum=Math.min(minimum,radius);maximum=Math.max(maximum,radius);
    if(radius<BALL_RADIUS-.0003)recessed++;
    assert.ok(Math.abs(normal.length()-1)<1e-5);
    assert.ok(normal.dot(vertex.clone().normalize())>.9);
  }
  assert.ok(geometry.index.count/3<4000);
  assert.ok(minimum<BALL_RADIUS-.0005);
  assert.ok(minimum>BALL_RADIUS-.00085);
  assert.ok(Math.abs(maximum-BALL_RADIUS)<1e-7);
  assert.ok(recessed>100&&recessed<1000);
  geometry.dispose();
});

test('a quarter circumference rolls the top of the ball toward its travel direction',()=>{
  for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const mesh=new THREE.Object3D(),distance=BALL_RADIUS*Math.PI/2;
    rollBall(mesh,position(),position(x*distance,z*distance));
    const top=new THREE.Vector3(0,1,0).applyQuaternion(mesh.quaternion);
    assert.ok(top.distanceTo(new THREE.Vector3(x,0,z))<1e-10);
  }
});

test('rolling is independent of simulation tick size, reverses, and stops with the ball',()=>{
  const whole=new THREE.Object3D(),ticks=new THREE.Object3D();
  rollBall(whole,position(),position(.8,.6));
  for(let i=0;i<180;i++)rollBall(ticks,position(.8*i/180,.6*i/180),position(.8*(i+1)/180,.6*(i+1)/180));
  assert.ok(whole.quaternion.angleTo(ticks.quaternion)<1e-7);
  rollBall(whole,position(.8,.6),position());
  assert.ok(whole.quaternion.angleTo(new THREE.Quaternion())<1e-7);
  const orientation=ticks.quaternion.clone();
  rollBall(ticks,position(.8,.6),position(.8,.6));
  assert.deepEqual(ticks.quaternion.toArray(),orientation.toArray());
});

test('flight and cup drops do not create ground-rolling rotation',()=>{
  const mesh=new THREE.Object3D();
  rollBall(mesh,position(0,0,1),position(1,0,1));
  rollBall(mesh,position(),{...position(1,0),inCup:true});
  assert.deepEqual(mesh.quaternion.toArray(),new THREE.Quaternion().toArray());
});

test('the ball visibly rolls on elevated ground instead of checking world height zero',()=>{
  const mesh=new THREE.Object3D(),height=6;
  const terrain={sample:()=>({height,nx:0,ny:1,nz:0})};
  const distance=BALL_RADIUS*Math.PI/2;
  rollBall(mesh,position(0,0,height+BALL_RADIUS),position(distance,0,height+BALL_RADIUS),BALL_RADIUS,terrain);
  const top=new THREE.Vector3(0,1,0).applyQuaternion(mesh.quaternion);
  assert.ok(top.distanceTo(new THREE.Vector3(1,0,0))<1e-10);
});

test('rolling follows slope distance and the local ground normal without spinning airborne balls',()=>{
  const slope=.3,ny=1/Math.hypot(1,slope),groundNormal=new THREE.Vector3(-slope*ny,ny,0);
  const terrain={sample:x=>({height:4+x*slope,nx:groundNormal.x,ny,nz:0})};
  const distance=BALL_RADIUS*Math.PI/2,dx=distance/Math.hypot(1,slope),mesh=new THREE.Object3D();
  const from=position(0,0,4+BALL_RADIUS/ny),to=position(dx,0,4+dx*slope+BALL_RADIUS/ny);
  rollBall(mesh,from,to,BALL_RADIUS,terrain);
  const top=groundNormal.clone().applyQuaternion(mesh.quaternion);
  assert.ok(top.distanceTo(new THREE.Vector3(ny,slope*ny,0))<1e-10);
  const airborne=new THREE.Object3D();
  rollBall(airborne,{...from,y:from.y+1},{...to,y:to.y+1},BALL_RADIUS,terrain);
  rollBall(airborne,from,{...to,terrainGrounded:false},BALL_RADIUS,terrain);
  assert.ok(airborne.quaternion.angleTo(new THREE.Quaternion())<1e-10);
});

test('a launched ball keeps rotating at the apex without any positional movement',()=>{
  const mesh=new THREE.Object3D(),spin=new BallRotation(),ball={...position(0,0,3),vx:18,vy:8,vz:-4,sideSpin:300,moving:true,terrainGrounded:false};
  spin.launch(ball);ball.vx=ball.vy=ball.vz=0;
  const before=mesh.quaternion.clone();spin.update(mesh,{...ball},ball,1/60);
  assert.ok(before.angleTo(mesh.quaternion)>.1);
  assert.ok(Math.abs(mesh.quaternion.length()-1)<1e-10);
});

test('airborne rotation is independent of the simulation tick size and includes shot side spin',()=>{
  const ball={...position(0,0,3),vx:20,vy:12,vz:-3,sideSpin:450,moving:true,terrainGrounded:false};
  const whole=new THREE.Object3D(),ticks=new THREE.Object3D(),a=new BallRotation(),b=new BallRotation();
  a.launch(ball);b.launch(ball);a.update(whole,ball,ball,.4);
  for(let i=0;i<72;i++)b.update(ticks,ball,ball,.4/72);
  assert.ok(whole.quaternion.angleTo(ticks.quaternion)<1e-7);
  assert.ok(a.angularVelocity.y<0);
});

test('ground rolling continues through a hop and returns to distance-based rolling on landing',()=>{
  const mesh=new THREE.Object3D(),spin=new BallRotation(),ball={...position(),moving:true,vx:2,vy:0,vz:0,terrainGrounded:true};
  const from={...ball};ball.x=.01;spin.update(mesh,from,ball,.01);
  assert.ok(Math.abs(spin.angularVelocity.z+1/BALL_RADIUS)<1e-8);
  const before=mesh.quaternion.clone(),launch={...ball};ball.y=.3;ball.terrainGrounded=false;spin.update(mesh,launch,ball,.01);
  assert.ok(before.angleTo(mesh.quaternion)>.1,'a slope hop retains its rolling momentum');
  ball.y=BALL_RADIUS;ball.terrainGrounded=true;const landed={...ball};ball.x+=.02;
  const expected=mesh.clone();rollBall(expected,landed,ball);
  spin.update(mesh,landed,ball,.01);assert.ok(mesh.quaternion.angleTo(expected.quaternion)<1e-7);
});

test('stationary, teed, holed and water balls do not spin, and a replacement starts fresh',()=>{
  const mesh=new THREE.Object3D(),spin=new BallRotation(),ball={...position(0,0,3),moving:true,vx:20,vy:5,vz:0,terrainGrounded:false};
  for(const state of [{moving:false},{onTee:true},{inCup:true},{inWater:true}]){
    spin.launch(ball);spin.update(mesh,ball,{...ball,...state},1/60);
    assert.deepEqual(mesh.quaternion.toArray(),new THREE.Quaternion().toArray());
  }
  const replacement={...position(),moving:false,terrainGrounded:true};spin.launch(ball);spin.update(mesh,replacement,replacement,1/60);
  assert.equal(spin.angularVelocity.length(),0);
});

test('a supported ball rolls along the rock surface instead of retaining airborne spin',()=>{
  const rock={kind:'rock',variant:7,x:0,y:0,z:0,rx:3,ry:2,rz:3,rotation:.4};
  const terrain={sample:()=>({height:-1,nx:0,ny:1,nz:0})};
  const at=x=>{const surface=rockSurfaceAt(rock,x,0);return {x,y:surface.height+BALL_RADIUS/surface.ny,z:0};};
  const from=at(0),ball={...at(.01),rockSupport:rock,moving:true,terrainGrounded:true};
  const expected=new THREE.Object3D(),mesh=new THREE.Object3D(),spin=new BallRotation();
  const angle=rollBall(expected,from,ball,BALL_RADIUS,terrain);assert.ok(angle>0);
  spin.update(mesh,from,ball,1/60,terrain);
  assert.equal(spin.flying,false);assert.ok(mesh.quaternion.angleTo(expected.quaternion)<1e-7);
  ball.moving=false;const orientation=mesh.quaternion.clone();spin.update(mesh,ball,ball,1/60,terrain);
  assert.equal(spin.angularVelocity.length(),0);assert.ok(mesh.quaternion.angleTo(orientation)<1e-7);
});
