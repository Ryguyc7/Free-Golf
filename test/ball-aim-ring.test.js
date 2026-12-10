import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BallAimRing } from '../src/ball-aim-ring.js';
import { ClubPose, EYE_HEIGHT } from '../src/club-pose.js';
import { ClubMotion } from '../src/club-motion.js';
import { BALL_RADIUS, CLUBS, createBall } from '../src/physics.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider } from '../src/club-collision.js';
import { createClubGrounding } from '../src/club-ground.js';

const material=new THREE.MeshStandardMaterial(),materials={metal:material,dark:material,shaft:material,rubber:material};
const rigs=new Map(Object.values(CLUBS).map(profile=>{
  const rig=createClubRig(profile,materials);rig.collider=createClubCollider(rig);rig.grounding=createClubGrounding(rig);return [profile,rig];
}));
const terrain={height:()=>0};

function setup(profile=CLUBS.driver){
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,16/9,.025,950);
  player.add(camera);camera.position.y=EYE_HEIGHT;
  const motion=new ClubMotion(profile.motion,profile.length),pose=new ClubPose(motion,profile);
  camera.rotation.x=pose.stancePitch;
  return {player,camera,motion,pose,profile,rig:rigs.get(profile),terrain,ball:createBall(0,-pose.addressDistance),ring:new BallAimRing()};
}

test('the centered height is green for every club and looking high or low moves the ring and turns it red',()=>{
  for(const profile of Object.values(CLUBS)){
    const state=setup(profile),{ring,pose,motion}=state;
    ring.update(state);assert.ok(Math.abs(ring.heightError)<1e-8);assert.ok(Math.abs(ring.offset)<1e-8);
    assert.ok(ring.ring.material.color.g>ring.ring.material.color.r);
    pose.reset(motion,pose.stancePitch+.15);ring.update(state);assert.equal(ring.visible,true);
    assert.ok(ring.offset>0);assert.ok(ring.ring.material.color.r>ring.ring.material.color.g);
    pose.reset(motion,pose.stancePitch-.15);ring.update(state);assert.equal(ring.visible,true);
    assert.ok(ring.offset<0);assert.ok(ring.ring.material.color.r>ring.ring.material.color.g);
  }
});

test('the preview accounts for ball elevation, current lift, and player elevation without changing the real swing',()=>{
  const state=setup(),{ring,ball,motion,pose,player}=state;
  ball.y+=.09;ring.update(state);assert.ok(ring.heightError<-.08);
  motion.channels.lift.value=.09;pose.reset(motion,pose.stancePitch);ring.update(state);
  assert.ok(Math.abs(ring.heightError)<1e-8);
  const before=JSON.stringify({motion,head:pose.head,hand:pose.hand});
  for(const angle of [-2,-1,0,1,2]){
    motion.swingAngle=angle;ring.update(state);assert.ok(Math.abs(ring.heightError)<1e-8);
  }
  motion.swingAngle=motion.channels.angle.value;
  assert.equal(JSON.stringify({motion,head:pose.head,hand:pose.hand}),before);
  player.position.y=2;ball.y+=2;ring.update(state);assert.ok(Math.abs(ring.heightError)<1e-8);
});

test('the moving ring conforms to the ball surface and hides during flight or other views',()=>{
  const state=setup(),{ring,pose,motion,ball}=state;
  for(const pitch of [pose.stancePitch-.3,pose.stancePitch,pose.stancePitch+.3]){
    pose.reset(motion,pitch);ring.update(state);
    const positions=ring.ring.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const p=new THREE.Vector3().fromBufferAttribute(positions,i);
      assert.ok(p.length()>BALL_RADIUS&&p.length()<BALL_RADIUS+.002);
    }
  }
  for(const key of ['moving','inCup','inWater','holed']){
    ball[key]=true;ring.update(state);assert.equal(ring.visible,false);ball[key]=false;
  }
  ring.update({...state,visible:false});assert.equal(ring.visible,false);
  ring.update(state);assert.equal(ring.visible,true);
});

test('the strike band wraps across the ball while rendering only its near half',()=>{
  const state=setup(),{ring,camera,ball,player}=state;
  for(const yaw of [0,.8,Math.PI,-2.1]){
    player.rotation.y=yaw;
    const world=player.localToWorld(new THREE.Vector3(0,ball.y,-state.pose.addressDistance));
    ball.x=world.x;ball.z=world.z;ring.update(state);assert.equal(ring.visible,true);
    ring.updateMatrixWorld(true);
    const eye=camera.getWorldPosition(new THREE.Vector3()),towardEye=eye.sub(ring.position).normalize();
    const positions=ring.ring.geometry.attributes.position;
    let minX=Infinity,maxX=-Infinity,minDepth=Infinity,maxDepth=-Infinity;
    for(let i=0;i<positions.count;i++){
      const local=new THREE.Vector3().fromBufferAttribute(positions,i);
      minX=Math.min(minX,local.x);maxX=Math.max(maxX,local.x);
      minDepth=Math.min(minDepth,local.z);maxDepth=Math.max(maxDepth,local.z);
      const normal=local.clone().applyQuaternion(ring.quaternion).normalize();
      assert.ok(normal.dot(towardEye)>-1e-6,'the back half is never drawn');
    }
    assert.ok(maxX-minX>BALL_RADIUS*1.95,'the stripe reaches around both sides of the ball');
    assert.ok(maxDepth-minDepth>BALL_RADIUS*.95,'the stripe curves around the sphere instead of staying flat');
    assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(ring.quaternion).dot(towardEye)>.99999,'the band follows the visible hemisphere');
    assert.equal(ring.ring.material.depthTest,true,'the ball occludes any hidden parts of the stripe');
  }
});

test('the complete low aiming arc stays readable from steep and shallow views without extra symbols',()=>{
  const state=setup(),{ring,camera,ball,pose,motion}=state;
  for(const cameraPosition of [[0,EYE_HEIGHT,ball.z+.1],[0,ball.y+.1,ball.z+1],[.7,EYE_HEIGHT,ball.z-.4]]){
    camera.position.set(...cameraPosition);camera.lookAt(new THREE.Vector3(ball.x,ball.y,ball.z));
    for(const pitch of [pose.stancePitch-.15,pose.stancePitch,pose.stancePitch+.15]){
      pose.reset(motion,pitch);ring.update(state);assert.equal(ring.visible,true);ring.updateMatrixWorld(true);
      const eye=camera.getWorldPosition(new THREE.Vector3()),centre=new THREE.Vector3(ball.x,ball.y,ball.z);
      const positions=ring.ring.geometry.attributes.position;let front=0;
      for(let i=0;i<positions.count;i++){
        const point=ring.ring.localToWorld(new THREE.Vector3().fromBufferAttribute(positions,i));
        const normal=point.clone().sub(centre).normalize(),towardEye=eye.clone().sub(point).normalize();
        if(normal.dot(towardEye)>0)front++;
      }
      assert.ok(front/positions.count>.9,'at least 90% of the arc remains on the visible surface, even at low aim');
    }
  }
  assert.equal(ring.children.length,2,'only the band and its outline remain');
  assert.ok(ring.bandOutline.material.color.g<.1,'a dark border contrasts with the white ball');
  ball.moving=true;ring.update(state);assert.equal(ring.visible,false,'all guide parts hide during a shot');
});

test('the aim ring hides for horizontal misalignment while retaining high/low guidance and backswing visibility',()=>{
  for(const profile of Object.values(CLUBS)){
    const state=setup(profile),{ring,ball,player,pose,motion}=state;
    const start={x:ball.x,z:ball.z};
    ring.update(state);assert.equal(ring.visible,true);
    for(const [dx,dz] of [[.65,0],[-.65,0],[0,.4],[0,-.4]]){
      ball.x=start.x+dx;ball.z=start.z+dz;ring.update(state);assert.equal(ring.visible,false);
    }
    ball.x=start.x;ball.z=start.z;
    player.rotation.y=Math.PI;ring.update(state);assert.equal(ring.visible,false);
    player.rotation.y=0;
    for(const pitch of [pose.stancePitch-.15,pose.stancePitch,pose.stancePitch+.15]){
      pose.reset(motion,pitch);
      for(const swing of [-2,0,2]){motion.swingAngle=swing;ring.update(state);assert.equal(ring.visible,true);}
    }
    player.position.set(8,0,-4);player.rotation.y=.75;
    const world=player.localToWorld(new THREE.Vector3(start.x,ball.y,start.z));
    ball.x=world.x;ball.z=world.z;ring.update(state);assert.equal(ring.visible,true);
  }
});

test('the guide disappears when high aim, excessive lift or ball elevation puts the whole swing out of reach',()=>{
  for(const profile of Object.values(CLUBS)){
    const state=setup(profile),{ring,pose,motion,ball}=state;
    ring.update(state);assert.equal(ring.visible,true,profile.name);
    pose.reset(motion,pose.stancePitch+.6);ring.update(state);assert.equal(ring.visible,false,profile.name);
    pose.reset(motion,pose.stancePitch);motion.channels.lift.value=.8;ring.update(state);assert.equal(ring.visible,false,profile.name);
    motion.channels.lift.value=0;ball.y+=2;ring.update(state);assert.equal(ring.visible,false,profile.name);
    ball.y-=2;ring.update(state);assert.equal(ring.visible,true,profile.name);
  }
});

test('reach checks reuse unchanged predictions and never move the real club or swing',()=>{
  const state=setup(),{ring,rig,pose,motion}=state;
  const before=JSON.stringify({pose:pose.head,rotation:pose.rotation,motion,position:rig.root.position,clubRotation:rig.root.quaternion});
  const original=rig.collider.overlap;let calls=0;
  rig.collider.overlap=function(...args){calls++;return original.apply(this,args);};
  try{
    ring.update(state);assert.equal(ring.visible,true);const first=calls;assert.ok(first>0);
    for(const angle of [-2,-1,0,1,2]){motion.swingAngle=angle;ring.update(state);assert.equal(ring.visible,true);}
    assert.equal(calls,first,'backswing alone does not re-run the collision prediction');
    motion.swingAngle=motion.channels.angle.value;
    assert.equal(JSON.stringify({pose:pose.head,rotation:pose.rotation,motion,position:rig.root.position,clubRotation:rig.root.quaternion}),before);
  }finally{rig.collider.overlap=original;}
});
