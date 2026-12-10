import { BALL_OFFSET_Z, CLUBS } from './physics.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const TILT = Math.PI * 42 / 180;
export const SWING_AXIS = { x: 0, y: -Math.cos(TILT), z: Math.sin(TILT) };
const LIMITS = { angle: [-2.75, 2.75], lift: [-.04, .8], tilt: [-.55, .55] };
const HOME_Z = BALL_OFFSET_Z + .02;
const RELEASE_COAST = .18;
const RETURN_RATE = 6;
const channel = value => ({ value, target: value, velocity: 0 });

export class ClubMotion {
  constructor(profile = CLUBS.driver.motion, length = CLUBS.driver.length) {
    this.profile = { ...profile };
    this.length = length;
    this.reset();
  }

  reset() {
    this.radius = this.length + .12;
    this.addressAngle = Math.asin(.26 / this.radius);
    this.channels = { angle: channel(this.addressAngle), lift: channel(0), tilt: channel(0) };
    this.position = { x: 0, y: 0, z: 0 };
    this.target = { x: 0, y: 0, z: 0 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.hand = { x: 0, y: 0, z: 0 };
    this.held = false;
    this.returning = false;
    this.coastTime = 0;
    this.updatePose();
  }

  setProfile(profile, length = this.length) {
    const previous = { ...this.position }, oldAngle = this.swingAngle, oldTilt=this.channels.tilt.value;
    this.profile = { ...profile };
    this.length = length;
    this.radius = length + .12;
    this.addressAngle = Math.asin(.26 / this.radius);
    let angle = Math.asin(clamp(previous.x / this.radius, -1, 1));
    if (Math.abs(oldAngle) > Math.PI / 2) angle = Math.sign(oldAngle) * (Math.PI - Math.abs(angle));
    angle = clamp(angle, ...LIMITS.angle);
    const rise = Math.cos(this.addressAngle) - Math.cos(angle);
    this.channels.angle = channel(angle);
    this.channels.lift = channel(clamp(previous.y - .1 - this.radius * Math.sin(TILT) * rise, ...LIMITS.lift));
    this.channels.tilt = channel(oldTilt);
    this.stop();
    // Switching cancels the old drag and its striking momentum, then eases
    // the new club home instead of leaving its pose frozen in the backswing.
    this.returnHome();
  }

  get canStrike() {
    return this.held || (this.coastTime > 0 && (Math.hypot(this.velocity.x, this.velocity.y, this.velocity.z) > .25 || Math.abs(this.channels.tilt.velocity)*this.radius>.25));
  }

  grab() {
    this.held = true;
    this.returning = false;
    this.coastTime = 0;
    for (const state of Object.values(this.channels)) state.target = state.value;
    this.updateTarget();
  }

  move(dx, dy, sensitivity = 1, liftControl = false) {
    if (!this.held) return;
    const control = sensitivity * this.profile.control;
    this.nudge('angle', dx * .008 * control);
    this.nudge(liftControl ? 'lift' : 'tilt', dy * (liftControl ? -.003 : -.004) * control);
    this.updatePose();
  }

  nudge(axis, distance) {
    const state = this.channels[axis];
    const next = clamp(state.target + distance, ...LIMITS[axis]);
    state.velocity += (next - state.target) * this.profile.kick;
    state.target = next;
  }

  release() {
    if (!this.held) return;
    this.held = false;
    this.returning = true;
    this.coastTime = RELEASE_COAST;
    for (const state of Object.values(this.channels)) state.target = state.value;
    this.updatePose();
  }

  stop() {
    this.held = false;
    this.returning = false;
    this.coastTime = 0;
    for (const state of Object.values(this.channels)) { state.velocity = 0; state.target = state.value; }
    this.updatePose();
  }

  returnHome() {
    // Camera handoffs cancel striking, but must not freeze the current pose.
    // Preserve velocity so repeated look/movement events cannot restart the ease.
    this.held = false;
    this.returning = true;
    this.coastTime = 0;
    for (const state of Object.values(this.channels)) state.target = state.value;
    this.updatePose();
  }

  point(angle, lift, point) {
    const rise = Math.cos(this.addressAngle) - Math.cos(angle);
    point.x = this.radius * Math.sin(angle);
    point.y = Math.max(.085, .1 + this.radius * Math.sin(TILT) * rise + lift);
    point.z = HOME_Z + this.radius * Math.cos(TILT) * rise;
  }

  updateTarget() {
    this.point(this.channels.angle.target, this.channels.lift.target, this.target);
  }

  updatePose() {
    const { angle, lift, tilt } = this.channels;
    this.swingAngle = angle.value;
    this.tiltAngle = tilt.value;
    this.point(angle.value, lift.value, this.position);
    this.updateTarget();
    this.hand.x = 0;
    this.hand.y = .1 + this.radius * Math.sin(TILT) * Math.cos(this.addressAngle) + lift.value;
    this.hand.z = HOME_Z + this.radius * Math.cos(TILT) * Math.cos(this.addressAngle);
    this.velocity.x = this.radius * Math.cos(angle.value) * angle.velocity;
    this.velocity.y = this.radius * Math.sin(TILT) * Math.sin(angle.value) * angle.velocity + lift.velocity;
    this.velocity.z = this.radius * Math.cos(TILT) * Math.sin(angle.value) * angle.velocity;
    if (this.position.y === .085 && this.velocity.y < 0) this.velocity.y = 0;
  }

  step(dt) {
    if (dt <= 0) return;
    const { spring, damping, drag } = this.profile;
    const coastDt = Math.min(dt, this.coastTime);
    this.coastTime = Math.max(0, this.coastTime - dt);
    for (const [axis, state] of Object.entries(this.channels)) {
      const value = state.value, velocity = state.velocity;
      if (this.held) {
        // Rotational inertia retains the floaty feel through the entire circle.
        const gamma = damping / 2, omega = Math.sqrt(spring - gamma * gamma);
        const decay = Math.exp(-gamma * dt), cosine = Math.cos(omega * dt), sine = Math.sin(omega * dt);
        const displacement = value - state.target;
        state.value = state.target + decay * (displacement * cosine + (velocity + gamma * displacement) / omega * sine);
        state.velocity = decay * (velocity * cosine - (gamma * velocity + spring * displacement) / omega * sine);
      } else {
        const freeDt = this.returning ? coastDt : dt;
        const decay = Math.exp(-drag * freeDt);
        state.value += velocity * (1 - decay) / drag;
        state.velocity *= decay;
        const returnDt = this.returning ? dt - coastDt : 0;
        if (returnDt > 0) {
          // A critically damped return preserves velocity at the transition.
          // Automatic recovery cannot strike once the short follow-through ends.
          const home = axis === 'angle' ? this.addressAngle : 0;
          const displacement = state.value - home;
          const impulse = state.velocity + RETURN_RATE * displacement;
          const settle = Math.exp(-RETURN_RATE * returnDt);
          state.value = home + (displacement + impulse * returnDt) * settle;
          state.velocity = (state.velocity - RETURN_RATE * impulse * returnDt) * settle;
        }
        state.target = state.value;
      }
      const [min, max] = LIMITS[axis];
      const bounded = clamp(state.value, min, max);
      if (bounded !== state.value) {
        state.value = bounded;
        if ((bounded === min && state.velocity < 0) || (bounded === max && state.velocity > 0)) state.velocity = 0;
      }
    }
    this.updatePose();
  }
}
