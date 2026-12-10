import test from 'node:test';
import assert from 'node:assert/strict';
import {holeScoreLabel,relativeScore,scoreTone,latestScoreIndex,HeldScorecard} from '../src/round-scorecard.js';

test('the hole result distinguishes a hole in one, under-par shots and bogeys',()=>{
  assert.equal(holeScoreLabel(1,3),'Hole in one!');
  assert.equal(holeScoreLabel(3,5),'Eagle');assert.equal(holeScoreLabel(3,4),'Birdie');assert.equal(holeScoreLabel(4,4),'Par');
  assert.equal(holeScoreLabel(5,4),'Bogey');assert.equal(holeScoreLabel(6,4),'Double bogey');assert.equal(holeScoreLabel(10,4),'+6 on the hole');
  assert.equal(relativeScore(0),'E');assert.equal(relativeScore(-2),'-2');assert.equal(relativeScore(3),'+3');
});

test('score colors distinguish over, under, par and unplayed holes',()=>{
  assert.equal(scoreTone(5,4),'over');assert.equal(scoreTone(3,4),'under');assert.equal(scoreTone(4,4),'par');
  assert.equal(scoreTone(null,4),'unplayed');assert.equal(scoreTone(undefined,4),'unplayed');
});

test('the latest earned score stays circled when advancing to an unplayed hole',()=>{
  assert.equal(latestScoreIndex([null,null,null],0),-1);
  assert.equal(latestScoreIndex([5,3,null],1),1);
  assert.equal(latestScoreIndex([5,3,null],2),1);
  assert.equal(latestScoreIndex([5,3,4],2),2);
});

test('holding Tab opens the scorecard once, ignores repeats, and releasing hides it',()=>{
  let shown=0,hidden=0,prevented=0;
  const card=new HeldScorecard(()=>shown++,()=>hidden++),event=(code,repeat=false)=>({code,repeat,preventDefault(){prevented++;}});
  assert.equal(card.press(event('KeyW')),false,'movement is not consumed');
  assert.equal(card.press(event('Tab')),true);assert.equal(shown,1);assert.equal(card.held,true);
  card.press(event('Tab',true));card.press(event('Tab',true));assert.equal(shown,1);assert.equal(hidden,0);
  assert.equal(card.release(event('KeyW')),false);assert.equal(hidden,0);
  assert.equal(card.release(event('Tab')),true);assert.equal(hidden,1);assert.equal(card.held,false);
  assert.equal(prevented,4,'Tab cannot move focus out of the live game');
});

test('losing focus releases the held scorecard and the next hold works normally',()=>{
  let visible=false;const card=new HeldScorecard(()=>visible=true,()=>visible=false),tab={code:'Tab',repeat:false,preventDefault(){}};
  card.press(tab);assert.equal(visible,true);card.release();assert.equal(visible,false);
  assert.equal(card.release(tab),false,'a late keyup does not reopen or toggle the card');
  card.press(tab);assert.equal(visible,true);card.release(tab);assert.equal(visible,false);
});
