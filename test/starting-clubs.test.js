import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {StartingClubs,STARTING_CLUBS_KEY,PRACTICE_VARIANTS_KEY} from '../src/starting-clubs.js';
import {GroundskeeperConversation} from '../src/groundskeeper.js';
import {groundskeeperMarkerPosition} from '../src/groundskeeper-objective.js';
import {createPlayerAvatar} from '../src/player-avatar.js';
import {createGolfCartBagStowage} from '../src/golf-cart-bag.js';
import {createClubRig} from '../src/club-rig.js';
import {createClubMaterials} from '../src/club-materials.js';
import {CLUBS} from '../src/physics.js';

test('free equipment can choose and restore variants for every club while keeper loans stay fixed',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const free=new StartingClubs({required:false,storage});
  assert.deepEqual(free.displayVariants,{});assert.equal(free.variant('iron5'),null);
  assert.equal(free.selectVariant('iron5','stinger'),true);assert.equal(free.selectVariant('iron7','grip'),true);assert.equal(free.selectVariant('hockey','slap'),true);
  assert.equal(free.selectVariant('iron5','bogus'),false);
  assert.equal(new StartingClubs({required:false,storage}).variant('iron5').id,'stinger');
  assert.equal(new StartingClubs({required:false,storage}).variant('hockey').id,'slap');
  const story=new StartingClubs({storage});assert.equal(story.selectVariant('driver','airmail'),false);assert.equal(story.variant('iron5'),null);
  saved.set(PRACTICE_VARIANTS_KEY,JSON.stringify({iron5:'missing',hockey:'slap',unknown:'anything'}));
  assert.deepEqual(new StartingClubs({required:false,storage}).displayVariants,{hockey:'slap'});
});

test('clubs require completing the keeper handover, persist in the session and are not granted by cancelling',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const clubs=new StartingClubs({storage}),conversation=new GroundskeeperConversation();
  assert.equal(clubs.available,false);conversation.interact(2);assert.equal(clubs.receive(conversation),false);
  conversation.close();assert.equal(clubs.receive(conversation),false);
  conversation.interact(2);conversation.update(.9,2);
  while(conversation.index<conversation.lines.length-1)conversation.advance();
  assert.equal(clubs.receive(conversation),false,'viewing the final page is not a pickup');
  conversation.advance();assert.equal(clubs.receive(conversation),true);assert.equal(clubs.available,true);
  assert.equal(clubs.receive(conversation),false);assert.deepEqual(JSON.parse(saved.get(STARTING_CLUBS_KEY)),clubs.variants);
  assert.equal(new StartingClubs({storage}).available,true,'a reload keeps the collected equipment');
  assert.equal(new StartingClubs({storage:{getItem:()=>null}}).available,false,'a fresh session starts without clubs');
  assert.equal(new StartingClubs({required:false}).available,true,'maps without a keeper cannot strand the player');
});

test('the loan contains exactly driver, wedge and putter; old full-bag saves do not equip it on spawn',()=>{
  const storage={getItem:()=> '1'},clubs=new StartingClubs({storage,random:()=>.5});
  assert.equal(clubs.available,false);for(const id of ['driver','wedge','putter','iron5','iron7','hockey'])assert.equal(clubs.has(id),false);
  const state=new GroundskeeperConversation();state.interact(2);state.update(1,2);while(state.active)state.advance();clubs.receive(state);
  assert.deepEqual(Object.keys(clubs.variants),['driver','wedge','putter']);
  for(const id of ['driver','wedge','putter'])assert.equal(clubs.has(id),true);
  for(const id of ['iron5','iron7','hockey'])assert.equal(clubs.has(id),false);
  const before={...clubs.variants};assert.equal(clubs.trade(state),true);assert.notDeepEqual(clubs.variants,before);
});

test('the keeper loan survives all 18 island loads with exactly its given variants and no practice overrides',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const hub=new StartingClubs({storage,random:()=>.6}),state=new GroundskeeperConversation();
  state.interact(2);state.update(1,2);while(state.active)state.advance();assert.equal(hub.receive(state),true);
  const given={...hub.displayVariants};
  saved.set(PRACTICE_VARIANTS_KEY,JSON.stringify({driver:'faithful',wedge:'trusty',putter:'classic',iron5:'stinger'}));
  for(let hole=1;hole<=18;hole++){
    const equipment=new StartingClubs({required:true,storage,random:()=>{throw Error('round must not roll new clubs');}});
    assert.equal(equipment.available,true);assert.deepEqual(equipment.displayVariants,given);
    assert.deepEqual(['driver','iron5','iron7','wedge','putter','hockey'].filter(id=>equipment.has(id)),['driver','wedge','putter']);
    for(const id of ['driver','wedge','putter'])assert.equal(equipment.variant(id).id,given[id]);
    assert.equal(equipment.selectVariant('driver','faithful'),false,'cannot replace the given club during the round');
    assert.deepEqual(JSON.parse(saved.get(STARTING_CLUBS_KEY)),given,'hole changes do not overwrite the loan');
  }
});

test('the starter bag has no visible equipment before pickup and only the two unheld starter clubs afterwards',()=>{
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera();player.add(camera);camera.position.set(0,3,4);
  const access=new StartingClubs({random:()=>.5}),avatar=createPlayerAvatar(player,{storage:null,clubUnlocks:access});
  const rig=createClubRig(CLUBS.driver,createClubMaterials());avatar.setEquipmentAvailable(false);avatar.update({camera,rig,clubId:'driver',clubVisible:false});
  assert.equal(avatar.bag.root.visible,false);assert.equal(avatar.worldClubs.visible,false);
  assert.equal([...avatar.bag.clubs.values()].filter(club=>club.visible).length,0);
  const state=new GroundskeeperConversation();state.interact(2);state.update(1,2);while(state.active)state.advance();access.receive(state);
  avatar.setEquipmentAvailable(true);avatar.update({camera,rig,clubId:'driver',clubVisible:false});
  assert.deepEqual([...avatar.bag.clubs].filter(([,club])=>club.visible).map(([id])=>id).sort(),['putter','wedge']);
  assert.equal(avatar.worldClubs.visible,true);
});

test('pickup still works when session storage is unavailable',()=>{
  const clubs=new StartingClubs({storage:{getItem(){throw Error();},setItem(){throw Error();}}});
  const state=new GroundskeeperConversation();state.interact(2);state.update(1,2);while(state.active)state.advance();
  assert.equal(clubs.receive(state),true);assert.equal(clubs.available,true);
});

test('fresh gear from the keeper requires a collected loan and replaces the saved set',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const clubs=new StartingClubs({storage,random:()=>.5});assert.equal(clubs.renew(),false);
  const state=new GroundskeeperConversation();state.interact(2);state.update(1,2);while(state.active)state.advance();clubs.receive(state);
  const previous={...clubs.displayVariants};assert.equal(clubs.renew(),true);assert.notDeepEqual(clubs.displayVariants,previous);
  assert.deepEqual(new StartingClubs({storage}).displayVariants,clubs.displayVariants);
  assert.equal(new StartingClubs({required:false,storage}).renew(),false,'practice selections are not rerolled by this action');
});

test('the objective points above an on-screen keeper and remains visible when looking away',()=>{
  const camera=new THREE.PerspectiveCamera(72,16/9,.025,950);camera.position.y=1.2;
  const target=new THREE.Vector3(0,1.7,-7),point=groundskeeperMarkerPosition(camera,target,1280,720);
  assert.ok(point&&Math.abs(point.x-640)<.01);assert.equal(point.rotation,0);
  for(const target of [new THREE.Vector3(20,1,0),new THREE.Vector3(0,1,10),new THREE.Vector3(-15,1,-2)]){
    const edge=groundskeeperMarkerPosition(camera,target,1280,720);
    assert.ok(edge&&Number.isFinite(edge.rotation)&&edge.x>=140&&edge.x<=1140&&edge.y>0&&edge.y<720);
  }
});

test('uncollected equipment is absent in outside views and on carts, then appears after pickup',()=>{
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera();scene.add(player,camera);camera.position.set(0,3,4);
  const avatar=createPlayerAvatar(player,{storage:null}),rig=createClubRig(CLUBS.driver,createClubMaterials());
  avatar.setEquipmentAvailable(false);avatar.update({camera,rig,clubVisible:false});
  assert.equal(avatar.bag.root.visible,false);assert.equal(avatar.worldClubs.visible,false);
  const chassis=new THREE.Group();scene.add(chassis);const rack=createGolfCartBagStowage(avatar.bag,chassis);
  assert.equal(rack.stow(),false,'an uncollected bag cannot appear on the cart rack');
  avatar.setEquipmentAvailable(true);avatar.update({camera,rig,clubVisible:false});
  assert.equal(avatar.bag.root.visible,true);assert.equal(avatar.worldClubs.visible,true);assert.equal(rack.stow(),true);
});
