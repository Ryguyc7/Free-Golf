import { WALK_SPEED, RUN_SPEED } from './player-movement.js';

const clamp=value=>Math.max(0,Math.min(1,value));

// World-space body momentum must help the actual strike. Require a separate
// swing as well, so merely carrying the club into a ball is not a power shot.
export function runUpPower(playerVelocity,contactVelocity,normal,towardBall=normal){
  const speed=Math.hypot(playerVelocity.x,playerVelocity.z);
  const faceLength=Math.hypot(normal.x,normal.z);
  const approachLength=Math.hypot(towardBall.x,towardBall.z);
  if(speed<=WALK_SPEED||faceLength<1e-8||approachLength<1e-8)return 0;
  const nx=normal.x/faceLength,nz=normal.z/faceLength;
  const forward=(playerVelocity.x*towardBall.x+playerVelocity.z*towardBall.z)/(speed*approachLength);
  const swing=(contactVelocity.x-playerVelocity.x)*nx+(contactVelocity.z-playerVelocity.z)*nz;
  return clamp((speed-WALK_SPEED)/(RUN_SPEED-WALK_SPEED))*clamp(forward)*clamp(swing/4);
}
