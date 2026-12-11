import test from 'node:test';
import assert from 'node:assert/strict';
import {createGraphicsSettings,recommendGraphics,GraphicsFramePacer,GRAPHICS_KEY} from '../src/graphics-settings.js';
import {AdaptiveResolution} from '../src/adaptive-resolution.js';

const hardware={cores:16,memory:16,maxTextureSize:16384,maxSamples:4,width:1920,height:1080};
const run=(model,seconds,ms,active=true)=>{for(let i=0;i<seconds*1000/ms;i++)model.sample(ms,{active});};
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};};

test('conservative hardware hints select a starting profile and handle missing browser hints',()=>{
  assert.equal(recommendGraphics({cores:2,memory:2}),'low');assert.equal(recommendGraphics({maxTextureSize:4096}),'low');
  assert.equal(recommendGraphics({}),'balanced');assert.equal(recommendGraphics(hardware),'high');
  assert.equal(recommendGraphics({...hardware,width:7680,height:4320}),'balanced');
});

test('Auto ignores single hitches, pauses and load gaps, then reduces sustained slow scenes',()=>{
  const model=createGraphicsSettings({hardware});run(model,9,16.67);
  model.sample(900);run(model,60,55,false);run(model,5,16.67);assert.equal(model.value.tier,'balanced');
  run(model,12,33.33);assert.equal(model.value.tier,'low');
  run(model,30,40);assert.equal(model.value.tier,'low');
  run(model,40,10);assert.equal(model.value.tier,'balanced');run(model,45,10);assert.equal(model.value.tier,'high');
  run(model,90,10);assert.equal(model.value.tier,'high','Auto never exceeds its hardware starting point');
});

test('30 FPS caps do not cause automatic detail or resolution to collapse',()=>{
  const model=createGraphicsSettings({hardware});model.set('frameLimit',30);run(model,90,1000/30);assert.equal(model.value.tier,'high');
  const resolution=new AdaptiveResolution(1.25,{targetFps:30,minRatio:.5});
  for(let i=0;i<1800;i++)assert.equal(resolution.sample(1000/30,12),null);
  assert.equal(resolution.ratio,1.25);
});

test('explicit presets and custom switches persist across map loads and never auto-change manual choices',()=>{
  const saved=storage(),model=createGraphicsSettings({hardware,storage:saved});model.preset('low');
  run(model,90,8);assert.equal(model.value.mode,'low');assert.equal(model.value.shadowQuality,'off');
  model.set('bloom',true);model.set('renderDistance',700);model.set('frameLimit',120);model.set('dynamicResolution',false);
  const loaded=createGraphicsSettings({hardware,storage:saved});assert.equal(loaded.value.mode,'custom');assert.equal(loaded.value.bloom,true);
  assert.equal(loaded.value.renderDistance,700);assert.equal(loaded.value.frameLimit,120);assert.equal(loaded.value.dynamicResolution,false);
  assert.equal(loaded.value.grassQuality,'low','customizing one option keeps the other preset choices');
});

test('Auto remembers measured quality for the same device but re-detects when hardware changes',()=>{
  const saved=storage(),model=createGraphicsSettings({hardware,storage:saved});run(model,12,40);assert.equal(model.value.tier,'low');
  assert.equal(createGraphicsSettings({hardware,storage:saved}).value.tier,'low');
  assert.equal(createGraphicsSettings({hardware:{cores:2,memory:2},storage:saved}).value.tier,'low');
  model.preset('auto');assert.equal(model.value.tier,'balanced');
});

test('corrupt settings and denied storage leave bounded usable defaults',()=>{
  const saved=storage();saved.setItem(GRAPHICS_KEY,JSON.stringify({mode:'custom',custom:{resolutionScale:100,renderDistance:-400,shadowQuality:'bad',bloom:'yes'}}));
  const model=createGraphicsSettings({storage:saved});assert.equal(model.value.resolutionScale,1.5);assert.equal(model.value.renderDistance,100);
  assert.equal(model.value.shadowQuality,'medium');assert.equal(model.value.bloom,false);
  const blocked=createGraphicsSettings({storage:{getItem(){throw Error();},setItem(){throw Error();}}});assert.equal(blocked.preset('low').mode,'low');
});

test('frame pacing honors caps on 60/144 Hz displays, resumes after gaps and switches to unlimited immediately',()=>{
  for(const hz of [60,144])for(const limit of [30,60]){
    const pacer=new GraphicsFramePacer();let count=0;
    for(let i=0;i<hz*10;i++)if(pacer.ready(i*1000/hz,limit))count++;
    assert.ok(Math.abs(count-limit*10)<3,`${hz} Hz / ${limit} cap: ${count}`);
    assert.equal(pacer.ready(60000,limit),true);assert.equal(pacer.ready(60001,0),true);
  }
});
