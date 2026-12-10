import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareGolfCartModel } from '../src/golf-cart-model.js';
import { createRigidBallCollider, resolveCartBall } from '../src/dynamic-ball-collision.js';
import { PlayerImpacts, sweepPlayerSphere } from '../src/player-impacts.js';
import { PlayerKnockdown } from '../src/player-knockdown.js';
import { createPlayerAvatar } from '../src/player-avatar.js';
import { createClubCollider } from '../src/club-collision.js';
import { createBall } from '../src/physics.js';

const flat={height:()=>0};
test('actual cart roof, hood and wheels deflect fast balls but the open cabin remains open',async()=>{
  const bytes=await fs.readFile(new URL('../public/models/golf-cart.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const model=prepareGolfCartModel(scene);
  const cart={physics:{vx:0,vy:0,vz:0},syncModel:()=>model.root.updateMatrixWorld(true),
    ballColliders:[model.chassis,...model.wheels.map(w=>w.spin)].map(createRigidBallCollider)};
  for(const [from,to,velocity] of [
    [{x:0,y:.48,z:3},{x:0,y:.48,z:0},{x:0,y:0,z:-60}],
    [{x:0,y:3,z:0},{x:0,y:1.3,z:0},{x:0,y:-60,z:0}],
    [{x:-2,y:.235,z:model.wheels[0].z},{x:0,y:.235,z:model.wheels[0].z},{x:60,y:0,z:0}],
  ]){
    const ball={...createBall(),...to,vx:velocity.x,vy:velocity.y,vz:velocity.z};
    assert.ok(resolveCartBall(ball,from,[cart],flat,.05));
    assert.ok(ball.vx*velocity.x+ball.vy*velocity.y+ball.vz*velocity.z<0,'the incoming velocity reflects');
    assert.ok(Math.hypot(ball.vx,ball.vy,ball.vz)<=60.001);
  }
  const from={x:-2,y:1.25,z:.35},to={x:2,y:1.25,z:.35};
  assert.ok(cart.ballColliders.every(c=>!c.contact(from,to,.05)),'no invisible filled box through the cabin');
});

test('a moving collider catches a stationary ball and transformed surfaces keep their normals',()=>{
  const root=new THREE.Mesh(new THREE.BoxGeometry(.1,1,1),new THREE.MeshBasicMaterial());root.position.x=-1;
  const collider=createRigidBallCollider(root),point={x:0,y:.5,z:0};collider.capture();root.position.x=1;
  const hit=collider.contact(point,point,.05);assert.ok(hit);assert.ok(hit.normal.x>.9);
  root.position.set(4,1,3);root.rotation.y=Math.PI/2;
  const transformed=createRigidBallCollider(root);
  const contact=transformed.contact({x:4,y:1.5,z:1},{x:4,y:1.5,z:5},.05);
  assert.ok(contact);assert.ok(contact.normal.z<-.9);
});

test('player sweeps catch very fast shots, ignore misses and resolve initial overlaps',()=>{
  assert.ok(sweepPlayerSphere({x:-20,y:1,z:0},{x:20,y:1,z:0},new THREE.Vector3(0,1,0),.3));
  assert.equal(sweepPlayerSphere({x:-20,y:2,z:0},{x:20,y:2,z:0},new THREE.Vector3(0,1,0),.3),null);
  assert.ok(sweepPlayerSphere({x:0,y:1,z:0},{x:0,y:1,z:0},new THREE.Vector3(0,1,0),.3).depth>.29);
});

function targetSystem(){
  const events=[],impacts=new PlayerImpacts({terrain:flat,onImpact:event=>events.push(event)}),scene=new THREE.Scene();
  const player=new THREE.Group();scene.add(player);
  const avatar=createPlayerAvatar(player,{isLocal:false,impacts,id:'peer'});
  return {events,impacts,player,avatar,scene};
}

test('ball hits bounce from another golfer, knock them down once and never hit the shooter',()=>{
  const {events,impacts,avatar}=targetSystem(),centre=avatar.knockdown.anchors()[0];
  const from={x:centre.x-2,y:centre.y,z:centre.z},to={x:centre.x+2,y:centre.y,z:centre.z};
  const ball={...createBall(),...to,vx:30,vy:0,vz:0};
  assert.equal(impacts.resolveBall(ball,from,.1,{ownerId:'peer'}),null);
  assert.equal(impacts.resolveBall(ball,from,.1,{ownerId:'shooter'}),'peer');
  assert.ok(ball.vx<0);assert.ok(avatar.knockdown.active);assert.equal(events.length,1);
  assert.equal(impacts.knockDown('peer',new THREE.Vector3(3,0,0)),false);
  impacts.step(4.2);assert.equal(avatar.knockdown.active,false);
});

test('real swept club heads knock down peers; passive clubs, misses and the owner are ignored',()=>{
  const {impacts,avatar}=targetSystem(),centre=avatar.knockdown.anchors()[0];
  const head=new THREE.Mesh(new THREE.BoxGeometry(.15,.12,.12),new THREE.MeshBasicMaterial()),root=new THREE.Group();root.add(head);
  const sweep={collider:createClubCollider({root,head}),from:centre.clone().add(new THREE.Vector3(-1,0,0)),to:centre.clone().add(new THREE.Vector3(1,0,0)),
    fromRotation:new THREE.Quaternion(),toRotation:new THREE.Quaternion(),dt:.1};
  assert.deepEqual(impacts.swing(sweep,{ownerId:'shooter'}),[]);
  assert.deepEqual(impacts.swing(sweep,{ownerId:'peer',canStrike:true}),[]);
  assert.deepEqual(impacts.swing({...sweep,from:sweep.from.clone().addScalar(5),to:sweep.to.clone().addScalar(5)},{ownerId:'shooter',canStrike:true}),[]);
  assert.deepEqual(impacts.swing(sweep,{ownerId:'shooter',canStrike:true}),['peer']);
  assert.deepEqual(impacts.swing(sweep,{ownerId:'shooter',canStrike:true}),[]);
});

test('articulated knockdowns settle above slopes, keep limb lengths and recover without returning to the launch spot',()=>{
  const terrain={height:(x,z)=>.12*x+.05*z},physics=new PlayerKnockdown(terrain);
  const anchors=[[0,1.18,0],[0,.48,0],[-.09,.09,0],[.09,.09,0]].map(p=>new THREE.Vector3(...p));
  physics.start(anchors,new THREE.Vector3(5,0,2));
  for(let i=0;i<540;i++){
    physics.step(1/180);
    for(const n of physics.nodes){assert.ok(n.position.toArray().every(Number.isFinite));assert.ok(n.position.y>=terrain.height(n.position.x,n.position.z)+n.radius-1e-8);}
    for(const link of physics.links)assert.ok(Math.abs(physics.nodes[link.a].position.distanceTo(physics.nodes[link.b].position)-link.length)<.025);
  }
  assert.ok(physics.nodes[0].position.y<.9);assert.ok(physics.nodes[1].position.x>.2);
  physics.step(1.2);assert.equal(physics.active,false);
});

test('visible avatar and bag follow the fall, legs remain finite and standing restores cleanly',()=>{
  const {avatar,player,impacts,scene}=targetSystem(),camera=new THREE.PerspectiveCamera();scene.add(camera);camera.position.set(4,3,4);
  const rig={root:new THREE.Group()};
  avatar.knockdown.knockDown(new THREE.Vector3(4,0,1));
  let minimum=Infinity;
  for(let i=0;i<760;i++){
    impacts.step(1/180);avatar.update({camera,rig,dt:1/180,clubVisible:false});
    const head=avatar.character.parts.head.getWorldPosition(new THREE.Vector3());minimum=Math.min(minimum,head.y);
    assert.ok(head.toArray().every(Number.isFinite));
    for(const bone of avatar.character.parts.body.skeleton.bones)assert.ok(bone.scale.distanceTo(new THREE.Vector3(1,1,1))<1e-6);
  }
  assert.ok(minimum<.8,'the visible head actually falls toward the turf');
  assert.equal(avatar.knockdown.active,false);assert.equal(avatar.body.parent,player);assert.equal(avatar.bag.root.parent,player);
  assert.ok(player.position.x>.2,'recovery stays near the fallen body');assert.ok(avatar.body.quaternion.angleTo(new THREE.Quaternion())<1e-8);
  const unregister=avatar.unregisterImpacts;unregister();assert.equal(impacts.players.size,0);
});
