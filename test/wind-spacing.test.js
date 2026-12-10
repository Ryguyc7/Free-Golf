import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindTrail, stepWindTrail, spacedWindTrails, windWispCount } from '../src/wind.js';

const focus={x:0,y:1.65,z:0};
const ribbon=(x,y,z)=>({history:[{x,y,z},{x:x+.5,y,z},{x:x+1,y,z}]});

test('wind keeps at most three nearby ribbons and rejects overlapping paths',()=>{
  const trails=[ribbon(-3,1,-3),ribbon(-3,1,0),ribbon(-3,1,3),ribbon(1,1,0)];
  assert.equal(spacedWindTrails(trails,focus).size,3);
  const first=ribbon(0,1,-2),overlap=ribbon(.1,1,-2),far=ribbon(12,3,-15);
  const selected=spacedWindTrails([first,overlap,far],focus);
  assert.equal(selected.has(first),true);
  assert.equal(selected.has(overlap),false);
  assert.equal(selected.has(far),true);
});

test('spacing considers tails and is reapplied when drifting paths converge',()=>{
  const first=ribbon(12,1,0),second=ribbon(12,1,5);
  assert.equal(spacedWindTrails([first,second],focus).size,2);
  second.history[0]={...first.history[0]};
  assert.equal(spacedWindTrails([first,second],focus).size,1);
});

test('only three wisps use the close-view spawn lanes, with lighter overall density',()=>{
  assert.ok(windWispCount(10)<=24);
  assert.ok(windWispCount(36)<=66);
  const close=[];
  for(let index=0;index<72;index++){
    const trail=createWindTrail();
    stepWindTrail(trail,1/60,{x:2,z:0,speed:2},focus,()=>.5,{index,view:{x:0,y:-1,z:0}});
    if(Math.hypot(trail.x-focus.x,trail.z-focus.z)<3)close.push(trail);
  }
  assert.equal(close.length,3);
  assert.ok(Math.abs(close[0].x-close[2].x)>.5);
});
