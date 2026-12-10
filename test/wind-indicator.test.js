import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindIndicator, windArrowColors } from '../src/wind-indicator.js';

test('arrow color progresses from cool blue to warm yellow, orange and red',()=>{
  const rgb=mph=>windArrowColors(mph).top.match(/[0-9a-f]{2}/g).map(hex=>parseInt(hex,16));
  const blue=rgb(1),yellow=rgb(8),orange=rgb(14),red=rgb(22);
  assert.ok(blue[2]>blue[0]);
  assert.ok(yellow[0]>yellow[2]&&yellow[1]>yellow[2]);
  assert.ok(orange[0]>orange[1]&&orange[1]>orange[2]);
  assert.ok(red[0]>red[1]*2);
  assert.deepEqual(windArrowColors(100),windArrowColors(22));
});

test('changing strength recolors every arrow surface even when direction stays still',()=>{
  const node=()=>({attributes:{},children:[],style:{},setAttribute(key,value){this.attributes[key]=value;},append(child){this.children.push(child);}});
  const parts=Object.fromEntries(['wind-value','wind-arrow','wind-arrow-top','wind-arrow-shadow','wind-arrow-sides'].map(id=>[id,node()]));
  const element=node();element.querySelector=selector=>parts[selector.slice(1)];
  const previous=globalThis.document;
  globalThis.document={createElementNS:node};
  try{
    const update=createWindIndicator(element);
    update({speed:1,heading:90},0);
    const blue=parts['wind-arrow-top'].attributes.fill;
    const before=parts['wind-arrow-sides'].children.map(face=>face.attributes.fill);
    update({speed:10,heading:90},0);
    assert.notEqual(parts['wind-arrow-top'].attributes.fill,blue);
    parts['wind-arrow-sides'].children.forEach((face,index)=>assert.notEqual(face.attributes.fill,before[index]));
    assert.equal(parts['wind-value'].textContent,'22');
    update({speed:0,heading:90},0);
    assert.equal(parts['wind-arrow'].style.opacity,'.45');
    assert.equal(parts['wind-value'].textContent,'0');
    assert.match(element.attributes['aria-label'],/calm/);
  }finally{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  }
});
