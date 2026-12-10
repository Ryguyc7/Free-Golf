import test from 'node:test';
import assert from 'node:assert/strict';
import { ShotRetries, createRetryState } from '../src/shot-retries.js';

const lie=()=>({ball:{x:12,y:2.3,z:-18,onTee:true,moving:false,vx:0,vy:0,vz:0},shot:0,
  position:[12,2,-17],yaw:.6,pitch:-.7,clubId:'driver',teeEnabled:true,teeAvailable:true,
  attempt:{strokes:0,clubs:[],completed:false}});

test('breakfast ball restores the opening tee lie and count exactly without spending the mulligan',()=>{
  const retries=new ShotRetries(),before=lie();
  assert.equal(retries.canUse('breakfast'),false);
  retries.recordShot(before,{openingTee:true});
  before.ball.x=90;before.shot=2;before.attempt.strokes=2; // Flight and water penalty cannot alter the saved lie.
  const restored=retries.use('breakfast');
  assert.deepEqual(restored,lie());
  assert.equal(retries.state.breakfastUsed,true);
  assert.equal(retries.state.mulliganUsed,false);
  assert.equal(retries.use('breakfast'),null);
});

test('a replay can spend the remaining mulligan, but neither retry can be reused',()=>{
  const retries=new ShotRetries();
  retries.recordShot(lie(),{openingTee:true});retries.use('breakfast');
  retries.recordShot(lie(),{openingTee:true});
  assert.equal(retries.canUse('breakfast'),false);
  assert.deepEqual(retries.use('mulligan'),lie());
  retries.recordShot({...lie(),shot:1});
  assert.equal(retries.canUse('mulligan'),false);
  assert.equal(retries.use('mulligan'),null);
});

test('mulligans restore a later sand lie and its prior strokes and clubs',()=>{
  const retries=new ShotRetries(),before=lie();
  Object.assign(before,{shot:4,clubId:'wedge',teeEnabled:false,teeAvailable:false});
  Object.assign(before.ball,{onTee:false,y:-.4,groundHeight:-.465});
  before.attempt={strokes:4,clubs:['driver','iron7'],completed:false};
  retries.recordShot(before);
  assert.equal(retries.canUse('breakfast'),false);
  assert.deepEqual(retries.use('mulligan'),before);
});

test('the opening mulligan does not forfeit an unused breakfast ball',()=>{
  const retries=new ShotRetries();
  retries.recordShot(lie(),{openingTee:true});retries.use('mulligan');
  retries.recordShot(lie(),{openingTee:true});
  assert.deepEqual(retries.use('breakfast'),lie());
  assert.equal(retries.state.mulliganUsed,true);
  assert.equal(retries.state.breakfastUsed,true);
});

test('breakfast eligibility expires after the first successful shot rather than on a later tee',()=>{
  const retries=new ShotRetries();
  retries.recordShot(lie(),{openingTee:true});
  retries.recordShot({...lie(),shot:1});
  assert.equal(retries.canUse('breakfast'),false);
  retries.clearLastShot();retries.recordShot(lie(),{openingTee:true});
  assert.equal(retries.canUse('breakfast'),false);
});

test('a new hole clears the saved shot without replenishing round allowances',()=>{
  const retries=new ShotRetries();
  retries.recordShot(lie(),{openingTee:true});retries.use('mulligan');
  retries.recordShot({...lie(),shot:1});retries.clearLastShot();
  assert.equal(retries.use('mulligan'),null);
  assert.equal(retries.use('breakfast'),null);
  assert.equal(retries.state.mulliganUsed,true);
  assert.equal(retries.state.openingTaken,true);
});

test('invalid retry types and malformed saved flags cannot consume allowances',()=>{
  const retries=new ShotRetries(createRetryState({mulliganUsed:'false',breakfastUsed:1}));
  retries.recordShot(lie(),{openingTee:true});
  assert.equal(retries.use('unknown'),null);
  assert.equal(retries.canUse('breakfast'),true);
  assert.equal(retries.canUse('mulligan'),true);
});
