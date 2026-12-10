import test from 'node:test';
import assert from 'node:assert/strict';
import { createClubUnlocks, CLUB_UNLOCK_KEY } from '../src/club-unlocks.js';
import { CLUB_ORDER, CLUBS } from '../src/physics.js';

test('the Happy Gilmore bonus starts unlocked and is saved for this player',()=>{
  const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const unlocks=createClubUnlocks(storage);
  assert.equal(CLUBS.hockey.unlock,'happy-gilmore');
  assert.equal(CLUB_ORDER[5],'hockey');
  assert.equal(unlocks.has('hockey'),true);
  assert.deepEqual(JSON.parse(values.get(CLUB_UNLOCK_KEY)),['hockey']);
  assert.equal(createClubUnlocks(storage).has('hockey'),true);
  for(const id of CLUB_ORDER)assert.equal(unlocks.has(id),true,id);
  assert.equal(unlocks.has('unknown-club'),false);
});

test('missing, blocked or invalid save storage cannot lock the honorary stick',()=>{
  for(const storage of [undefined,{getItem:()=>'{invalid',setItem:()=>{}},{getItem:()=>'{}',setItem:()=>{}},{getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');}}]){
    assert.equal(createClubUnlocks(storage).has('hockey'),true);
  }
});
