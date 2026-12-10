import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsCounter } from '../src/fps-counter.js';

test('FPS measures real frame timestamps and updates only twice a second',()=>{
  const counter=new FpsCounter();let updates=[];
  for(let i=0;i<=120;i++){
    const fps=counter.tick(i*1000/60);if(fps!==null)updates.push(fps);
  }
  assert.ok(updates.length>=3&&updates.length<=4);
  assert.ok(updates.every(fps=>fps===60));
  const slow=new FpsCounter();slow.tick(0);
  assert.equal(slow.tick(100),null);assert.equal(slow.tick(200),null);
  slow.tick(300);slow.tick(400);assert.equal(slow.tick(500),10);
});

test('loading or background-tab gaps reset measurement instead of reporting a false low FPS',()=>{
  const counter=new FpsCounter();counter.tick(0);counter.tick(20);
  assert.equal(counter.tick(10000),null);
  for(let i=1;i<25;i++)assert.equal(counter.tick(10000+i*20),null);
  assert.equal(counter.tick(10500),50);
});

test('spawn activation resets hidden warmup samples before measuring gameplay',()=>{
  const counter=new FpsCounter();counter.tick(0);counter.tick(400);counter.tick(800);
  counter.reset();assert.equal(counter.tick(900),null);
  for(let i=1;i<30;i++)assert.equal(counter.tick(900+i*1000/60),null);
  assert.equal(counter.tick(1400),60);
});
