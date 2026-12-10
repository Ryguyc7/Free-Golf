import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUB_ORDER, CLUBS, BALL_RADIUS, FIXED_STEP, createBall, strikeWithClub, stepBall, sweptContact } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';
import { ClubPose } from '../src/club-pose.js';

function flight(id, speed=20) {
  const ball=createBall();
  strikeWithClub(ball,{x:-speed,z:0},id);
  let apex=ball.y;
  for(let i=0;i<180*90&&ball.moving;i++){
    stepBall(ball,FIXED_STEP);apex=Math.max(apex,ball.y);
    assert.ok(Number.isFinite(ball.x+ball.y+ball.z));
  }
  assert.equal(ball.moving,false);
  return {distance:-ball.x,apex,ball};
}

test('clubs produce distinct distances and heights for the same impact',()=>{
  const shots=Object.fromEntries(CLUB_ORDER.map(id=>[id,flight(id)]));
  assert.ok(shots.driver.distance>shots.iron5.distance);
  assert.ok(shots.iron5.distance>shots.iron7.distance);
  assert.ok(shots.iron7.distance>shots.wedge.distance);
  assert.ok(shots.wedge.apex>shots.iron7.apex);
  assert.ok(shots.iron7.apex>shots.iron5.apex);
  assert.ok(shots.iron5.apex>shots.driver.apex);
  assert.ok(shots.putter.apex<.1);
  assert.equal(shots.putter.ball.shotShape,'Putt');
});

test('every club can strike the ball with a floating released flick',()=>{
  for(const id of CLUB_ORDER){
    const club=new ClubMotion(CLUBS[id].motion,CLUBS[id].length),pose=new ClubPose(club,CLUBS[id]),ball=createBall(0,-pose.addressDistance);
    club.grab();
    for(let i=0;i<180;i++)club.step(FIXED_STEP);
    club.stop();
    pose.reset(club,pose.stancePitch);
    // Match the physical travel of the flick across different shaft lengths.
    club.grab();club.move(-150*1.22/CLUBS[id].length,0);club.release();
    let hit=false;
    for(let i=0;i<90;i++){
      const previous={...pose.head};club.step(FIXED_STEP);pose.update(club,pose.stancePitch,FIXED_STEP);
      if(club.canStrike&&sweptContact(previous,pose.head,ball,BALL_RADIUS+CLUBS[id].radius)){
        hit=!!strikeWithClub(ball,{x:(pose.head.x-previous.x)/FIXED_STEP,z:0},id);break;
      }
    }
    assert.equal(hit,true,id);
    assert.ok(ball.vx<0,id);
  }
});

test('a putter is gentler and damps faster while retaining release momentum',()=>{
  const driver=new ClubMotion(CLUBS.driver.motion,CLUBS.driver.length),putter=new ClubMotion(CLUBS.putter.motion,CLUBS.putter.length);
  for(const club of [driver,putter]){club.grab();club.move(45,0);club.release();}
  assert.ok(putter.velocity.x>0);
  assert.ok(putter.velocity.x<driver.velocity.x);
  for(const club of [driver,putter])club.step(.2);
  assert.ok(putter.velocity.x<driver.velocity.x*.5);
});

test('switching clubs cancels stored momentum without moving the club head',()=>{
  const club=new ClubMotion();club.grab();club.move(-80,0);club.step(.02);
  const position={...club.position};
  club.setProfile(CLUBS.putter.motion);
  assert.deepEqual(club.position,position);
  assert.equal(club.canStrike,false);
  assert.deepEqual(club.velocity,{x:0,y:0,z:0});
  club.reset();
  assert.equal(club.profile.drag,CLUBS.putter.motion.drag);
});

test('bounce remains tied to the club used at impact',()=>{
  for(const id of CLUB_ORDER){
    const ball=createBall();strikeWithClub(ball,{x:-10,z:0},id);
    ball.y=BALL_RADIUS+.002;ball.vy=-5;
    const expected=(5+9.81*FIXED_STEP)*CLUBS[id].restitution;
    stepBall(ball,FIXED_STEP);
    assert.ok(Math.abs(ball.vy-expected)<1e-9,id);
  }
});

test('putter contact produces far less airborne side spin than a driver',()=>{
  const impact={faceNormal:{x:-1,z:-.2}},driver=createBall(),putter=createBall();
  strikeWithClub(driver,{x:-20,z:0},'driver',1,impact);
  strikeWithClub(putter,{x:-20,z:0},'putter',1,impact);
  assert.ok(Math.abs(putter.sideSpin)<Math.abs(driver.sideSpin)*.1);
});
