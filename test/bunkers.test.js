import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TEST_BUNKER, bunkerRadius, createBunkerPatchGeometry } from '../src/bunkers.js';
import { createCourse } from '../src/course.js';
import { createBall, stepBall, FIXED_STEP } from '../src/physics.js';
import { strikeArcadeGolf } from '../src/arcade-golf.js';
import { createSceneryLayout } from '../src/scenery.js';

test('the test bunker has a dry, stable sand floor and a walkable raised edge on both maps',()=>{
  for(const map of ['fairway','island']){
    const {terrain,waterLevel}=createCourse(73,map),b=TEST_BUNKER;
    assert.equal(terrain.sandWeight(b.x,b.z),1);assert.equal(terrain.sandWeight(0,-1.25),0);
    const floor=terrain.height(b.x,b.z),rim=terrain.height(b.x+b.rx,b.z);
    assert.ok(rim>floor+.45&&rim<floor+1);
    if(Number.isFinite(waterLevel))assert.ok(floor>waterLevel+2);
    const ball=createBall(b.x,b.z,terrain),start={...ball};
    for(let i=0;i<1800;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    assert.equal(ball.x,start.x);assert.equal(ball.y,start.y);assert.equal(ball.z,start.z);assert.equal(ball.moving,false);
  }
});

test('rendered bunker triangles match the collision surface and the nearby tee stays level',()=>{
  const {terrain}=createCourse(73),geometry=createBunkerPatchGeometry(terrain),p=geometry.attributes.position,index=geometry.index;
  assert.ok(index.count/3<350000);
  for(let i=0;i<index.count;i+=117){
    const a=new THREE.Vector3().fromBufferAttribute(p,index.getX(i)),b=new THREE.Vector3().fromBufferAttribute(p,index.getX(i+1)),c=new THREE.Vector3().fromBufferAttribute(p,index.getX(i+2));
    const centre=a.add(b).add(c).divideScalar(3);
    assert.ok(Math.abs(terrain.height(centre.x,centre.z)-centre.y)<1e-6);
  }
  for(const [x,z] of [[0,-1.25],[1,-1.25],[-1,-1.25]])assert.equal(terrain.height(x,z),terrain.height(0,-1.25));
  geometry.dispose();
});

test('the raised lip follows a smooth contour without grid-sized scallops',()=>{
  const {terrain}=createCourse(73,'fairway'),b=TEST_BUNKER;
  const c=Math.cos(b.rotation),s=Math.sin(b.rotation);
  // Beyond the cap the shoulder follows the course's own uneven ground.
  for(const radius of [.96,1,1.015,1.035,1.05]){
    const heights=[];
    for(let i=0;i<720;i++){
      const angle=i*Math.PI/360,u=Math.cos(angle)*b.rx,v=Math.sin(angle)*b.rz;
      const dx=u*c+v*s,dz=-u*s+v*c;
      const scale=radius/bunkerRadius(b.x+dx,b.z+dz,b);
      heights.push(terrain.height(b.x+dx*scale,b.z+dz*scale));
    }
    assert.ok(Math.max(...heights)-Math.min(...heights)<.01,`lip contour ${radius} stays smooth`);
  }
});

test('different-sized course bunkers stay dry, stable, separate and clear of the cups',()=>{
  for(const map of ['fairway','island'])for(const seed of [73,42,241]){
    const {terrain,holes,waterLevel}=createCourse(seed,map);
    assert.equal(terrain.bunkers.length,8);
    const areas=terrain.bunkers.map(b=>b.rx*b.rz);
    assert.ok(Math.max(...areas)>Math.min(...areas)*5);
    for(const bunker of terrain.bunkers){
      assert.equal(terrain.sandWeight(bunker.x,bunker.z),1);
      const ball=createBall(bunker.x,bunker.z,terrain),start={...ball};
      for(let i=0;i<180;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
      assert.equal(ball.x,start.x);assert.equal(ball.y,start.y);assert.equal(ball.z,start.z);
      if(Number.isFinite(waterLevel))assert.ok(ball.groundHeight>waterLevel+2);
      for(const hole of holes)assert.ok(bunkerRadius(hole.x,hole.z,bunker)>1.6);
    }
    for(let i=0;i<terrain.bunkerPatches.length;i++)for(let j=0;j<i;j++){
      const p=terrain.bunkerPatches[i],q=terrain.bunkerPatches[j];
      assert.ok(p.maxX<=q.minX||p.minX>=q.maxX||p.maxZ<=q.minZ||p.minZ>=q.maxZ);
    }
  }
});

test('sand slows rolling balls and a wedge can hit out of the practice bunker',()=>{
  const roll=sand=>{
    const terrain={height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0,slopeX:0,slopeZ:0}),sandWeight:()=>sand};
    const ball=createBall(0,0,terrain);ball.vx=3;ball.moving=true;
    for(let i=0;i<1800&&ball.moving;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    return ball.x;
  };
  assert.ok(roll(1)<roll(0)*.5);
  const {terrain}=createCourse(73,'island'),ball=createBall(TEST_BUNKER.x,TEST_BUNKER.z,terrain);
  assert.ok(strikeArcadeGolf(ball,{x:-15,z:0},'wedge',1,{sand:1}));
  let escaped=false;
  for(let i=0;i<1800&&ball.moving;i++){
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    if(terrain.sandWeight(ball.x,ball.z)<.1)escaped=true;
  }
  assert.equal(escaped,true);
});

test('trees and rocks leave space for the bunker and its grassy apron',()=>{
  const {terrain,holes}=createCourse(73,'island'),layout=createSceneryLayout(terrain,holes);
  for(const object of [...layout.trees,...layout.rocks])for(const bunker of terrain.bunkers)assert.ok(bunkerRadius(object.x,object.z,bunker)>1.4);
});
