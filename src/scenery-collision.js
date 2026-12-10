import { BALL_RADIUS } from './physics.js';
import { ROCK_PLANES, PINE_PLANES, treeLeafClumps } from './scenery-shapes.js';
import { rockPlanesFor } from './rock-shapes.js';
import {rockSurfaceAt} from './rock-surface.js';
import {PLAYER_HEIGHT} from './player-proportions.js';
export {rockSurfaceAt} from './rock-surface.js';

const crownCache=new WeakMap();
const obstacleExtent=object=>{
  if(object.kind!=='tree')return Math.hypot(object.rx,object.rz);
  if(!object.importedModel)return 3.6*(object.scale??object.trunkHeight/4.7);
  const {min,max}=object.importedModel.bounds;
  return Math.hypot(Math.max(Math.abs(min.x),Math.abs(max.x)),Math.max(Math.abs(min.z),Math.abs(max.z)))*(object.scale??1);
};

export function createSceneryIndex(objects,cellSize=16){
  const cells=new Map();
  for(const object of objects){
    const extent=obstacleExtent(object);
    for(let z=Math.floor((object.z-extent)/cellSize);z<=Math.floor((object.z+extent)/cellSize);z++){
      for(let x=Math.floor((object.x-extent)/cellSize);x<=Math.floor((object.x+extent)/cellSize);x++){
        const key=`${x},${z}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(object);
      }
    }
  }
  return {queryBounds(from,to=from,radius=0){
    const nearby=new Set();
    for(let z=Math.floor((Math.min(from.z,to.z)-radius)/cellSize);z<=Math.floor((Math.max(from.z,to.z)+radius)/cellSize);z++){
      for(let x=Math.floor((Math.min(from.x,to.x)-radius)/cellSize);x<=Math.floor((Math.max(from.x,to.x)+radius)/cellSize);x++){
        for(const object of cells.get(`${x},${z}`)??[])nearby.add(object);
      }
    }
    return nearby;
  }};
}
function crowns(tree){
  if(!crownCache.has(tree))crownCache.set(tree,treeLeafClumps(tree));
  return crownCache.get(tree);
}

function sphereTime(px,py,pz,dx,dy,dz){
  const c=px*px+py*py+pz*pz-1;if(c<=0)return 0;
  const a=dx*dx+dy*dy+dz*dz,b=2*(px*dx+py*dy+pz*dz),disc=b*b-4*a*c;
  if(a<1e-12||disc<0)return null;
  const time=(-b-Math.sqrt(disc))/(2*a);return time>=0&&time<=1?time:null;
}

function trunkContact(from,to,object,radius){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const r=object.radius+radius,time=sphereTime((from.x-object.x)/r,0,(from.z-object.z)/r,dx/r,0,dz/r);
    if(time===null)return null;
    const y=from.y+dy*time;if(y<object.y-radius||y>object.y+object.trunkHeight+radius)return null;
    let nx=from.x+dx*time-object.x,nz=from.z+dz*time-object.z;
    const length=Math.hypot(nx,nz);if(length<1e-8)return null;nx/=length;nz/=length;
    return {time,kind:'tree',normal:{x:nx,y:0,z:nz},point:{x:object.x+nx*(r+.002),y,z:object.z+nz*(r+.002)}};
}

function crownContact(from,to,object,radius){
  if(object.planes?.length)return facetedContact(from,to,object,radius,object.planes,'leaves',object.y);
  if(object.shape==='pine')return facetedContact(from,to,object,radius,PINE_PLANES,'leaves',object.y);
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const a=object.rotation??0,c=Math.cos(a),s=Math.sin(a);
  const rx=object.rx+radius,ry=object.ry+radius,rz=object.rz+radius;
  const x=from.x-object.x,z=from.z-object.z,cy=object.y;
  const px=(x*c-z*s)/rx,py=(from.y-cy)/ry,pz=(x*s+z*c)/rz;
  const vx=(dx*c-dz*s)/rx,vy=dy/ry,vz=(dx*s+dz*c)/rz;
  const time=sphereTime(px,py,pz,vx,vy,vz);if(time===null)return null;
  let lx=px+vx*time,ly=py+vy*time,lz=pz+vz*time;
  const distance=Math.hypot(lx,ly,lz);if(distance<1e-8)return null;
  lx/=distance;ly/=distance;lz/=distance;
  const nx=lx/rx,ny=ly/ry,nz=lz/rz,length=Math.hypot(nx,ny,nz);
  return {time,kind:'leaves',normal:{x:(nx*c+nz*s)/length,y:ny/length,z:(-nx*s+nz*c)/length},
    point:{x:object.x+lx*rx*c+lz*rz*s,y:cy+ly*ry,z:object.z-lx*rx*s+lz*rz*c}};
}

function facetedContact(from,to,object,radius,planes=ROCK_PLANES,kind='rock',cy=object.y+object.ry*.62){
  const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0);
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const x=from.x-object.x,z=from.z-object.z;
  const px=(x*c-z*s)/object.rx,py=(from.y-cy)/object.ry,pz=(x*s+z*c)/object.rz;
  let enter=0,exit=1,normal=null,closest=-Infinity,insideNormal=null;
  for(const plane of planes){
    const nx=plane.x/object.rx,ny=plane.y/object.ry,nz=plane.z/object.rz;
    const length=Math.hypot(nx,ny,nz),n={x:(nx*c+nz*s)/length,y:ny/length,z:(-nx*s+nz*c)/length};
    const distance=(plane.x*px+plane.y*py+plane.z*pz-plane.constant)/length-radius;
    if(distance>closest){closest=distance;insideNormal=n;}
    const travel=dx*n.x+dy*n.y+dz*n.z;
    if(Math.abs(travel)<1e-10){if(distance>0)return null;continue;}
    const time=-distance/travel;
    if(travel<0){if(time>enter){enter=time;normal=n;}}
    else exit=Math.min(exit,time);
    if(enter>exit)return null;
  }
  if(enter<0||enter>1)return null;
  normal??=insideNormal;
  const correction=closest<=0&&enter===0?-closest+.002:.002;
  return {time:enter,kind,normal,penetration:Math.max(0,-closest),point:{x:from.x+dx*enter+normal.x*correction,
    y:from.y+dy*enter+normal.y*correction,z:from.z+dz*enter+normal.z*correction}};
}

// Match rock facets and the full leafy silhouette, including fast airborne hits.
export function sceneryBallContact(from,to,object,radius=BALL_RADIUS){
  if(object.kind!=='tree')return facetedContact(from,to,object,radius,rockPlanesFor(object));
  let nearest=trunkContact(from,to,object,radius);
  for(const crown of crowns(object)){
    const contact=crownContact(from,to,crown,radius);
    if(contact&&(!nearest||contact.time<nearest.time))nearest=contact;
  }
  return nearest;
}

// A buried bottom face must never push the ball down into the terrain. Find
// the shortest sideways exit instead, including balls that have already stopped.
function clearRockOverlap(ball,object,terrain){
  if(aboveSupportedRock(ball,object))return false;
  const contact=sceneryBallContact(ball,ball,object);
  if(!contact||contact.penetration<.0005)return false;
  let n=contact.normal,point=contact.point;
  const floor=terrain?.height(ball.x,ball.z)??0;
  if(n.y<-.1&&ball.y<=floor+BALL_RADIUS+.08){
    const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0),cy=object.y+object.ry*.62;
    let depth=Infinity;
    for(const plane of rockPlanesFor(object)){
      const lx=plane.x/object.rx,ly=plane.y/object.ry,lz=plane.z/object.rz,length=Math.hypot(lx,ly,lz);
      const nx=(lx*c+lz*s)/length,ny=ly/length,nz=(-lx*s+lz*c)/length,horizontal=Math.hypot(nx,nz);
      if(horizontal<.25)continue;
      const distance=nx*(ball.x-object.x)+ny*(ball.y-cy)+nz*(ball.z-object.z)-plane.constant/length-BALL_RADIUS;
      const escape=-distance/horizontal;
      if(escape<depth){depth=escape;n={x:nx/horizontal,y:0,z:nz/horizontal};}
    }
    if(!Number.isFinite(depth))return false;
    point={x:ball.x+n.x*(depth+.008),y:ball.y,z:ball.z+n.z*(depth+.008)};
  }
  ball.x=point.x;ball.z=point.z;ball.groundHeight=terrain?.height(ball.x,ball.z)??0;
  ball.y=Math.max(ball.groundHeight+BALL_RADIUS,point.y);
  const closing=ball.vx*n.x+ball.vy*n.y+ball.vz*n.z;
  if(closing<0){ball.vx-=n.x*closing*1.52;ball.vy-=n.y*closing*1.52;ball.vz-=n.z*closing*1.52;}
  if(n.y<.6){
    const outward=ball.vx*n.x+ball.vy*n.y+ball.vz*n.z,kick=Math.max(0,.45-outward);
    ball.vx+=n.x*kick;ball.vz+=n.z*kick;ball.moving=true;
  }
  ball.terrainGrounded=false;return true;
}

function aboveSupportedRock(ball,object){
  if(!ball.rockSupport)return false;
  const surface=rockSurfaceAt(object,ball.x,ball.z);
  return surface&&surface.ny>.2&&ball.y>=surface.height+BALL_RADIUS/surface.ny-.015;
}

export function resolveSceneryBall(ball,from,objects,terrain,dt){
  if(ball.inCup||ball.onTee||ball.inWater)return false;
  let nearest=null;
  for(const object of ball.moving?(objects.queryBounds?.(from,ball,BALL_RADIUS)??objects):[]){
    const extent=obstacleExtent(object);
    if(object.x<Math.min(from.x,ball.x)-extent-BALL_RADIUS||object.x>Math.max(from.x,ball.x)+extent+BALL_RADIUS
      ||object.z<Math.min(from.z,ball.z)-extent-BALL_RADIUS||object.z>Math.max(from.z,ball.z)+extent+BALL_RADIUS)continue;
    if(object.kind==='rock'&&aboveSupportedRock(ball,object))continue;
    const contact=sceneryBallContact(from,ball,object);if(!contact)continue;
    const n=contact.normal,closing=ball.vx*n.x+ball.vy*n.y+ball.vz*n.z;
    if(closing>=0||nearest&&contact.time>=nearest.time)continue;
    nearest={...contact,object};
  }
  let changed=false;
  if(nearest){
    const n=nearest.normal,closing=ball.vx*n.x+ball.vy*n.y+ball.vz*n.z;
    if(nearest.kind==='rock'&&n.y>.2)ball.rockSupport=nearest.object;
    const leaves=nearest.kind==='leaves',retention=leaves?.62:.78,rebound=leaves?.22:nearest.kind==='rock'?.52:.46;
    ball.vx=(ball.vx-n.x*closing)*retention-n.x*closing*rebound;
    ball.vy=(ball.vy-n.y*closing)*retention-n.y*closing*rebound;
    ball.vz=(ball.vz-n.z*closing)*retention-n.z*closing*rebound;
    const horizontal=Math.hypot(n.x,n.z),floor=terrain?.height(nearest.point.x,nearest.point.z)??0;
    if(nearest.kind==='rock'&&horizontal>.5&&nearest.point.y<floor+BALL_RADIUS+.12){
      const nx=n.x/horizontal,nz=n.z/horizontal,kick=Math.max(0,.45-ball.vx*nx-ball.vz*nz);
      ball.vx+=nx*kick;ball.vz+=nz*kick;
    }
    const remaining=dt*(1-nearest.time);
    ball.x=nearest.point.x+n.x*.002+ball.vx*remaining;ball.z=nearest.point.z+n.z*.002+ball.vz*remaining;
    ball.groundHeight=terrain?.height(ball.x,ball.z)??0;
    ball.y=Math.max(ball.groundHeight+BALL_RADIUS,nearest.point.y+n.y*.002+ball.vy*remaining);
    ball.sideSpin*=.5;ball.terrainGrounded=false;ball.onTee=false;
    changed=true;
  }
  // Ground clamping, adjacent rocks and an already stationary ball can all
  // leave a shallow overlap after the swept hit. Resolve those independently.
  for(let pass=0;pass<4;pass++){
    let moved=false;
    for(const object of objects.queryBounds?.(ball,ball,BALL_RADIUS)??objects){
      if(object.kind!=='rock')continue;
      const extent=obstacleExtent(object)+BALL_RADIUS;
      if(Math.abs(ball.x-object.x)>extent||Math.abs(ball.z-object.z)>extent)continue;
      moved=clearRockOverlap(ball,object,terrain)||moved;
    }
    changed=moved||changed;if(!moved)break;
  }
  if(changed&&Math.hypot(ball.vx,ball.vy,ball.vz)>.03)ball.moving=true;
  return changed;
}

function separateRockPlayer(position,object,radius){
  const top=rockSurfaceAt(object,position.x,position.z);
  if(top&&position.y>=top.height-.025)return false;
  const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0),cy=object.y+object.ry*.62;
  let penetration=Infinity,pushX=0,pushZ=0;
  for(const plane of rockPlanesFor(object)){
    const lx=plane.x/object.rx,ly=plane.y/object.ry,lz=plane.z/object.rz,length=Math.hypot(lx,ly,lz);
    const nx=(lx*c+lz*s)/length,ny=ly/length,nz=(-lx*s+lz*c)/length;
    // The lower end of a player capsule clears sloping edges more naturally
    // than treating every rock as a full-height elliptical wall.
    const y=position.y+(ny>=0?radius:PLAYER_HEIGHT-radius);
    const distance=nx*(position.x-object.x)+ny*(y-cy)+nz*(position.z-object.z)-plane.constant/length-radius;
    if(distance>=0)return false;
    const horizontal=Math.hypot(nx,nz);if(horizontal<1e-6)continue;
    const depth=-distance/horizontal;
    if(depth<penetration){penetration=depth;pushX=nx/horizontal;pushZ=nz/horizontal;}
  }
  if(!Number.isFinite(penetration))return false;
  position.x+=pushX*(penetration+.002);position.z+=pushZ*(penetration+.002);return true;
}

export function separateSceneryPlayer(position,objects,radius=.28){
  let moved=false;
  for(const object of objects.queryBounds?.(position,position,radius)??objects){
    if(object.kind==='rock'){
      moved=separateRockPlayer(position,object,radius)||moved;continue;
    }
    if(position.y>object.y+(object.kind==='tree'?object.trunkHeight:object.ry*1.62))continue;
    const a=object.kind==='tree'?0:object.rotation??0,c=Math.cos(a),s=Math.sin(a);
    const rx=(object.kind==='tree'?object.radius:object.rx)+radius,rz=(object.kind==='tree'?object.radius:object.rz)+radius;
    const x=position.x-object.x,z=position.z-object.z,lx=x*c-z*s,lz=x*s+z*c;
    const distance=Math.hypot(lx/rx,lz/rz);if(distance>=1)continue;
    const nx=distance>1e-8?lx/distance:rx,nz=distance>1e-8?lz/distance:0;
    position.x=object.x+nx*c+nz*s;position.z=object.z-nx*s+nz*c;moved=true;
  }
  return moved;
}
