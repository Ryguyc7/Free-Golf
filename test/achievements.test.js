import test from 'node:test';
import assert from 'node:assert/strict';
import { GolfAchievements, ACHIEVEMENT_STORAGE_KEY } from '../src/achievements.js';

function memoryStorage(){
  const values=new Map();let writes=0;
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes++;values.set(key,value);},get writes(){return writes;}};
}

test('a genuine pole hit unlocks once and remains earned after a fresh ball and reload',()=>{
  const storage=memoryStorage(),notifications=[],tracker=new GolfAchievements({storage,onUnlock:earned=>notifications.push(earned)});
  assert.deepEqual(tracker.recordPoleHit(),[]);
  tracker.recordStroke('driver');tracker.recordPoleHit();tracker.recordPoleHit();
  assert.equal(notifications.length,1);assert.equal(notifications[0][0].id,'flagstick');
  tracker.beginHole();
  const restored=new GolfAchievements({storage});assert.ok(restored.unlocked.has('flagstick'));
});

test('distance milestones measure a single struck shot, preserve best distance, and avoid per-frame storage writes',()=>{
  const storage=memoryStorage(),tracker=new GolfAchievements({storage});
  tracker.recordDistance(1000);assert.equal(tracker.bestDistance,0);
  tracker.recordStroke('driver');
  tracker.recordDistance(49.99);assert.ok(!tracker.unlocked.has('distance-50'));
  tracker.recordDistance(50);assert.ok(tracker.unlocked.has('distance-50'));
  const writes=storage.writes;
  for(let i=0;i<100;i++)tracker.recordDistance(50+i*.5);
  assert.equal(storage.writes,writes);
  tracker.beginHole();tracker.recordStroke('iron7');tracker.recordDistance(90);
  assert.ok(!tracker.unlocked.has('distance-150'));
  tracker.recordDistance(250);
  assert.ok(tracker.unlocked.has('distance-150'));assert.ok(tracker.unlocked.has('distance-250'));
  tracker.recordDistance(NaN);tracker.recordDistance(Infinity);tracker.recordDistance(-1);tracker.save();
  assert.equal(new GolfAchievements({storage}).bestDistance,250);
});

test('one-club completion counts clubs actually used to hit, and an ace requires exactly one stroke',()=>{
  const mixed=new GolfAchievements();mixed.recordStroke('driver');mixed.recordStroke('putter');mixed.finishHole(1);
  assert.ok(mixed.unlocked.has('first-hole'));assert.ok(!mixed.unlocked.has('one-club'));assert.ok(!mixed.unlocked.has('ace'));
  mixed.beginHole();mixed.recordStroke('iron7');mixed.recordStroke('iron7');mixed.finishHole(2);
  assert.ok(mixed.unlocked.has('one-club'));assert.ok(!mixed.unlocked.has('ace'));
  mixed.beginHole();mixed.recordStroke('wedge');mixed.finishHole(3);assert.ok(mixed.unlocked.has('ace'));
  assert.deepEqual(mixed.finishHole(3),[]);
});

test('practice shortcuts, an unstruck ball, and unknown holes cannot award completion achievements',()=>{
  const tracker=new GolfAchievements();tracker.finishHole(1);assert.equal(tracker.unlocked.size,0);
  tracker.beginHole({practice:true});tracker.recordStroke('putter');tracker.recordDistance(300);tracker.recordPoleHit();tracker.finishHole(1);
  assert.equal(tracker.unlocked.size,0);assert.equal(tracker.completedHoles.size,0);
  tracker.beginHole();tracker.recordStroke('putter');tracker.finishHole(999);assert.equal(tracker.unlocked.size,0);
});

test('course completion requires every distinct hole and progress survives reload',()=>{
  const storage=memoryStorage(),tracker=new GolfAchievements({storage,holeIds:[1,2,3]});
  for(const id of [1,1,2]){tracker.beginHole();tracker.recordStroke('driver');tracker.finishHole(id);}
  assert.ok(!tracker.unlocked.has('all-holes'));assert.equal(tracker.completedHoles.size,2);
  const restored=new GolfAchievements({storage,holeIds:[1,2,3]});restored.recordStroke('iron7');restored.finishHole(3);
  assert.ok(restored.unlocked.has('all-holes'));
});

test('broken or unavailable storage does not interrupt tracking',()=>{
  const storage=memoryStorage();storage.setItem(ACHIEVEMENT_STORAGE_KEY,'broken');
  assert.equal(new GolfAchievements({storage}).unlocked.size,0);
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
  const tracker=new GolfAchievements({storage:blocked});tracker.recordStroke('driver');tracker.recordPoleHit();
  assert.ok(tracker.unlocked.has('flagstick'));
});
