import test from 'node:test';
import assert from 'node:assert/strict';
import { runUpPower } from '../src/run-up.js';
import { WALK_SPEED, RUN_SPEED, PlayerMovement } from '../src/player-movement.js';
import { createBall, strikeWithClub, stepBall, FIXED_STEP } from '../src/physics.js';

const normal={x:-1,y:0,z:0};

test('run-up power requires actual running momentum toward the ball and an independent swing',()=>{
  const contact={x:-22,y:0,z:0};
  for(const body of [{x:0,z:0},{x:-WALK_SPEED,z:0},{x:RUN_SPEED,z:0},{x:0,z:RUN_SPEED}])assert.equal(runUpPower(body,contact,normal),0);
  assert.equal(runUpPower({x:-RUN_SPEED,z:0},{x:-RUN_SPEED,y:0,z:0},normal),0);
  assert.equal(runUpPower({x:-RUN_SPEED,z:0},contact,normal),1);
  const half=runUpPower({x:-(WALK_SPEED+RUN_SPEED)/2,z:0},contact,normal);
  assert.ok(half>.49&&half<.51);
  const diagonal=runUpPower({x:-RUN_SPEED/Math.sqrt(2),z:RUN_SPEED/Math.sqrt(2)},contact,normal);
  assert.ok(diagonal>0&&diagonal<1);
  // A normal W run-up may approach from across the swing plane.
  assert.equal(runUpPower({x:0,z:-RUN_SPEED},{x:-20,y:0,z:-RUN_SPEED},normal,{x:0,z:-1}),1);
  assert.equal(runUpPower({x:0,z:RUN_SPEED},{x:-20,y:0,z:RUN_SPEED},normal,{x:0,z:-1}),0);
});

test('running driver strikes travel farther while retaining the contacted face and spin',()=>{
  const loft=10.5*Math.PI/180,face={x:-Math.cos(loft),y:Math.sin(loft),z:0};
  const shot=(running,offset=0)=>{
    const ball=createBall(),body={x:running?-RUN_SPEED:0,z:0},velocity={x:-20+body.x,y:0,z:0};
    strikeWithClub(ball,velocity,'driver',1,{contactNormal:face,isFace:true,offset,runUpPower:runUpPower(body,velocity,face)});
    const initial={speed:Math.hypot(ball.vx,ball.vy,ball.vz),spin:ball.sideSpin};
    for(let i=0;i<180*90&&ball.moving;i++)stepBall(ball,FIXED_STEP);
    assert.equal(ball.moving,false);
    return {...initial,distance:-ball.x};
  };
  const standing=shot(false),running=shot(true),heel=shot(true,.6);
  assert.ok(running.speed>standing.speed*1.4);
  assert.ok(running.distance>standing.distance*1.4);
  assert.equal(running.spin,0);
  assert.ok(heel.speed<running.speed);
  assert.ok(Math.abs(heel.spin)>0);
});

test('top and side deflections receive no arcade run-up bonus, and power shots stay bounded',()=>{
  const hit=(runPower,isFace=true)=>{
    const ball=createBall();
    strikeWithClub(ball,{x:-100,y:0,z:0},'driver',1,{contactNormal:normal,isFace,runUpPower:runPower});
    return Math.hypot(ball.vx,ball.vy,ball.vz);
  };
  assert.equal(hit(0),65);assert.equal(hit(1),80);assert.equal(hit(100),80);
  assert.equal(hit(1,false),hit(0,false));
});

test('the run-up is built through acceleration rather than pressing Shift while stationary',()=>{
  const player=new PlayerMovement();player.step(.1,{run:true});
  const power=()=>runUpPower({x:player.vx,z:player.vz},{x:player.vx-15,y:0,z:player.vz},normal);
  assert.equal(power(),0);
  player.step(.03,{x:-1,run:true});assert.equal(power(),0);
  for(let i=0;i<180;i++)player.step(FIXED_STEP,{x:-1,run:true});
  assert.ok(power()>.99);
  for(let i=0;i<180;i++)player.step(FIXED_STEP,{});
  assert.equal(power(),0);
});
