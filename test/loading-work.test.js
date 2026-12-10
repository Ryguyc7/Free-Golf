import test from 'node:test';
import assert from 'node:assert/strict';
import {LoadingManager} from 'three';
import {createLoadingStages,trackLoadingAssets} from '../src/loading-work.js';

test('startup paints between stages and records only the work in each stage',async()=>{
  let clock=0,yields=0;const messages=[];
  const stages=createLoadingStages({loading:{progress:m=>messages.push(m)},now:()=>clock,yieldWork:async()=>{yields++;clock+=16;}});
  await stages.next('Ground');clock+=120;await stages.next('Graphics');clock+=40;
  assert.deepEqual(stages.finish(),[{stage:'Ground',ms:120},{stage:'Graphics',ms:40}]);
  assert.deepEqual(messages,['Ground','Graphics']);assert.equal(yields,2);
});

test('model warmup waits for every pending asset including failed and newly started requests',async()=>{
  const manager=new LoadingManager();let starts=0,loads=0,ready=false;
  const onStart=manager.onStart=()=>starts++,onLoad=manager.onLoad=()=>loads++;
  const assets=trackLoadingAssets(manager);
  manager.itemStart('cart');manager.itemStart('flag');
  const waiting=assets.wait().then(()=>{ready=true;});
  manager.itemEnd('cart');await Promise.resolve();assert.equal(ready,false);
  manager.itemError('flag');manager.itemEnd('flag');await waiting;assert.equal(ready,true);
  assert.equal(starts,1);assert.equal(loads,1);
  ready=false;manager.itemStart('texture');const second=assets.wait().then(()=>{ready=true;});
  await Promise.resolve();assert.equal(ready,false);manager.itemEnd('texture');await second;
  assets.destroy();assert.equal(manager.onStart,onStart);assert.equal(manager.onLoad,onLoad);
});
