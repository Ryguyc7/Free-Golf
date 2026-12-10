import { BALL_RADIUS, BALL_OFFSET_Z, FIXED_STEP } from './physics.js';

export const CUP = Object.freeze({ x: -80, z: BALL_OFFSET_Z, radius: .16, depth: .38, poleRadius: .018, poleHeight: 2.8 });

function closestPoint(from, to, cup) {
  const dx=to.x-from.x,dz=to.z-from.z,lengthSq=dx*dx+dz*dz;
  const t=lengthSq?Math.max(0,Math.min(1,((cup.x-from.x)*dx+(cup.z-from.z)*dz)/lengthSq)):0;
  const x=from.x+dx*t,z=from.z+dz*t;
  return {x,z,y:from.y+(to.y-from.y)*t,distance:Math.hypot(x-cup.x,z-cup.z)};
}

export function flagstickContact(from, to, cup = CUP) {
  if(cup.flagRemoved)return null;
  const base=cup.y??0;
  const radius=cup.poleRadius+BALL_RADIUS;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const px=from.x-cup.x,pz=from.z-cup.z;
  let first=null;
  const keep=(t,nx,ny,nz,x,y,z)=>{
    if(t>=0&&t<=1&&(!first||t<first.t))first={t,nx,ny,nz,x,y,z};
  };
  // Sweep the whole travelled segment against the expanded cylinder. The
  // entry point supplies the true glancing normal, even on very fast shots.
  const a=dx*dx+dz*dz,b=2*(px*dx+pz*dz),c=px*px+pz*pz-radius*radius;
  if(a>1e-12){
    const discriminant=b*b-4*a*c;
    if(discriminant>=0){
      const t=c<=0?0:(-b-Math.sqrt(discriminant))/(2*a);
      const y=from.y+dy*t;
      if(t>=0&&t<=1&&y>=base&&y<=base+cup.poleHeight){
        let nx=px+dx*t,nz=pz+dz*t;
        const length=Math.hypot(nx,nz);
        if(length>1e-8){nx/=length;nz/=length;}
        else{nx=-dx/Math.sqrt(a);nz=-dz/Math.sqrt(a);}
        keep(t,nx,0,nz,cup.x+nx*radius,y,cup.z+nz*radius);
      }
    }
  }
  // Rounded end caps also catch a ball descending onto the top of the pole.
  const lengthSq=a+dy*dy;
  if(lengthSq>1e-12){
    for(const capY of [base,base+cup.poleHeight]){
      const py=from.y-capY;
      const capB=2*(px*dx+py*dy+pz*dz),capC=px*px+py*py+pz*pz-radius*radius;
      const discriminant=capB*capB-4*lengthSq*capC;
      if(discriminant<0)continue;
      const t=capC<=0?0:(-capB-Math.sqrt(discriminant))/(2*lengthSq);
      const y=from.y+dy*t;
      if(t<0||t>1||(capY===base?y>base:y<base+cup.poleHeight))continue;
      let nx=px+dx*t,ny=y-capY,nz=pz+dz*t;
      const length=Math.hypot(nx,ny,nz);
      if(length<1e-8)continue;
      nx/=length;ny/=length;nz/=length;
      keep(t,nx,ny,nz,cup.x+nx*radius,capY+ny*radius,cup.z+nz*radius);
    }
  }
  return first;
}

export function interactWithCup(ball, previous, cup = CUP, dt = FIXED_STEP) {
  if (ball.inCup) return null;
  const base=cup.y??0;
  const contact=closestPoint(previous,ball,cup);
  const captureRadius=cup.radius-BALL_RADIUS*.45;
  const speed=Math.hypot(ball.vx,ball.vz);
  const speedLimit=1.3+2*Math.max(0,1-contact.distance/captureRadius);
  // The rounded inner lip lets a gently rolling ball tip in even when its
  // center only just overlaps the opening. Keep fast lip-outs and flyovers.
  const onRoundedLip=contact.distance>=captureRadius&&contact.distance<cup.radius-BALL_RADIUS*.05&&speed<=.75;
  const canDrop=(contact.distance<captureRadius&&speed<=speedLimit)||onRoundedLip;
  if(canDrop && contact.y<=base+BALL_RADIUS+.04 && contact.y>=base-.1 && (previous.vy<=.5 || ball.vy<=.5)){
    const offset=Math.hypot(contact.x-cup.x,contact.z-cup.z);
    const restRadius=cup.flagRemoved?0:cup.poleRadius+BALL_RADIUS+.003;
    ball.x=contact.x;ball.z=contact.z;ball.y=base+BALL_RADIUS;ball.cupId=cup.id??1;
    const tangentSpeed=offset>.001?((contact.x-cup.x)*ball.vz-(contact.z-cup.z)*ball.vx)/offset:0;
    const glancing=offset>cup.radius*.45&&Math.abs(tangentSpeed)>.15;
    ball.cupLipDuration=onRoundedLip?.18:glancing?.24:0;
    ball.cupLipStartAngle=Math.atan2(contact.z-cup.z,contact.x-cup.x);
    ball.cupLipStartRadius=offset;ball.cupLipRestRadius=restRadius;
    ball.cupLipSweep=glancing?Math.max(-1.3,Math.min(1.3,tangentSpeed*ball.cupLipDuration/Math.max(.04,(offset+restRadius)*.5))):0;
    const endAngle=ball.cupLipStartAngle+ball.cupLipSweep;
    ball.cupTargetX=cup.x+Math.cos(endAngle)*restRadius;
    ball.cupTargetZ=cup.z+Math.sin(endAngle)*restRadius;
    ball.vx=ball.vy=ball.vz=ball.sideSpin=0;
    ball.inCup=true;ball.holed=false;ball.cupTime=0;ball.moving=true;
    return 'captured';
  }
  const pin=flagstickContact(previous,ball,cup);
  if(pin){
    const {nx,ny,nz}=pin;
    const approach=ball.vx*nx+ball.vy*ny+ball.vz*nz;
    if(approach<0){
      ball.poleImpactSpeed=-approach;
      ball.vx-=1.45*approach*nx;ball.vy-=1.45*approach*ny;ball.vz-=1.45*approach*nz;
      ball.x=pin.x+nx*.002;ball.y=Math.max((ball.groundHeight??base)+BALL_RADIUS,pin.y+ny*.002);ball.z=pin.z+nz*.002;
      ball.sideSpin*=.8;ball.moving=true;
      return 'pole';
    }
  }
  if(contact.distance<cup.radius)deflectFromLip(ball,previous,cup,dt);
  return null;
}

function deflectFromLip(ball,previous,cup,dt){
  // The edge only changes a roll whose centre actually enters the opening.
  // Sample the travelled segment so fast glancing rolls cannot skip the lip.
  // Its inward support force turns the velocity; friction removes energy.
  // Outside misses and airborne flyovers receive no attraction toward the cup.
  const speed=Math.hypot(ball.vx,ball.vz);
  if(speed<.001||dt<=0)return;
  const steps=Math.min(16,Math.max(1,Math.ceil(Math.hypot(ball.x-previous.x,ball.z-previous.z)/(BALL_RADIUS*.25))));
  const base=cup.y??0,substep=dt/steps;
  for(let i=0;i<steps;i++){
    const t=(i+.5)/steps,x=previous.x+(ball.x-previous.x)*t-cup.x,z=previous.z+(ball.z-previous.z)*t-cup.z;
    const y=previous.y+(ball.y-previous.y)*t;
    const distance=Math.hypot(x,z);
    if(distance<.001||distance>=cup.radius||y>base+BALL_RADIUS+.015||y<base-.1||Math.abs(ball.vy)>.5)continue;
    const overlap=Math.min(1,(cup.radius-distance)/BALL_RADIUS);
    const currentSpeed=Math.hypot(ball.vx,ball.vz);
    const tangent=(x*ball.vz-z*ball.vx)/distance;
    // Centred hard putts run across; glancing shots turn along the inner edge.
    const turn=Math.max(-.12,Math.min(.12,9.81*overlap*tangent/(currentSpeed*currentSpeed)*substep));
    const cosine=Math.cos(turn),sine=Math.sin(turn),vx=ball.vx;
    const retention=Math.exp(-overlap*2.5*substep);
    ball.vx=(vx*cosine-ball.vz*sine)*retention;
    ball.vz=(vx*sine+ball.vz*cosine)*retention;
  }
}

export function stepCupBall(ball, dt, cup = CUP) {
  if(!ball.inCup || ball.holed)return false;
  ball.cupTime+=dt;
  const lipDuration=ball.cupLipDuration??0,lipDepth=lipDuration?cup.radius*.20:0;
  if(lipDuration&&ball.cupTime<lipDuration){
    const t=ball.cupTime/lipDuration,ease=t*t*(3-2*t);
    const radius=ball.cupLipStartRadius+(ball.cupLipRestRadius-ball.cupLipStartRadius)*ease;
    const angle=ball.cupLipStartAngle+ball.cupLipSweep*ease;
    ball.x=cup.x+Math.cos(angle)*radius;
    ball.z=cup.z+Math.sin(angle)*radius;
    ball.y=(cup.y??0)+BALL_RADIUS-lipDepth*ease;
    return false;
  }
  const blend=1-Math.exp(-10*dt);
  ball.x+=(ball.cupTargetX-ball.x)*blend;
  ball.z+=(ball.cupTargetZ-ball.z)*blend;
  const bottom=(cup.y??0)-cup.depth+BALL_RADIUS;
  const fallTime=Math.max(0,ball.cupTime-lipDuration);
  ball.y=Math.max(bottom,(cup.y??0)+BALL_RADIUS-lipDepth-4.905*fallTime*fallTime);
  if(ball.y===bottom){
    ball.holed=true;ball.moving=false;
    ball.vx=ball.vy=ball.vz=ball.sideSpin=0;
    return true;
  }
  return false;
}
