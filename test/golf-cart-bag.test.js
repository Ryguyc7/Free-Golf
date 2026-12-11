import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareGolfCartModel} from '../src/golf-cart-model.js';
import {createPlayerAvatar} from '../src/player-avatar.js';
import {createClubRig} from '../src/club-rig.js';
import {CLUBS,CLUB_ORDER} from '../src/physics.js';
import {EYE_HEIGHT} from '../src/club-pose.js';
import {createGolfCartBagStowage} from '../src/golf-cart-bag.js';

function setup(){
  const scene=new THREE.Scene(),player=new THREE.Group(),chassis=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  scene.add(player,chassis);player.add(camera);camera.position.y=EYE_HEIGHT;
  const owned=new Set(CLUB_ORDER.filter(id=>id!=='hockey')),avatar=createPlayerAvatar(player,{clubUnlocks:owned,storage:null});
  const material=new THREE.MeshStandardMaterial(),rig=createClubRig(CLUBS.driver,{metal:material,dark:material,shaft:material,rubber:material});
  return {scene,player,chassis,camera,avatar,rig,stowage:createGolfCartBagStowage(avatar.bag,chassis)};
}

test('the actual worn bag moves to the rear rack and returns without duplicates or inventory changes',()=>{
  const {player,chassis,avatar,stowage}=setup(),bag=avatar.bag,root=bag.root,strap=root.getObjectByName('Carrying strap');
  const position=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();
  assert.equal(stowage.stow(),true);assert.equal(stowage.stow(),false);
  assert.equal(root.parent,stowage.holder);assert.equal(stowage.holder.parent,chassis);assert.equal(bag.stowed,true);
  assert.equal(strap.visible,false);assert.equal(bag.clubs.get('driver').visible,true);assert.equal(bag.clubs.get('hockey').visible,false);
  assert.ok(stowage.holder.position.z<-.9);assert.ok(root.position.length()<1e-10);
  assert.equal(stowage.restore(),true);assert.equal(stowage.restore(),false);assert.equal(root.parent,player);
  assert.ok(root.position.equals(position)&&root.quaternion.equals(rotation)&&root.scale.equals(scale));
  assert.equal(strap.visible,true);assert.equal(bag.clubs.get('driver').visible,false);assert.equal(bag.stowed,false);
});

test('avatar updates cannot pull a stowed bag off the rack or hide it, and the rack follows suspension',()=>{
  const {scene,player,chassis,camera,avatar,rig,stowage}=setup();
  stowage.stow();chassis.position.set(8,.7,-12);chassis.rotation.set(.16,.8,-.12);
  const position=avatar.bag.root.position.clone(),rotation=avatar.bag.root.quaternion.clone();
  for(let i=0;i<30;i++){
    player.position.x+=.05;player.rotation.y+=.01;avatar.update({camera,rig,dt:1/60});
    assert.ok(avatar.bag.root.position.equals(position)&&avatar.bag.root.quaternion.equals(rotation));
    assert.equal(avatar.bag.clubs.get('driver').visible,true);
    avatar.bag.root.traverse(node=>{if(node.isMesh)assert.equal(node.material.colorWrite,true);});
  }
  scene.updateMatrixWorld(true);const world=avatar.bag.root.getWorldPosition(new THREE.Vector3());
  assert.ok(chassis.worldToLocal(world).distanceTo(stowage.holder.position)<1e-8);
  stowage.restore();avatar.update({camera,rig,dt:1/60});
  assert.equal(avatar.bag.root.parent,player);assert.equal(avatar.bag.clubs.get('driver').visible,false);
  avatar.bag.root.traverse(node=>{if(node.isMesh)assert.equal(node.material.colorWrite,false);});
});

test('two riders use separate rear rack slots and preserve their own three-club inventory',()=>{
  const {chassis,avatar}=setup(),other=createPlayerAvatar(new THREE.Group(),{clubUnlocks:new Set(['driver','wedge','putter']),storage:null});
  const driver=createGolfCartBagStowage(avatar.bag,chassis),passenger=createGolfCartBagStowage(other.bag,chassis,{passenger:true});
  driver.stow();passenger.stow();assert.ok(driver.holder.position.distanceTo(passenger.holder.position)>.4);
  assert.deepEqual(other.bag.inventory,['driver','wedge','putter']);
  assert.equal(other.bag.clubs.get('driver').visible,true);assert.equal(other.bag.clubs.get('iron5').visible,false);
  assert.equal(avatar.bag.root.parent,driver.holder);assert.equal(other.bag.root.parent,passenger.holder);
  passenger.restore();assert.equal(avatar.bag.root.parent,driver.holder);
});

test('the racked bag rests on the supplied cart deck with its clubs behind the canopy and inside the rear rails',async()=>{
  const bytes=await fs.readFile(new URL('../public/models/golf-cart.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const model=prepareGolfCartModel(scene),{avatar}=setup(),stowage=createGolfCartBagStowage(avatar.bag,model.chassis);
  model.root.updateMatrixWorld(true);
  const deck=new THREE.Raycaster(new THREE.Vector3(0,.67,-1.4),new THREE.Vector3(0,-1,0),0,.5).intersectObject(model.chassis,true)[0];
  assert.ok(deck);
  stowage.stow();model.root.updateMatrixWorld(true);
  const bounds=new THREE.Box3(),point=new THREE.Vector3();
  avatar.bag.root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    const vertices=mesh.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);bounds.expandByPoint(point);
      if(point.y>1.72)assert.ok(point.z< -1.16,'clubs cannot clip the rear edge of the roof');
    }
  });
  assert.ok(Math.abs(bounds.min.y-deck.point.y-.012)<.001,'the base sits on the actual rear deck');
  assert.ok(bounds.min.z> -1.66&&bounds.max.z< -1.16,'the whole bag fits between the rear rails and canopy');
});
