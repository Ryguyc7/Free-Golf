import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdminEquipment,ADMIN_EQUIPMENT_KEY,adminClubChoices,ADMIN_BALLS} from '../src/admin-equipment.js';
import {StartingClubs,STARTING_CLUBS_KEY} from '../src/starting-clubs.js';
import {CLUB_ORDER} from '../src/physics.js';
import {CLUB_VARIANTS,clubVariant} from '../src/club-variants.js';
import {BALL_TYPES,BALL_TYPE_IDS,BALL_TYPE_STORAGE_KEY,equippedBallType,equipBallType} from '../src/ball-types.js';
import {createBallMaterial} from '../src/ball-visuals.js';
import {createBall} from '../src/physics.js';
import {strikeArcadeGolf} from '../src/arcade-golf.js';

const storage=()=>{const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
test('admin can equip every actual club and variant before collecting the story loan',()=>{
  const store=storage(),base=new StartingClubs({storage:store}),admin=createAdminEquipment(base,{storage:store});
  assert.equal(admin.equipment.available,false);
  for(const id of CLUB_ORDER)for(const choice of adminClubChoices(id)){
    assert.equal(admin.selectClub(id,choice.id),true);
    assert.equal(admin.equipment.available,true);assert.equal(admin.equipment.required,false);
    assert.ok(CLUB_ORDER.every(c=>admin.equipment.has(c)));
    assert.equal(admin.equipment.variant(id),choice.id==='base'?null:clubVariant(id,choice.id));
  }
  assert.equal(base.collected,false);assert.equal(store.getItem(STARTING_CLUBS_KEY),null);
  assert.ok(store.getItem(ADMIN_EQUIPMENT_KEY));
});

test('admin changes survive hole changes and clearing restores the exact groundskeeper loan',()=>{
  const store=storage(),loan={driver:'boomstick',wedge:'cloud',putter:'feather'};
  store.setItem(STARTING_CLUBS_KEY,JSON.stringify(loan));const original=store.getItem(STARTING_CLUBS_KEY);
  const base=new StartingClubs({storage:store}),admin=createAdminEquipment(base,{storage:store});
  admin.selectClub('iron5','base');admin.selectClub('driver','skipper');
  assert.equal(admin.equipment.variant('driver').id,'skipper');
  assert.equal(admin.equipment.selectVariant('wedge','sticky'),true);
  const reloaded=createAdminEquipment(new StartingClubs({storage:store}),{storage:store});
  assert.equal(reloaded.enabled,true);assert.equal(reloaded.currentClub,'wedge');assert.equal(reloaded.equipment.variant('wedge').id,'sticky');
  reloaded.clear();assert.equal(reloaded.equipment.required,true);assert.equal(reloaded.equipment.has('iron5'),false);
  assert.equal(reloaded.equipment.variant('driver').id,'boomstick');assert.equal(store.getItem(STARTING_CLUBS_KEY),original);
});

test('invalid admin values cannot introduce nonexistent equipment or overwrite valid selections',()=>{
  const store=storage();store.setItem(ADMIN_EQUIPMENT_KEY,'{"enabled":true,"club":"nope","variants":{"driver":"fake"}}');
  const admin=createAdminEquipment(new StartingClubs(),{storage:store});assert.equal(admin.enabled,false);
  assert.equal(admin.selectClub('fake','base'),false);assert.equal(admin.selectClub('driver','fake'),false);assert.equal(admin.enabled,false);
  for(const id of CLUB_ORDER)assert.equal(adminClubChoices(id).length,1+Object.keys(CLUB_VARIANTS[id]??{}).length);
  assert.equal(ADMIN_BALLS[0].id,'standard');
});

test('admin picker offers every ball and applies its appearance and abilities without replacing the loan',()=>{
  const store=storage();store.setItem(BALL_TYPE_STORAGE_KEY,'moss');
  const base=new StartingClubs({storage:store}),admin=createAdminEquipment(base,{storage:store}),material=createBallMaterial();
  assert.deepEqual(ADMIN_BALLS.map(v=>v.id),BALL_TYPE_IDS);
  for(const id of BALL_TYPE_IDS){
    assert.equal(admin.selectBall(id),true);assert.equal(admin.equipment.ball.id,id);
    assert.equal(equippedBallType().id,id);assert.equal(material.userData.ballTypeId,id);
    const ball=createBall();strikeArcadeGolf(ball,{x:10,z:0},'driver');
    assert.equal(ball.ballTypeId,id);assert.equal(ball.windScale,BALL_TYPES[id].physics.wind);
    assert.equal(ball.rollResistanceScale,BALL_TYPES[id].physics.roll);
  }
  assert.equal(admin.selectBall('missing'),false);assert.equal(admin.selectBall('constructor'),false);
  assert.equal(admin.equipment.ball.id,'skipper');assert.equal(base.ball.id,'moss');
  assert.equal(store.getItem(BALL_TYPE_STORAGE_KEY),'moss');assert.equal(base.collected,false);assert.equal(admin.enabled,false);
  const reloaded=createAdminEquipment(new StartingClubs({storage:store}),{storage:store});
  assert.equal(reloaded.equipment.ball.id,'skipper');assert.equal(equippedBallType().id,'skipper');
  reloaded.clear();assert.equal(reloaded.equipment.ball.id,'moss');assert.equal(equippedBallType().id,'moss');
  const cleared=createAdminEquipment(new StartingClubs({storage:store}),{storage:store});
  assert.equal(cleared.equipment.ball.id,'moss');
  material.map.dispose();material.dispose();equipBallType('standard');
});
