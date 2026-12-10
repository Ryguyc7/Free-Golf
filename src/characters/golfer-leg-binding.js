import * as THREE from 'three';
import { golferModelHeight } from '../player-proportions.js';
const surfaceBindings=new WeakMap();
const legChains=[0,1].map(side=>Array.from({length:12},(_,j)=>30+side*12+j));

// Transfer the skin's weights at the nearest surface point, including the
// bend around a seated thigh. Matching only vertex height lets cuffs drift
// when two neighbouring bone segments bend in different directions.
export function bodySurfaceInfluences(point,geometry){
  let surface=surfaceBindings.get(geometry);
  if(!surface){
    const p=geometry.attributes.position,index=geometry.index.array,bins=new Map(),triangles=[];
    for(let i=0;i<index.length;i+=3){
      const ids=[index[i],index[i+1],index[i+2]],vertices=ids.map(j=>new THREE.Vector3().fromBufferAttribute(p,j));
      const min=new THREE.Vector3(Infinity,Infinity,Infinity),max=min.clone().negate();
      for(const v of vertices){min.min(v);max.max(v);}
      const record={ids,min,max,triangle:new THREE.Triangle(...vertices)};triangles.push(record);
      for(let y=Math.floor(min.y/.04);y<=Math.floor(max.y/.04);y++){
        if(!bins.has(y))bins.set(y,[]);bins.get(y).push(record);
      }
    }
    surface={bins,triangles,cache:new Map(),query:new THREE.Vector3(),closest:new THREE.Vector3()};surfaceBindings.set(geometry,surface);
  }
  const key=point.toArray().map(n=>n.toFixed(6)).join(',');if(surface.cache.has(key))return surface.cache.get(key);
  const query=surface.query.copy(point);for(const axis of ['x','y','z'])query[axis]=Math.round(query[axis]*1e6)/1e6;
  const bin=Math.floor(query.y/.04),nearby=new Set();
  for(let y=bin-1;y<=bin+1;y++)for(const record of surface.bins.get(y)??[])nearby.add(record);
  let nearest=null,distance=Infinity;const bary=new THREE.Vector3();
  for(const record of nearby.size?nearby:surface.triangles){
    let bound=0;for(const axis of ['x','y','z'])bound+=Math.max(record.min[axis]-query[axis],0,query[axis]-record.max[axis])**2;
    if(bound>=distance)continue;
    record.triangle.closestPointToPoint(query,surface.closest);const d=query.distanceToSquared(surface.closest);
    if(d<distance){distance=d;nearest=record;record.triangle.getBarycoord(surface.closest,bary);}
  }
  const influences=new Map(),indices=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
  for(let corner=0;corner<3;corner++)for(let j=0;j<4;j++){
    const id=nearest.ids[corner],bone=indices.array[id*4+j],weight=weights.array[id*4+j]*bary.getComponent(corner);
    influences.set(bone,(influences.get(bone)??0)+weight);
  }
  surface.cache.set(key,influences);return influences;
}

// Skin and shorts use the same continuous blend along each leg. Keeping
// independent cloth weights made cuffs slide away from the animated thighs.
export function golferLegInfluences(point,starts){
  const influences=new Map();
  const leg=1-THREE.MathUtils.smoothstep(point.y,golferModelHeight(.535),golferModelHeight(.61));
  const right=THREE.MathUtils.smoothstep(point.x,-.006,.006);
  influences.set(0,1-leg);
  for(let side=0;side<2;side++){
    const chain=legChains[side];
    const amount=leg*(side?right:1-right);let lower=0;
    while(lower<chain.length-2&&point.y<starts[chain[lower+1]].y)lower++;
    const a=chain[lower],b=chain[lower+1];
    const position=THREE.MathUtils.clamp(lower+(starts[a].y-point.y)/(starts[a].y-starts[b].y),0,chain.length);
    const knot=Math.floor(position),t=position-knot;
    // Four smooth influences avoid a visible hinge at every source bone.
    const blend=[(1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6];
    for(let j=0;j<4;j++){
      const bone=chain[THREE.MathUtils.clamp(knot+j-1,0,chain.length-1)];
      influences.set(bone,(influences.get(bone)??0)+amount*blend[j]);
    }
  }
  return influences;
}

