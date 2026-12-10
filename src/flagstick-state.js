import { BALL_RADIUS } from './physics.js';
import { puttingGreenWeight } from './grass-surface.js';

// Keep the pin available throughout an approach, including bounces and rolls.
// Keep it out during a putt on this green, but replace it on leaving the green.
export function updateFlagsticks(ball,cups,terrain){
  if(ball.inCup)return;
  cups.forEach((cup,index)=>{
    // A small margin between the entry/exit thresholds avoids flicker on the fringe.
    if(cup.flagRemoved&&(ball.inWater||ball.onTee||puttingGreenWeight(ball.x,ball.z,cup,index)<.35))cup.flagRemoved=false;
  });
  if(ball.moving||ball.inWater||ball.onTee)return;
  if(Math.hypot(ball.vx,ball.vy,ball.vz)>.05)return;
  const ground=terrain?.sample(ball.x,ball.z)??{height:ball.groundHeight??0,ny:1};
  const restingY=ground.height+BALL_RADIUS/(ground.ny??1);
  if(Math.abs(ball.y-restingY)>.02)return;
  cups.forEach((cup,index)=>{
    if(!cup.flagRemoved&&puttingGreenWeight(ball.x,ball.z,cup,index)>.5)cup.flagRemoved=true;
  });
}

export function resetFlagsticks(cups){for(const cup of cups)cup.flagRemoved=false;}
