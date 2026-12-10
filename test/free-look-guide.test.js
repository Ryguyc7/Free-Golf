import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {FreeLookGuide} from '../src/free-look-guide.js';
import {ClubMotion} from '../src/club-motion.js';
import {ClubPose} from '../src/club-pose.js';
import {CLUBS} from '../src/physics.js';
import {createClubRig} from '../src/club-rig.js';
import {createClubMaterials} from '../src/club-materials.js';
import {createClubGrounding} from '../src/club-ground.js';

test('free look shows only a short, thick dashed line following the unchanged club aim',()=>{
  const player=new THREE.Group();player.position.set(4,0,-3);player.rotation.y=.7;
  const motion=new ClubMotion(),profile=CLUBS.putter,pose=new ClubPose(motion,profile);
  const rig=createClubRig(profile,createClubMaterials());rig.grounding=createClubGrounding(rig);
  const terrain={height:()=>0},guide=new FreeLookGuide(),faceAngle=.2;
  const originalPose=JSON.stringify(pose.head),originalMotion=motion.swingAngle;
  guide.update(1/60,{visible:true,player,pose,motion,profile,faceAngle,terrain,rig});
  assert.equal(guide.visible,true);assert.equal(guide.children.length,1);assert.equal(guide.arc,undefined);
  assert.equal(guide.aim.isLineSegments2,true);assert.equal(guide.aim.material.dashed,false,'solid dash strokes retain round end caps');
  assert.equal(guide.aim.material.linewidth,4.5);
  const {instanceStart,instanceEnd}=guide.aim.geometry.attributes;
  const start=new THREE.Vector3().fromBufferAttribute(instanceStart,0),end=new THREE.Vector3().fromBufferAttribute(instanceEnd,instanceEnd.count-1);
  assert.equal(instanceStart.count,6);
  for(let i=0;i<instanceStart.count-1;i++){
    const dashEnd=new THREE.Vector3().fromBufferAttribute(instanceEnd,i),nextStart=new THREE.Vector3().fromBufferAttribute(instanceStart,i+1);
    assert.ok(Math.abs(dashEnd.distanceTo(nextStart)-.07)<1e-5,'round strokes preserve the existing gaps');
  }
  assert.ok(start.distanceTo(guide.contact.clone().add(new THREE.Vector3(0,.016,0)))<1e-5);
  const direction=end.clone().sub(start);direction.y=0;direction.normalize();
  const expected=new THREE.Vector3(-Math.cos(faceAngle),0,-Math.sin(faceAngle)).applyQuaternion(player.quaternion);
  assert.ok(direction.distanceTo(expected)<1e-5);assert.ok(Math.abs(end.distanceTo(start)-.9)<1e-5);
  assert.equal(JSON.stringify(pose.head),originalPose);assert.equal(motion.swingAngle,originalMotion,'preview never changes the real swing');
  for(let i=0;i<90;i++)guide.update(1/60,{visible:false});
  assert.equal(guide.visible,false);guide.dispose();
});

test('dash marks fade smoothly to zero and can reappear midway without an opacity jump',()=>{
  const guide=new FreeLookGuide(),player=new THREE.Group(),motion=new ClubMotion(),profile=CLUBS.putter;
  const state={visible:true,player,motion,profile,pose:new ClubPose(motion,profile),terrain:{height:()=>0}};
  guide.update(.2,state);
  assert.equal(guide.opacity,1);assert.equal(guide.aim.material.alphaToCoverage,false,'fade uses continuous transparency');
  state.visible=false;guide.update(0,state);assert.equal(guide.opacity,1,'release begins from the current opacity');
  let previous=guide.opacity;
  for(let i=0;i<18;i++){
    guide.update(1/60,state);assert.ok(guide.opacity<previous);assert.equal(guide.visible,true);previous=guide.opacity;
  }
  const fading=guide.opacity;
  state.visible=true;guide.update(0,state);assert.equal(guide.opacity,fading,'re-holding does not pop the marks on');
  guide.update(.2,state);assert.equal(guide.opacity,1);
  state.visible=false;guide.update(.5,state);assert.equal(guide.opacity,0);assert.equal(guide.visible,false);
  guide.dispose();
});
