import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { measureClubImpact,clubFaceSize } from '../src/club-impact.js';
import { BALL_RADIUS,CLUBS } from '../src/physics.js';

const identity=new THREE.Quaternion();
function impact(z=0,y=0,rotation=identity){
  const transform=v=>new THREE.Vector3(...v).applyQuaternion(rotation).add(new THREE.Vector3(10,2,-7));
  return measureClubImpact({from:transform([.5,0,0]),to:transform([-.5,0,0]),ball:transform([0,y,z]),fromRotation:rotation,toRotation:rotation,profile:CLUBS.putter});
}

test('impact records the first swept contact and matching points on club and ball',()=>{
  const result=impact();
  const radius=CLUBS.putter.radius+BALL_RADIUS;
  assert.ok(Math.abs(result.time-(.5-radius))<1e-10);
  assert.ok(Math.abs(result.face.x)<1e-10&&Math.abs(result.face.y)<1e-10);
  assert.ok(Math.abs(result.ball.x)<1e-10&&Math.abs(result.ball.y)<1e-10);
  assert.equal(result.backhand,false);
  const heel=impact(.04),toe=impact(-.04),high=impact(0,.03),low=impact(0,-.03);
  assert.ok(heel.face.x>0&&toe.face.x<0);
  assert.ok(high.face.y>0&&low.face.y<0);
  assert.ok(heel.ball.x<0&&high.ball.y<0);
});

test('loft, open face, player heading and world position do not alter impact coordinates',()=>{
  const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.7,1.4,-.6));
  const normal=impact(.03,-.02),rotated=impact(.03,-.02,rotation);
  for(const surface of ['face','ball'])for(const axis of ['x','y']){
    assert.ok(Math.abs(normal[surface][axis]-rotated[surface][axis])<1e-10);
  }
});

test('misses have no impact and each clubface uses its own dimensions',()=>{
  assert.equal(impact(.3),null);
  assert.equal(impact(0,.3),null);
  assert.ok(clubFaceSize(CLUBS.driver).height>clubFaceSize(CLUBS.putter).height*2);
  assert.ok(clubFaceSize(CLUBS.wedge).height>clubFaceSize(CLUBS.iron7).height);
});
