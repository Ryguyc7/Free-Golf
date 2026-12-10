import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGroundskeeperChair} from '../src/groundskeeper-chair.js';
import {GroundskeeperConversation,createSleepingGroundskeeper,KEEPER_GREETING} from '../src/groundskeeper.js';
import {createSiegeStickGolfer} from '../src/characters/siege-stick-golfer.js';
import {createStickStyling} from '../src/characters/stick-style.js';

test('approaching only makes interaction available; pressing interact starts the greeting',()=>{
  const state=new GroundskeeperConversation();assert.equal(state.update(.1,5),undefined);assert.equal(state.phase,'sleeping');
  for(let i=0;i<120;i++)assert.equal(state.update(1/60,2),undefined);
  assert.equal(state.phase,'sleeping');assert.equal(state.canInteract(2),true);
  assert.equal(state.interact(2,false),false,'menus, drones and moving shots block interaction');
  assert.equal(state.interact(5),false,'cannot talk from outside interaction range');
  assert.equal(state.interact(2),'open');assert.equal(state.active,true);assert.equal(state.advance(),false,'cannot skip the waking animation');
  assert.equal(state.interact(2),false,'another press does not restart the conversation');
  assert.equal(state.update(.9,2),'line');assert.equal(state.phase,'talking');
  for(let i=1;i<KEEPER_GREETING.length;i++)assert.equal(state.advance(),'line');
  assert.equal(state.advance(),'close');assert.equal(state.active,false);
  state.update(6,2);assert.equal(state.phase,'sleeping');state.update(.1,2);assert.equal(state.active,false,'standing beside him does not repeatedly reopen dialogue');
  state.update(.1,4);assert.equal(state.update(.1,2),undefined,'walking back never auto-starts another greeting');
  assert.equal(state.interact(2),'open');assert.ok(state.lines.length<KEEPER_GREETING.length);
});

test('after closing the player can deliberately talk again without having to walk away',()=>{
  const state=new GroundskeeperConversation();state.interact(2);state.close();state.update(.1,2);
  assert.equal(state.phase,'awake');assert.equal(state.active,false);
  assert.equal(state.canInteract(2),true);assert.equal(state.interact(2),'open');
});

test('the hm opening remains the first page until Continue, even long after waking finishes',()=>{
  const state=new GroundskeeperConversation();state.interact(2);
  assert.equal(state.lines[0],'…hm?');assert.equal(state.index,0);
  assert.equal(state.update(.9,2),'line');assert.equal(state.phase,'talking');
  for(let i=0;i<60;i++)state.update(1,2);
  assert.equal(state.index,0);assert.equal(state.lines[state.index],'…hm?');
  assert.equal(state.advance(),'line');assert.equal(state.index,1);
  assert.match(state.lines[1],/^Mm/,'the complete first greeting follows only after Continue');
});

test('interrupting the wake-up or introductory lines always restarts at the first greeting',()=>{
  const state=new GroundskeeperConversation();
  for(const interruptedAt of ['waking',0,1,KEEPER_GREETING.length-1]){
    state.interact(2);
    if(interruptedAt!=='waking'){
      state.update(.9,2);
      for(let i=0;i<interruptedAt;i++)state.advance();
    }
    state.close();assert.equal(state.visited,false,'an interrupted greeting has not been completed');
    state.interact(2);assert.equal(state.advance(),false,'opening input cannot advance while waking');
    assert.equal(state.update(.9,2),'line');assert.equal(state.index,0);
    assert.equal(state.lines[state.index],KEEPER_GREETING[0]);state.close();
  }
  state.interact(2);state.update(.9,2);
  for(let i=1;i<KEEPER_GREETING.length;i++)state.advance();
  assert.equal(state.advance(),'close');assert.equal(state.visited,true);
  state.interact(2);state.update(.9,2);assert.equal(state.index,0);assert.equal(state.lines[0],'…hm?');
  state.advance();assert.match(state.lines[state.index],/^Back already/);
});

test('the seated keeper stays attached to his chair with rising, growing sleep Zs and a smooth wake',()=>{
  const chair=createGroundskeeperChair();chair.position.set(8,2,-4);chair.rotation.y=.7;
  const keeper=createSleepingGroundskeeper(chair,{zTexture:null});assert.equal(keeper.root.parent,chair);
  assert.ok(keeper.root.getObjectByName('Keeper big white beard'));assert.equal(keeper.head,keeper.character.parts.head);
  const far=new THREE.Vector3(20,2,20);keeper.update(.1,far);const y=keeper.zs[0].position.y,scale=keeper.zs[0].scale.x;
  keeper.update(.1,far);assert.ok(keeper.zs[0].position.y>y);assert.ok(keeper.zs[0].scale.x>scale);
  const near=new THREE.Vector3(8,2,-2),sleepy=keeper.head.rotation.x;
  assert.equal(keeper.update(.016,near),undefined);assert.equal(keeper.canInteract(near),true);assert.equal(keeper.state.phase,'sleeping');
  assert.equal(keeper.interact(near),'open');keeper.update(.016,near);
  assert.ok(Math.abs(keeper.head.rotation.x-sleepy)<.02,'waking eases instead of snapping');
  for(let i=0;i<120;i++)keeper.update(1/60,new THREE.Vector3(8,2,-2));
  assert.ok(Math.abs(keeper.head.rotation.x)<.005);assert.ok(keeper.zs.every(z=>!z.visible));
  keeper.root.traverse(mesh=>{if(mesh.isMesh)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));});
});

test('the keeper uses the player golfer body, clothing and painted eyes with white facial hair',()=>{
  const chair=createGroundskeeperChair(),keeper=createSleepingGroundskeeper(chair,{zTexture:null});
  const player=createSiegeStickGolfer();createStickStyling(player);
  assert.equal(keeper.character.parts.body.geometry,player.parts.body.geometry);
  assert.equal(keeper.character.clothing.shirt.geometry,player.clothing.shirt.geometry);
  assert.equal(keeper.character.clothing.shorts.geometry,player.clothing.shorts.geometry);
  assert.equal(keeper.head.geometry.parameters.radius,player.parts.head.geometry.parameters.radius);
  assert.equal(keeper.character.root.scale.x,player.root.scale.x);
  chair.updateMatrixWorld(true);let underside=Infinity;
  const point=new THREE.Vector3(),body=keeper.character.parts.body;
  for(let i=0;i<body.geometry.attributes.position.count;i++){
    body.getVertexPosition(i,point).applyMatrix4(body.matrixWorld);chair.worldToLocal(point);
    if(point.y<.85)underside=Math.min(underside,point.y);
  }
  assert.ok(Math.abs(underside-chair.userData.seat.position.y-.008)<.0001,'the original rounded legs rest on the seat without stretching');
  const front=keeper.head.getWorldDirection(new THREE.Vector3()).negate();
  assert.ok(front.z>.99,'the golfer faces out from the chair rather than into the backrest');
  assert.equal(keeper.styling.style.eyes,'sleepy');
  assert.ok(keeper.character.face.materials.eyes.userData.flatFaceDecal);
  assert.equal(keeper.character.headAccessories.root.getObjectByName('Left ear').material,keeper.head.material);
  for(const name of ['Keeper big white beard','Keeper rounded beard tip','Keeper white moustache','Keeper white eyebrow']){
    const feature=keeper.root.getObjectByName(name);assert.equal(feature.parent,keeper.head);
    assert.equal(feature.material.color.getHexString(),'eee8d5');
  }
  const near=new THREE.Vector3(0,0,2);keeper.interact(near);keeper.update(2,near);
  assert.equal(keeper.styling.style.eyes,'round');
  let disposed=false;player.parts.body.geometry.addEventListener('dispose',()=>disposed=true);
  keeper.destroy();assert.equal(disposed,false,'removing the keeper must not dispose the player’s shared geometry');
});
