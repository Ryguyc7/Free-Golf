import * as THREE from 'three';
import {cliffWeight} from './cliff-surface.js';
import {pondCliffRadius,pondCliffRadiusGLSL,POND_ROCK_GLSL} from './cliff-rock.js';

const FULL_ROUGH_DISTANCE=2.5,FAIRWAY_DISTANCE=5;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

export function pondRoughWeight(x,z,ponds=[]){
  let rough=0;
  for(const pond of ponds){
    const distance=(pondCliffRadius(x,z,pond)-1.35)*Math.min(pond.rx,pond.rz);
    rough=Math.max(rough,1-smooth(3,5.5,distance));
  }
  return rough;
}

// Bake a setback once. Turf color, mowing, blade height and ball resistance
// share the mask without extra grass instances or per-frame terrain searches.
export function createCliffRoughField(geometry,terrain){
  const segments=terrain?.segments??1,size=terrain?.size??2000,stride=segments+1,step=size/segments;
  const count=geometry.attributes.position.count,distances=new Float32Array(count),values=new Float32Array(count);
  geometry.setAttribute('terrainCliffRough',new THREE.Float32BufferAttribute(values,1));
  let originX=0,originZ=0;
  const field={
    update(x=0,z=0){
      originX=x;originZ=z;distances.fill(FAIRWAY_DISTANCE+step*2);
      const p=geometry.attributes.position,n=geometry.attributes.normal,cliffs=geometry.attributes.terrainCliffNormalY;
      for(let i=0;i<count;i++){
        if(cliffWeight(cliffs?.getX(i)??n.getY(i))<.05)continue;
        const wx=p.getX(i)+x,wz=p.getZ(i)+z;
        if((terrain?.bunkers??[]).some(b=>{
          const c=Math.cos(b.rotation??0),s=Math.sin(b.rotation??0),dx=wx-b.x,dz=wz-b.z;
          return Math.hypot((dx*c-dz*s)/b.rx,(dx*s+dz*c)/b.rz)<1.35;
        }))continue;
        distances[i]=0;
      }
      const diagonal=step*Math.SQRT2;
      for(let row=0;row<=segments;row++)for(let col=0;col<=segments;col++){
        const i=row*stride+col;let d=distances[i];
        if(col)d=Math.min(d,distances[i-1]+step);
        if(row){d=Math.min(d,distances[i-stride]+step);if(col)d=Math.min(d,distances[i-stride-1]+diagonal);if(col<segments)d=Math.min(d,distances[i-stride+1]+diagonal);}
        distances[i]=d;
      }
      for(let row=segments;row>=0;row--)for(let col=segments;col>=0;col--){
        const i=row*stride+col;let d=distances[i];
        if(col<segments)d=Math.min(d,distances[i+1]+step);
        if(row<segments){d=Math.min(d,distances[i+stride]+step);if(col)d=Math.min(d,distances[i+stride-1]+diagonal);if(col<segments)d=Math.min(d,distances[i+stride+1]+diagonal);}
        distances[i]=d;values[i]=1-smooth(FULL_ROUGH_DISTANCE,FAIRWAY_DISTANCE,d);
      }
      geometry.attributes.terrainCliffRough.needsUpdate=true;
    },
    weight(x,z){
      const gx=(x-originX+size/2)/step,gz=(z-originZ+size/2)/step;
      const pond=pondRoughWeight(x,z,terrain?.ponds);
      if(gx<0||gz<0||gx>segments||gz>segments)return pond;
      const col=Math.min(segments-1,Math.floor(gx)),row=Math.min(segments-1,Math.floor(gz)),u=gx-col,v=gz-row,i=row*stride+col;
      const setback=u+v<=1?values[i]*(1-u-v)+values[i+1]*u+values[i+stride]*v:
        values[i+stride+1]*(u+v-1)+values[i+1]*(1-v)+values[i+stride]*(1-u);
      return Math.max(setback,pond);
    },
    attach(patch){
      const p=patch.attributes.position,mask=new Float32Array(p.count);
      for(let i=0;i<p.count;i++)mask[i]=field.weight(p.getX(i),p.getZ(i));
      patch.setAttribute('terrainCliffRough',new THREE.Float32BufferAttribute(mask,1));
    },
  };
  field.update();return field;
}

export function applyCliffRough(weights,x,z,terrain){
  const amount=weights.fairway*(terrain?.cliffRoughWeight?.(x,z)??0);
  weights.rough+=amount;weights.fairway-=amount;return weights;
}

export function patchCliffRoughShader(shader,terrain){
  shader.vertexShader=`attribute float terrainCliffRough;\nvarying float vTerrainCliffRough;\n${shader.vertexShader}`;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrainCliffRough=terrainCliffRough;');
  const n=value=>Number(value).toFixed(6);
  const ponds=(terrain?.ponds??[]).map(p=>`rough=max(rough,1.0-smoothstep(3.0,5.5,(${pondCliffRadiusGLSL('p',p)}-1.35)*${n(Math.min(p.rx,p.rz))}));`).join('\n');
  shader.fragmentShader=`${POND_ROCK_GLSL}\nvarying float vTerrainCliffRough;\nfloat pondRoughSetback(vec2 p){float rough=0.0;${ponds}return rough;}\n${shader.fragmentShader}`;
}
