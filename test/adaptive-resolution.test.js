import test from 'node:test';
import assert from 'node:assert/strict';
import {AdaptiveResolution} from '../src/adaptive-resolution.js';

const run=(control,seconds,frameMs,renderMs=5,active=true)=>{
  const changes=[];for(let i=0;i<seconds*1000/frameMs;i++){const ratio=control.sample(frameMs,renderMs,{active});if(ratio!==null)changes.push(ratio);}return changes;
};
test('sustained slow rendering lowers resolution gradually within safe bounds',()=>{
  const control=new AdaptiveResolution(1.5);
  assert.deepEqual(run(control,1,33),[]);assert.ok(run(control,20,33,25).length>0);
  assert.equal(control.ratio,control.min);assert.ok(control.ratio>=.65);
  const slow=new AdaptiveResolution(1);run(slow,5,120,110);
  assert.ok(slow.ratio<1,'a struggling foreground renderer can recover even below ten fps');
});
test('a startup hitch, inactive tab or a steady 60 fps never causes needless downscaling',()=>{
  const control=new AdaptiveResolution(1.25);
  run(control,2,16.67);control.sample(800,400);run(control,5,50,30,false);
  assert.deepEqual(run(control,8,16.67),[]);assert.equal(control.ratio,1.25);
});
test('resolution recovers slowly after sustained headroom and respects device pixel ratio',()=>{
  const control=new AdaptiveResolution(1);run(control,5,33,25);const lower=control.ratio;
  assert.ok(lower<1);assert.deepEqual(run(control,3,16.67),[]);
  run(control,60,16.67);assert.ok(control.ratio>lower);assert.ok(control.ratio<=1);
});
