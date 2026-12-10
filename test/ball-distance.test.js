import test from 'node:test';
import assert from 'node:assert/strict';
import { BallDistance } from '../src/ball-distance.js';

test('distance follows the standing position on the ground, ignoring height',()=>{
  const distance=new BallDistance({x:0,y:2,z:0});
  const ball={x:3,y:40,z:4};
  assert.equal(distance.distanceTo(ball),5);
  distance.update({x:3,y:100,z:0});
  assert.equal(distance.distanceTo(ball),4);
});

test('a shot holds its standing origin through camera follow and automatic return',()=>{
  const distance=new BallDistance({x:10,z:20});
  distance.hold({x:10,z:20});
  const ball={x:13,y:30,z:24};
  for(const position of [{x:12,z:22},{x:13,z:25},{x:100,z:100}]){
    distance.update(position);
    assert.equal(distance.distanceTo(ball),5);
  }
  ball.z=32;
  assert.equal(distance.distanceTo(ball),Math.hypot(3,12));
  // Walking takes over from the player's new location, and keeps tracking it.
  distance.update({x:13,z:30},{walking:true});
  assert.equal(distance.distanceTo(ball),2);
  distance.update({x:13,z:31});
  assert.equal(distance.distanceTo(ball),1);
});

test('another hit captures the new stance; an explicit reset clears the held origin',()=>{
  const distance=new BallDistance({x:0,z:0});
  distance.hold({x:0,z:0});
  distance.hold({x:20,z:20});
  assert.equal(distance.distanceTo({x:20,z:23}),3);
  distance.reset({x:100,z:100});
  distance.update({x:101,z:100});
  assert.equal(distance.distanceTo({x:101,z:102}),2);
});
