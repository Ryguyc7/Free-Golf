import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DroneRangefinder, DRONE_MAX_DISTANCE } from '../src/rangefinder.js';
import { holeRangeDistance } from '../src/rangefinder-ui.js';
import { ballMarkerPosition } from '../src/ball-marker.js';

const terrain={height:(x,z)=>x*.02+z*.01};
function setup(){
  const scene=new THREE.Scene(),player=new THREE.Group(),club=new THREE.Group();
  player.position.set(12,terrain.height(12,4),4);player.rotation.y=.42;scene.add(player);player.add(club);
  const camera=new THREE.PerspectiveCamera(76,16/9,.025,750);camera.position.set(.025,1.68,-.015);camera.rotation.set(-.8,0,.003);player.add(camera);
  const drone=new DroneRangefinder(scene,camera,club,terrain,-6.5),hole={id:1,x:-80,y:0,z:-1.25};
  return {scene,player,club,camera,drone,hole};
}
function finishLaunch(drone){for(let i=0;i<60;i++)drone.step(1/60);}

test('the drone can look straight up and straight down without flipping',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);drone.reducedMotion=true;
  for(const [dy,y] of [[-100000,1],[100000,-1]]){
    drone.look(0,dy);for(let i=0;i<180;i++)drone.step(1/60);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y*y>.99999);
  }
});

test('drone mouse look eases toward input instead of snapping immediately',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
  const before=camera.quaternion.clone();drone.look(200,-50);
  const target=new THREE.Quaternion().setFromEuler(drone.angles);
  assert.ok(camera.quaternion.angleTo(before)<1e-7);
  drone.step(1/60);
  assert.ok(camera.quaternion.angleTo(before)>0);
  assert.ok(camera.quaternion.angleTo(target)>target.angleTo(before)*.7);
  for(let i=0;i<90;i++)drone.step(1/60);
  assert.ok(camera.quaternion.angleTo(target)<.001);
});

test('mouse turns bank the hovering drone gently, then ease back to level',()=>{
  for(const direction of [-1,1]){
    const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
    drone.look(direction*300,0);let peak=0;
    for(let i=0;i<30;i++){
      drone.step(1/60);
      const roll=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').z;
      assert.ok(Math.abs(roll)<=.085+1e-6);
      assert.ok(roll*direction<0,'leans into the mouse turn');peak=Math.max(peak,Math.abs(roll));
    }
    assert.ok(peak>.015,'bank is visible even without lateral movement');
    for(let i=0;i<180;i++)drone.step(1/60);
    assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').z)<.0001);
  }
});

test('banking handles heading wrap and respects reduced motion',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
  drone.angles.y=Math.PI-.01;camera.quaternion.setFromEuler(drone.angles);
  drone.look(-40,0);
  for(let i=0;i<60;i++)drone.step(1/60);
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').z)<.001);
  drone.reducedMotion=true;drone.look(300,0);
  for(let i=0;i<90;i++)drone.step(1/60,new Set(['KeyD']));
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').z)<1e-5);
});

test('drone flight builds speed gradually and coasts briefly after releasing movement',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
  drone.step(1/60,new Set(['KeyW']));assert.ok(drone.velocity.length()>0&&drone.velocity.length()<1);
  for(let i=0;i<60;i++)drone.step(1/60,new Set(['KeyW']));
  assert.ok(drone.velocity.length()>11&&drone.velocity.length()<12);
  const position=drone.flightPosition.clone(),cameraPosition=camera.position.clone(),speed=drone.velocity.length();
  drone.step(.1);
  assert.ok(drone.flightPosition.distanceTo(position)>.5);
  assert.ok(camera.position.distanceTo(cameraPosition)>.1);
  assert.ok(drone.velocity.length()>speed*.5&&drone.velocity.length()<speed);
  for(let i=0;i<120;i++)drone.step(1/60);
  assert.ok(drone.velocity.length()<.03);
});

test('the drone launches visibly, leaves the player standing, and restores the exact original view',()=>{
  const {scene,player,club,camera,drone,hole}=setup();
  const start=player.position.clone(),position=camera.position.clone(),rotation=camera.quaternion.clone(),fov=camera.fov;
  assert.equal(drone.open(player.position,hole),true);assert.equal(drone.open(player.position,hole),false);
  assert.equal(camera.parent,scene);assert.equal(club.visible,false);assert.equal(drone.drone.root.visible,true);
  drone.step(.2);assert.ok(drone.drone.rotors[0].rotation.y>0);finishLaunch(drone);
  assert.equal(drone.phase,'flight');assert.equal(drone.drone.root.visible,false);
  assert.ok(camera.position.y>start.y+15);assert.deepEqual(player.position,start);
  drone.look(250,-100);drone.zoomBy(-1000);drone.step(.5,new Set(['KeyW','Space']));
  assert.equal(drone.close(),true);assert.equal(drone.close(),false);
  assert.equal(camera.parent,player);assert.deepEqual(camera.position,position);
  assert.ok(camera.quaternion.angleTo(rotation)<1e-7);assert.equal(camera.fov,fov);
  assert.deepEqual(player.position,start);assert.equal(club.visible,true);
});

test('drone flight and optical zoom stay bounded above the terrain and water',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
  drone.zoomBy(-100000);for(let i=0;i<100;i++)drone.step(.02);
  assert.ok(camera.fov>=14&&camera.fov<14.001);assert.ok(drone.zoom>4);
  drone.zoomBy(100000);for(let i=0;i<100;i++)drone.step(.02);
  assert.ok(camera.fov<=74&&camera.fov>73.999);
  for(let i=0;i<1800;i++)drone.step(1/60,new Set(['KeyW','Space','ShiftLeft']));
  assert.ok(Math.hypot(camera.position.x-drone.origin.x,camera.position.z-drone.origin.z)<=DRONE_MAX_DISTANCE+1e-8);
  assert.ok(camera.position.y<=drone.origin.y+90);
  for(let i=0;i<900;i++)drone.step(1/60,new Set(['KeyQ','ShiftLeft']));
  assert.ok(camera.position.y>=terrain.height(camera.position.x,camera.position.z)+2);
  assert.ok(camera.position.y>=-6.5+2);
});

test('hole labels keep measuring from the standing origin while the drone moves and zooms',()=>{
  const {player,camera,drone,hole}=setup();drone.open(player.position,hole);finishLaunch(drone);
  const distance=holeRangeDistance(drone.origin,hole),origin=drone.origin.clone();
  assert.equal(distance,Math.hypot(hole.x-player.position.x,hole.z-player.position.z));
  const first=ballMarkerPosition(camera,{...hole,y:3},1280,720);assert.ok(first);
  for(let i=0;i<100;i++)drone.step(.02,new Set(['KeyD']));
  drone.zoomBy(-100);for(let i=0;i<100;i++)drone.step(.02);
  assert.deepEqual(drone.origin,origin);assert.equal(holeRangeDistance(drone.origin,hole),distance);
  assert.equal(holeRangeDistance(drone.origin,{...hole,y:900}),distance,'the range is ground distance, not flight height');
  const inFront=camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()),10);
  const behind=camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()),-10);
  assert.ok(ballMarkerPosition(camera,inFront,1280,720));assert.equal(ballMarkerPosition(camera,behind,1280,720),null);
});
