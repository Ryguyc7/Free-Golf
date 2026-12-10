import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourse } from '../src/course.js';
import { courseMapId, islandRadius, ballTouchesWater, dryDropPosition, WATER_DROP_CLEARANCE } from '../src/maps.js';
import { createSceneryLayout } from '../src/scenery.js';
import { createOcean } from '../src/ocean.js';
import { createBall } from '../src/physics.js';
import { GolfAchievements } from '../src/achievements.js';

test('infinite fairway has rolling hills, a level tee and no shoreline, water or scenery',()=>{
  const course=createCourse(73,'fairway');
  assert.equal(course.scenery,false);assert.equal(course.waterLevel,null);
  assert.equal(course.terrain.infinite,true);assert.equal(course.terrain.fairwayOnly,true);
  for(const [x,z] of [[0,0],[1,-1.25],[-1,-1.25]])assert.equal(course.terrain.height(x,z),0);
  const heights=[[-250,100],[1800,-2400],[-100000,200000]].map(([x,z])=>course.terrain.height(x,z));
  assert.ok(heights.every(Number.isFinite));assert.ok(Math.max(...heights)-Math.min(...heights)>1);
  assert.equal(ballTouchesWater(createBall(),course.terrain,course.waterLevel),false);
});

test('island has six dry gently sloped greens and sea below water around every side',()=>{
  for(const seed of [73,42,241]){
    const course=createCourse(seed,'island'),{terrain,waterLevel}=course;
    assert.equal(course.holes.length,6);assert.equal(course.scenery,true);
    assert.ok(terrain.height(0,-1.25)>waterLevel+3.5);
    assert.equal(terrain.sample(0,-1.25).ny,1);
    for(const hole of course.holes){
      assert.ok(hole.y>waterLevel+3);
      const surface=terrain.sample(hole.x,hole.z),grade=Math.hypot(surface.slopeX,surface.slopeZ);
      assert.ok(grade>.017&&grade<.035);
    }
    for(let a=0;a<Math.PI*2;a+=.2){
      const x=-105+Math.cos(a)*300,z=Math.sin(a)*205;
      assert.ok(terrain.height(x,z)<waterLevel-1);
    }
    const layout=createSceneryLayout(terrain,course.holes);
    assert.ok(layout.trees.length>100&&layout.rocks.length>50);
    for(const object of [...layout.trees,...layout.rocks])assert.ok(terrain.isLand(object.x,object.z));
  }
});

test('island outline is irregular and water recovery distinguishes flight from a splash',()=>{
  const course=createCourse(73,'island'),{terrain,waterLevel}=course;
  assert.notEqual(islandRadius(80,40,73),islandRadius(80,-40,73));
  const ball=createBall(300,0,terrain);ball.y=waterLevel+3;
  assert.equal(ballTouchesWater(ball,terrain,waterLevel),false);
  ball.y=waterLevel;assert.equal(ballTouchesWater(ball,terrain,waterLevel),true);
  assert.deepEqual(dryDropPosition({x:0,z:-1.25},terrain,waterLevel),{x:0,z:-1.25});
  const drop=dryDropPosition({x:300,z:0},terrain,waterLevel);
  assert.ok(drop.x>50&&Math.abs(drop.z)<70);
  assert.ok(terrain.height(drop.x,drop.z)>waterLevel+.5);
  assert.equal(courseMapId('fairway'),'fairway');assert.equal(courseMapId('missing'),'island');
});

test('water drops choose the closest bank with a two-metre dry margin',()=>{
  const terrain={size:128,height:(x,z)=>x>=0?1:-1};
  const drop=dryDropPosition({x:-20,z:14},terrain,0);
  assert.ok(Math.abs(drop.x-WATER_DROP_CLEARANCE)<=.125);
  assert.ok(Math.abs(drop.z-14)<=.125);
  for(let i=0;i<64;i++){
    const angle=i/64*Math.PI*2;
    assert.ok(terrain.height(drop.x+Math.cos(angle)*WATER_DROP_CLEARANCE,drop.z+Math.sin(angle)*WATER_DROP_CLEARANCE)>0);
  }
});

test('a bay uses its nearest bank instead of returning toward the tee',()=>{
  const terrain={size:128,height:(x,z)=>Math.abs(x)>=10?1:-1};
  const drop=dryDropPosition({x:6,z:23},terrain,0);
  assert.ok(Math.abs(drop.x-12)<=.125&&Math.abs(drop.z-23)<=.125);
});

test('island water drops have dry space around them on every side',()=>{
  const {terrain,waterLevel}=createCourse(73,'island');
  for(const splash of [{x:300,z:0},{x:-400,z:0},{x:-100,z:200},{x:-100,z:-200}]){
    const drop=dryDropPosition(splash,terrain,waterLevel);
    for(let i=0;i<64;i++){
      const angle=i/64*Math.PI*2;
      assert.ok(terrain.height(drop.x+Math.cos(angle)*1.9,drop.z+Math.sin(angle)*1.9)>waterLevel+.45);
    }
  }
});

test('island ocean provides animated surface and a bounded splash effect',()=>{
  const course=createCourse(73,'island'),ocean=createOcean(course.terrain,course.waterLevel);
  assert.equal(ocean.children.length,2);assert.equal(ocean.children[0].position.y,course.waterLevel);
  ocean.userData.splash(100,20);assert.equal(ocean.children[1].visible,true);
  ocean.userData.update(.3);assert.ok(ocean.children[1].getObjectByName('Splash crown').material.opacity>0);
  ocean.userData.update(2);assert.equal(ocean.children[1].visible,false);
});

test('a water penalty counts toward the hole score and cannot award a hole in one',()=>{
  const achievements=new GolfAchievements({holeIds:[1]});
  achievements.recordStroke('driver');achievements.recordPenalty();achievements.finishHole(1);
  assert.equal(achievements.attempt.strokes,2);
  assert.equal(achievements.unlocked.has('ace'),false);
});
