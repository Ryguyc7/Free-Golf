import test from 'node:test';
import assert from 'node:assert/strict';
import {compassTargetPosition,createCompassTargets} from '../src/compass-targets.js';

const origin={x:0,z:0};
test('compass targets align with cardinal ticks and wrap across north without reversing',()=>{
  assert.equal(compassTargetPosition(origin,{x:0,z:-10},0).x,120);
  assert.equal(compassTargetPosition(origin,{x:10,z:-10},0).x,168);
  assert.equal(compassTargetPosition(origin,{x:-10,z:-10},0).x,72);
  assert.equal(compassTargetPosition(origin,{x:10,z:0},90).x,120);
  const north=compassTargetPosition(origin,{x:0,z:-10},359);
  assert.ok(Math.abs(north.angle-1)<1e-9&&north.x>120);
  assert.equal(compassTargetPosition(origin,{x:0,z:-10},1).angle,-1);
});

test('targets behind the view point toward the nearest compass edge and follow moving positions',()=>{
  assert.equal(compassTargetPosition(origin,{x:1,z:10},0).edge,'right');
  assert.equal(compassTargetPosition(origin,{x:-1,z:10},0).edge,'left');
  assert.ok(compassTargetPosition({x:5,z:0},{x:0,z:-10},0).x<120);
  for(const target of [null,{x:NaN,z:1},origin])assert.equal(compassTargetPosition(origin,target,0),null);
});

test('both targets remain independent, update to the next hole, and hide unavailable balls',()=>{
  const previous=globalThis.document;
  const node=()=>({children:[],style:{},dataset:{},append(...children){this.children.push(...children);},setAttribute(){}});
  globalThis.document={createElement:node};
  try{
    const compass=createCompassTargets(node()),[ballMarker,holeMarker]=compass.element.children;
    const ball={x:0,z:-10},hole={x:0,z:-20};
    const update=extra=>compass.update({origin,heading:0,ball,hole,...extra});
    update();assert.equal(ballMarker.hidden,false);assert.equal(holeMarker.hidden,false);
    assert.equal(ballMarker.style.transform,holeMarker.style.transform,'shared headings can show both markers in their separate lanes');
    update({ball:{...ball,inCup:true},hole:{x:10,z:0}});
    assert.equal(ballMarker.hidden,true);assert.equal(holeMarker.hidden,false);assert.equal(holeMarker.dataset.edge,'');
    assert.notEqual(holeMarker.style.transform,'translateX(120px)');
    update({ball:{...ball,inWater:true}});assert.equal(ballMarker.hidden,true);
    update({hole:null});assert.equal(ballMarker.hidden,false);assert.equal(holeMarker.hidden,true);
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
