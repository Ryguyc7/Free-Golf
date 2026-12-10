import test from 'node:test';
import assert from 'node:assert/strict';
import {adminHoleUrl,isAdminHoleVisit,adminRoundStorage,ADMIN_ROUND_KEY} from '../src/admin-holes.js';
import {islandHoleFromUrl,islandRoundLength,islandHoleUrl,ISLAND_ROUND_KEY,loadIslandRound,saveIslandRound} from '../src/island-round.js';
import {createChampionshipLayout} from '../src/championship-course.js';
import {StartingClubs,STARTING_CLUBS_KEY} from '../src/starting-clubs.js';

test('the admin picker can address every island from the hub, range or a nine-hole round',()=>{
  for(const start of ['http://localhost/?map=island','http://localhost/?map=fairway','http://localhost/?map=course18&holes=9&hole=3']){
    for(let index=0;index<18;index++){
      const href=adminHoleUrl(start,index),url=new URL(href);
      assert.equal(url.searchParams.get('map'),'course18');assert.equal(islandHoleFromUrl(href),index);
      assert.equal(islandRoundLength(href),18);assert.equal(isAdminHoleVisit(href),true);
      assert.equal(isAdminHoleVisit(islandHoleUrl(href,(index+1)%18)),true,'next-hole navigation keeps the admin visit usable');
    }
  }
  assert.equal(isAdminHoleVisit('http://localhost/?map=course18&hole=18'),false);
  assert.equal(isAdminHoleVisit('http://localhost/?map=island&admin=1'),false);
  assert.equal(islandHoleFromUrl(adminHoleUrl('http://localhost/?map=island',999)),0);
});

test('admin testing preserves regular round scores and the groundskeeper club handover',()=>{
  const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  const holes=createChampionshipLayout().holes,regular=loadIslandRound(holes.slice(0,9),storage);
  regular.record(2,4);saveIslandRound(regular,storage);const saved=data.get(ISLAND_ROUND_KEY);
  const adminStorage=adminRoundStorage(storage),admin=loadIslandRound(holes,adminStorage);
  assert.equal(admin.played,0);admin.record(17,3);saveIslandRound(admin,adminStorage);
  assert.equal(data.get(ISLAND_ROUND_KEY),saved);assert.ok(data.has(ADMIN_ROUND_KEY));
  assert.equal(loadIslandRound(holes,adminStorage).strokes[17],3);
  assert.equal(loadIslandRound(holes.slice(0,9),storage).strokes[2],4);
  assert.equal(new StartingClubs({storage}).collected,false);assert.equal(data.has(STARTING_CLUBS_KEY),false);
  adminStorage.removeItem(ISLAND_ROUND_KEY);assert.equal(data.get(ISLAND_ROUND_KEY),saved);
  assert.equal(adminStorage.getItem(ISLAND_ROUND_KEY),null);
});
