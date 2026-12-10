import test from 'node:test';
import assert from 'node:assert/strict';
import {pauseEquipmentSnapshot} from '../src/pause-equipment-data.js';
import {StartingClubs} from '../src/starting-clubs.js';
import {PowerUpSlot} from '../src/power-ups.js';
import {CLUB_ORDER} from '../src/physics.js';

function state(){const equipment=new StartingClubs(),powerUpSlot=new PowerUpSlot();return {order:CLUB_ORDER,equipment,powerUpSlot,access:{has:id=>equipment.has(id)},clubId:'driver'};}
test('pause equipment only shows owned clubs and an honest empty power-up slot',()=>{
  const snapshot=pauseEquipmentSnapshot(state());assert.deepEqual(snapshot.clubs,[]);assert.equal(snapshot.power,null);
  assert.equal(snapshot.ball.title,'Standard golf ball');
});
test('pause details use the actual loaned variants and current held club',()=>{
  const value=state();value.equipment.collected=true;value.equipment.variants={driver:'boomstick',wedge:'cloud',putter:'feather'};value.clubId='wedge';
  const snapshot=pauseEquipmentSnapshot(value);assert.deepEqual(snapshot.clubs.map(c=>c.id),['driver','wedge','putter']);
  assert.equal(snapshot.clubs[0].name,'Boomstick');assert.match(snapshot.clubs[0].summary,/More launch power/);
  assert.equal(snapshot.clubs.find(c=>c.current).name,'Cloud Nine');assert.match(snapshot.clubs[1].tip,/Lob/);
});
test('practice inventory respects unlocks and selected variants',()=>{
  const value=state();value.equipment.required=false;value.equipment.selectVariant('driver','skipper');value.access={has:id=>id!=='hockey'};
  const snapshot=pauseEquipmentSnapshot(value);assert.equal(snapshot.clubs.length,5);assert.equal(snapshot.clubs[0].name,'Skipper');
  assert.equal(snapshot.clubs.some(c=>c.id==='hockey'),false);
});
test('power-up details follow swaps and show the frozen remaining duration',()=>{
  const value=state();value.powerUpSlot.pick('beer');let snapshot=pauseEquipmentSnapshot(value);
  assert.match(snapshot.power.benefit,/30%/);assert.match(snapshot.power.status,/U/);
  value.powerUpSlot.pick('coffee');value.powerUpSlot.activate();value.powerUpSlot.step(12.2);
  snapshot=pauseEquipmentSnapshot(value);assert.equal(snapshot.power.name,'Coffee');assert.equal(snapshot.power.status,'33s remaining');
  assert.match(snapshot.power.drawback,/Jittery/);assert.equal(value.powerUpSlot.remaining,32.8);
});
