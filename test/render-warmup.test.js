import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {compileForRenderTarget,waitForGpu,warmSpawnViews} from '../src/render-warmup.js';

test('shader compilation uses the HDR scene target and always restores the renderer target',async()=>{
  const canvasTarget=null,hdr={name:'HDR scene buffer'};let target=canvasTarget,compiled=0;
  const renderer={getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},async compileAsync(){assert.equal(target,hdr);compiled++;}};
  await compileForRenderTarget(renderer,{}, {},hdr);assert.equal(compiled,1);assert.equal(target,canvasTarget);
  renderer.compileAsync=async()=>{throw new Error('Compile failed');};
  await assert.rejects(compileForRenderTarget(renderer,{}, {},hdr));assert.equal(target,canvasTarget);
});

test('GPU warmup waits without blocking and deletes its completion fence',async()=>{
  const fence={},states=[1,1,2];let polls=0,yields=0,deleted=0,flushed=0;
  const gl={SYNC_GPU_COMMANDS_COMPLETE:7,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,WAIT_FAILED:4,
    fenceSync:(condition,flags)=>{assert.equal(condition,7);assert.equal(flags,0);return fence;},flush:()=>flushed++,
    clientWaitSync:(value,flags,timeout)=>{assert.equal(value,fence);assert.equal(flags,0);assert.equal(timeout,0);polls++;return states.shift();},
    isContextLost:()=>false,deleteSync:value=>{assert.equal(value,fence);deleted++;}};
  await waitForGpu({getContext:()=>gl},async()=>{yields++;});
  assert.equal(polls,3);assert.equal(yields,2);assert.equal(deleted,1);assert.equal(flushed,1);
});

test('view warmup covers every look direction without moving the parented player camera',async()=>{
  const parent=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,16/9,.025,750);
  parent.position.set(12,3,-7);parent.rotation.y=1.3;camera.position.set(0,1.2,0);camera.rotation.set(-1.1,.2,0);parent.add(camera);
  const position=camera.position.clone(),rotation=camera.quaternion.clone(),world=camera.getWorldPosition(new THREE.Vector3());
  const directions=[],programs=[];let restored=0,waits=0,yields=0;
  const result=await warmSpawnViews({renderer:{info:{programs}},camera,
    renderView:view=>{assert.notEqual(view,camera);assert.equal(view.parent,null);assert.ok(view.position.distanceTo(world)<1e-10);directions.push(view.getWorldDirection(new THREE.Vector3()));programs.push({});},
    restoreView:()=>restored++,waitGpu:async()=>waits++,yieldWork:async()=>yields++});
  assert.equal(result.views,18);assert.equal(result.newPrograms,18);assert.equal(restored,1);assert.equal(waits,19);assert.equal(yields,18);
  assert.ok(camera.position.equals(position));assert.ok(camera.quaternion.equals(rotation));assert.equal(camera.parent,parent);
  for(let pitch=-Math.PI/2;pitch<=Math.PI/2;pitch+=Math.PI/12)for(let yaw=0;yaw<Math.PI*2;yaw+=Math.PI/12){
    const direction=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
    assert.ok(directions.some(view=>view.angleTo(direction)<THREE.MathUtils.degToRad(45)),'overlapping warm views cover the full camera sphere');
  }
});

test('failed directional warmup still restores the normal camera rendering state',async()=>{
  let restored=0;
  await assert.rejects(warmSpawnViews({renderer:{info:{}},camera:new THREE.PerspectiveCamera(),
    renderView(){throw new Error('Lost context');},restoreView(){restored++;},waitGpu:async()=>{},yieldWork:async()=>{}}));
  assert.equal(restored,1);
});
