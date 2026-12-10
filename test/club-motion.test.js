import test from 'node:test';
import assert from 'node:assert/strict';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose } from '../src/club-pose.js';
import { BALL_RADIUS, FIXED_STEP, CLUBS, createBall, strikeBall, sweptContact } from '../src/physics.js';

function settleAtAddress(club) {
  club.grab();
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  club.stop();
}

test('the head lags behind the hand and can overshoot while held', () => {
  const club = new ClubMotion();
  club.grab();club.move(45,0);
  assert.ok(club.position.x < club.target.x);
  let overshot = false;
  for(let i=0;i<180;i++){
    club.step(FIXED_STEP);
    overshot ||= club.position.x > club.target.x + .005;
  }
  assert.equal(overshot,true);
  assert.ok(Math.abs(club.position.x-club.target.x)<.002);
});

test('a released flick coasts and can still make real contact with the ball', () => {
  const club = new ClubMotion(), ball = createBall();
  assert.equal(sweptContact(club.position,club.position,ball,BALL_RADIUS+.09),false);
  settleAtAddress(club);
  club.grab();club.move(-150,0);club.release();
  let hit = false;
  for(let i=0;i<90;i++){
    const previous={...club.position};
    club.step(FIXED_STEP);
    if(club.canStrike && sweptContact(previous,club.position,ball,BALL_RADIUS+.09)){
      strikeBall(ball,{x:(club.position.x-previous.x)/FIXED_STEP,z:0},CLUBS.driver.loft,CLUBS.driver.transfer);
      hit=true;break;
    }
  }
  assert.equal(hit,true);
  assert.ok(ball.vx<0);
  assert.equal(club.held,false);
});

test('release follows through briefly then returns smoothly to the address pose', () => {
  const club=new ClubMotion();
  const home={...club.position};
  club.grab();club.move(35,0);club.step(.04);club.release();
  const atRelease=club.position.x;
  club.step(.15);
  assert.ok(club.position.x>atRelease+.02);
  club.step(.04);
  assert.equal(club.canStrike,false);
  for(let i=0;i<3/FIXED_STEP;i++)club.step(FIXED_STEP);
  assert.ok(Math.abs(club.velocity.x)<.0001);
  for(const axis of ['x','y','z'])assert.ok(Math.abs(club.position[axis]-home[axis])<.00001);
  assert.equal(club.canStrike,false);
});

test('release restores height and tilt, and grabbing interrupts the return', () => {
  for(const profile of Object.values(CLUBS)){
    const club=new ClubMotion(profile.motion,profile.length),home={...club.position};
    club.grab();club.move(100,-90);club.move(0,-120,1,true);
    for(let i=0;i<180;i++)club.step(FIXED_STEP);
    club.release();
    const released={...club.position};club.step(.01);
    assert.ok(Math.hypot(club.position.x-released.x,club.position.y-released.y,club.position.z-released.z)<.02);
    for(let i=0;i<3/FIXED_STEP;i++)club.step(FIXED_STEP);
    for(const axis of ['x','y','z'])assert.ok(Math.abs(club.position[axis]-home[axis])<.0001);
  }
  const club=new ClubMotion();club.grab();club.move(120,0);club.step(.1);club.release();club.step(.4);
  club.grab();const heldTarget=club.channels.angle.target;
  for(let i=0;i<360;i++)club.step(FIXED_STEP);
  assert.ok(Math.abs(club.swingAngle-heldTarget)<.0001);
  assert.ok(Math.abs(club.swingAngle-club.addressAngle)>.1);
});

test('a released wrist tilt keeps rotational striking momentum then returns to neutral',()=>{
  const club=new ClubMotion();club.grab();club.move(0,-70);club.release();
  assert.equal(club.canStrike,true);
  assert.ok(club.channels.tilt.velocity>0);
  club.step(.1);assert.equal(club.canStrike,true);
  for(let i=0;i<3/FIXED_STEP;i++)club.step(FIXED_STEP);
  assert.ok(Math.abs(club.tiltAngle)<.0001);
  assert.equal(club.canStrike,false);
});

test('a stronger mouse flick creates a faster physical impact', () => {
  const impactSpeed=(pixels)=>{
    const club=new ClubMotion(),ball=createBall();
    settleAtAddress(club);
    club.grab();club.move(-pixels,0);club.release();
    for(let i=0;i<90;i++){
      const previous={...club.position};club.step(FIXED_STEP);
      if(club.canStrike&&sweptContact(previous,club.position,ball,BALL_RADIUS+.09))return Math.abs((club.position.x-previous.x)/FIXED_STEP);
    }
    return 0;
  };
  const soft=impactSpeed(60),hard=impactSpeed(150);
  assert.ok(soft>0);
  assert.ok(hard>soft*1.6);
});

test('camera follow and repeated movement handoffs return every club without freezing or striking', () => {
  for(const profile of Object.values(CLUBS)){
    const club=new ClubMotion(profile.motion,profile.length),home={...club.position};
    club.grab();club.move(-300,-70);club.move(0,-90,1,true);
    for(let i=0;i<180;i++)club.step(FIXED_STEP);
    const before={...club.position};
    club.returnHome();
    assert.deepEqual(club.position,before);
    assert.equal(club.held,false);
    assert.equal(club.canStrike,false);
    for(let i=0;i<3/FIXED_STEP;i++){
      // Mouse look may keep firing throughout follow and movement takeover.
      club.returnHome();club.step(FIXED_STEP);
      assert.equal(club.canStrike,false);
    }
    for(const axis of ['x','y','z'])assert.ok(Math.abs(club.position[axis]-home[axis])<.0001,profile.name);
    club.grab();assert.equal(club.returning,false);
  }
});

test('height and wrist tilt can be adjusted without changing the swing angle or sliding the hands', () => {
  const club=new ClubMotion();
  club.grab();club.move(40,0);
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  const x=club.position.x,z=club.position.z,y=club.position.y,angle=club.swingAngle;
  club.move(0,-80,1,true);
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  assert.ok(club.position.y>y+.2);
  assert.ok(Math.abs(club.position.x-x)<.002);
  assert.ok(Math.abs(club.position.z-z)<.002);
  assert.ok(Math.abs(club.swingAngle-angle)<.002);
  const handZ=club.hand.z;
  club.move(0,-80);
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  assert.ok(club.tiltAngle>.3);
  assert.ok(Math.abs(club.position.z-z)<.002);
  assert.equal(club.hand.z,handZ);
  assert.equal(club.channels.reach,undefined);
});

test('horizontal input carries the club behind the player and through a full follow-through', () => {
  const club=new ClubMotion(),pose=new ClubPose(club);
  club.grab();club.move(300,0);
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  assert.ok(club.swingAngle>Math.PI/2);
  pose.reset(club);
  assert.ok(pose.head.z>0);
  assert.ok(pose.head.y>pose.hand.y);
  assert.ok(club.position.x>0);
  club.move(-700,0);
  let crossed=false;
  for(let i=0;i<180;i++){
    club.step(FIXED_STEP);
    crossed ||= Math.abs(club.position.x)<.15 && club.position.y<.2;
  }
  assert.equal(crossed,true);
  assert.ok(club.swingAngle < -Math.PI/2);
  pose.reset(club);
  assert.ok(pose.head.x<0 && pose.head.z>0 && pose.head.y>pose.hand.y);
});

test('the circular head motion keeps a consistent radius around the grip', () => {
  const club=new ClubMotion();club.grab();club.move(300,0);
  for(let pass=0;pass<2;pass++){
    for(let i=0;i<180;i++){
      club.step(FIXED_STEP);
      const radius=Math.hypot(club.position.x-club.hand.x,club.position.y-club.hand.y,club.position.z-club.hand.z);
      assert.ok(Math.abs(radius-club.radius)<.015);
    }
    club.move(-600,0);
  }
});

test('each club uses its own length for the swing circle', () => {
  const driver=new ClubMotion(CLUBS.driver.motion,CLUBS.driver.length);
  const putter=new ClubMotion(CLUBS.putter.motion,CLUBS.putter.length);
  assert.ok(driver.radius>putter.radius);
  for(const club of [driver,putter]){
    club.grab();club.move(100,0);
    for(let i=0;i<180;i++)club.step(FIXED_STEP);
    assert.ok(Number.isFinite(club.position.x+club.position.y+club.position.z));
  }
});

test('a raised free swing misses instead of snapping to the ball', () => {
  const club=new ClubMotion(),ball=createBall();
  settleAtAddress(club);
  club.grab();club.move(0,-150,1,true);
  for(let i=0;i<180;i++)club.step(FIXED_STEP);
  club.move(-150,0);
  let contact=false;
  for(let i=0;i<180;i++){
    const previous={...club.position};club.step(FIXED_STEP);
    contact ||= sweptContact(previous,club.position,ball,BALL_RADIUS+.09);
  }
  assert.equal(contact,false);
});

test('swing, coasting, and smooth return are consistent across frame rates', () => {
  const run=(fps)=>{
    const club=new ClubMotion();club.grab();club.move(35,-30);
    for(let i=0;i<fps/2;i++)club.step(1/fps);
    club.release();
    for(let i=0;i<fps;i++)club.step(1/fps);
    return club;
  };
  const slow=run(30),fast=run(120);
  for(const axis of ['x','y','z']){
    assert.ok(Math.abs(slow.position[axis]-fast.position[axis])<1e-8);
    assert.ok(Math.abs(slow.velocity[axis]-fast.velocity[axis])<1e-8);
  }
});

test('stopping and resetting clear residual striking momentum', () => {
  const club=new ClubMotion();club.grab();club.move(-150,0);club.release();
  club.stop();
  const position={...club.position};club.step(.1);
  assert.deepEqual(club.position,position);
  assert.equal(club.canStrike,false);
  club.reset();
  assert.deepEqual(club.velocity,{x:0,y:0,z:0});
  assert.equal(club.position.x,.26);
});

test('switching clubs during a backswing or release returns home without sticking or striking',()=>{
  for(const source of Object.values(CLUBS))for(const target of Object.values(CLUBS))for(const released of [false,true]){
    const club=new ClubMotion(source.motion,source.length);
    club.grab();club.move(260,-65);club.move(0,-100,1,true);
    for(let i=0;i<90;i++)club.step(FIXED_STEP);
    if(released){club.release();club.step(.04);}
    club.setProfile(target.motion,target.length);
    const switched={...club.position};
    assert.equal(club.held,false);assert.equal(club.canStrike,false);
    // Releasing the mouse after switching must not cancel the recovery.
    club.release();club.step(FIXED_STEP);
    assert.ok(Math.hypot(club.position.x-switched.x,club.position.y-switched.y,club.position.z-switched.z)<.02);
    for(let i=0;i<3/FIXED_STEP;i++){
      club.step(FIXED_STEP);assert.equal(club.canStrike,false);
    }
    const home=new ClubMotion(target.motion,target.length);
    for(const axis of ['x','y','z'])assert.ok(Math.abs(club.position[axis]-home.position[axis])<.0001,`${source.name} to ${target.name}`);
    assert.ok(Math.abs(club.tiltAngle)<.0001);
    club.grab();club.move(-50,0);club.step(.1);
    assert.equal(club.held,true);assert.equal(club.returning,false);
    assert.ok(Math.abs(club.swingAngle-home.swingAngle)>.02);
  }
});

test('extreme input stays above ground and cannot store energy at a tilt limit', () => {
  const club=new ClubMotion();club.grab();
  for(let i=0;i<2000;i++){
    club.move(10000,10000);club.step(FIXED_STEP);
    assert.ok(club.position.y>=.085);
    assert.ok(Number.isFinite(club.position.x+club.position.y+club.position.z));
  }
  assert.ok(Math.abs(club.velocity.x)<.001);
  assert.ok(club.position.x<=1.6);
});
