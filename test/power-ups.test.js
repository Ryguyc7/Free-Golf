import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {PowerUpSlot,POWER_UPS,POWER_UP_IDS,POWER_UP_KEY,NEUTRAL_POWER,powerUpAim} from '../src/power-ups.js';
import {createPowerUpStand} from '../src/power-up-stand.js';
import {strikeArcadeGolf} from '../src/arcade-golf.js';
import {createBall,stepBall} from '../src/physics.js';
import {createGroundskeeperChair} from '../src/groundskeeper-chair.js';
import {placeGroundskeeperShack} from '../src/groundskeeper-shack.js';

const terrain={height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0}),sandWeight:()=>0,roughWeight:()=>0};
const storage=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};};
test('one carried item can be swapped, while using it consumes and locks the slot until expiry',()=>{
  const slot=new PowerUpSlot();assert.equal(slot.id,null);assert.equal(slot.activate(),false);
  assert.equal(slot.pick('beer'),true);assert.equal(slot.modifiers,NEUTRAL_POWER);
  assert.equal(slot.pick('coffee'),true);assert.equal(slot.id,'coffee');
  assert.equal(slot.activate(),true);assert.equal(slot.modifiers.moveRate,1.5);
  assert.equal(slot.activate(),false);assert.equal(slot.pick('beer'),false);
  slot.step(20);assert.equal(slot.remaining,25);
  slot.step(100,{advance:false});assert.equal(slot.remaining,25,'menus pause the effect');
  assert.equal(slot.step(25),true);assert.equal(slot.item,null);assert.equal(slot.modifiers,NEUTRAL_POWER);
  assert.equal(slot.pick('beer'),true);
});
test('the item and remaining effect survive changing hole islands without refreshing the timer',()=>{
  const store=storage(),slot=new PowerUpSlot({storage:store});slot.pick('cigar');
  assert.equal(new PowerUpSlot({storage:store}).used,false);
  slot.activate();slot.step(12.3);const restored=new PowerUpSlot({storage:store});
  assert.equal(restored.id,'cigar');assert.ok(Math.abs(restored.remaining-52.7)<1e-9);
  restored.step(60);assert.equal(new PowerUpSlot({storage:store}).item,null);
});
test('invalid saved items and expired effects cannot create a permanent power-up',()=>{
  const store=storage();
  for(const value of ['bad json',JSON.stringify({id:'toString'}),JSON.stringify({id:'beer',used:true,remaining:-5})]){
    store.setItem(POWER_UP_KEY,value);assert.equal(new PowerUpSlot({storage:store}).item,null);
  }
  const slot=new PowerUpSlot();assert.equal(slot.pick('toString'),false);assert.equal(slot.pick('unknown'),false);
});
test('the keeper only gifts an item when the single slot is empty',()=>{
  for(let i=0;i<POWER_UP_IDS.length;i++){
    const slot=new PowerUpSlot({random:()=>i/POWER_UP_IDS.length+.001});
    assert.equal(slot.giveRandom(),true);assert.equal(slot.id,POWER_UP_IDS[i]);
    assert.equal(slot.giveRandom(),false);
  }
});

test('asking the keeper for fresh gear replaces a carried or active item with a different unused power-up',()=>{
  for(const active of [false,true]){
    const slot=new PowerUpSlot({random:()=>0});slot.pick('beer');if(active)slot.activate();
    assert.equal(slot.giveRandom({replace:true}),true);assert.notEqual(slot.id,'beer');assert.equal(slot.active,false);assert.equal(slot.used,false);assert.equal(slot.remaining,0);
  }
});
test('beer increases launch power, steadier items reduce curves, and expiring restores a normal shot',()=>{
  const launch=slot=>{
    const ball=createBall(),face={x:-1,z:0},path={x:-8,z:1.4},aim=powerUpAim(slot,face,path);
    strikeArcadeGolf(ball,{x:-8,z:0},'driver',slot.modifiers.power,{faceNormal:aim.face,pathVelocity:aim.path});return ball;
  };
  const normal=launch(new PowerUpSlot());
  const beer=new PowerUpSlot();beer.pick('beer');beer.activate();
  const powered=launch(beer);assert.ok(Math.hypot(powered.vx,powered.vy,powered.vz)>Math.hypot(normal.vx,normal.vy,normal.vz)*1.29);
  for(const id of ['cigar','cigarette','weed']){
    const slot=new PowerUpSlot();slot.pick(id);slot.activate();
    assert.ok(Math.abs(launch(slot).sideSpin)<Math.abs(normal.sideSpin)*.8);
  }
  beer.step(60);assert.deepEqual(launch(beer),normal);
});
test('sway changes the shot direction smoothly without mutating look controls or input vectors',()=>{
  const face={x:-1,y:0,z:0},path={x:-6,y:0,z:0},slot=new PowerUpSlot();slot.pick('beer');slot.activate();slot.step(2);
  const a=powerUpAim(slot,face,path);slot.step(1/60);const b=powerUpAim(slot,face,path);
  assert.notEqual(a.face.z,0);assert.ok(Math.abs(b.face.z-a.face.z)<.005);
  assert.deepEqual(face,{x:-1,y:0,z:0});assert.deepEqual(path,{x:-6,y:0,z:0});
});
test('all pickups have a benefit, drawback, bounded duration and renderable finite geometry',()=>{
  const scene=new THREE.Scene(),stand=createPowerUpStand({scene,terrain});
  assert.equal(stand.pickups.length,6);
  for(const item of stand.pickups){
    const type=POWER_UPS[item.id];assert.ok(type.benefit&&type.drawback&&type.duration>=30&&type.duration<=90);
    item.model.traverse(mesh=>{if(mesh.geometry)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));});
  }
  assert.equal(stand.root.parent,scene);stand.destroy();assert.equal(stand.root.parent,null);
});
test('looking at a reachable item picks that item and restocks it after the cooldown, without proximity auto-pickup',()=>{
  const scene=new THREE.Scene(),stand=createPowerUpStand({scene,terrain});
  const item=stand.pickups.find(p=>p.id==='mushroom'),camera=new THREE.PerspectiveCamera(72,1,.025,100);
  const player=item.position.clone().add(new THREE.Vector3(0,0,1.15));player.y=0;
  camera.position.copy(player).add(new THREE.Vector3(0,1.5,0));camera.lookAt(item.position.clone().add(new THREE.Vector3(0,.07,0)));camera.updateMatrixWorld();
  assert.equal(stand.nearest(camera,player),item);assert.equal(stand.nearest(camera,player,false),null);
  assert.equal(stand.take(item),true);assert.equal(item.model.visible,false);assert.notEqual(stand.nearest(camera,player),item);
  stand.update(44);assert.equal(item.model.visible,false);stand.update(1);assert.equal(item.model.visible,true);
  assert.equal(stand.nearest(camera,player),item);stand.destroy();
});

test('the hub power-ups sit on a reachable wall shelf behind the keeper, without a second front table',()=>{
  const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(8,0,-3);chair.rotation.y=-1.2;scene.add(chair);
  const shack=placeGroundskeeperShack(scene,chair,terrain),stand=createPowerUpStand({scene,terrain,shack});
  const camera=new THREE.PerspectiveCamera(72,1,.025,100),player=shack.localToWorld(new THREE.Vector3(0,.035,0));
  assert.ok(stand.root.getObjectByName('Rounded wall-mounted power-up shelf'));
  assert.equal(stand.root.getObjectByName('Power-up table leg'),undefined);
  assert.ok(shack.getObjectByName('Keeper front table top'),'the keeper has his own empty front table');
  const keeper=shack.worldToLocal(chair.position.clone());
  for(const item of stand.pickups){
    const local=shack.worldToLocal(item.position.clone());assert.ok(local.z<keeper.z-.8&&local.y>1.7&&local.y<1.8);
    camera.position.copy(player).add(new THREE.Vector3(0,1.286,0));camera.lookAt(item.position.clone().add(new THREE.Vector3(0,.07,0)));camera.updateMatrixWorld();
    assert.equal(stand.nearest(camera,player),item,`${item.id} remains selectable from the open aisle`);
  }
  const behind=shack.localToWorld(new THREE.Vector3(.7,.035,-1.4));
  camera.position.copy(behind).add(new THREE.Vector3(0,1.286,0));camera.lookAt(stand.pickups[0].position);camera.updateMatrixWorld();
  assert.equal(stand.nearest(camera,behind),null,'cannot collect through the back wall');
  stand.destroy();shack.userData.dispose();
});
test('mushroom moonshots fly higher and hang longer with both flat and terrain physics',()=>{
  const slot=new PowerUpSlot();slot.pick('mushroom');slot.activate();
  const fly=(ground,effects)=>{
    const ball=createBall(0,0,ground),face={x:-1,z:0};
    strikeArcadeGolf(ball,{x:-8,z:0},'driver',1,{faceNormal:face,ballTypeId:'standard',...effects});
    let peak=ball.y,time=0;
    for(let i=0;i<2400;i++){
      stepBall(ball,1/180,ball.restitution,ground);time+=1/180;peak=Math.max(peak,ball.y);
      if(ball.vy<0&&ball.y<.08)break;
    }
    return {peak,time,ball};
  };
  for(const ground of [null,terrain]){
    const regular=fly(ground,NEUTRAL_POWER),moon=fly(ground,slot.modifiers);
    assert.ok(moon.peak>regular.peak*2);assert.ok(moon.time>regular.time*1.7);
    assert.ok(Number.isFinite(moon.ball.x));
  }
  assert.equal(slot.modifiers.preview,undefined);
});

test('moonshots keep their flight on expiry, reset on the next stroke and leave putts unchanged',()=>{
  const slot=new PowerUpSlot();slot.pick('mushroom');slot.activate();
  const ball=createBall(),face={x:-1,z:0},options={faceNormal:face,...slot.modifiers};
  strikeArcadeGolf(ball,{x:-8,z:0},'wedge',1,options);slot.step(50);
  assert.equal(ball.flightGravityScale,.6,'expiry does not change an airborne shot');
  strikeArcadeGolf(ball,{x:-8,z:0},'wedge',1,{faceNormal:face,...slot.modifiers});
  assert.equal(ball.flightGravityScale,1);
  const normal=createBall(),moon=createBall();
  strikeArcadeGolf(normal,{x:-5,z:0},'putter',1,{faceNormal:face});
  strikeArcadeGolf(moon,{x:-5,z:0},'putter',1,options);
  assert.deepEqual(moon,normal,'putts stay grounded and roll normally');
});
