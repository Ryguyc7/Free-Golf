import test from 'node:test';
import assert from 'node:assert/strict';
import {waterShotReplay} from '../src/water-shot-replay.js';
import {WaterRecovery} from '../src/water-recovery.js';
import {createBall,BALL_RADIUS} from '../src/physics.js';
import {createTeeBall} from '../src/ball-tee.js';

const terrain={height:(x,z)=>x*.01+z*.02,sample:()=>({ny:1})},tee={x:2,z:3,yaw:1.2};
function snapshot(onTee=false){
  return {ball:onTee?createTeeBall(terrain,tee):createBall(22,34,terrain),
    position:[21,.89,35],yaw:.7,pitch:-.6,rotation:[0,.3,0,.95],clubId:'wedge',faceAngle:.1,
    teeEnabled:onTee,teeAvailable:onTee,shot:4,attempt:{strokes:4,penalties:0}};
}

test('water returns to the saved shot lie and stance, including rough or sand, without adding a tee',()=>{
  const saved=snapshot(),flightBall={...saved.ball,x:180,z:200,inWater:true};
  const replay=waterShotReplay(saved,terrain,tee);
  assert.equal(replay.source,'last-shot');
  assert.equal(replay.ball.x,22);assert.equal(replay.ball.z,34);
  assert.equal(replay.ball.y,saved.ball.y);assert.deepEqual(replay.position,saved.position);
  assert.equal(replay.yaw,.7);assert.equal(replay.pitch,-.6);assert.equal(replay.clubId,'wedge');
  assert.equal(replay.teeEnabled,false);assert.equal(replay.ball.onTee,undefined);
  assert.equal(replay.shot,undefined,'the replay must not roll back the stroke count');
  assert.equal(replay.attempt,undefined,'the penalty and achievements remain owned by the round');
  replay.ball.x=40;replay.position[0]=40;
  assert.equal(saved.ball.x,22);assert.equal(saved.position[0],21);assert.equal(flightBall.x,180);
});

test('an opening drive returns to its original tee with all motion and water flags cleared',()=>{
  const saved=snapshot(true);Object.assign(saved.ball,{vx:3,vy:2,vz:1,sideSpin:500,moving:true,inWater:true});
  const replay=waterShotReplay(saved,terrain,tee);
  assert.equal(replay.ball.x,tee.x);assert.equal(replay.ball.z,tee.z);assert.equal(replay.ball.onTee,true);
  assert.equal(replay.teeEnabled,true);assert.equal(replay.teeAvailable,true);
  for(const key of ['vx','vy','vz','sideSpin'])assert.equal(replay.ball[key],0);
  assert.equal(replay.ball.moving,false);assert.equal(replay.ball.inWater,false);
});

test('without a valid saved shot, the ball returns to the current hole tee',()=>{
  for(const saved of [null,{...snapshot(),position:null},{...snapshot(),ball:{x:NaN,y:0,z:0}}]){
    const replay=waterShotReplay(saved,terrain,tee);
    assert.equal(replay.source,'tee');assert.equal(replay.position,null);assert.equal(replay.yaw,tee.yaw);
    assert.equal(replay.ball.x,tee.x);assert.equal(replay.ball.z,tee.z);
    assert.ok(replay.ball.y>terrain.height(tee.x,tee.z)+BALL_RADIUS);assert.equal(replay.ball.onTee,true);
  }
});

test('the water fade hides the return to the previous shot and keeps the played stroke plus one penalty',()=>{
  const saved=snapshot();let ball={...saved.ball,x:150,z:160,inWater:true},strokes=5,replays=0;
  const recovery=new WaterRecovery(()=>{
    assert.equal(recovery.opacity,1);ball=waterShotReplay(saved,terrain,tee).ball;strokes++;replays++;
  });
  recovery.start();recovery.update(.8);assert.equal(ball.x,150);
  recovery.update(2);assert.equal(ball.x,22);assert.equal(ball.z,34);
  assert.equal(strokes,6);assert.equal(replays,1);assert.equal(recovery.opacity,0);
});
