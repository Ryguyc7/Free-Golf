import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flagLabelFont, redrawFlagLabel } from '../src/flag-labels.js';
import { createFlagHole } from '../src/flag-hole.js';
import { CUP } from '../src/cup.js';

test('flag labels use the configured game font and repaint after it loads',async()=>{
  const previousDocument=globalThis.document,previousStyle=globalThis.getComputedStyle;
  const painted=[],loads=[];
  globalThis.document={documentElement:{},fonts:{load:(font,text)=>{loads.push({font,text});return Promise.resolve([]);}}};
  globalThis.getComputedStyle=()=>({getPropertyValue:()=>"'DynaPuff', sans-serif"});
  try{
    assert.equal(flagLabelFont(180),"700 180px 'DynaPuff', sans-serif");
    redrawFlagLabel(font=>painted.push(font),180,6);
    assert.equal(painted.length,1);await Promise.resolve();assert.equal(painted.length,2);
    assert.equal(loads[0].text,'6');assert.equal(painted[0],painted[1]);
  }finally{
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
    if(previousStyle===undefined)delete globalThis.getComputedStyle;else globalThis.getComputedStyle=previousStyle;
  }
});

test('round hole markers use a sharp, smoothly filtered game-font texture',()=>{
  const previousDocument=globalThis.document,painted=[];
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({
    fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},
    fillText(text){painted.push({text,font:this.font});},
  })})};
  try{
    const flag=createFlagHole({...CUP,id:6});let marker;
    flag.root.traverse(node=>{if(node.isSprite)marker=node;});
    assert.ok(marker);const texture=marker.material.map;
    assert.equal(texture.image.width,512);assert.equal(texture.image.height,512);
    assert.equal(texture.magFilter,THREE.LinearFilter);assert.equal(texture.minFilter,THREE.LinearMipmapLinearFilter);
    assert.ok(painted.length>=2&&painted.every(label=>label.text==='6'&&label.font.includes('DynaPuff')));
  }finally{
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
