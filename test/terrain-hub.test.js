import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourse} from '../src/course.js';
import {createTerrain} from '../src/terrain.js';

test('rebuilding a default map keeps its seed, terrain and holes unchanged',()=>{
  for(const map of ['island','fairway','woodland']){
    const a=map==='woodland'?createCourse():createCourse(undefined,map);
    const b=map==='woodland'?createCourse():createCourse(undefined,map);
    assert.equal(a.seed,b.seed);assert.deepEqual(a.holes,b.holes);
    for(const [x,z] of [[0,-1.25],[8.5,-1.25],[-80,15],[-130,-30],[55,45]]){
      assert.deepEqual(a.terrain.sample(x,z),b.terrain.sample(x,z));
    }
  }
});

test('the tee hub follows natural elevation and supports the sign and both carts on level ground',()=>{
  for(const seed of [1,73,241,2731,74231]){
    const original=createTerrain(seed,[],{tees:[],bunkers:[]});
    const terrain=createTerrain(seed,[],{bunkers:[]}),tee=terrain.sample(0,-1.25);
    assert.ok(Math.abs(tee.height-original.height(0,-1.25))<.15,'tee follows the hill instead of cutting it down to zero');
    for(const [x,z] of [[0,-1.25],[8.5,-1.25],[7.85,-4.4],[6.75,2.2],[6.75,4.55]]){
      const p=terrain.sample(x,z);
      assert.ok(Math.abs(p.height-tee.height)<1e-6,'the whole arrival area is level');
      assert.ok(Math.hypot(p.slopeX,p.slopeZ)<1e-6);
    }
    let steepest=0;
    for(let x=-30;x<=30;x+=2)for(let z=-31.25;z<=28.75;z+=2){
      const p=terrain.sample(x,z);steepest=Math.max(steepest,Math.hypot(p.slopeX,p.slopeZ));
    }
    assert.ok(steepest<.5,`seed ${seed} has a walkable transition, grade ${steepest}`);
    assert.ok(Math.abs(terrain.height(50,25)-original.height(50,25))<1e-6,'distant hills keep their original shape');
  }
});

test('explicitly authored tee elevations and pad sizes still take precedence',()=>{
  const terrain=createTerrain(73,[],{tees:[{x:-20,z:10,y:7,inner:4,outer:9}],bunkers:[]});
  assert.equal(terrain.height(-20,10),7);assert.equal(terrain.sample(-20,10).ny,1);
});
