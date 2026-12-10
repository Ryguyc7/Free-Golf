export const COURSE_MAPS={
  fairway:{name:'Infinite Fairway',scenery:false},
  island:{name:'Island Course',scenery:true},
  course18:{name:'18 Hole Course',scenery:true},
};
export const ISLAND_WATER_LEVEL=-6.5;
export function courseMapId(id){return Object.hasOwn(COURSE_MAPS,id)?id:'island';}

export function islandRadius(x,z,seed=1){
  const dx=(x+105)/215,dz=z/124,angle=Math.atan2(dz,dx),phase=(seed%1009)*.006;
  return Math.hypot(dx,dz)/(1+.065*Math.sin(angle*3+phase)+.035*Math.sin(angle*7-phase));
}

export function ballTouchesWater(ball,terrain,level){
  return Number.isFinite(level)&&!ball.inCup&&ball.y<=level+.065
    &&terrain.height(ball.x,ball.z)<level;
}

export const WATER_DROP_CLEARANCE=2;

export function dryDropPosition(splash,terrain,level,{fallback:previousPosition,obstacles=null}={}){
  const tee=terrain.tees?.[0],fallback=previousPosition??tee??{x:0,z:-1.25};
  if(!splash||!Number.isFinite(splash.x)||!Number.isFinite(splash.z))splash={x:fallback.x,z:fallback.z};
  if(!Number.isFinite(level))return {x:splash.x,z:splash.z};
  const safe=(x,z)=>{
    if(!groundPlacementAllowed(terrain,x,z,{radius:WATER_DROP_CLEARANCE,maxSlope:20,waterLevel:level}))return false;
    // A safe bank must also have space for the golfer beside the ball.
    const nearby=obstacles?.queryBounds?.({x,z},{x,z},WATER_DROP_CLEARANCE)??obstacles??[];
    for(const object of nearby){
      const radius=object.kind==='tree'?Math.max(.35,object.radius??0):Math.hypot(object.rx??0,object.rz??0);
      if(Math.hypot(object.x-x,object.z-z)<radius+WATER_DROP_CLEARANCE)return false;
    }
    return true;
  };
  if(safe(splash.x,splash.z))return {x:splash.x,z:splash.z};
  let best=null,bestDistance=Infinity;
  const consider=(x,z)=>{
    const distance=(x-splash.x)**2+(z-splash.z)**2;
    if(distance<bestDistance&&safe(x,z)){best={x,z};bestDistance=distance;}
  };
  consider(fallback.x,fallback.z);
  if(tee)consider(tee.x,tee.z);
  // Search the whole terrain so bays and curved shores choose the nearest
  // bank, rather than the original shot position or the island centre.
  const half=(terrain.size??1024)/2;
  for(let z=-half;z<=half;z+=8)for(let x=-half;x<=half;x+=8)consider(x,z);
  if(!best)return null;
  // Refine only around the winning bank, down to roughly a hand's width.
  for(const [radius,step] of [[8,1],[1,.125]]){
    const centre={...best};
    for(let z=centre.z-radius;z<=centre.z+radius;z+=step){
      for(let x=centre.x-radius;x<=centre.x+radius;x+=step)consider(x,z);
    }
  }
  return best;
}
import {groundPlacementAllowed} from './ground-placement.js';

