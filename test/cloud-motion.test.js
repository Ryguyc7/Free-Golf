import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CloudMotion} from '../src/cloud-motion.js';
const cloud=(x=0,y=360,z=0)=>({position:new THREE.Vector3(x,y,z),userData:{origin:new THREE.Vector3(x,y,z)}});

test('clouds visibly travel with the wind rather than oscillating around a fixed point',()=>{
  const item=cloud(),motion=new CloudMotion([item]);
  for(let i=0;i<600;i++)motion.update(1/60,{x:4,z:-2},{storm:0});
  assert.ok(item.position.x>22);assert.ok(item.position.z< -6);assert.ok(Math.abs(item.position.length()-360)<1e-6);
  assert.deepEqual(item.userData.origin.toArray(),[0,360,0]);
  const before=item.position.clone();for(let i=0;i<600;i++)motion.update(1/60,{x:4,z:-2},{storm:0});
  assert.ok(item.position.x-before.x>25,'motion continues instead of reversing on a sine wave');
});

test('cloud speed responds smoothly to storm wind and keeps moving in calm weather',()=>{
  const calm=new CloudMotion([cloud()]),storm=new CloudMotion([cloud()]);
  for(let i=0;i<300;i++){calm.update(1/60,{x:2,z:0},{storm:0});storm.update(1/60,{x:16,z:0},{storm:1});}
  assert.ok(storm.drift.x>calm.drift.x*4);
  const velocity=storm.velocity.x;storm.update(1/60,{x:-16,z:0},{storm:1});assert.ok(Math.abs(storm.velocity.x-velocity)<.4,'gust changes ease rather than snap');
  const still=new CloudMotion([cloud()]);still.update(10,{x:0,z:0});assert.ok(still.drift.length()>5);
});

test('clouds fade only across the horizon and never jump at a wrap boundary',()=>{
  const items=[cloud(0,360,0),cloud(360,0,0),cloud(0,-360,0)],motion=new CloudMotion(items);
  motion.update(1/60);
  assert.equal(items[0].userData.weatherFade,1);
  assert.ok(items[1].userData.weatherFade>0&&items[1].userData.weatherFade<1);
  assert.equal(items[2].userData.weatherFade,0);
  for(let i=0;i<1200;i++){
    const before=items.map(item=>item.position.clone());motion.update(1/60,{x:18,z:-12},{storm:1});
    items.forEach((item,index)=>assert.ok(item.position.distanceTo(before[index])<.3,'wind motion stays continuous through horizon crossings'));
  }
});
