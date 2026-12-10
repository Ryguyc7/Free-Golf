import test from 'node:test';
import assert from 'node:assert/strict';
import {CLUB_VARIANTS,STARTER_CLUB_IDS,rollStarterClubSet,cleanStarterClubSet} from '../src/club-variants.js';
import {createBall,stepBall,FIXED_STEP,CLUBS} from '../src/physics.js';
import {strikeArcadeGolf} from '../src/arcade-golf.js';
const flat=(rough=0,sand=0)=>({height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0}),roughWeight:()=>rough,sandWeight:()=>sand});
function hit(id,variantId,options={}){
  const ball=createBall(0,0);strikeArcadeGolf(ball,{x:8,z:0},id,1,{variantId,...options});return ball;
}
function rollout(scale,terrain=flat()){
  const ball=createBall(0,0,terrain);Object.assign(ball,{vx:3,moving:true,rollResistanceScale:scale});
  for(let i=0;i<180*15&&ball.moving;i++)stepBall(ball,FIXED_STEP,0,terrain);
  assert.equal(ball.moving,false);return ball.x;
}

test('all six families have eight described variants and every loan changes on trade',()=>{
  assert.deepEqual(STARTER_CLUB_IDS,['driver','wedge','putter']);
  assert.deepEqual(Object.keys(CLUB_VARIANTS).sort(),Object.keys(CLUBS).sort());
  assert.equal(Object.values(CLUB_VARIANTS).flatMap(Object.values).length,48);
  for(const id of Object.keys(CLUBS)){
    assert.equal(Object.keys(CLUB_VARIANTS[id]).length,8);
    for(const [key,v] of Object.entries(CLUB_VARIANTS[id])){assert.equal(v.id,key);assert.ok(v.name&&v.summary&&v.tip&&v.traits.length);}
  }
  for(const random of [()=>0,()=>.5,()=>.999]){
    const a=rollStarterClubSet(random),b=rollStarterClubSet(random,a);assert.ok(cleanStarterClubSet(a));assert.notDeepEqual(a,b);
    assert.deepEqual(Object.keys(a),STARTER_CLUB_IDS);
  }
  assert.equal(cleanStarterClubSet({driver:'boomstick',wedge:'cloud',putter:'unknown'}),null);
});

test('starter loans reach every added variant rather than only the original three',()=>{
  for(const family of STARTER_CLUB_IDS)for(const [index,id] of Object.keys(CLUB_VARIANTS[family]).entries()){
    let call=0;const draw=()=>{const slot=STARTER_CLUB_IDS[call++];return slot===family?(index+.5)/8:.4;};
    assert.equal(rollStarterClubSet(draw)[family],id);
  }
});

test('all 48 variants launch finite shots and each nonstandard entry changes its family behavior',()=>{
  for(const [id,variants] of Object.entries(CLUB_VARIANTS)){
    const signatures=new Set();
    for(const v of Object.values(variants)){
      const ball=hit(id,v.id,{sand:.5,faceNormal:{x:Math.cos(.15),z:Math.sin(.15)}});
      for(const key of ['vx','vy','vz','sideSpin','restitution','rollResistanceScale'])assert.ok(Number.isFinite(ball[key]),`${id}/${v.id}: ${key}`);
      assert.equal(ball.clubVariant,v.id);
      assert.ok(ball.vy>=0&&ball.restitution>=0&&ball.restitution<1);
      if(id==='putter')assert.equal(ball.vy,0);
      signatures.add([ball.vx,ball.vy,ball.sideSpin,ball.restitution,ball.rollResistanceScale].join(','));
    }
    assert.equal(signatures.size,8,`${id} variants must be mechanically distinct`);
  }
});

test('iron and hockey variants have actual launch, shaping, bounce and sand advantages',()=>{
  assert.ok(hit('iron5','stinger').vy<hit('iron5','standard').vy);
  assert.ok(hit('iron7','cloud').vy>hit('iron7','standard').vy);
  assert.ok(hit('hockey','rubber').restitution>hit('hockey','classic').restitution*2);
  for(const [id,special,normal] of [['wedge','sand','trusty'],['iron5','sand','standard'],['iron7','sand','standard'],['hockey','sand','classic'],['putter','dune','classic']]){
    const retention=variant=>{const dry=hit(id,variant),wet=hit(id,variant,{sand:1});return Math.hypot(wet.vx,wet.vy)/Math.hypot(dry.vx,dry.vy);};
    assert.ok(retention(special)>retention(normal),`${id} sand variant loses less power`);
  }
});

test('driver variants alter power, curvature, launch and bounce without changing base clubs',()=>{
  const original=JSON.stringify(CLUBS),normal=hit('driver','faithful'),boom=hit('driver','boomstick'),skip=hit('driver','skipper');
  assert.ok(Math.hypot(boom.vx,boom.vy)>Math.hypot(normal.vx,normal.vy)*1.15);
  assert.ok(skip.vy<normal.vy*.6);assert.ok(skip.restitution>normal.restitution);
  const aim={faceNormal:{x:Math.cos(.15),z:Math.sin(.15)}};
  assert.ok(Math.abs(hit('driver','boomstick',aim).sideSpin)>Math.abs(hit('driver','faithful',aim).sideSpin)*1.4);
  assert.equal(JSON.stringify(CLUBS),original);
});

test('wedge variants lob higher or stop the ball sooner on short grass',()=>{
  const normal=hit('wedge','trusty'),cloud=hit('wedge','cloud'),sticky=hit('wedge','sticky');
  assert.ok(Math.atan2(cloud.vy,cloud.vx)>Math.atan2(normal.vy,normal.vx)+.2);
  assert.ok(cloud.vx<normal.vx*.6&&cloud.restitution<normal.restitution);
  assert.ok(sticky.restitution<normal.restitution);assert.ok(rollout(sticky.rollResistanceScale)<rollout(1)*.6);
});

test('putter variants remain grounded while changing short-putt control and runout',()=>{
  const normal=hit('putter','classic'),feather=hit('putter','feather'),runner=hit('putter','runner');
  for(const ball of [normal,feather,runner]){assert.equal(ball.vy,0);assert.equal(ball.sideSpin,0);}
  assert.ok(feather.vx<normal.vx*.7);assert.ok(runner.vx>normal.vx*1.15);
  assert.ok(rollout(runner.rollResistanceScale)>rollout(1)*1.3);
  for(const terrain of [flat(1),flat(0,1)])assert.ok(Math.abs(rollout(.7,terrain)-rollout(1,terrain))<1e-8,'long-roll variants do not bypass rough or sand');
  strikeArcadeGolf(runner,{x:3,z:0},'putter');assert.equal(runner.rollResistanceScale,1,'the next normal club clears the prior ball effect');
});
