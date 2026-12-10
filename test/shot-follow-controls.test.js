import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ShotCamera } from '../src/shot-camera.js';
import { startShotFollow, handleShotFollowKey } from '../src/shot-follow-controls.js';
import { PlayerMovement } from '../src/player-movement.js';
import { EYE_HEIGHT } from '../src/club-pose.js';

function setup(){
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera(),club=new THREE.Group();
  player.position.set(9,1,6);player.rotation.y=2.7;scene.add(player);player.add(camera,club);camera.position.y=EYE_HEIGHT;camera.rotation.x=-.8;
  const follow=new ShotCamera(scene,player,camera,club),locomotion=new PlayerMovement(),movement=new THREE.Vector3(1,0,-1),keys=new Set(['KeyW','Space','ShiftLeft']);
  const ball={x:10,y:2,z:6,vx:14,vy:4,vz:-8,moving:true},clubMotion={returns:0,returnHome(){this.returns++;}};
  return {player,camera,club,follow,locomotion,movement,keys,ball,clubMotion};
}
const input=(code,repeat=false)=>({code,repeat,prevented:false,preventDefault(){this.prevented=true;}});

test('a running hit follows the ball despite held movement keys and keyboard repeat',()=>{
  const state=setup();state.locomotion.step(.5,{z:-1,run:true});startShotFollow(state);
  assert.equal(state.keys.has('KeyW'),false);assert.equal(state.keys.has('Space'),false);
  assert.equal(state.locomotion.vz,0);assert.equal(state.movement.length(),0);
  for(const code of ['KeyW','KeyA','KeyS','KeyD','Space']){
    const event=input(code,true);assert.equal(handleShotFollowKey(event,state),'consume');assert.equal(event.prevented,true);assert.equal(state.follow.active,true);
  }
  assert.equal(state.clubMotion.returns,0);
});

test('Space returns to the impact spot without jumping or stopping the ball',()=>{
  const state=setup(),origin=state.player.position.clone();startShotFollow(state);
  state.ball.x=50;state.ball.y=8;state.ball.z=-20;
  for(let i=0;i<120;i++)state.follow.update(state.ball,1/60);
  const remote=state.camera.position.clone();assert.ok(remote.distanceTo(origin)>20);
  const event=input('Space');assert.equal(handleShotFollowKey(event,state),'consume');
  assert.equal(state.follow.phase,'fade-out');assert.equal(state.camera.parent!==state.player,true);
  for(let frame=0;frame<90&&state.follow.active;frame++)state.follow.update(state.ball,1/60);
  assert.equal(event.prevented,true);assert.equal(state.follow.active,false);assert.equal(state.camera.parent,state.player);
  assert.ok(state.player.position.equals(origin));assert.equal(state.camera.position.y,EYE_HEIGHT);
  assert.equal(state.locomotion.grounded,true);assert.equal(state.locomotion.vy,0);assert.equal(state.ball.moving,true);
  assert.equal(state.keys.has('Space'),false);assert.equal(state.clubMotion.returns,1);
});

test('without carts, Space smoothly hands the follow location back to the player without black fade',()=>{
  const state=setup();state.follow.setReturnToShot(false);startShotFollow(state);
  state.ball.x=50;state.ball.y=8;state.ball.z=-20;
  for(let i=0;i<120;i++)state.follow.update(state.ball,1/60);
  const position=state.camera.getWorldPosition(new THREE.Vector3()),direction=state.camera.getWorldDirection(new THREE.Vector3());
  const event=input('Space');assert.equal(handleShotFollowKey(event,state),'consume');
  assert.equal(event.prevented,true);assert.equal(state.follow.phase,'handoff');assert.equal(state.follow.fadeOpacity,0);
  assert.ok(state.camera.getWorldPosition(new THREE.Vector3()).distanceTo(position)<1e-8,'Space itself does not snap the view');
  assert.equal(handleShotFollowKey(input('KeyW'),state),'consume','walking waits for the camera handoff');
  for(let i=0;i<90&&state.follow.active;i++){state.follow.update(state.ball,1/60);assert.equal(state.follow.fadeOpacity,0);}
  assert.equal(state.follow.active,false);assert.equal(state.follow.returning,false);
  assert.equal(state.camera.parent,state.player);assert.ok(Math.abs(state.player.position.x-position.x)<1e-7&&Math.abs(state.player.position.z-position.z)<1e-7);
  assert.ok(state.camera.getWorldDirection(new THREE.Vector3()).distanceTo(direction)<1e-7);
  assert.equal(state.locomotion.grounded,true);assert.equal(state.locomotion.vy,0);assert.equal(state.keys.has('Space'),false);
  assert.equal(state.ball.moving,true);assert.equal(handleShotFollowKey(input('KeyW'),state),null,'movement resumes after the smooth handoff');
  for(let i=0;i<90;i++){state.follow.update(state.ball,1/60);assert.equal(state.follow.fadeOpacity,0);}
});

test('fresh movement presses do nothing during ball follow and do not queue walking',()=>{
  const state=setup(),origin=state.player.position.clone();startShotFollow(state);state.follow.update(state.ball,.4);
  assert.equal(handleShotFollowKey(input('Digit2'),state),null);assert.equal(state.follow.active,true);
  const cameraParent=state.camera.parent,cameraPosition=state.camera.position.clone(),ball={...state.ball};
  for(const code of ['KeyW','KeyA','KeyS','KeyD']){
    const event=input(code);
    assert.equal(handleShotFollowKey(event,state),'consume');assert.equal(event.prevented,true);
    assert.equal(state.follow.active,true);assert.equal(state.keys.has(code),false);
    assert.ok(state.player.position.equals(origin));assert.equal(state.camera.parent,cameraParent);
    assert.ok(state.camera.position.equals(cameraPosition));
  }
  assert.equal(state.clubMotion.returns,0);assert.deepEqual(state.ball,ball);
});

test('movement works normally after explicitly leaving ball follow',()=>{
  const state=setup();startShotFollow(state);
  handleShotFollowKey(input('Space'),state);
  assert.equal(handleShotFollowKey(input('KeyW'),state),'consume','movement waits until the fade completes');
  for(let frame=0;frame<90&&state.follow.active;frame++)state.follow.update(state.ball,1/60);
  assert.equal(handleShotFollowKey(input('KeyW'),state),null);
});
