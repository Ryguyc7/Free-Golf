import test from 'node:test';
import assert from 'node:assert/strict';
import {BALL_TYPES,BALL_TYPE_IDS,BALL_TYPE_STORAGE_KEY,ballType,equipBallType,equippedBallType,rollBallType} from '../src/ball-types.js';
import {ballSurfacePixels} from '../src/ball-patterns.js';
import {createBallMaterial} from '../src/ball-visuals.js';
import {createBallThumbnail} from '../src/ball-thumbnail.js';
import {StartingClubs} from '../src/starting-clubs.js';
import {createBall,stepBall} from '../src/physics.js';
import {strikeArcadeGolf} from '../src/arcade-golf.js';
import {applyWindToBall} from '../src/wind.js';
import {pauseEquipmentSnapshot} from '../src/pause-equipment-data.js';

function shot(typeId,club='driver',options={}){
  const ball=createBall();
  strikeArcadeGolf(ball,{x:15,z:0},club,1,{ballTypeId:typeId,...options});return ball;
}

test('every ball has distinct markings, a static portrait and a bounded balanced ability profile',()=>{
  const pixels=new Set(),portraits=new Set();
  for(const id of BALL_TYPE_IDS){
    const type=BALL_TYPES[id],surface=ballSurfacePixels(id,64,32);
    assert.equal(surface.data.length,64*32*4);assert.ok(surface.data.every(Number.isFinite));
    pixels.add(Buffer.from(surface.data).toString('base64'));
    const picture=createBallThumbnail(id);portraits.add(picture);assert.match(picture,/^data:image\/svg\+xml/);
    assert.equal(picture,createBallThumbnail(id));
    for(const value of Object.values(type.physics))assert.ok(value>=.4&&value<=1.8);
    assert.ok(type.summary&&type.tip&&type.traits.length);
  }
  assert.equal(pixels.size,BALL_TYPE_IDS.length);assert.equal(portraits.size,BALL_TYPE_IDS.length);
  assert.equal(ballType('missing').id,'standard');
  assert.equal(rollBallType(()=>NaN),'firecracker');
  for(const random of [()=>0,()=>.5,()=>1])assert.notEqual(rollBallType(random,'moss'),'moss');
});

test('the keeper provides a special ball, restores it across worlds and trades it only with fresh gear',()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  const clubs=new StartingClubs({storage,random:()=>.5});
  assert.equal(clubs.ball.id,'standard');assert.equal(saved.has(BALL_TYPE_STORAGE_KEY),false);
  assert.equal(clubs.receive({visited:true,active:true,index:1,lines:['hm','gear']}),false);
  assert.equal(clubs.receive({visited:true,active:false,index:1,lines:['hm','gear']}),true);
  const first=clubs.ball.id;assert.notEqual(first,'standard');assert.equal(equippedBallType().id,first);
  for(let i=0;i<18;i++)assert.equal(new StartingClubs({storage,random:()=>{throw Error('must not reroll');}}).ball.id,first);
  assert.equal(clubs.renew(),true);assert.notEqual(clubs.ball.id,first);
  assert.equal(saved.get(BALL_TYPE_STORAGE_KEY),clubs.ball.id);
  const snapshot=pauseEquipmentSnapshot({order:[],access:{has:()=>false},equipment:clubs,powerUpSlot:{item:null}});
  assert.equal(snapshot.ball.id,clubs.ball.id);assert.deepEqual(snapshot.ball.traits,clubs.ball.traits);
  equipBallType('standard');
});

test('ball abilities change launch power, sideways spin, bounce and lower flight without lifting putts',()=>{
  const standard=shot('standard'),power=shot('firecracker'),bounce=shot('rubber'),skipper=shot('skipper');
  assert.ok(Math.abs(Math.hypot(power.vx,power.vy)/Math.hypot(standard.vx,standard.vy)-1.15)<1e-10);
  assert.ok(Math.abs(bounce.restitution/standard.restitution-1.5)<1e-10);
  assert.ok(Math.abs(Math.atan2(skipper.vy,skipper.vx)/Math.atan2(standard.vy,standard.vx)-.75)<1e-10);
  const aimed={faceNormal:{x:Math.cos(.2),z:Math.sin(.2)}};
  // Spin is proportional to launch speed as well as the ball's spin response.
  const steady=shot('anchor','driver',aimed),curving=shot('standard','driver',aimed);
  assert.ok(Math.abs(steady.sideSpin/curving.sideSpin-(.5*.9))<1e-10);
  for(const id of BALL_TYPE_IDS){const putt=shot(id,'putter');assert.equal(putt.vy,0);assert.equal(putt.sideSpin,0);}
});

test('grippy balls stop sooner, running balls roll farther, and steady balls respond less to wind',()=>{
  const distance=id=>{
    const ball=shot(id,'putter');for(let i=0;i<12000&&ball.moving;i++)stepBall(ball,1/180);return ball.x;
  };
  assert.ok(distance('moss')<distance('standard')*.8);
  assert.ok(distance('skipper')>distance('standard')*1.15);
  const standard={...shot('standard'),y:3,vx:0,vz:0,terrainGrounded:false},steady={...standard,windScale:BALL_TYPES.anchor.physics.wind};
  applyWindToBall(standard,{x:5,z:0},.1);applyWindToBall(steady,{x:5,z:0},.1);
  assert.ok(Math.abs(steady.vx/standard.vx-.45)<1e-10);
});

test('the live material changes with the equipped ball without a new shader or per-frame work',()=>{
  equipBallType('standard');const material=createBallMaterial(),first=material.map,version=material.version;
  let disposed=false;first.addEventListener('dispose',()=>{disposed=true;});
  equipBallType('firecracker');assert.equal(material.userData.ballTypeId,'firecracker');
  assert.equal(material.version,version);assert.equal(disposed,true);assert.notEqual(material.map,first);
  assert.equal(material.map.image.width,256);assert.equal(material.map.image.height,128);
  const final=material.map;material.dispose();equipBallType('moss');assert.equal(material.map,final,'disposed worlds unsubscribe');
  final.dispose();equipBallType('standard');
});
