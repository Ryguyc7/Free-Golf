import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EYE_HEIGHT } from '../src/club-pose.js';
import { ShotCamera } from '../src/shot-camera.js';
import { BALL_OFFSET_Z, CLUBS, FIXED_STEP, createBall, strikeBall, stepBall } from '../src/physics.js';

function setup() {
  const scene = new THREE.Scene();
  const player = new THREE.Group();
  player.rotation.y = 0.4;
  scene.add(player);
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = EYE_HEIGHT;
  camera.rotation.x = -0.78;
  const club = new THREE.Group();
  player.add(camera, club);
  const ball = createBall();
  strikeBall(ball, { x: -20, z: 0 }, CLUBS.driver.loft, CLUBS.driver.transfer);
  return { scene, player, camera, club, ball, follow: new ShotCamera(scene, player, camera, club) };
}

test('impact preserves the view and waits before following', () => {
  const { camera, club, ball, follow } = setup();
  const position = camera.getWorldPosition(new THREE.Vector3());
  const rotation = camera.getWorldQuaternion(new THREE.Quaternion());
  follow.start(ball);
  follow.update(ball, 0.24);
  assert.ok(camera.position.distanceTo(position) < 1e-10);
  assert.ok(camera.quaternion.angleTo(rotation) < 1e-7);
  assert.equal(club.visible, true);
  follow.update(ball, 0.02);
  assert.ok(camera.position.distanceTo(position) > 0);
  assert.ok(camera.position.distanceTo(follow.destination) > 0.1);
  assert.equal(club.visible, false);
});

test('camera damping behaves consistently at different frame rates', () => {
  const run = (fps) => {
    const state = setup();
    state.follow.start(state.ball);
    for (let i = 0; i < fps * 3; i++) state.follow.update(state.ball, 1 / fps);
    return state.camera;
  };
  const slow = run(30), fast = run(120);
  assert.ok(slow.position.distanceTo(fast.position) < 0.001);
  assert.ok(slow.quaternion.angleTo(fast.quaternion) < 0.001);
});

test('camera trails the actual launch direction and stays above the ground', () => {
  for (const direction of [-1, 1]) {
    const { ball, camera, follow } = setup();
    ball.vx = direction * 20;
    follow.start(ball);
    ball.x = direction * 10;
    for (let i = 0; i < 360; i++) follow.update(ball, 1 / 120);
    assert.ok(Math.abs(camera.position.x - (ball.x - direction * 3.6)) < 0.001);
    assert.ok(camera.position.y >= EYE_HEIGHT);
  }
});

test('a complete shot follows the ball and fades back to the exact original stance', () => {
  const { ball, camera, player, club, follow } = setup();
  const origin=player.position.clone(),rotation=player.rotation.clone(),pitch=camera.rotation.x;
  follow.start(ball);
  let steps = 0;
  while (follow.active && steps++ < 180 * 90) {
    stepBall(ball, FIXED_STEP, CLUBS.driver.restitution);
    follow.update(ball, FIXED_STEP);
    assert.ok(Number.isFinite(camera.position.x + camera.position.y + camera.position.z));
    assert.ok(player.position.equals(origin),'the detached camera never moves the player');
  }
  assert.equal(ball.moving, false);
  assert.equal(follow.active, false);
  assert.equal(camera.parent, player);
  assert.equal(club.visible, true);
  assert.ok(Math.hypot(ball.x-origin.x,ball.z-origin.z)>3,'the ball travels away from the original stance');
  assert.deepEqual(player.rotation.toArray(),rotation.toArray());assert.equal(camera.rotation.x,pitch);
  assert.deepEqual(camera.position.toArray(), [0, EYE_HEIGHT, 0]);
});

test('reset interrupts a shot camera immediately and another hit can start it again', () => {
  const { ball, camera, player, club, follow } = setup();
  follow.start(ball);
  follow.update(ball, 0.4);
  follow.reset();
  assert.equal(follow.active, false);
  assert.equal(camera.parent, player);
  assert.equal(club.visible, true);
  follow.start(ball);
  assert.equal(follow.phase, 'delay');
  assert.equal(follow.elapsed, 0);
});

test('return keeps the impact stance even when the selected club stance is different',()=>{
  const {ball,camera,player,follow}=setup();
  player.position.set(8,2,-4);player.rotation.y=2.6;camera.rotation.x=-1.1;
  const origin=player.position.clone();follow.setStance(.55,-1.24);follow.start(ball);
  ball.moving=false;
  for(let i=0;i<180*10&&follow.active;i++)follow.update(ball,FIXED_STEP);
  assert.equal(follow.active,false);
  assert.ok(player.position.equals(origin));assert.equal(player.rotation.y,2.6);
  assert.ok(Math.abs(camera.rotation.x+1.1)<1e-8);
});

test('looking around offsets the tracked view without disabling smooth ball following', () => {
  const baseline = setup(), manual = setup();
  for (const state of [baseline, manual]) state.follow.start(state.ball);
  manual.follow.look(.6, .15);
  for (let i = 0; i < 240; i++) {
    baseline.follow.update(baseline.ball, 1/120);
    manual.follow.update(manual.ball, 1/120);
  }
  assert.equal(manual.follow.active, true);
  assert.ok(manual.camera.position.distanceTo(baseline.camera.position) < 1e-10);
  assert.ok(manual.camera.quaternion.angleTo(baseline.camera.quaternion) > .5);
});

test('ball follow allows full vertical look without overscroll dead zones',()=>{
  const {camera,ball,follow}=setup();follow.start(ball);ball.y=5;
  for(let i=0;i<120;i++)follow.update(ball,1/60);
  for(const sign of [1,-1]){
    follow.look(0,sign*100);for(let i=0;i<150;i++)follow.update(ball,1/60);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y*sign>.99999);
    const before=camera.quaternion.clone();follow.look(0,-sign*.05);
    for(let i=0;i<60;i++)follow.update(ball,1/60);
    assert.ok(camera.quaternion.angleTo(before)>.02,'opposite input immediately moves back from the pole');
  }
});

test('stopping follow mid-flight restores the shot origin rather than the camera location', () => {
  const { camera, player, club, ball, follow } = setup();
  player.position.set(3,1,-2);player.rotation.y=2.6;
  const origin=player.position.clone(),rotation=player.rotation.clone(),localPosition=camera.position.clone(),pitch=camera.rotation.x;
  follow.start(ball);
  ball.x = -12; ball.y = 4;
  for (let i = 0; i < 120; i++) follow.update(ball, 1/120);
  const position = camera.getWorldPosition(new THREE.Vector3());
  assert.ok(position.distanceTo(player.getWorldPosition(new THREE.Vector3()))>3);
  follow.release();
  assert.equal(follow.active, false);
  assert.equal(camera.parent, player);
  assert.equal(club.visible, true);
  assert.ok(player.position.equals(origin));assert.deepEqual(player.rotation.toArray(),rotation.toArray());
  assert.ok(camera.position.equals(localPosition));assert.equal(camera.rotation.x,pitch);
  assert.ok(camera.getWorldPosition(new THREE.Vector3()).distanceTo(position)>3);
});

test('looking around during flight still returns to the original shot location', () => {
  const { camera, player, ball, follow } = setup();
  const origin=player.position.clone();follow.start(ball);
  follow.look(.5, .1);
  ball.x = -10; ball.moving = false;
  for (let i = 0; i < 360 && follow.active; i++) follow.update(ball, 1/120);
  assert.equal(follow.active, false);
  assert.equal(camera.parent, player);
  assert.ok(player.position.equals(origin));
  assert.ok(Math.hypot(player.position.x - ball.x, player.position.z - ball.z) > 2);
});

test('looking during the return cannot interrupt the fade or swing the camera across the course', () => {
  const { ball, follow, camera,player } = setup();
  const origin=player.position.clone(),yaw=player.rotation.y;
  follow.start(ball);
  ball.moving = false;
  for (let i = 0; i < 240 && !follow.returning; i++) follow.update(ball, 1/120);
  assert.equal(follow.phase, 'fade-out');
  const position=camera.position.clone(),orientation=camera.quaternion.clone();
  follow.look(.1, 0);
  assert.equal(follow.active, true);assert.ok(camera.position.equals(position));assert.ok(camera.quaternion.equals(orientation));
  for(let i=0;i<120&&follow.active;i++)follow.update(ball,1/120);
  assert.equal(follow.active,false);
  assert.ok(player.position.equals(origin));assert.equal(camera.parent,player);
  assert.equal(player.rotation.y,yaw);
});

test('with carts, return cuts cameras only at full black, with a smooth fade and no visible return flight',()=>{
  for(const automatic of [false,true]){
    const {ball,follow,camera,player}=setup();follow.setReturnToShot(true);follow.start(ball);
    ball.x=-40;ball.y=12;for(let i=0;i<120;i++)follow.update(ball,1/60);
    if(automatic){ball.moving=false;for(let i=0;i<90&&!follow.returning;i++)follow.update(ball,1/60);}
    else assert.equal(follow.beginReturn(),true);
    const position=camera.getWorldPosition(new THREE.Vector3()),rotation=camera.getWorldQuaternion(new THREE.Quaternion());
    let previousOpacity=0,cut=false;
    for(let i=0;i<120&&follow.active;i++){
      const detached=camera.parent!==player;follow.update(ball,1/120);
      assert.ok(Math.abs(follow.fadeOpacity-previousOpacity)<.08,'opacity ramps smoothly');previousOpacity=follow.fadeOpacity;
      if(detached&&camera.parent===player){assert.equal(follow.fadeOpacity,1,'repositioning happens behind a fully black screen');cut=true;}
      if(camera.parent!==player){assert.ok(camera.getWorldPosition(new THREE.Vector3()).distanceTo(position)<1e-8);assert.ok(camera.getWorldQuaternion(new THREE.Quaternion()).angleTo(rotation)<1e-7);}
    }
    assert.equal(cut,true);assert.equal(follow.active,false);assert.equal(follow.fadeOpacity,0);
    assert.equal(ball.moving,!automatic,'the fade does not stop or restart the ball');
  }
});

test('repeated return requests do not restart the fade and resets always clear black',()=>{
  const {ball,follow,camera,player}=setup();follow.start(ball);follow.update(ball,.4);
  follow.beginReturn();follow.update(ball,.1);const opacity=follow.fadeOpacity;
  assert.equal(follow.beginReturn(),false);assert.equal(follow.fadeOpacity,opacity);
  follow.reset();assert.equal(follow.fadeOpacity,0);assert.equal(follow.phase,'idle');assert.equal(camera.parent,player);
  follow.start(ball);assert.equal(follow.fadeOpacity,0);assert.equal(follow.phase,'delay');
});

test('each new shot captures its own starting spot and an explicit reset can relocate the player',()=>{
  const {ball,follow,player}=setup();
  for(const origin of [new THREE.Vector3(8,2,-5),new THREE.Vector3(-12,3,30)]){
    player.position.copy(origin);follow.start(ball);follow.update(ball,.4);follow.release();assert.ok(player.position.equals(origin));
    for(let frame=0;frame<120;frame++)follow.update(ball,1/60);assert.ok(player.position.equals(origin));
  }
  follow.start(ball);player.position.set(90,0,15);follow.reset();assert.deepEqual(player.position.toArray(),[90,0,15]);
});

test('without carts, stopping follow places the golfer below the camera on the terrain',()=>{
  const {ball,camera,player,club,follow}=setup();
  follow.terrain={height:(x,z)=>2+x*.02-z*.01};follow.setReturnToShot(false);
  const origin=player.position.clone();let relocated=0;follow.onRelocate=()=>relocated++;
  follow.start(ball);ball.x=-30;ball.z=12;ball.y=20;
  for(let i=0;i<120;i++)follow.update(ball,1/60);
  assert.ok(player.position.equals(origin),'following itself still leaves the golfer in place');
  const at=camera.getWorldPosition(new THREE.Vector3()),direction=camera.getWorldDirection(new THREE.Vector3());
  follow.release();
  assert.ok(Math.abs(player.position.x-at.x)<1e-8&&Math.abs(player.position.z-at.z)<1e-8);
  assert.equal(player.position.y,follow.terrain.height(at.x,at.z));
  assert.equal(camera.parent,player);assert.deepEqual(camera.position.toArray(),[0,EYE_HEIGHT,0]);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).distanceTo(direction)<1e-7,'look direction stays consistent after spawning');
  assert.equal(club.visible,true);assert.equal(relocated,1);assert.equal(ball.moving,true);
  follow.release();assert.equal(relocated,1,'cleanup runs once');
});

test('without carts, automatic follow completion spawns by the ball rather than returning to impact',()=>{
  const {ball,player,follow}=setup();follow.setReturnToShot(false);follow.start(ball);
  ball.x=-45;ball.z=18;ball.y=.02;ball.moving=false;
  let handoff=false;
  for(let i=0;i<300&&follow.active;i++){follow.update(ball,1/60);assert.equal(follow.fadeOpacity,0);handoff||=follow.phase==='handoff';}
  assert.equal(handoff,true,'automatic completion eases back to eye height');
  assert.equal(follow.active,false);assert.equal(follow.phase,'idle');
  assert.ok(Math.hypot(player.position.x-ball.x,player.position.z-ball.z)<6);
  assert.ok(Math.hypot(player.position.x,player.position.z)>35);assert.equal(player.position.y,0);
});

test('entering ball follow accelerates smoothly from the exact impact view',()=>{
  const {ball,camera,follow}=setup();follow.start(ball);ball.x=-25;ball.y=12;
  follow.update(ball,.25);const start=camera.position.clone(),rotation=camera.quaternion.clone();
  assert.ok(camera.position.distanceTo(follow.returnPosition)<1e-10,'the delay boundary does not move the view');
  follow.update(ball,.001);
  assert.ok(camera.position.distanceTo(start)<.001,'following starts with almost zero velocity');
  assert.ok(camera.quaternion.angleTo(rotation)<.001,'the look direction starts without a jolt');
  for(let i=0;i<90;i++)follow.update(ball,1/120);
  assert.ok(camera.position.distanceTo(start)>5,'the eased transition still reaches ball follow');
});

test('leaving follow without carts eases to grounded eye height and reparents without a jump',()=>{
  for(const fps of [30,60,144]){
    const {ball,camera,player,follow}=setup();follow.setReturnToShot(false);
    follow.terrain={height:()=>3};follow.start(ball);ball.x=-30;ball.z=12;ball.y=20;
    for(let i=0;i<fps*2;i++)follow.update(ball,1/fps);
    const origin=player.position.clone(),start=camera.getWorldPosition(new THREE.Vector3()),direction=camera.getWorldDirection(new THREE.Vector3());
    let relocations=0;follow.onRelocate=()=>relocations++;
    follow.beginReturn();assert.equal(follow.phase,'handoff');
    assert.ok(camera.getWorldPosition(new THREE.Vector3()).distanceTo(start)<1e-10);
    const heightChange=Math.abs(start.y-(3+EYE_HEIGHT));let previous=start.clone();
    for(let i=0;i<fps*2&&follow.active;i++){
      follow.update(ball,1/fps);const current=camera.getWorldPosition(new THREE.Vector3());
      assert.ok(current.distanceTo(previous)<heightChange*.15,'no single frame drops from flight height to the ground');
      assert.ok(Math.abs(current.x-start.x)<1e-7&&Math.abs(current.z-start.z)<1e-7);
      assert.equal(follow.fadeOpacity,0);
      if(follow.active)assert.ok(player.position.equals(origin),'the player remains stationary during the handoff');
      previous.copy(current);
    }
    assert.equal(follow.active,false);assert.equal(camera.parent,player);assert.equal(relocations,1);
    assert.ok(Math.abs(previous.y-(3+EYE_HEIGHT))<1e-8);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).distanceTo(direction)<1e-7,'the look direction is preserved while any tiny camera roll settles');
    assert.equal(ball.moving,true);
  }
});

test('turning carts back on restores return-to-shot behavior, while explicit reset never relocates',()=>{
  const {ball,player,follow}=setup();follow.setReturnToShot(false);follow.start(ball);follow.update(ball,.4);
  player.position.set(20,0,30);follow.reset();assert.deepEqual(player.position.toArray(),[20,0,30]);
  follow.setReturnToShot(true);follow.start(ball);ball.x=-40;follow.update(ball,1);follow.release();
  assert.deepEqual(player.position.toArray(),[20,0,30]);
});

test('changing the cart option midway through a handoff restores the shot under full black',()=>{
  const {ball,camera,player,follow}=setup(),origin=player.position.clone();
  follow.setReturnToShot(false);follow.start(ball);ball.x=-40;ball.y=15;
  for(let i=0;i<120;i++)follow.update(ball,1/60);
  follow.beginReturn();follow.update(ball,.15);
  const position=camera.getWorldPosition(new THREE.Vector3());follow.setReturnToShot(true);
  assert.equal(follow.phase,'fade-out');assert.ok(camera.getWorldPosition(new THREE.Vector3()).distanceTo(position)<1e-8);
  let cut=false;
  for(let i=0;i<120&&follow.active;i++){
    const detached=camera.parent!==player;follow.update(ball,1/120);
    if(detached&&camera.parent===player){assert.equal(follow.fadeOpacity,1);cut=true;}
  }
  assert.equal(cut,true);assert.ok(player.position.equals(origin));assert.equal(follow.active,false);
});
