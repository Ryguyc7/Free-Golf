export const FLAT_SLOPE_PERCENT=.2;
export const FLOW_TRACK_LENGTH=1.3;

export function sampleSlope(terrain,x,z){
  const surface=terrain.sample?.(x,z);
  const gx=surface?.slopeX??((terrain.height(x+.2,z)-terrain.height(x-.2,z))/.4);
  const gz=surface?.slopeZ??((terrain.height(x,z+.2)-terrain.height(x,z-.2))/.4);
  const magnitude=Math.hypot(gx,gz),slope=magnitude*100;
  return {gx,gz,slope,dx:magnitude?-gx/magnitude:0,dz:magnitude?-gz/magnitude:0,
    speed:slope<FLAT_SLOPE_PERCENT?0:Math.min(.85,.14+slope*.06)};
}

export function downhillArrow(slope,viewDirection){
  if(slope.slope<FLAT_SLOPE_PERCENT)return '';
  const heading=Math.hypot(viewDirection.x,viewDirection.z);
  const fx=heading?viewDirection.x/heading:0,fz=heading?viewDirection.z/heading:-1;
  const right=slope.dx*-fz+slope.dz*fx,forward=slope.dx*fx+slope.dz*fz;
  const index=(Math.round(Math.atan2(right,forward)/(Math.PI/4))+8)%8;
  return ['↑','↗','→','↘','↓','↙','←','↖'][index];
}

// Follow the real gradient through triangle boundaries and stop at local minima.
export function createFlowTrack(terrain,x,z){
  const start=sampleSlope(terrain,x,z),points=[[x,terrain.height(x,z),z]],segments=12;
  for(let i=1;i<=segments;i++){
    const direction=sampleSlope(terrain,x,z),height=terrain.height(x,z);
    let length=direction.speed?FLOW_TRACK_LENGTH/segments:0,nx=x,nz=z;
    for(let attempt=0;attempt<6;attempt++){
      nx=x+direction.dx*length;nz=z+direction.dz*length;
      if(terrain.height(nx,nz)<=height+1e-8)break;
      length*=.5;nx=x;nz=z;
    }
    x=nx;z=nz;points.push([x,terrain.height(x,z),z]);
  }
  const phase=Math.sin(x*127.1+z*311.7)*43758.5453;
  return {points,speed:start.speed,offset:phase-Math.floor(phase)};
}

export function flowPoint(track,time){
  const progress=(track.offset+time*track.speed/FLOW_TRACK_LENGTH)%1;
  const scaled=progress*(track.points.length-1),index=Math.floor(scaled),fraction=scaled-index;
  const a=track.points[index],b=track.points[Math.min(index+1,track.points.length-1)];
  const fade=t=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v);};
  return {x:a[0]+(b[0]-a[0])*fraction,z:a[2]+(b[2]-a[2])*fraction,
    alpha:track.speed?fade(progress/.12)*fade((1-progress)/.12):.4};
}
