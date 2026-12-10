import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWindTrail, stepWindTrail, windWispCount, MAX_WIND_WISPS } from '../src/wind.js';
import { WindWisps } from '../src/wind-visuals.js';

const wind={x:3,z:0,speed:3},focus={x:0,y:1.65,z:0};

test('ordinary wind fills all sides and both ground and overhead layers',()=>{
  const trails=[];
  for(let index=0;index<windWispCount(10);index++){
    const trail=createWindTrail();stepWindTrail(trail,1/60,wind,focus,()=>.5,{index});trails.push(trail);
    assert.ok(trail.history.length>=12);
  }
  assert.ok(trails.some(trail=>trail.x<-3));
  assert.ok(trails.some(trail=>trail.x>3));
  assert.ok(trails.some(trail=>trail.z<-3));
  assert.ok(trails.some(trail=>trail.z>3));
  assert.ok(trails.some(trail=>trail.y<focus.y));
  assert.ok(trails.some(trail=>trail.y>focus.y+4));
  assert.equal(windWispCount(0),0);
  assert.equal(windWispCount(100),MAX_WIND_WISPS);
});

test('looking down receives nearby gusts above the ground, while looking up receives overhead gusts',()=>{
  const down=createWindTrail(),up=createWindTrail(),observer={x:12,y:3,z:-5};
  const downView=new THREE.Vector3(0,-.94,-.342).normalize(),upView=new THREE.Vector3(0,.8,-.6);
  stepWindTrail(down,1/60,wind,observer,()=>.5,{index:0,view:downView});
  stepWindTrail(up,1/60,wind,observer,()=>.5,{index:0,view:upView});
  assert.ok(Math.hypot(down.x-observer.x,down.y-observer.y,down.z-observer.z)<2);
  assert.ok(down.y>observer.y-1.45&&down.y<observer.y);
  assert.ok(up.y>observer.y+2);
});

test('turning or moving refreshes nearby view coverage without waiting for old gusts to expire',()=>{
  const trail=createWindTrail();
  stepWindTrail(trail,1/60,wind,focus,()=>.5,{index:0,view:{x:0,y:0,z:-1}});
  assert.ok(trail.z<0);
  stepWindTrail(trail,1/60,wind,focus,()=>.5,{index:0,view:{x:0,y:0,z:1}});
  assert.ok(trail.z>0);
  const moved={x:100,y:4,z:100};
  stepWindTrail(trail,1/60,wind,moved,()=>.5,{index:0,view:{x:0,y:0,z:1}});
  assert.ok(Math.hypot(trail.x-moved.x,trail.z-moved.z)<15);
  assert.ok(trail.history.every(point=>point.x>90&&point.z>90));
});

test('ribbons use the actual render camera and start with faint moving tails',()=>{
  const wisps=new WindWisps(),camera=new THREE.PerspectiveCamera();
  camera.rotation.x=-1.2;
  wisps.trails[0].mesh.onBeforeRender(null,null,camera);
  assert.ok(wisps.view.y<-.9);
  wisps.update(1/60,wind,focus);
  const visible=wisps.trails.filter(trail=>trail.mesh.visible);
  assert.ok(visible.length>0);
  assert.ok(visible.length<=windWispCount(wind.speed*3.6));
  for(const {mesh} of wisps.trails.filter(trail=>trail.mesh.visible)){
    assert.ok(mesh.geometry.drawRange.count>0);
    assert.ok(mesh.material.uniforms.opacity.value>0);
  }
  for(let i=0;i<60;i++)wisps.update(1/60,{x:0,z:0,speed:0},focus);
  assert.ok(wisps.trails.every(trail=>!trail.mesh.visible));
});

test('new streaks ease in instead of spawning at full opacity',()=>{
  const wisps=new WindWisps({random:()=>.5});
  wisps.update(1/60,wind,focus);
  const trail=wisps.trails[0],first=trail.mesh.material.uniforms.opacity.value;
  assert.ok(first>0&&first<.002);
  for(let i=0;i<60;i++)wisps.update(1/60,wind,focus);
  assert.ok(trail.mesh.material.uniforms.opacity.value>first+.2);
  assert.ok(trail.model.x>trail.model.history[0].x,'the streak moves throughout its fade');
});

test('calming wind keeps existing streaks moving as they fade out',()=>{
  const wisps=new WindWisps({random:()=>.5});for(let i=0;i<60;i++)wisps.update(1/60,wind,focus);
  const trail=wisps.trails[0],opacity=trail.mesh.material.uniforms.opacity.value,x=trail.model.x;
  wisps.update(1/60,{x:0,z:0,speed:0},focus);
  assert.ok(trail.mesh.visible);assert.ok(trail.model.x>x);
  let previous=opacity;
  for(let i=0;i<60;i++){
    const value=trail.mesh.material.uniforms.opacity.value;
    assert.ok(value<=previous+1e-8);assert.ok(previous-value<.035,'the old streak never abruptly disappears');previous=value;
    wisps.update(1/60,{x:0,z:0,speed:0},focus);
  }
  assert.ok(wisps.trails.every(trail=>!trail.mesh.visible));
});

test('turning fades the old ribbon out before respawning it in the new view',()=>{
  const wisps=new WindWisps({random:()=>.5});for(let i=0;i<60;i++)wisps.update(1/60,wind,focus);
  const trail=wisps.trails[0];assert.ok(trail.model.z<0);
  wisps.view.set(0,0,1);wisps.update(1/60,wind,focus);
  assert.ok(trail.retiring);assert.ok(trail.model.z<0,'a visible ribbon is not teleported when turning');
  let respawns=0;
  for(let i=0;i<90;i++){
    const previous={x:trail.model.x,z:trail.model.z,opacity:trail.mesh.material.uniforms.opacity.value};
    wisps.update(1/60,wind,focus);
    if(Math.hypot(trail.model.x-previous.x,trail.model.z-previous.z)>1){
      respawns++;assert.ok(previous.opacity<.002);assert.ok(trail.mesh.material.uniforms.opacity.value<.002);
    }
  }
  assert.equal(respawns,1);assert.ok(trail.model.z>0);
});

test('the rendered head moves continuously between saved tail samples',()=>{
  const wisps=new WindWisps({random:()=>.5});for(let i=0;i<40;i++)wisps.update(1/60,wind,focus);
  const trail=wisps.trails[0];trail.model.sampleTime=0;
  const sample=trail.model.history.at(-1),old={...sample};wisps.update(.001,wind,focus);
  assert.deepEqual(sample,old,'no new stored sample was due yet');
  const point=new THREE.Vector3().fromBufferAttribute(trail.mesh.geometry.attributes.position,(trail.model.history.length-1)*2);
  assert.ok(point.distanceTo(new THREE.Vector3(trail.model.x,trail.model.y,trail.model.z))<1e-5);
  assert.ok(Math.abs(point.x-old.x)>.0001,'the live head still moved between samples');
});
