import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourse } from '../src/course.js';
import { createChampionshipLayout, CourseRound } from '../src/championship-course.js';
import { grassSurfaceWeights, grassSurfaceGLSL, teeBoxWeight } from '../src/grass-surface.js';
import { routeDistance } from '../src/course-surfaces.js';
import { createTeeBall } from '../src/ball-tee.js';
import { stepBall, FIXED_STEP } from '../src/physics.js';
import { createSceneryLayout } from '../src/scenery.js';

const islands=Array.from({length:18},(_,holeIndex)=>createCourse(undefined,'course18',{holeIndex}));
const course=islands[0],holes=course.roundHoles;

test('a nine-hole round uses exactly the first nine existing islands and finishes at par 36',()=>{
  const nine=createCourse(undefined,'course18',{roundLength:9,holeIndex:8});
  assert.equal(nine.name,'Front 9');assert.equal(nine.roundHoles.length,9);assert.equal(nine.par,36);assert.equal(nine.holes[0].id,9);
  assert.deepEqual(nine.roundHoles.map(h=>h.name),holes.slice(0,9).map(h=>h.name));
  assert.equal(createCourse(undefined,'course18',{roundLength:9,holeIndex:9}).holeIndex,0);
  const round=new CourseRound(nine.roundHoles);nine.roundHoles.forEach((hole,index)=>round.record(index,hole.par));assert.equal(round.complete,true);
  assert.equal(round.record(9,4),false,'a finished nine-hole round has no tenth hole');
});

test('a back-nine round plays the original holes ten through eighteen with its own round indices',()=>{
  for(const holeIndex of [9,13,17]){
    const back=createCourse(undefined,'course18',{roundLength:9,roundStart:9,holeIndex});
    assert.equal(back.name,'Back 9');assert.equal(back.holeIndex,holeIndex);assert.equal(back.roundIndex,holeIndex-9);
    assert.equal(back.holes[0].id,holeIndex+1);assert.equal(back.par,36);
    assert.deepEqual(back.roundHoles.map(h=>h.id),[10,11,12,13,14,15,16,17,18]);
    const round=new CourseRound(back.roundHoles);back.roundHoles.forEach((hole,index)=>round.record(index,hole.par));
    assert.equal(round.complete,true);assert.equal(round.total,36);assert.equal(round.record(9,4),false);
  }
  assert.equal(createCourse(undefined,'course18',{roundLength:9,roundStart:9}).holeIndex,9);
});

test('18 authored holes have unique tees, names, routings and a balanced par 72',()=>{
  assert.equal(course.mapId,'course18');assert.equal(course.round,true);
  assert.equal(holes.length,18);assert.equal(course.par,72);
  for(const [index,island] of islands.entries()){
    assert.equal(island.holes.length,1);assert.equal(island.holes[0].id,index+1);assert.equal(island.holeIndex,index);
    assert.ok(island.terrain.bunkers.every(b=>b.hole===index+1));
  }
  assert.equal(new Set(holes.map(h=>h.name)).size,18);
  assert.equal(new Set(holes.map(h=>`${h.tee.x},${h.tee.z}`)).size,18);
  assert.deepEqual([3,4,5].map(par=>holes.filter(h=>h.par===par).length),[4,10,4]);
  for(const h of holes){
    assert.ok(h.length>90&&h.length<285);
    assert.equal(h.route.at(-1).x,h.x);assert.equal(h.route.at(-1).z,h.z);
    assert.ok(Math.hypot(h.x,h.z)>30);
  }
  assert.deepEqual(createChampionshipLayout().holes,createChampionshipLayout().holes);
});

test('each tee is level and dry and a freshly teed ball stays put',()=>{
  for(const {terrain,holes:[h]} of islands){
    const surface=terrain.sample(h.tee.x,h.tee.z);
    assert.ok(surface.height>course.waterLevel+2.5,`hole ${h.id} has a dry tee`);
    assert.ok(Math.hypot(surface.slopeX,surface.slopeZ)<.00001,`hole ${h.id} has a level tee`);
    assert.equal(terrain.sandWeight(h.tee.x,h.tee.z),0);
    const ball=createTeeBall(terrain,h.tee),position={x:ball.x,y:ball.y,z:ball.z};
    for(let i=0;i<240;i++)stepBall(ball,FIXED_STEP,.35,terrain);
    assert.deepEqual({x:ball.x,y:ball.y,z:ball.z},position);
    const first=h.route[1],dx=first.x-h.tee.x,dz=first.z-h.tee.z,distance=Math.hypot(dx,dz);
    assert.ok(Math.abs(-Math.cos(h.tee.yaw)-dx/distance)<1e-10);
    assert.ok(Math.abs(Math.sin(h.tee.yaw)-dz/distance)<1e-10);
  }
});

test('all 18 greens have dry gently sloping cup surrounds',()=>{
  for(const {terrain,holes:[h]} of islands){
    const surface=terrain.sample(h.x,h.z),grade=Math.hypot(surface.slopeX,surface.slopeZ);
    assert.ok(h.y>course.waterLevel+3,`hole ${h.id} is above water`);
    assert.ok(grade>.017&&grade<.035,`hole ${h.id}: grade ${grade}`);
    for(let angle=0;angle<Math.PI*2;angle+=.5){
      assert.ok(terrain.height(h.x+Math.cos(angle)*3,h.z+Math.sin(angle)*3)>course.waterLevel+1);
    }
  }
});

test('each island fairway follows only its own independent route',()=>{
  for(const {holes} of islands){
    const h=holes[0];
    assert.equal(teeBoxWeight(h.tee.x,h.tee.z,holes),1);
    assert.equal(grassSurfaceWeights(h.x,h.z,holes).green,1);
    for(let i=1;i<h.route.length;i++){
      const a=h.route[i-1],b=h.route[i],x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      const weights=grassSurfaceWeights(x,z,holes);
      assert.ok(weights.fairway+weights.green>.99);
      assert.equal(routeDistance(x,z,h.route),0);
    }
    const glsl=grassSurfaceGLSL(holes.length,null,holes);
    assert.ok(glsl.includes('courseSegment'));
    assert.ok(!glsl.includes('vec2(0.0,-1.25)'));
  }
});

test('every hole is surrounded by ocean and retains only its own water hazards and bunkers',()=>{
  for(const {terrain,waterLevel,holes:[h]} of islands){
    for(let angle=0;angle<Math.PI*2;angle+=.2){
      assert.ok(terrain.height(Math.cos(angle)*300,Math.sin(angle)*300)<waterLevel-1);
    }
    for(const pond of terrain.ponds){
      assert.equal(pond.hole,h.id);
      if(h.id!==8)assert.ok(terrain.height(pond.x,pond.z)<waterLevel-1);
    }
    for(const b of terrain.bunkers)assert.ok(terrain.height(b.x,b.z)>waterLevel+1,`hole ${h.id} bunker is dry`);
  }
  const islandGreen=islands[7],h=islandGreen.holes[0];
  assert.ok(islandGreen.terrain.height(h.x+17,h.z)<islandGreen.waterLevel);
});

test('each island has a forest while keeping its own tee, green and fairway clear',()=>{
  for(const {terrain,holes,seed} of [islands[0],islands[7],islands[17]]){
    const layout=createSceneryLayout(terrain,holes,seed);
    assert.ok(layout.trees.length>40&&layout.trees.length<1600);
    for(const tree of layout.trees){
      assert.ok(terrain.isLand(tree.x,tree.z));
      assert.ok(holes.every(h=>Math.hypot(tree.x-h.tee.x,tree.z-h.tee.z)>11));
      assert.ok(grassSurfaceWeights(tree.x,tree.z,holes).rough>.82);
    }
  }
});

test('round scoring counts completed holes, replacing a replay without double counting',()=>{
  const round=new CourseRound(holes);
  assert.equal(round.complete,false);assert.equal(round.relative,0);
  assert.equal(round.record(0,3),true);assert.equal(round.total,3);assert.equal(round.relative,-1);
  round.record(0,5);assert.equal(round.played,1);assert.equal(round.total,5);
  assert.equal(round.record(18,2),false);assert.equal(round.record(0,0),false);
  round.clear(0);assert.equal(round.played,0);
  holes.forEach((hole,index)=>round.record(index,hole.par));
  assert.equal(round.total,72);assert.equal(round.complete,true);assert.equal(round.relative,0);
  round.reset();assert.equal(round.played,0);assert.equal(round.total,0);assert.equal(round.complete,false);
});
