import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderSizeQueue} from '../src/render-size-queue.js';

function setup(){
  const events=[];let ratio=1,visibleFrame='drawn';
  const renderer={getPixelRatio:()=>ratio,setPixelRatio(value){ratio=value;visibleFrame='cleared';events.push('pixel ratio');},
    setSize(w,h){visibleFrame='cleared';events.push(`canvas ${w}x${h}`);}};
  const queue=createRenderSizeQueue(renderer,(w,h)=>events.push(`targets ${w}x${h}`));
  return {queue,events,get visibleFrame(){return visibleFrame;},draw(){visibleFrame='drawn';events.push('draw');}};
}

test('an adaptive resolution request after drawing leaves the completed frame intact until the next draw',()=>{
  const view=setup();view.draw();view.queue.request(.8,1280,720);
  assert.equal(view.visibleFrame,'drawn');assert.deepEqual(view.events,['draw']);
  // The real post-processing draw flushes at its start, then draws the frame
  // in the same callback, before the browser gets another chance to paint.
  view.queue.flush();view.draw();assert.equal(view.visibleFrame,'drawn');
  assert.deepEqual(view.events,['draw','pixel ratio','canvas 1280x720','targets 1280x720','draw']);
  assert.equal(view.queue.flush(),false);
});

test('rapid graphics and viewport changes coalesce to one correctly sized canvas/composer update',()=>{
  const view=setup();view.queue.request(.7,800,600);view.queue.request(1.25,1920,1080);
  assert.equal(view.queue.flush(),true);
  assert.deepEqual(view.events,['pixel ratio','canvas 1920x1080','targets 1920x1080']);
  view.events.length=0;view.queue.request(1.25,900,700);view.queue.flush();
  assert.deepEqual(view.events,['canvas 900x700','targets 900x700'],'an unchanged pixel ratio does not clear twice');
});

test('invalid or hidden viewport sizes cannot replace a valid pending resize',()=>{
  const view=setup();view.queue.request(.75,800,600);
  for(const values of [[NaN,800,600],[0,800,600],[1,0,600],[1,800,-1],[1,Infinity,600]])assert.equal(view.queue.request(...values),false);
  view.queue.flush();assert.deepEqual(view.events,['pixel ratio','canvas 800x600','targets 800x600']);
});
