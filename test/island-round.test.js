import test from 'node:test';
import assert from 'node:assert/strict';
import { createChampionshipLayout, createHoleIslandLayout } from '../src/championship-course.js';
import { islandHoleFromUrl, islandHoleUrl, islandRoundLength, islandRoundStart, loadIslandRound, saveIslandRound, ISLAND_ROUND_KEY } from '../src/island-round.js';
import { ShotRetries } from '../src/shot-retries.js';

const holes=createChampionshipLayout().holes;
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};

test('nine-hole rounds keep their length through island navigation and cannot advance to hole ten',()=>{
  const start='http://localhost/?map=course18&holes=9';
  assert.equal(islandRoundLength(start),9);assert.equal(islandRoundLength('http://localhost/?map=course18'),18);
  for(let index=0;index<9;index++){
    const href=islandHoleUrl(start,index);assert.equal(islandRoundLength(href),9);assert.equal(islandHoleFromUrl(href),index);
  }
  assert.equal(islandHoleFromUrl(start+'&hole=10'),0);assert.equal(islandHoleFromUrl(islandHoleUrl(start,9)),0);
  const store=storage(),nine=holes.slice(0,9),round=loadIslandRound(nine,store);
  nine.forEach((hole,index)=>round.record(index,hole.par));saveIslandRound(round,store);
  const restored=loadIslandRound(nine,store);assert.equal(restored.complete,true);assert.equal(restored.played,9);assert.equal(restored.total,36);
  assert.equal(loadIslandRound(holes,store).played,0,'a nine-hole scorecard must not populate an eighteen-hole round');
});

test('free shot allowances survive island changes and reset only with a new round',()=>{
  const store=storage(),round=loadIslandRound(holes,store),retries=new ShotRetries(round.retryState);
  retries.recordShot({shot:0},{openingTee:true});retries.use('breakfast');
  retries.recordShot({shot:0},{openingTee:true});retries.use('mulligan');
  round.record(0,4);saveIslandRound(round,store);
  const next=loadIslandRound(holes,store);
  assert.deepEqual(next.retryState,{breakfastUsed:true,mulliganUsed:true,openingTaken:true});
  next.clear(0);saveIslandRound(next,store);
  assert.equal(loadIslandRound(holes,store).retryState.mulliganUsed,true);
  const liveRetries=new ShotRetries(next.retryState);
  next.reset();saveIslandRound(next,store);
  assert.deepEqual(loadIslandRound(holes,store).retryState,{breakfastUsed:false,mulliganUsed:false,openingTaken:false});
  assert.equal(liveRetries.state.mulliganUsed,false);
});

test('back-nine URLs start at ten, advance through eighteen and cannot wrap into the front nine',()=>{
  const start='http://localhost/?map=course18&holes=9&nine=back';
  assert.equal(islandRoundStart(start),9);assert.equal(islandHoleFromUrl(start),9);
  for(let index=9;index<18;index++){
    const href=islandHoleUrl(start,index);
    assert.equal(islandHoleFromUrl(href),index);assert.equal(islandRoundLength(href),9);
    assert.equal(new URL(href).searchParams.get('nine'),'back');
  }
  assert.equal(islandHoleFromUrl(start+'&hole=1'),9);
  assert.equal(islandHoleFromUrl(islandHoleUrl(start,18)),9);
  assert.equal(islandRoundStart('http://localhost/?map=course18&nine=back'),0,'a full round still starts at hole one');
});

test('a back-nine scorecard survives reloads without using front-nine or older unnamed scores',()=>{
  const store=storage(),front=holes.slice(0,9),back=holes.slice(9),round=loadIslandRound(back,store);
  round.record(0,5);round.retryState.mulliganUsed=true;saveIslandRound(round,store);
  const restored=loadIslandRound(back,store);
  assert.equal(restored.strokes[0],5);assert.equal(restored.retryState.mulliganUsed,true);
  assert.equal(loadIslandRound(front,store).played,0);
  const frontRound=loadIslandRound(front,store);frontRound.record(0,4);saveIslandRound(frontRound,store);
  assert.equal(loadIslandRound(back,store).played,0);
  store.setItem(ISLAND_ROUND_KEY,JSON.stringify({version:1,strokes:front.map(()=>4)}));
  assert.equal(loadIslandRound(front,store).played,9);assert.equal(loadIslandRound(back,store).played,0);
});

test('older scorecards retain scores without making a later tee an opening breakfast ball',()=>{
  const store=storage();
  store.setItem(ISLAND_ROUND_KEY,JSON.stringify({version:1,strokes:holes.map((_,i)=>i===0?4:null)}));
  const round=loadIslandRound(holes,store);
  assert.equal(round.played,1);
  assert.deepEqual(round.retryState,{breakfastUsed:false,mulliganUsed:false,openingTaken:true});
});

test('island navigation preserves the map URL and addresses all eighteen individual holes',()=>{
  for(let i=0;i<18;i++){
    const url=islandHoleUrl('http://localhost:5173/?map=island&preview=1',i);
    assert.equal(islandHoleFromUrl(url),i);
    assert.equal(new URL(url).searchParams.get('map'),'course18');
    assert.equal(new URL(url).searchParams.get('preview'),'1');
  }
  for(const value of ['',0,19,-4,'bad',1.5])assert.equal(islandHoleFromUrl(`http://localhost/?hole=${value}`),0);
});

test('moving between island loads preserves earlier scores, replays and the full par 72 round',()=>{
  const store=storage();
  for(let i=0;i<18;i++){
    const round=loadIslandRound(holes,store);round.record(i,holes[i].par);saveIslandRound(round,store);
    assert.equal(loadIslandRound(holes,store).played,i+1);
  }
  const round=loadIslandRound(holes,store);assert.equal(round.complete,true);assert.equal(round.total,72);
  round.clear(5);saveIslandRound(round,store);
  const replay=loadIslandRound(holes,store);assert.equal(replay.played,17);assert.equal(replay.strokes[5],null);assert.equal(replay.strokes[4],4);
  replay.reset();saveIslandRound(replay,store);assert.equal(loadIslandRound(holes,store).played,0);
});

test('invalid or unavailable round storage starts a usable clean scorecard',()=>{
  const store=storage();store.setItem(ISLAND_ROUND_KEY,'broken');assert.equal(loadIslandRound(holes,store).played,0);
  store.setItem(ISLAND_ROUND_KEY,JSON.stringify({version:1,strokes:holes.map((_,i)=>i===0?4:'bad')}));
  assert.equal(loadIslandRound(holes,store).played,1);
  const blocked={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
  const round=loadIslandRound(holes,blocked);assert.equal(round.played,0);assert.doesNotThrow(()=>saveIslandRound(round,blocked));
});

test('islands keep their authored distances, turns and hazards after recentering',()=>{
  for(let i=0;i<18;i++){
    const layout=createHoleIslandLayout(i),source=holes[i],h=layout.hole;
    assert.equal(h.length,source.length);assert.equal(h.tee.yaw,source.tee.yaw);
    for(let j=1;j<h.route.length;j++){
      assert.ok(Math.abs((h.route[j].x-h.route[j-1].x)-(source.route[j].x-source.route[j-1].x))<1e-8);
      assert.ok(layout.islandRadius(h.route[j].x,h.route[j].z)<.01);
    }
    assert.ok(layout.bunkers.every(b=>b.hole===h.id));
  }
});
