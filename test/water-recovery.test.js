import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WaterRecovery} from '../src/water-recovery.js';
import {ShotCamera} from '../src/shot-camera.js';

test('water recovery holds the splash, relocates only under black, and reveals the new stance once',()=>{
  for(const fps of [30,60,144]){
    const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera(),club=new THREE.Group();
    scene.add(player);player.add(camera,club);camera.position.y=1.5;
    const ball={x:20,y:-6,z:4,vx:10,vz:0,moving:false},follow=new ShotCamera(scene,player,camera,club);
    follow.start(ball);follow.update({...ball,moving:true},.3);
    const impactView=camera.position.clone();let resets=0;
    const recovery=new WaterRecovery(()=>{
      assert.equal(recovery.opacity,1);resets++;follow.reset();
      Object.assign(ball,{x:12,y:2.1,z:8});player.position.set(12,2,8);
    });
    recovery.start();assert.equal(recovery.start(),false);
    let elapsed=0,blackFrames=0,partialFrames=0;
    while(recovery.active&&elapsed<3){
      recovery.update(1/fps);elapsed+=1/fps;
      if(!resets){assert.ok(camera.position.equals(impactView));assert.equal(ball.x,20);assert.equal(player.position.x,0);}
      if(recovery.opacity===1)blackFrames++;
      if(recovery.opacity>0&&recovery.opacity<1)partialFrames++;
      assert.ok(recovery.opacity>=0&&recovery.opacity<=1);
    }
    assert.equal(resets,1);assert.ok(blackFrames>=2&&partialFrames>=12);
    assert.ok(elapsed>=1.5&&elapsed<1.6);assert.equal(recovery.opacity,0);
    assert.equal(camera.parent,player);assert.equal(player.position.x,ball.x);
    assert.equal(ball.z,player.position.z);
  }
});

test('space skips the wait through a fade, pauses hold their progress, and reset cancels callbacks',()=>{
  let resets=0;const recovery=new WaterRecovery(()=>{resets++;});
  recovery.start();recovery.update(.1);recovery.skip();recovery.update(.14);
  assert.equal(resets,0);assert.ok(recovery.opacity>0&&recovery.opacity<1);
  const opacity=recovery.opacity;recovery.update(0);assert.equal(recovery.opacity,opacity);
  recovery.update(.15);assert.equal(resets,1);assert.equal(recovery.opacity,1);
  recovery.reset();assert.equal(recovery.active,false);assert.equal(recovery.opacity,0);
  recovery.start(.6);assert.equal(recovery.phase,'fade-out');assert.equal(recovery.opacity,.6);
  recovery.update(.05);assert.ok(recovery.opacity>=.6);
  recovery.reset();recovery.update(3);assert.equal(resets,1);
});

test('a failed drop never leaves the view black or claims to have recovered',()=>{
  const recovery=new WaterRecovery(()=>false);recovery.start();recovery.update(2);
  assert.equal(recovery.active,false);assert.equal(recovery.opacity,0);assert.equal(recovery.recovered,false);
});
