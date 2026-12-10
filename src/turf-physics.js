export const MAX_DIVOTS=24;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export class TurfCutter {
  constructor(){this.reset();}
  reset(){this.cutting=false;this.clearTime=0;}
  sample({from,to,depth,canStrike,profile,dt,cup,groundHeight=0,forward={x:-1,z:0}}){
    const horizontal=Math.hypot(to.x-from.x,to.z-from.z)/dt;
    const downward=Math.max(0,(from.y-to.y)/dt);
    const speed=Math.hypot(horizontal,downward);
    const touches=canStrike&&depth>.003&&to.y<groundHeight+.035&&speed>.55;
    if(!touches){
      this.clearTime+=dt;
      if(!canStrike||this.clearTime>.07)this.cutting=false;
      return null;
    }
    this.clearTime=0;
    if(this.cutting)return null;
    this.cutting=true;
    const forwardLength=Math.hypot(forward.x,forward.z)||1;
    const dx=horizontal>.05?(to.x-from.x)/(horizontal*dt):forward.x/forwardLength;
    const dz=horizontal>.05?(to.z-from.z)/(horizontal*dt):forward.z/forwardLength;
    const variation=Math.sin(Math.abs(from.x+to.x)*127.1+Math.abs(from.z+to.z)*311.7+profile.faceWidth*71)*43758.5453;
    const noise=variation-Math.floor(variation);
    const length=clamp((.055+speed*.009+depth*.65)*(.8+noise*.35),.045,.28);
    const width=clamp((.035+profile.faceWidth*.28+depth*.25)*(.86+(1-noise)*.24),.04,.13);
    const x=(from.x+to.x)/2+dx*length*.18,z=(from.z+to.z)/2+dz*length*.18;
    if(cup&&(Array.isArray(cup)?cup:[cup]).some(hole=>Math.hypot(x-hole.x,z-hole.z)<hole.radius+length*.55))return null;
    return {x,z,dx,dz,speed,length,width,groundHeight,depth:clamp(.006+depth*.24+downward*.003,.007,.025),heading:Math.atan2(dx,dz),shapeSeed:Math.floor(noise*4294967296)};
  }
}

export function createTurfParticle(impact,index=0){
  const sod=index===0;
  const spread=Math.sin(index*12.9898)*.85;
  const forward=clamp(impact.speed*(sod?.42:.25+index*.035),.65,8);
  const side=sod?0:spread*(.6+impact.speed*.13);
  const size=sod?Math.min(impact.width,impact.length)*.30:.006+(index%4)*.0025;
  return {kind:sod?'sod':'dirt',x:impact.x,y:(impact.groundHeight??0)+.025+impact.depth,z:impact.z,
    vx:impact.dx*forward-impact.dz*side,vy:clamp(.8+Math.sqrt(impact.speed)*.45+impact.depth*9+(sod?0:(index%3)*.3),.9,4.5),vz:impact.dz*forward+impact.dx*side,
    rx:0,ry:impact.heading,rz:0,wx:impact.dz*(3+impact.speed*.3),wy:spread*3,wz:-impact.dx*(3+impact.speed*.3),
    size,width:sod?impact.width*.83:size*2,length:sod?impact.length*.75:size*2,height:sod?impact.depth*.7:size*2,
    age:0,lifetime:sod?24:5+(index%4),cooldown:.16,bounces:0,settled:false};
}

export function stepTurfParticle(particle,dt,wind={x:0,z:0},terrain=null){
  particle.age+=dt;particle.cooldown=Math.max(0,particle.cooldown-dt);
  if(particle.settled)return;
  const drag=Math.exp(-.45*dt);
  particle.vx=(particle.vx+(wind.x??0)*.06*dt)*drag;
  particle.vz=(particle.vz+(wind.z??0)*.06*dt)*drag;
  particle.vy-=9.81*dt;
  particle.x+=particle.vx*dt;particle.y+=particle.vy*dt;particle.z+=particle.vz*dt;
  particle.rx+=particle.wx*dt;particle.ry+=particle.wy*dt;particle.rz+=particle.wz*dt;
  particle.groundHeight=terrain?.height(particle.x,particle.z)??0;
  const floor=particle.groundHeight+turfSupportHeight(particle);
  if(particle.y<floor){
    particle.y=floor;particle.bounces++;
    particle.vy=Math.abs(particle.vy)*.2;particle.vx*=.48;particle.vz*=.48;
    particle.wx*=.35;particle.wz*=.35;particle.wy*=.5;
    if(particle.vy<.28){
      particle.vx=particle.vy=particle.vz=0;particle.wx=particle.wy=particle.wz=0;
      particle.rx=particle.rz=0;particle.settled=true;
      particle.y=particle.groundHeight+particle.height/2+.002;
    }
  }
}

export function turfSupportHeight(particle){
  if(particle.kind!=='sod')return particle.size*1.13+.002;
  // Support the whole tumbling clod, rather than letting a rotated end sink
  // below the grass while its centre reaches the flat resting height.
  const a=Math.cos(particle.rx),b=Math.sin(particle.rx),c=Math.cos(particle.ry),d=Math.sin(particle.ry),e=Math.cos(particle.rz),f=Math.sin(particle.rz);
  return .002+(Math.abs(a*f+b*e*d)*particle.width+Math.abs(a*e-b*f*d)*particle.height+Math.abs(b*c)*particle.length)/2;
}

export function kickTurfParticle(particle,contact){
  if(particle.cooldown>0)return false;
  const rx=contact.velocity.x-particle.vx,ry=contact.velocity.y-particle.vy,rz=contact.velocity.z-particle.vz;
  const closing=rx*contact.normal.x+ry*contact.normal.y+rz*contact.normal.z;
  if(closing<.2)return false;
  particle.x=contact.point.x+contact.normal.x*(particle.size+.002);
  particle.y=Math.max((particle.groundHeight??0)+particle.height/2+.002,contact.point.y+contact.normal.y*(particle.size+.002));
  particle.z=contact.point.z+contact.normal.z*(particle.size+.002);
  particle.vx+=contact.normal.x*closing*1.25;
  particle.vy=Math.max(.3,particle.vy+contact.normal.y*closing*1.25);
  particle.vz+=contact.normal.z*closing*1.25;
  particle.wx+=rz*2;particle.wz-=rx*2;particle.settled=false;particle.cooldown=.12;
  return true;
}
