import { stepTerrainBall } from './terrain-ball.js';
import { smoothRollResistance, rollStopSpeed, clubRollScale } from './ball-roll.js';
// Distances in metres; time in seconds. Simulation is independent of rendering.
export const BALL_RADIUS = 0.065;
export const FIXED_STEP = 1 / 180;
export const CLUBS = {
  driver: { name: 'Driver', loft: 10.5, transfer: 1.9, restitution: .36, length: .60, head: 'driver', radius: .09, faceWidth: .145, spinScale: 1, motion: { spring: 150, damping: 13, kick: 6, drag: 6.5, control: 1 } },
  iron5: { name: '5 Iron', loft: 24, transfer: 1.55, restitution: .30, length: .54, head: 'iron', radius: .045, faceWidth: .14, spinScale: .9, motion: { spring: 170, damping: 15, kick: 5.5, drag: 7.5, control: .95 } },
  iron7: { name: '7 Iron', loft: 34, transfer: 1.3, restitution: .27, length: .51, head: 'iron', radius: .045, faceWidth: .14, spinScale: .85, motion: { spring: 180, damping: 16, kick: 5, drag: 8, control: .9 } },
  wedge: { name: 'Wedge', loft: 56, transfer: .95, restitution: .2, length: .48, head: 'wedge', radius: .06, faceWidth: .13, spinScale: .65, motion: { spring: 190, damping: 17, kick: 4.6, drag: 8.5, control: .85 } },
  putter: { name: 'Putter', loft: 2, transfer: .85, restitution: .12, length: .45, head: 'putter', radius: .05, faceWidth: .16, spinScale: .08, motion: { spring: 170, damping: 19, kick: 2.8, drag: 11, control: .6 } },
  hockey: { name: 'Hockey Stick', unlock: 'happy-gilmore', tribute: 'Happy Gilmore', loft: 6, transfer: 1.45, restitution: .24, length: .64, head: 'hockey', radius: .06, faceWidth: .19, spinScale: .7, motion: { spring: 145, damping: 12, kick: 6.5, drag: 6, control: 1 } },
};
export const CLUB_ORDER = Object.keys(CLUBS);
export const BALL_OFFSET_Z = -1.25;
export function createBall(x = 0, z = BALL_OFFSET_Z,terrain=null) {
  const groundHeight=terrain?.height(x,z)??0;
  const ny=terrain?.sample(x,z).ny??1;
  return { x, y: groundHeight+BALL_RADIUS/ny, z, groundHeight,terrainGrounded:!!terrain,vx: 0, vy: 0, vz: 0, sideSpin: 0, restitution: .36, shotShape: 'Straight', moving: false, inCup: false, holed: false };
}
export function sweptContact(from, to, ball, radius) {
  const dx = to.x-from.x, dy = to.y-from.y, dz = to.z-from.z;
  const lengthSq = dx*dx+dy*dy+dz*dz;
  const t = lengthSq ? Math.max(0, Math.min(1, ((ball.x-from.x)*dx+(ball.y-from.y)*dy+(ball.z-from.z)*dz)/lengthSq)) : 0;
  return Math.hypot(from.x+dx*t-ball.x,from.y+dy*t-ball.y,from.z+dz*t-ball.z) <= radius;
}
export function shotShape(faceToPath) {
  const degrees = faceToPath * 180 / Math.PI;
  if (Math.abs(degrees) < 1.2) return 'Straight';
  if (degrees > 0) return degrees < 7 ? 'Fade' : 'Slice';
  return degrees > -7 ? 'Draw' : 'Hook';
}

export function strikeBall(ball, velocity, loft, transfer = 1.65, impact = {}) {
  if(ball.inCup)return false;
  if(impact.contactNormal)return strikeSurface(ball,velocity,transfer,impact);
  const speed = Math.hypot(velocity.x, velocity.z);
  if (speed < 0.18) return false;
  const pathX = velocity.x / speed, pathZ = velocity.z / speed;
  let faceX = impact.faceNormal?.x ?? pathX, faceZ = impact.faceNormal?.z ?? pathZ;
  const faceLength = Math.hypot(faceX, faceZ);
  if (faceLength < 1e-8) { faceX = pathX; faceZ = pathZ; }
  else { faceX /= faceLength; faceZ /= faceLength; }
  // Backhand contact is still allowed; use the side of the head being struck.
  if (faceX * pathX + faceZ * pathZ < 0) { faceX = -faceX; faceZ = -faceZ; }
  const faceToPath = Math.atan2(pathX * faceZ - pathZ * faceX, pathX * faceX + pathZ * faceZ);
  const offset = Math.max(-1, Math.min(1, impact.offset ?? 0));
  const launch = Math.min(impact.speedLimit??65, speed * transfer) * (1 - .13 * Math.abs(offset));
  // The face largely controls the start line. Face-to-path and toe/heel contact
  // produce spin, rather than steering toward a target after the hit.
  let launchX = pathX * .25 + faceX * .75, launchZ = pathZ * .25 + faceZ * .75;
  const launchLength = Math.hypot(launchX, launchZ);
  launchX /= launchLength; launchZ /= launchLength;
  const mismatch = Math.max(-.8, Math.min(.8, faceToPath - offset * .14));
  ball.sideSpin = Math.max(-5200, Math.min(5200, Math.sin(mismatch) * launch * 190 * (impact.spinScale ?? 1))); // signed RPM
  ball.restitution = impact.restitution ?? .36;
  ball.shotShape = shotShape(mismatch);
  const angle = loft * Math.PI / 180;
  ball.vx = launchX * launch * Math.cos(angle);
  ball.vz = launchZ * launch * Math.cos(angle);
  ball.vy = launch * Math.sin(angle);
  ball.moving = true;
  ball.terrainGrounded=false;
  return launch;
}

// A measured surface contact uses its actual 3D normal and point velocity.
// Tangential motion glances off; tops, backs and sides do not gain preset loft.
function strikeSurface(ball,velocity,transfer,impact){
  const normal=impact.contactNormal;
  const length=Math.hypot(normal.x,normal.y,normal.z);
  if(length<1e-8)return false;
  const nx=normal.x/length,ny=normal.y/length,nz=normal.z/length;
  const rx=velocity.x-ball.vx,ry=(velocity.y??0)-ball.vy,rz=velocity.z-ball.vz;
  const closing=rx*nx+ry*ny+rz*nz;
  if(closing<=.001)return false; // Separating/resting contact never adds energy.
  const offset=Math.max(-1,Math.min(1,impact.offset??0));
  const vertical=Math.max(-1,Math.min(1,impact.verticalOffset??0));
  const efficiency=1-.13*Math.abs(offset)-.08*Math.abs(vertical);
  const impulse=closing*Math.max(1.02,transfer*efficiency);
  const friction=impact.isFace===false?.06:.18;
  ball.vx+=nx*impulse+(rx-nx*closing)*friction;
  ball.vy+=ny*impulse+(ry-ny*closing)*friction;
  ball.vz+=nz*impulse+(rz-nz*closing)*friction;
  const speed=Math.hypot(ball.vx,ball.vy,ball.vz);
  const speedLimit=impact.speedLimit??65;
  if(speed>speedLimit){ball.vx*=speedLimit/speed;ball.vy*=speedLimit/speed;ball.vz*=speedLimit/speed;}
  if(ball.y<=(ball.groundHeight??0)+BALL_RADIUS+.001)ball.vy=Math.max(0,ball.vy);
  const horizontal=Math.hypot(velocity.x,velocity.z),faceLength=Math.hypot(nx,nz);
  let mismatch=0;
  if(impact.isFace!==false&&horizontal>1e-8&&faceLength>1e-8){
    const faceToPath=Math.atan2(velocity.x*nz-velocity.z*nx,velocity.x*nx+velocity.z*nz);
    mismatch=Math.max(-.8,Math.min(.8,faceToPath-offset*.14));
  }
  ball.sideSpin=Math.max(-5200,Math.min(5200,Math.sin(mismatch)*speed*190*(impact.spinScale??1)));
  ball.restitution=impact.restitution??.36;
  ball.shotShape=impact.isFace===false?'Deflection':shotShape(mismatch);
  ball.moving=true;
  ball.terrainGrounded=false;
  return Math.hypot(ball.vx,ball.vy,ball.vz);
}
export function strikeWithClub(ball, velocity, clubId, strength = 1, impact = {}) {
  const club = CLUBS[clubId];
  if (!club) return false;
  const runPower=impact.isFace===false?0:Math.max(0,Math.min(1,impact.runUpPower??0));
  const launch = strikeBall(ball, velocity, club.loft, club.transfer * strength * (1+.35*runPower),
    { ...impact, speedLimit:65+15*runPower, spinScale: club.spinScale, restitution: club.restitution });
  if (launch && club.head === 'putter' && impact.isFace!==false) ball.shotShape = 'Putt';
  return launch;
}

export function stepBall(ball, dt, restitution = ball.restitution ?? .36,terrain=null) {
  if(terrain)return stepTerrainBall(ball,dt,BALL_RADIUS,restitution,terrain);
  if (!ball.moving || ball.inCup) return;
  const airborne = ball.y > BALL_RADIUS + 0.001 || ball.vy > 0;
  if (airborne) {
    ball.vy -= 9.81 * (ball.flightGravityScale??1) * dt;
    // Arcade Magnus curve: rotate horizontal velocity without adding energy.
    // Positive spin bends right relative to travel; negative spin bends left.
    const speed = Math.hypot(ball.vx, ball.vz);
    const turn = Math.max(-.85, Math.min(.85, ball.sideSpin * .00012 * Math.min(1.7, speed / 35))) * dt;
    const cosine = Math.cos(turn), sine = Math.sin(turn), previousX = ball.vx;
    ball.vx = previousX * cosine - ball.vz * sine;
    ball.vz = previousX * sine + ball.vz * cosine;
    ball.sideSpin *= Math.exp(-.14 * dt);
    const drag = Math.exp(-0.045 * dt);
    ball.vx *= drag; ball.vz *= drag;
  } else {
    ball.sideSpin *= Math.exp(-2.5 * dt);
    const speed = Math.hypot(ball.vx, ball.vz);
    // Fairway turf grips fast rolls while still letting a gentle putt run out.
    const resistance = smoothRollResistance(speed,(2.3 + .006 * speed * speed)*clubRollScale(ball));
    const next = Math.max(0, speed - resistance * dt);
    if (speed) { ball.vx *= next/speed; ball.vz *= next/speed; }
  }
  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
  if (ball.y <= BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    if (ball.vy < -0.8) { ball.vy *= -restitution; ball.vx *= 0.81; ball.vz *= 0.81; ball.sideSpin *= .45; }
    else ball.vy = 0;
  }
  if (ball.y === BALL_RADIUS && Math.hypot(ball.vx, ball.vz) < rollStopSpeed() && Math.abs(ball.vy) < 0.1) {
    ball.vx = ball.vy = ball.vz = ball.sideSpin = 0; ball.moving = false;
  }
}
