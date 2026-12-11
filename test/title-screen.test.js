import test from 'node:test';
import assert from 'node:assert/strict';
import {titleCameraLayout,shouldShowTitle,createTitleStartTransition} from '../src/title-layout.js';
import {createGameHost,GAME_FRAME_ID} from '../src/game-host.js';

test('the main title frames the whole sign on wide, tall and small displays',()=>{
  for(const [width,height] of [[1920,1080],[1280,720],[390,844],[844,390],[320,480]]){
    const view=titleCameraLayout(width,height),halfHeight=Math.tan(view.fov*Math.PI/360)*view.distance;
    assert.ok(3.05/(halfHeight*2)<=.681);assert.ok(4.05/(halfHeight*2*view.aspect)<=.821);
    assert.ok(Number.isFinite(view.position.z));assert.deepEqual(view.target,{x:0,y:1.60,z:-3});
  }
});

test('every top-level entry shows the title; only the game iframe skips it after Start',()=>{
  assert.equal(shouldShowTitle(undefined),true);
  assert.equal(shouldShowTitle(null),true);
  assert.equal(shouldShowTitle('external-embed'),true);
  assert.equal(shouldShowTitle(GAME_FRAME_ID),false);
});

test('Start fully fades out before loading and launches only once when pressed repeatedly',async()=>{
  const calls=[];let finishFade;
  const start=createTitleStartTransition({
    fadeOut:()=>{calls.push('fade');return new Promise(resolve=>{finishFade=resolve;});},
    showLoading:()=>calls.push('loading'),disposeTitle:()=>calls.push('dispose'),launchGame:()=>{calls.push('launch');return 'game';},
  });
  const first=start(),second=start();assert.equal(first,second);assert.deepEqual(calls,['fade']);
  finishFade();assert.equal(await first,'game');assert.deepEqual(calls,['fade','loading','dispose','launch']);
  await start();assert.equal(calls.filter(value=>value==='launch').length,1);
});

test('the host keeps black loading over the iframe until the actual game is ready',()=>{
  let loaded,ready=0,focused=0;
  const loading={},body={style:{},replaceChildren(...nodes){this.nodes=nodes;}};
  const frame={style:{},setAttribute(){},addEventListener(type,callback){assert.equal(type,'load');loaded=callback;},
    contentWindow:{location:{href:'http://localhost:5173/'}},focus(){focused++;}};
  const win={location:{href:'http://localhost:5173/?map=course18&hole=2&room=ABC123'},history:{replaceState(){}},golfLoading:{ready(){ready++;}},
    document:{body,createElement:()=>frame,getElementById:()=>loading}};
  createGameHost(win);loaded();assert.equal(focused,1);assert.equal(ready,0,'document load cannot reveal a cold or unfinished world');
  assert.equal(frame.src,'http://localhost:5173/?map=course18&hole=2&room=ABC123','Start preserves the selected map and room');
  assert.deepEqual(body.nodes,[loading,frame]);
});
