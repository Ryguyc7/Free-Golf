import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, BALL_RADIUS } from '../src/physics.js';
import { CUP, interactWithCup, flagstickContact, stepCupBall } from '../src/cup.js';
import { updateFlagsticks, resetFlagsticks } from '../src/flagstick-state.js';
import { createFlagHole } from '../src/flag-hole.js';
import { puttingGreenWeight } from '../src/grass-surface.js';

const flat={sample:()=>({height:0,ny:1})};
const cup=()=>({...CUP,id:1,flagRemoved:false});

test('approaching balls retain the pin while airborne, bouncing or rolling on the green',()=>{
  const pin=cup(),ball=createBall(pin.x+1,pin.z);
  for(const state of [
    {moving:true,y:1,vy:-2,vx:-4},
    {moving:true,y:BALL_RADIUS,vy:2,vx:-3},
    {moving:true,y:BALL_RADIUS,vy:0,vx:-.01},
  ]){
    Object.assign(ball,state);updateFlagsticks(ball,[pin],flat);
    assert.equal(pin.flagRemoved,false);
  }
  const incoming=createBall(pin.x-.03,pin.z);Object.assign(incoming,{moving:true,y:1,vx:-4,vy:-1});
  assert.equal(interactWithCup(incoming,{x:pin.x+.1,y:1,z:pin.z,vy:-1},pin),'pole');
});

test('only a grounded stopped ball on the green lifts its own pin, and it stays out for the putt',()=>{
  const pins=[cup(),{...CUP,id:2,x:-20,z:20,flagRemoved:false}];
  const ball=createBall(pins[0].x+2,pins[0].z);
  updateFlagsticks({...ball,y:1},pins,flat);assert.equal(pins[0].flagRemoved,false);
  updateFlagsticks({...ball,x:pins[0].x+7},pins,flat);assert.equal(pins[0].flagRemoved,false);
  updateFlagsticks(ball,pins,flat);
  assert.equal(pins[0].flagRemoved,true);assert.equal(pins[1].flagRemoved,false);
  Object.assign(ball,{moving:true,vx:-2});updateFlagsticks(ball,pins,flat);
  assert.equal(pins[0].flagRemoved,true);
  assert.equal(flagstickContact({x:pins[0].x+1,y:1,z:pins[0].z},{x:pins[0].x-1,y:1,z:pins[0].z},pins[0]),null);
  resetFlagsticks(pins);assert.ok(pins.every(pin=>pin.flagRemoved===false));
});

test('removed pin leaves a working cup, with no invisible centre obstruction',()=>{
  const pin={...cup(),flagRemoved:true},ball=createBall(pin.x+.04,pin.z);
  Object.assign(ball,{moving:true,vx:-1});
  assert.equal(interactWithCup(ball,{x:pin.x+.15,y:BALL_RADIUS,z:pin.z,vy:0},pin),'captured');
  for(let i=0;i<180;i++)stepCupBall(ball,1/180,pin);
  assert.equal(ball.holed,true);
  assert.equal(ball.cupTargetX,pin.x);assert.equal(ball.cupTargetZ,pin.z);
  assert.ok(Math.abs(ball.x-pin.x)<.01&&Math.abs(ball.z-pin.z)<.01);
});

test('flag removal follows elevated greens, and ignores holed balls or balls on tees',()=>{
  const pin={...cup(),y:3},ball=createBall(pin.x+1,pin.z);ball.y+=3;
  const raised={sample:()=>({height:3,ny:1})};
  for(const state of [{inCup:true},{onTee:true},{inWater:true}]){
    updateFlagsticks({...ball,...state},[pin],raised);assert.equal(pin.flagRemoved,false);
  }
  updateFlagsticks(ball,[pin],raised);assert.equal(pin.flagRemoved,true);
});

test('hitting off the green replaces the flag during flight and entering another green affects only its pin',()=>{
  const pins=[cup(),{...CUP,id:2,x:-20,z:20,flagRemoved:false}],ball=createBall(pins[0].x+2,pins[0].z);
  updateFlagsticks(ball,pins,flat);assert.equal(pins[0].flagRemoved,true);
  Object.assign(ball,{x:pins[0].x+7,moving:true,vx:8,y:1});
  updateFlagsticks(ball,pins,flat);assert.ok(pins.every(pin=>pin.flagRemoved===false));
  Object.assign(ball,{x:pins[1].x+1,z:pins[1].z,y:BALL_RADIUS,moving:false,vx:0});
  updateFlagsticks(ball,pins,flat);
  assert.equal(pins[0].flagRemoved,false);assert.equal(pins[1].flagRemoved,true);
});

test('the green fringe has a stable return margin and a holed ball does not reinsert its pole',()=>{
  const pin=cup(),ball=createBall(pin.x+1,pin.z);updateFlagsticks(ball,[pin],flat);
  let fringeX;
  for(let distance=3;distance<6;distance+=.01){
    const x=pin.x+distance,weight=puttingGreenWeight(x,pin.z,pin);
    if(weight>.38&&weight<.45){fringeX=x;break;}
  }
  assert.ok(Number.isFinite(fringeX));ball.x=fringeX;
  updateFlagsticks(ball,[pin],flat);assert.equal(pin.flagRemoved,true);
  ball.x=pin.x+7;ball.inCup=true;updateFlagsticks(ball,[pin],flat);assert.equal(pin.flagRemoved,true);
  ball.inCup=false;updateFlagsticks(ball,[pin],flat);assert.equal(pin.flagRemoved,false);
});

test('the entire flagstick lifts away while the natural rim and deep well remain visible',()=>{
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},fillText(){}})})};
  try{
    const pin=cup();delete pin.id;
    const flag=createFlagHole(pin),wind={x:0,z:0,speed:0};
    pin.flagRemoved=true;flag.update(0,wind,.1);
    assert.ok(flag.flagstick.visible&&flag.flagstick.position.y>0);
    assert.deepEqual(flag.flagstick.scale.toArray(),[1,1,1]);
    assert.ok(flag.flagstick.position.y+pin.poleHeight*flag.flagstick.scale.y>pin.poleHeight);
    flag.update(.9,wind,.8);assert.equal(flag.flagstick.visible,false);
    assert.deepEqual(flag.flagstick.scale.toArray(),[1,1,1]);
    for(const name of ['Rounded recessed cup lip','Recessed cup wall','Cup floor']){
      const part=flag.root.getObjectByName(name);assert.ok(part&&part.visible&&!flag.flagstick.getObjectByName(name));
    }
    assert.equal(flag.root.getObjectByName('White cup glow'),undefined);
    assert.equal(flag.root.getObjectByName('Flush cup lip'),undefined);
    assert.equal(flag.root.getObjectByName('Soft white glow outside cup'),undefined);
    pin.flagRemoved=false;flag.update(1,wind,1/60);
    assert.equal(flag.flagstick.visible,true);assert.ok(flag.flagstick.position.y>0);
    assert.deepEqual(flag.flagstick.scale.toArray(),[1,1,1]);
    flag.update(2,wind,1);
    assert.equal(flag.flagstick.position.y,0);assert.equal(flag.flagstick.scale.x,1);
  }finally{
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
