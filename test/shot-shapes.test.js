import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, strikeBall, stepBall, CLUBS, FIXED_STEP, BALL_RADIUS } from '../src/physics.js';
import { ClubMotion } from '../src/club-motion.js';

const radians = degrees => degrees * Math.PI / 180;
const direction = degrees => ({ x: -Math.cos(radians(degrees)), z: -Math.sin(radians(degrees)) });
function shot(faceDegrees = 0, pathDegrees = 0, offset = 0, speed = 22) {
  const ball = createBall(), path = direction(pathDegrees);
  strikeBall(ball, { x: path.x * speed, z: path.z * speed }, CLUBS.driver.loft, CLUBS.driver.transfer, { faceNormal: direction(faceDegrees), offset });
  return ball;
}
function finish(ball) {
  for (let i = 0; i < 180 * 90 && ball.moving; i++) {
    stepBall(ball, FIXED_STEP, CLUBS.driver.restitution);
    assert.ok(Number.isFinite(ball.x + ball.y + ball.z + ball.sideSpin));
    assert.ok(ball.y >= BALL_RADIUS);
  }
  assert.equal(ball.moving, false);
  return ball;
}

test('a centered square strike stays straight with no random curvature', () => {
  const ball = shot();
  assert.equal(ball.shotShape, 'Straight');
  assert.equal(ball.sideSpin, 0);
  const z = ball.z;
  finish(ball);
  assert.equal(ball.z, z);
});

test('open and closed faces create mirrored fades and draws', () => {
  const fade = shot(4), draw = shot(-4);
  assert.equal(fade.shotShape, 'Fade');
  assert.equal(draw.shotShape, 'Draw');
  assert.ok(fade.sideSpin > 0 && draw.sideSpin < 0);
  finish(fade); finish(draw);
  assert.ok(fade.z < -1.25 && draw.z > -1.25);
  assert.ok(Math.abs(fade.x - draw.x) < 1e-8);
  assert.ok(Math.abs((fade.z + 1.25) + (draw.z + 1.25)) < 1e-8);
});

test('larger face-to-path differences produce stronger slices and hooks', () => {
  const fade = finish(shot(3)), slice = shot(13), hook = shot(-13);
  assert.equal(slice.shotShape, 'Slice');
  assert.equal(hook.shotShape, 'Hook');
  finish(slice); finish(hook);
  assert.ok(Math.abs(slice.z + 1.25) > Math.abs(fade.z + 1.25) * 2);
  assert.ok(Math.abs((slice.z + 1.25) + (hook.z + 1.25)) < 1e-8);
});

test('spin bends the flight beyond its initial launch line', () => {
  const ball = shot(6), initial = { x: ball.vx, z: ball.vz }, originZ = ball.z;
  const speed = Math.hypot(initial.x, initial.z);
  while (ball.vy >= 0 || ball.y > BALL_RADIUS) {
    stepBall(ball, FIXED_STEP, 0);
    if (ball.y === BALL_RADIUS && ball.vy === 0) break;
  }
  const rightOfLaunch = ball.x * (-initial.z / speed) + (ball.z - originZ) * (initial.x / speed);
  assert.ok(rightOfLaunch > 2);
});

test('matching an angled face to the path starts off-line but does not curve', () => {
  const ball = shot(9, 9);
  assert.equal(ball.sideSpin, 0);
  assert.equal(ball.shotShape, 'Straight');
  assert.ok(Math.abs(Math.atan2(-ball.vz, -ball.vx) - radians(9)) < 1e-10);
  const path = shot(0, 9);
  assert.equal(path.shotShape, 'Hook');
  assert.ok(path.sideSpin < 0);
});

test('the face has more influence than the path on launch direction', () => {
  const ball = shot(12, 0);
  const launchDegrees = Math.atan2(-ball.vz, -ball.vx) * 180 / Math.PI;
  assert.ok(launchDegrees > 8 && launchDegrees < 10);
});

test('toe and heel impacts add opposite curve and reduce ball speed', () => {
  const centered = shot(), toe = shot(0, 0, .6), heel = shot(0, 0, -.6);
  assert.ok(toe.sideSpin < 0 && heel.sideSpin > 0);
  assert.ok(Math.hypot(toe.vx, toe.vz) < Math.hypot(centered.vx, centered.vz));
  finish(toe); finish(heel);
  assert.ok(toe.z > -1.25 && heel.z < -1.25);
});

test('rolling does not keep curving from airborne side spin', () => {
  const ball = createBall();
  Object.assign(ball, { moving: true, vx: -10, sideSpin: 5000 });
  const z = ball.z;
  finish(ball);
  assert.equal(ball.z, z);
  assert.equal(ball.sideSpin, 0);
});

test('extreme spin remains bounded, loses energy, and comes to rest', () => {
  const ball = shot(28, -23, -1, 150);
  assert.ok(Math.abs(ball.sideSpin) <= 5200);
  const before = Math.hypot(ball.vx, ball.vz);
  stepBall(ball, FIXED_STEP);
  assert.ok(Math.hypot(ball.vx, ball.vz) < before);
  finish(ball);
  assert.equal(ball.vx + ball.vy + ball.vz + ball.sideSpin, 0);
});

test('a diagonal free swing changes the physical impact path', () => {
  const club = new ClubMotion();
  club.grab();club.move(-150,-60);
  const from = { ...club.position };
  club.step(FIXED_STEP);
  const to = club.position;
  const ball = createBall();
  strikeBall(ball, { x: (to.x-from.x)/FIXED_STEP, z: (to.z-from.z)/FIXED_STEP }, CLUBS.driver.loft, CLUBS.driver.transfer, { faceNormal: direction(0) });
  assert.equal(ball.shotShape, 'Hook');
});
