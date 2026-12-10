import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_RADIUS, FIXED_STEP, CLUBS, createBall, sweptContact, strikeBall, stepBall } from '../src/physics.js';

const simulate = (speed) => {
  const ball = createBall();
  strikeBall(ball, { x: -speed, z: 0 }, CLUBS.driver.loft, CLUBS.driver.transfer);
  let apex = 0;
  for (let i = 0; i < 180 * 90 && ball.moving; i++) {
    stepBall(ball, FIXED_STEP, CLUBS.driver.restitution);
    apex = Math.max(apex, ball.y);
    assert.ok(Number.isFinite(ball.x + ball.y + ball.z));
    assert.ok(ball.y >= BALL_RADIUS);
  }
  return { ball, apex, distance: -ball.x };
};
test('a fast club sweep cannot tunnel through the ball', () => {
  const ball = createBall();
  assert.equal(sweptContact({ x: 1, y: .095, z: ball.z }, { x: -1, y: .095, z: ball.z }, ball, BALL_RADIUS + .09), true);
});
test('club contact direction determines ball direction', () => {
  const ball = createBall();
  strikeBall(ball, { x: -4, z: -8 }, 30);
  assert.ok(ball.vx < 0 && ball.vz < 0 && ball.vy > 0);
  assert.ok(Math.abs(ball.vx / ball.vz - .5) < 1e-10);
});
test('an idle club does not launch a ball', () => {
  const ball = createBall();
  assert.equal(strikeBall(ball, { x: .01, z: .01 }, 30), false);
  assert.equal(ball.moving, false);
});
test('faster physical swings produce longer shots and eventually stop', () => {
  const soft = simulate(3), hard = simulate(23);
  assert.ok(hard.distance > soft.distance * 3);
  assert.equal(soft.ball.moving, false);
  assert.equal(hard.ball.moving, false);
  assert.equal(hard.ball.y, BALL_RADIUS);
});
test('the driver has a low launch angle and a visible airborne flight', () => {
  const ball = createBall();
  strikeBall(ball,{ x:-15,z:0 },CLUBS.driver.loft,CLUBS.driver.transfer);
  assert.ok(Math.abs(Math.atan2(ball.vy,-ball.vx)*180/Math.PI-10.5)<1e-10);
  assert.ok(simulate(15).apex > 1);
});
test('a maximum strength hit remains finite and settles', () => {
  const { ball } = simulate(150);
  assert.equal(ball.moving, false);
  assert.equal(ball.vx + ball.vy + ball.vz, 0);
});
