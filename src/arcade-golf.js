import * as THREE from 'three';
import { BALL_RADIUS, CLUBS, strikeBall } from './physics.js';
import { sweepClubBall } from './club-collision.js';
import {clubVariant} from './club-variants.js';
import {ballType,equippedBallType} from './ball-types.js';

const CONTACT_MARGIN=.04;
const PATH_DEADZONE=1.5*Math.PI/180;

const clamp01=value=>Math.max(0,Math.min(1,value));

// Use the swept head height relative to this ball, including tee/terrain
// elevation. The small allowance covers the rise of a normal circular stroke.
export function golfStrikeHeight({contact,addressHeight,groundDepth=0,groundLift=0}){
  const high=contact.headPosition.y-groundLift-(contact.ballPosition.y-BALL_RADIUS+addressHeight+.02);
  return {top:clamp01((high-.025)/.075),chunk:clamp01((groundDepth-.008)/.07)};
}

// A modest head-only margin makes a slightly high/low or toe/heel stroke count.
// It never moves the club or steers a shot toward a hole.
export function forgivingClubContact(options){
  const contact=sweepClubBall({...options,radius:BALL_RADIUS+CONTACT_MARGIN});
  if(!contact||contact.part!=='head')return null;
  const velocity=new THREE.Vector3().subVectors(options.to,options.from).divideScalar(options.dt);
  const toward=contact.ballPosition.clone().sub(contact.headPosition);toward.y=0;
  const length=toward.length();if(length<1e-8)return null;
  toward.divideScalar(length);
  const closing=(velocity.x-(options.ballTo?.vx??0))*toward.x+(velocity.z-(options.ballTo?.vz??0))*toward.z;
  if(closing<=.18)return null;
  return {...contact,velocity,normal:toward,forgiving:true};
}

// Club choice sets a dependable launch angle. Face aim and deliberate path
// changes still shape shots; tiny contact edges and impact offsets do not.
export function strikeArcadeGolf(ball,velocity,clubId,strength=1,{faceNormal,pathVelocity=velocity,runUpPower=0,strikeHeight,sand=0,variantId=null,ballTypeId=null,loftBoost=0,flightGravityScale=1}={}){
  const base=CLUBS[clubId];if(!base||ball.inCup)return false;
  const variant=clubVariant(clubId,variantId),club={...base,...variant?.physics};
  const selectedBall=ballTypeId===null?equippedBallType():ballType(ballTypeId),ballPhysics=selectedBall.physics;
  const speed=Math.hypot(velocity.x,velocity.z),pathLength=Math.hypot(pathVelocity.x,pathVelocity.z);
  if(speed<.18||pathLength<.18)return false;
  let px=pathVelocity.x/pathLength,pz=pathVelocity.z/pathLength;
  let fx=faceNormal?.x??px,fz=faceNormal?.z??pz;
  const faceLength=Math.hypot(fx,fz);if(faceLength<1e-8)return false;
  fx/=faceLength;fz/=faceLength;
  if(fx*px+fz*pz<0){fx=-fx;fz=-fz;}
  const difference=Math.atan2(fx*pz-fz*px,fx*px+fz*pz);
  const forgivingAngle=Math.sign(difference)*Math.max(0,Math.abs(difference)-PATH_DEADZONE);
  const cosine=Math.cos(forgivingAngle),sine=Math.sin(forgivingAngle);
  px=fx*cosine-fz*sine;pz=fx*sine+fz*cosine;
  const running=Math.max(0,Math.min(1,runUpPower));
  const top=clamp01(strikeHeight?.top??0),chunk=clamp01(strikeHeight?.chunk??0);
  // Getting under the ball trades forward travel for a steeper pop-up.
  // Keep the turf power penalty at impact; the held swing stays untouched.
  const chunkLoft=club.loft+(78-club.loft)*chunk;
  const extraLoft=Number.isFinite(loftBoost)?Math.max(0,Math.min(20,loftBoost)):0;
  const loft=club.head==='putter'?0:Math.min(82,chunkLoft*ballPhysics.loft+extraLoft)*(1-top*.97);
  const sandPower=club.sandPower??(club.head==='wedge'?.90:club.head==='driver'?.68:club.head==='putter'?.55:.80);
  const qualityPower=(1-top*.42)*(1-chunk*.6)*(1-(1-sandPower)*clamp01(sand));
  const launch=strikeBall(ball,{x:px*speed,z:pz*speed},loft,
    club.transfer*strength*ballPhysics.power*(1+.35*running)*qualityPower,{faceNormal:{x:fx,z:fz},spinScale:club.spinScale*ballPhysics.spin,restitution:Math.min(.85,club.restitution*ballPhysics.bounce),speedLimit:((club.speedLimit??65)+15*running)*qualityPower});
  if(launch&&club.head==='putter'){ball.vy=0;ball.sideSpin=0;ball.shotShape='Putt';}
  if(launch){
    // Snapshot the effect at impact: expiry mid-flight must not suddenly drop
    // the ball. Every new stroke resets it, and putts keep ordinary gravity.
    ball.flightGravityScale=club.head==='putter'||!Number.isFinite(flightGravityScale)?1:Math.max(.35,Math.min(1,flightGravityScale));
    ball.rollResistanceScale=(club.rollResistanceScale??1)*ballPhysics.roll;ball.clubVariant=variant?.id??null;
    ball.ballTypeId=selectedBall.id;ball.windScale=ballPhysics.wind;
    ball.strikeQuality=chunk>.05?'Chunk':top>.05?'Top':'Clean';
    if(ball.strikeQuality!=='Clean')ball.shotShape=ball.strikeQuality;
  }
  return launch;
}
