import test from 'node:test';
import assert from 'node:assert/strict';
import {DrowningFade,drowningBlackout} from '../src/drowning-fade.js';
import {PlayerWater,WATER_TIME} from '../src/player-water.js';

test('vision gradually blacks out over the final seconds of air and clears when air refills',()=>{
  assert.equal(drowningBlackout(1),0);assert.equal(drowningBlackout(.45),0);
  assert.equal(drowningBlackout(.225),.45);assert.equal(drowningBlackout(0),.9);
  const water=new PlayerWater({height:()=>-5},0,{x:0,y:1,z:0});
  let previous=0;
  for(let i=0;i<600;i++){
    water.step(WATER_TIME/600,{x:0,y:-.75,z:0},{grounded:false});
    const opacity=drowningBlackout(water.remaining);
    assert.ok(opacity>=previous&&opacity-previous<.006);previous=opacity;
  }
  assert.ok(previous>.899);
  for(let i=0;i<240;i++){
    water.step(1/60,{x:0,y:1,z:0},{grounded:false});
    const opacity=drowningBlackout(water.remaining);assert.ok(opacity<=previous);previous=opacity;
  }
  assert.equal(previous,0);
});

test('drowning respawns once under full black and slowly reveals the shore without a flash',()=>{
  for(const fps of [30,60,144]){
    let respawns=0,air=0;
    const fade=new DrowningFade(()=>{assert.equal(fade.opacity,1);respawns++;air=1;});
    fade.start(drowningBlackout(air));assert.equal(fade.opacity,.9);assert.equal(fade.start(.9),false);
    fade.update(.3);assert.equal(respawns,0);assert.ok(fade.opacity>.9);
    const paused=fade.opacity;fade.update(0);assert.equal(fade.opacity,paused);
    let partial=0,black=0;
    for(let i=0;i<fps*3&&fade.active;i++){
      fade.update(1/fps);
      if(fade.opacity===1)black++;
      if(respawns&&fade.opacity>0&&fade.opacity<1)partial++;
      assert.ok(fade.opacity>=0&&fade.opacity<=1);
    }
    assert.equal(respawns,1);assert.equal(air,1);assert.ok(black>=fps*.2&&partial>=fps);
    assert.equal(fade.active,false);assert.equal(fade.opacity,0);
    fade.start(.9);fade.reset();fade.update(3);assert.equal(respawns,1);
  }
});
