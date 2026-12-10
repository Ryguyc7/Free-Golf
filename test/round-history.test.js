import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CourseRound,createChampionshipLayout} from '../src/championship-course.js';
import {loadIslandRound,saveIslandRound} from '../src/island-round.js';
import {ROUND_HISTORY_KEY,readRoundHistory,recordRoundHistory,rankedRoundHistory,archiveSavedRound,roundLeaderboardHighlights} from '../src/round-history.js';
import {placeRoundLeaderboardSign,roundLeaderboardInReach} from '../src/round-leaderboard-sign.js';
import {createGroundskeeperChair} from '../src/groundskeeper-chair.js';
const holes=createChampionshipLayout().holes;
function storage(){const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};}
function finish(round,extra=0){round.holes.forEach((h,i)=>round.record(i,h.par+(i===0?extra:0)));return round;}

test('completed rounds are retained once, including dates, penalties and hole scores after a new round starts',()=>{
  const session=storage(),history=storage(),round=loadIslandRound(holes,session);round.record(0,5);
  assert.equal(recordRoundHistory(round,history,1000),false,'unfinished rounds are not ranked');
  finish(round,3);saveIslandRound(round,session);assert.equal(recordRoundHistory(round,history,1000),true);
  assert.equal(recordRoundHistory(loadIslandRound(holes,session),history,2000),false,'reloading a finished round cannot duplicate it');
  const first=readRoundHistory(history)[0];assert.equal(first.total,75);assert.equal(first.relative,3);assert.equal(first.completedAt,1000);assert.deepEqual(first.strokes,round.strokes);
  round.reset();saveIslandRound(round,session);finish(round,-1);saveIslandRound(round,session);recordRoundHistory(round,history,3000);
  assert.equal(readRoundHistory(history).length,2);assert.notEqual(readRoundHistory(history)[1].id,first.id);
  assert.equal(readRoundHistory(history)[0].total,75,'later rounds cannot overwrite a finished score');
});

test('18-hole, front-nine and back-nine rounds keep separate rankings',()=>{
  const store=storage();for(const [subset,extra] of [[holes,3],[holes.slice(0,9),-2],[holes,0],[holes.slice(9),1]])recordRoundHistory(finish(new CourseRound(subset),extra),store,1000+extra);
  const rows=rankedRoundHistory(readRoundHistory(store));assert.deepEqual(rows.map(r=>[r.format,r.total,r.rank]),[['18 holes',72,1],['18 holes',75,2],['Front nine',34,1],['Back nine',37,1]]);
  assert.equal(rankedRoundHistory(readRoundHistory(store),'Back nine').length,1);
  assert.equal(roundLeaderboardHighlights(readRoundHistory(store)).length,4);
  const full=storage();for(let i=0;i<8;i++)recordRoundHistory(finish(new CourseRound(holes),i),full,1000+i);
  assert.deepEqual(roundLeaderboardHighlights(readRoundHistory(full)).map(r=>r.rank),[1,2,3,4,5,6],'all board slots remain useful when you play one format');
});

test('broken or unavailable history storage does not interrupt the game',()=>{
  assert.deepEqual(readRoundHistory({getItem:()=>'{bad'}),[]);assert.deepEqual(readRoundHistory(null),[]);
  const store=storage();store.setItem(ROUND_HISTORY_KEY,JSON.stringify({version:1,rounds:[null,{id:'invalid'}]}));assert.deepEqual(readRoundHistory(store),[]);
  assert.equal(recordRoundHistory(finish(new CourseRound(holes)),{getItem:()=>null,setItem:()=>{throw Error('full');}}),false);
});

test('a pre-existing completed scorecard is imported once without losing its current progress',()=>{
  const session=storage(),history=storage(),key='current-round';
  session.setItem(key,JSON.stringify({version:1,holeIds:holes.slice(9).map(h=>h.id),strokes:holes.slice(9).map(h=>h.par),retries:{mulliganUsed:true}}));
  assert.equal(archiveSavedRound(session,history,key),true);assert.equal(archiveSavedRound(session,history,key),false);
  assert.equal(readRoundHistory(history)[0].format,'Back nine');assert.equal(readRoundHistory(history)[0].total,36);
  const saved=JSON.parse(session.getItem(key));assert.equal(saved.retries.mulliganUsed,true);assert.equal(saved.strokes.length,9);
});

test('the leaderboard stands beside the course signs with grounded posts, collisions and an interaction point',()=>{
  const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(8,0,-2);chair.rotation.y=-1.2;scene.add(chair);
  const terrain={height:(x,z)=>1+x*.03-z*.02,tees:[{x:0,z:-1.25}]},sign=placeRoundLeaderboardSign(scene,chair,{terrain},{storage:storage()});
  const right=new THREE.Vector3(1,0,0).applyQuaternion(chair.quaternion);assert.ok(sign.position.clone().sub(chair.position).dot(right)<-9.9);
  for(const post of sign.children.filter(p=>p.name==='Leaderboard grounded wooden post')){
    const bottom=post.localToWorld(new THREE.Vector3(0,-post.geometry.parameters.height/2,0));assert.ok(Math.abs(bottom.y-terrain.height(bottom.x,bottom.z)+.025)<1e-6);
  }
  assert.equal(sign.userData.obstacles.length,3);assert.equal(roundLeaderboardInReach(sign,sign.userData.interactPoint),true);
  assert.equal(roundLeaderboardInReach(sign,sign.userData.interactPoint,false),false);assert.equal(roundLeaderboardInReach(sign,new THREE.Vector3(100,0,100)),false);
  sign.userData.dispose();assert.equal(sign.parent,null);assert.equal(placeRoundLeaderboardSign(scene,null,{terrain}),null);
});
