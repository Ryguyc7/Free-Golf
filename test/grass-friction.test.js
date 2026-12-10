import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_RADIUS, FIXED_STEP, createBall, stepBall } from '../src/physics.js';

function roll(speed) {
  const ball = createBall();
  Object.assign(ball, { vx: speed, moving: true });
  let time = 0;
  while (ball.moving && time < 30) { stepBall(ball, FIXED_STEP); time += FIXED_STEP; }
  return { ball, time };
}

test('fairway grass shortens a medium roll and brings it fully to rest', () => {
  const { ball, time } = roll(3);
  assert.ok(ball.x > 1.5 && ball.x < 2.1);
  assert.ok(time > 1.5 && time < 2,'the final slow roll eases out while still settling promptly');
  assert.equal(ball.y, BALL_RADIUS);
  assert.equal(ball.vx + ball.vy + ball.vz, 0);
  assert.equal(ball.moving, false);
});

test('fast rolling shots receive stronger turf resistance without reversing', () => {
  const { ball } = roll(10);
  assert.ok(ball.x > 10 && ball.x < 20);
  assert.equal(ball.vx, 0);
  const slow = createBall(), fast = createBall();
  Object.assign(slow, { vx: 1, moving: true });
  Object.assign(fast, { vx: 10, moving: true });
  stepBall(slow, FIXED_STEP);stepBall(fast, FIXED_STEP);
  assert.ok(10 - fast.vx > 1 - slow.vx);
});

test('turf friction does not apply while the ball is in the air', () => {
  const ball = createBall();
  Object.assign(ball, { y: 3, vx: 10, vy: 2, moving: true });
  stepBall(ball, FIXED_STEP);
  assert.ok(Math.abs(ball.vx - 10 * Math.exp(-.045 * FIXED_STEP)) < 1e-10);
});
