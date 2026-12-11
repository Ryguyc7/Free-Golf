import {grassSurfaceWeights,teeBoxWeight} from './grass-surface.js';
import {applyCliffRough} from './cliff-rough.js';
import {createFairwayMowing} from './fairway-mowing.js';
import {routeDistance} from './course-surfaces.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const minimapIsOverview=course=>course.mapId==='island'&&!course.round;

export function minimapOutline(course,hole=course.holes[0]){
  const tee=hole.tee??{x:0,z:-1.25},dx=hole.x-tee.x,dz=hole.z-tee.z,length=Math.hypot(dx,dz)||1;
  const index=Math.max(0,course.holes.indexOf(hole));
  // Practice holes use the exact bent corridor from the turf mask, too.
  const route=hole.route?.length?hole.route:Array.from({length:33},(_,i)=>{
    const t=i/32,bend=Math.sin(t*Math.PI)*Math.sin(t*Math.PI*2+index*1.7)*2.5;
    return {x:tee.x+dx*t-dz/length*bend,z:tee.z+dz*t+dx/length*bend};
  });
  const radius=(hole.width??6)+7,extras=[];
  for(const [kind,hazards] of [['sand',course.terrain.bunkers??[]],['water',course.terrain.ponds??[]]])for(const hazard of hazards){
    if(hazard.hole!==undefined&&hazard.hole!==hole.id)continue;
    const reach=Math.max(hazard.rx,hazard.rz);
    if(routeDistance(hazard.x,hazard.z,route)>radius+reach)continue;
    const skirt=kind==='water'?6:3;
    extras.push({x:hazard.x,z:hazard.z,rx:hazard.rx*1.15+skirt,rz:hazard.rz*1.15+skirt,rotation:hazard.rotation??0});
  }
  const {terrain,waterLevel}=course;
  if(Number.isFinite(waterLevel)&&terrain.coastRadius&&terrain.landHeight){
    // Fit the actual landmass. The former tee-to-green corridor discarded
    // the playground's other five holes and all of the surrounding forest.
    const points=[],half=terrain.size/2,step=terrain.size/64;
    for(let z=-half;z<=half;z+=step)for(let x=-half;x<=half;x+=step){
      if(terrain.coastRadius(x,z)>1.08)continue;
      for(const sx of [-1,1])for(const sz of [-1,1])points.push({x:x+sx*step,z:z+sz*step});
    }
    if(points.length)return {kind:'island',route,radius,extras,points,terrain,waterLevel};
  }
  return {route,radius,extras};
}

export function minimapCoverage(point,outline,edgeWidth=1){
  if(outline.kind==='island'){
    if(outline.terrain.coastRadius(point.x,point.z)>1.15)return 0;
    // landHeight includes the coast but excludes pond carving. Interior
    // ponds stay visible; only the ocean outside the island is cut away.
    const height=outline.terrain.landHeight(point.x,point.z)-outline.waterLevel;
    const t=clamp(.5+height/Math.max(.2,edgeWidth*.5),0,1);return t*t*(3-2*t);
  }
  const ripple=.45*Math.sin(point.x*.15+point.z*.07)+.3*Math.sin(point.z*.29-point.x*.08);
  let distance=outline.radius+ripple-routeDistance(point.x,point.z,outline.route);
  for(const area of outline.extras){
    const dx=point.x-area.x,dz=point.z-area.z,c=Math.cos(area.rotation),s=Math.sin(area.rotation);
    const r=Math.hypot((dx*c-dz*s)/area.rx,(dx*s+dz*c)/area.rz);
    distance=Math.max(distance,(1-r)*Math.min(area.rx,area.rz));
  }
  const t=clamp(.5+distance/Math.max(.01,edgeWidth),0,1);return t*t*(3-2*t);
}

// Rotate the course, rather than stretching a north-up map into a narrow HUD:
// the selected tee is below its green and all geometry keeps its true scale.
export function minimapFrame(course,hole=course.holes[0],aspect=192/352){
  if(minimapIsOverview(course))hole=course.holes.reduce((farther,next)=>
    Math.hypot(next.x,next.z+1.25)>Math.hypot(farther.x,farther.z+1.25)?next:farther,hole);
  const tee=hole.tee??{x:0,z:-1.25},dx=hole.x-tee.x,dz=hole.z-tee.z,length=Math.hypot(dx,dz)||1;
  const forward={x:dx/length,z:dz/length},right={x:-forward.z,z:forward.x};
  if(Math.hypot(dx,dz)<.01){forward.x=0;forward.z=-1;right.x=1;right.z=0;}
  const outline=minimapOutline(course,hole),points=[];
  // Fit the complete rounded outline, not just the centreline. This includes
  // both end caps and full nearby hazards, with space around every outer edge.
  if(outline.kind==='island')points.push(...outline.points);
  else for(const p of outline.route)for(let i=0;i<16;i++)points.push({x:p.x+Math.cos(i*Math.PI/8)*(outline.radius+1),z:p.z+Math.sin(i*Math.PI/8)*(outline.radius+1)});
  if(outline.kind!=='island')for(const area of outline.extras)for(let i=0;i<32;i++){
    const u=Math.cos(i*Math.PI/16)*area.rx,v=Math.sin(i*Math.PI/16)*area.rz,c=Math.cos(area.rotation),s=Math.sin(area.rotation);
    points.push({x:area.x+u*c+v*s,z:area.z-u*s+v*c});
  }
  let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;
  for(const p of points){
    const u=p.x*right.x+p.z*right.z,v=-(p.x*forward.x+p.z*forward.z);
    minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,v);maxV=Math.max(maxV,v);
  }
  const padding=Math.max(6,(maxV-minV)*.035),centerU=(minU+maxU)/2,centerV=(minV+maxV)/2;
  const height=Math.max(70,maxV-minV+padding*2,(maxU-minU+padding*2)/aspect),width=height*aspect;
  return {forward,right,centerU,centerV,width,height,tee,holeId:hole.id,outline};
}

export function minimapProject(point,frame,width=192,height=352,{clampToEdge=false,inset=8}={}){
  const u=point.x*frame.right.x+point.z*frame.right.z-frame.centerU;
  const v=-(point.x*frame.forward.x+point.z*frame.forward.z)-frame.centerV;
  const x=(u/frame.width+.5)*width,y=(v/frame.height+.5)*height;
  const outside=x<inset||x>width-inset||y<inset||y>height-inset;
  return {x:clampToEdge?clamp(x,inset,width-inset):x,y:clampToEdge?clamp(y,inset,height-inset):y,outside};
}

export function minimapWorld(x,y,frame,width=192,height=352){
  const u=(x/width-.5)*frame.width+frame.centerU,v=(y/height-.5)*frame.height+frame.centerV;
  return {x:frame.right.x*u-frame.forward.x*v,z:frame.right.z*u-frame.forward.z*v};
}

export function minimapDirection(x,z,frame){
  return {x:x*frame.right.x+z*frame.right.z,y:-(x*frame.forward.x+z*frame.forward.z)};
}

const blend=(a,b,t)=>a.map((value,i)=>value+(b[i]-value)*clamp(t,0,1));
const rough=[61,101,48],fairway=[118,158,68],green=[163,191,100],sand=[211,184,125],stone=[114,111,103];

export function minimapSurface(course,x,z,mowing=createFairwayMowing(course.holes)){
  const {terrain}=course,surface=terrain.sample(x,z),height=surface.height;
  if(Number.isFinite(course.waterLevel)&&height<=course.waterLevel){
    const depth=course.waterLevel-height;
    return {kind:'water',color:blend([98,173,161],[30,104,118],depth/5)};
  }
  const tee=terrain.fairwayOnly?teeBoxWeight(x,z):0;
  const weights=terrain.fairwayOnly?{rough:0,fairway:1-tee,green:tee}:grassSurfaceWeights(x,z,course.holes,terrain.fairwayEnd);
  applyCliffRough(weights,x,z,terrain);
  const sandWeight=terrain.sandWeight?.(x,z)??0;
  let color=blend(rough,fairway,weights.fairway);color=blend(color,green,weights.green);color=blend(color,sand,sandWeight);
  // Expose the same steep, bare banks as stone. Level turf and putting greens
  // remain grassy; no shadow or second scene is needed to show the relief.
  const rock=clamp((.82-surface.ny)/.30,0,1)*(1-weights.green)*(1-sandWeight);
  color=blend(color,stone,rock);
  const shade=clamp(.81+.19*surface.ny+.15*surface.nx-.12*surface.nz,.65,1.12);
  const grain=1+.018*Math.sin(x*1.7+z*.7)*Math.cos(z*1.3-x*.4);
  const stripe=mowing.shade(x,z,weights.fairway);
  return {kind:rock>.5?'rock':sandWeight>.5?'sand':weights.green>.5?'green':weights.fairway>.5?'fairway':'rough',
    color:color.map(channel=>clamp(Math.round(channel*shade*grain*stripe),0,255))};
}

export async function bakeMinimap(course,hole,{width=192,height=352,yieldWork=()=>Promise.resolve(),cancelled=()=>false,now=()=>performance.now(),budgetMs=3}={}){
  const frame=minimapFrame(course,hole,width/height),pixels=new Uint8ClampedArray(width*height*4),mowing=createFairwayMowing(course.holes);
  let start=now();
  for(let row=0;row<height;row++){
    if(cancelled())return null;
    for(let col=0;col<width;col++){
      const p=minimapWorld(col+.5,row+.5,frame,width,height),offset=(row*width+col)*4;
      const coverage=minimapCoverage(p,frame.outline,frame.width/width*1.1);
      if(coverage<=0)continue;
      const sample=minimapSurface(course,p.x,p.z,mowing);
      pixels.set(sample.color,offset);pixels[offset+3]=Math.round(coverage*255);
    }
    if(now()-start>=budgetMs){await yieldWork();start=now();}
  }
  return {frame,pixels,width,height};
}

export function minimapScale(frame,width=192){
  const meters=frame.width*.30,power=10**Math.floor(Math.log10(meters)),normalized=meters/power;
  const length=(normalized>=5?5:normalized>=2?2:1)*power;
  return {meters:length,pixels:length/frame.width*width};
}
