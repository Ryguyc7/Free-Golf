const ROLL_RESISTANCE=2.3;
const ROUGH_RESISTANCE=4.6;
const SAND_RESISTANCE=6.5;
const CONTACT_SLOP=.0005;
const G=9.81;
import {rockSurfaceAt} from './rock-surface.js';
const sandAt=(terrain,x,z)=>Math.max(0,Math.min(1,terrain.sandWeight?.(x,z)??0));
const roughAt=(terrain,x,z,sand)=>Math.max(0,Math.min(1,terrain.roughWeight?.(x,z)??0))*(1-sand);
const surfaceResistance=(sand,rough,wet)=>(ROLL_RESISTANCE+(ROUGH_RESISTANCE-ROLL_RESISTANCE)*rough+(SAND_RESISTANCE-ROLL_RESISTANCE)*sand)*(1+wet*.45);

function sampleBallGround(ball,terrain,x,z){
  const ground=terrain.sample(x,z);
  if(!ball.rockSupport)return ground;
  const rock=rockSurfaceAt(ball.rockSupport,x,z);
  if(!rock||rock.ny<.2||rock.height<ground.height){ball.rockSupport=null;return ground;}
  return rock;
}

export function stepTerrainBall(ball,dt,radius,restitution,terrain){
  if(dt<=0||ball.inCup||(ball.onTee&&!ball.moving))return;
  // Sample narrow bunker lips even during fast shots. The steps depend on
  // distance travelled, so ordinary rolls do not pay for a fixed high count.
  const steps=Math.min(32,Math.max(1,Math.ceil(Math.hypot(ball.vx,ball.vz)*dt/(radius*.75))));
  for(let i=0;i<steps;i++){
    stepContact(ball,dt/steps,radius,restitution,terrain);
    if(!ball.moving)break;
  }
}

function stepContact(ball,dt,radius,restitution,terrain){
  const wet=Math.max(0,Math.min(1,Number(terrain.weatherWetness)||0));
  let ground=sampleBallGround(ball,terrain,ball.x,ball.z);
  ball.groundHeight=ground.height;
  const floor=ground.height+radius/ground.ny;
  const normalSpeed=ball.vx*ground.nx+ball.vy*ground.ny+ball.vz*ground.nz;
  const airborne=ball.terrainGrounded===false||ball.y>floor+CONTACT_SLOP||normalSpeed>.18;
  const sand=ground.rock?0:sandAt(terrain,ball.x,ball.z);
  const rough=ground.rock?0:roughAt(terrain,ball.x,ball.z,sand);
  const shortGrass=ground.rock?0:(1-sand)*(1-rough);
  const staticResistance=surfaceResistance(sand,rough,wet)*clubRollScale(ball,shortGrass);
  const slopeForce=G*Math.hypot(ground.nx,ground.nz)*ground.ny;
  ball.terrainGrounded=!airborne;
  if(!ball.moving){
    if(!airborne&&slopeForce<=staticResistance)return;
    ball.moving=true;
  }
  ball.onTee=false;
  if(airborne){
    ball.vy-=G*(ball.flightGravityScale??1)*dt;
    const horizontal=Math.hypot(ball.vx,ball.vz);
    const turn=Math.max(-.85,Math.min(.85,ball.sideSpin*.00012*Math.min(1.7,horizontal/35)))*dt;
    const cosine=Math.cos(turn),sine=Math.sin(turn),vx=ball.vx;
    ball.vx=vx*cosine-ball.vz*sine;ball.vz=vx*sine+ball.vz*cosine;
    ball.sideSpin*=Math.exp(-.14*dt);
    const drag=Math.exp(-(.045+wet*.012)*dt);ball.vx*=drag;ball.vz*=drag;
  }else{
    // Project only while supported by the current surface. Keep this tangent
    // velocity when the surface falls away; the next step then applies gravity.
    ball.vx-=normalSpeed*ground.nx;ball.vy-=normalSpeed*ground.ny;ball.vz-=normalSpeed*ground.nz;
    ball.vx+=G*ground.ny*ground.nx*dt;ball.vy+=G*(ground.ny*ground.ny-1)*dt;ball.vz+=G*ground.ny*ground.nz*dt;
    const speed=Math.hypot(ball.vx,ball.vy,ball.vz);
    // Loose sand ploughs and deforms more at speed, rather than behaving like
    // slightly slower grass. This acts only during actual ground contact.
    // Long grass catches a rolling ball progressively, using the same soft
    // boundary as the visible turf. Sand retains its stronger ploughing drag.
    const drag=staticResistance+(.45*rough+2.8*sand)*speed+(.006+.024*rough+.214*sand+wet*.012)*speed*speed;
    const resistance=smoothRollResistance(speed,drag,shortGrass,slopeForce);
    const next=Math.max(0,speed-resistance*dt);
    if(speed){ball.vx*=next/speed;ball.vy*=next/speed;ball.vz*=next/speed;}
    ball.sideSpin*=Math.exp(-(2.5+5*sand)*dt);
  }
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;ball.z+=ball.vz*dt;
  ground=sampleBallGround(ball,terrain,ball.x,ball.z);ball.groundHeight=ground.height;
  const nextFloor=ground.height+radius/ground.ny;
  if(ball.y>nextFloor+(airborne?0:CONTACT_SLOP)){
    ball.terrainGrounded=false;
    return;
  }
  ball.y=nextFloor;
  const vn=ball.vx*ground.nx+ball.vy*ground.ny+ball.vz*ground.nz;
  const impactSand=ground.rock?0:sandAt(terrain,ball.x,ball.z);
  if(airborne&&vn>.18){ball.terrainGrounded=false;return;}
  if(vn<-.8){
    const bounce=-vn*restitution*(1-impactSand*.85)*(1-wet*.5);
    const retention=((airborne?.81:.98)-impactSand*(airborne?.48:.28))*(1-wet*(airborne?.12:.015));
    const lift=bounce>.14?bounce:0;
    ball.vx=retention*(ball.vx-vn*ground.nx)+lift*ground.nx;
    ball.vy=retention*(ball.vy-vn*ground.ny)+lift*ground.ny;
    ball.vz=retention*(ball.vz-vn*ground.nz)+lift*ground.nz;
    ball.terrainGrounded=lift===0;ball.sideSpin*=.45;
  }else{
    ball.vx-=vn*ground.nx;ball.vy-=vn*ground.ny;ball.vz-=vn*ground.nz;
    ball.terrainGrounded=true;
  }
  const nextSlopeForce=G*Math.hypot(ground.nx,ground.nz)*ground.ny;
  const nextRough=ground.rock?0:roughAt(terrain,ball.x,ball.z,impactSand);
  const nextShortGrass=ground.rock?0:(1-impactSand)*(1-nextRough);
  const nextResistance=surfaceResistance(impactSand,nextRough,wet)*clubRollScale(ball,nextShortGrass);
  if(ball.terrainGrounded&&Math.hypot(ball.vx,ball.vy,ball.vz)<rollStopSpeed(nextShortGrass)&&nextSlopeForce<=nextResistance){
    ball.vx=ball.vy=ball.vz=ball.sideSpin=0;ball.moving=false;
  }
}
import { smoothRollResistance, rollStopSpeed, clubRollScale } from './ball-roll.js';

