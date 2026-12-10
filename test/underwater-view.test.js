import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createUnderwaterView } from '../src/underwater-view.js';

const settle=(view,camera,seconds=1,hz=60)=>{for(let i=0;i<seconds*hz;i++)view.update(1/hz,camera);};

test('underwater view follows the actual camera, including parent transforms and moving waves',()=>{
  const view=createUnderwaterView(),camera=new THREE.PerspectiveCamera(),player=new THREE.Group();
  player.add(camera);player.position.y=-3;camera.position.y=1;
  let wave=-1;view.setSurface(()=>wave);settle(view,camera);
  assert.equal(view.amount,1);assert.equal(view.pass.enabled,true);
  wave=-3;settle(view,camera);
  assert.equal(view.amount,0);assert.equal(view.pass.enabled,false);
  view.pass.dispose();
});

test('entering water fades smoothly at different frame rates and tiny waterline changes do not flicker',()=>{
  const amounts=[];
  for(const hz of [30,60,144]){
    const view=createUnderwaterView(),camera=new THREE.PerspectiveCamera();
    view.setSurface(()=>0);camera.position.y=-1;
    settle(view,camera,1/6,hz);amounts.push(view.amount);
    assert.ok(view.amount>.8&&view.amount<1);
    settle(view,camera);
    for(let i=0;i<90;i++){camera.position.y=i%2?.02:-.02;view.update(1/60,camera);}
    assert.equal(view.amount,1);
    camera.position.y=.2;settle(view,camera);assert.equal(view.amount,0);
    view.pass.dispose();
  }
  assert.ok(Math.max(...amounts)-Math.min(...amounts)<1e-9);
});

test('underwater fog has short visibility and restores weather fog after rendering, even on errors',()=>{
  const view=createUnderwaterView(),camera=new THREE.PerspectiveCamera(),scene=new THREE.Scene();
  scene.fog=new THREE.Fog('#abbccd',150,600);scene.background=new THREE.Color('#c0d0e0');
  const before=scene.fog.color.clone(),background=scene.background.clone();
  view.setSurface(()=>1);settle(view,camera);
  assert.throws(()=>view.render(scene,()=>{
    assert.ok(scene.fog.near<1);assert.ok(scene.fog.far<=24);
    assert.notDeepEqual(scene.fog.color,before);throw new Error('render interrupted');
  }),/render interrupted/);
  assert.equal(scene.fog.near,150);assert.equal(scene.fog.far,600);
  assert.deepEqual(scene.fog.color,before);assert.deepEqual(scene.background,background);
  view.pass.dispose();
});

test('waterless maps bypass the effect and reduced motion stops distortion animation',()=>{
  const view=createUnderwaterView({reducedMotion:true}),camera=new THREE.PerspectiveCamera();
  camera.position.y=-100;settle(view,camera);
  assert.equal(view.amount,0);assert.equal(view.pass.enabled,false);
  view.setSurface(()=>0);settle(view,camera);
  assert.equal(view.amount,1);assert.equal(view.pass.uniforms.time.value,0);
  assert.equal(view.pass.uniforms.motion.value,0);
  view.setSurface(null);settle(view,camera);assert.equal(view.amount,0);
  view.pass.dispose();
});
