import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareWorldFocus} from '../src/world-focus.js';

test('a next-hole transition preserves current mouse capture without another request or click',async()=>{
  let focuses=0,requests=0;const doc={};
  const canvas={focus(){focuses++;},requestPointerLock(){requests++;}};doc.pointerLockElement=canvas;
  assert.equal(await prepareWorldFocus(canvas,doc),true);assert.equal(requests,0);assert.equal(focuses,1);
});

test('a menu transition requests capture immediately while its click still has user activation',async()=>{
  const doc={pointerLockElement:null};let requested=false,focused=false,release;
  const canvas={focus(){focused=true;},requestPointerLock(){requested=true;return new Promise(resolve=>{release=()=>{doc.pointerLockElement=canvas;resolve();};});}};
  const capture=prepareWorldFocus(canvas,doc);
  assert.equal(requested,true);assert.equal(focused,true);release();assert.equal(await capture,true);
});

test('denied or unsupported pointer capture does not leave world loading stuck',async()=>{
  const doc={pointerLockElement:null};
  for(const request of [undefined,()=>{throw new Error('Denied');},()=>Promise.reject(new Error('Denied'))]){
    assert.equal(await prepareWorldFocus({focus(){},requestPointerLock:request},doc),false);
  }
});
