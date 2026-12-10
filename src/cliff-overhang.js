import * as THREE from 'three';
import {pondCliffRadius} from './cliff-rock.js';
import {createCliffOutcropLayout} from './cliff-outcrops.js';
import {rockSurfaceAt} from './rock-surface.js';
import {createRockGeometry} from './rock-shapes.js';

export const CLIFF_LIP_RADIUS=.98;
export const CLIFF_CAP_OUTER_RADIUS=1.38;
export const CLIFF_LIP_LOWERING=.55;
const SEGMENTS=256,TAU=Math.PI*2;
const radii=[0,.04,.12,.25,.42,.62,.82,1];
const underside=[[0,0],[0,.06],[.015,.14],[.05,.3],[.12,.6],[.22,1.1],[.32,3]];

function pointAt(pond,angle,target){
  const dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
  // The shoreline warp can be steep near the inner edge. Fixed-point
  // iteration oscillates there and folds neighbouring rings over each other.
  let low=0,high=2;
  for(let i=0;i<30;i++){
    const middle=(low+high)/2;
    if(pondCliffRadius(pond.x+dx*middle,pond.z+dz*middle,pond)<target)low=middle;else high=middle;
  }
  const radius=(low+high)/2;
  return {x:pond.x+dx*radius,z:pond.z+dz*radius};
}

function triangles(positions,indices){
  const result=[],rendered=new Float32Array(positions);
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(index=>new THREE.Vector3().fromArray(rendered,index*3));
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const denominator=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
    result.push({a,b,c,normal,denominator});
  }
  return result;
}

function stoneTriangles(rocks){
  const faces=[];
  for(const rock of rocks){
    const geometry=createRockGeometry(rock),p=geometry.attributes.position,index=geometry.index;
    const transform=new THREE.Matrix4().compose(new THREE.Vector3(rock.x,rock.y+rock.ry*.62,rock.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rock.rotation),new THREE.Vector3(rock.rx,rock.ry,rock.rz));
    for(let i=0;i<index.count;i+=3){
      const vertices=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,index.getX(i+j)).applyMatrix4(transform));
      const normal=vertices[1].clone().sub(vertices[0]).cross(vertices[2].clone().sub(vertices[0])).normalize();
      if(normal.y>1e-8){vertices.walkable=normal.y>.5;faces.push(vertices);}
    }
    geometry.dispose();
  }
  return faces;
}

export function withCliffOverhang(terrain){
  if(!terrain.ponds?.length||!terrain.landHeight)return terrain;
  const baseSample=terrain.sample,baseHeight=terrain.height;
  // Cache the same stone layout used by rendering and collision. Fitting the
  // turf to a second independently buried layout would reopen the seam.
  const cliffRockLayout=createCliffOutcropLayout(terrain);
  const stoneFaces=stoneTriangles(cliffRockLayout);
  const cliffOverhangs=terrain.ponds.map(pond=>{
    const top=[],soil=[],topIndices=[],soilIndices=[],soilColors=[];
    const angles=Array.from({length:SEGMENTS},(_,i)=>i/SEGMENTS*TAU);
    const count=angles.length;
    const stoneHeight=(x,z)=>{
      let height=-Infinity;
      for(const rock of cliffRockLayout){
        if(Math.hypot(x-rock.x,z-rock.z)>Math.hypot(rock.rx,rock.rz)*1.5)continue;
        const surface=rockSurfaceAt(rock,x,z);if(surface)height=Math.max(height,surface.height);
      }
      return height;
    };
    const constraints=angles.map(angle=>{
      const dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
      let peak=-Infinity,front=Infinity;
      // Cover the full walkable upper faces, including their front bevels.
      // Following only the highest crown leaves broad bare rock shelves.
      for(const face of stoneFaces)for(let edge=0;edge<3;edge++){
        const a=face[edge],b=face[(edge+1)%3],ca=(a.x-pond.x)*dz-(a.z-pond.z)*dx,cb=(b.x-pond.x)*dz-(b.z-pond.z)*dx;
        if(ca*cb>1e-12||Math.abs(ca-cb)<1e-12)continue;
        const t=ca/(ca-cb),x=THREE.MathUtils.lerp(a.x,b.x,t),z=THREE.MathUtils.lerp(a.z,b.z,t);
        if((x-pond.x)*dx+(z-pond.z)*dz<0)continue;
        const radius=pondCliffRadius(x,z,pond),height=THREE.MathUtils.lerp(a.y,b.y,t);
        if(radius<.68||radius>1.38)continue;
        peak=Math.max(peak,height);
        if(face.walkable)front=Math.min(front,radius);
      }
      const radius=Number.isFinite(front)?front:CLIFF_LIP_RADIUS,p=pointAt(pond,angle,radius);
      return {radius,height:Number.isFinite(peak)?peak+.035:terrain.landHeight(p.x,p.z)-CLIFF_LIP_LOWERING};
    });
    // Smooth conservative envelopes stay in front of and above every crown.
    // Unlike clamping an averaged curve, these have no sharp switches or
    // radial spikes where two different boulders meet.
    const lips=constraints.map((_,i)=>{
      let radiusSum=0,heightSum=0;
      const rMin=Math.min(...constraints.map((c,j)=>{const a=Math.min(Math.abs(i-j),count-Math.abs(i-j))*TAU/count;return c.radius+.8*a*a;}));
      const hMax=Math.max(...constraints.map((c,j)=>{const a=Math.min(Math.abs(i-j),count-Math.abs(i-j))*TAU/count;return c.height-4*a*a;}));
      for(let j=0;j<count;j++){
        const a=Math.min(Math.abs(i-j),count-Math.abs(i-j))*TAU/count;
        radiusSum+=Math.exp(-80*(constraints[j].radius+.8*a*a-rMin));
        heightSum+=Math.exp(40*(constraints[j].height-4*a*a-hMax));
      }
      return {radius:rMin-Math.log(radiusSum)/80-.012,height:hMax+Math.log(heightSum)/40};
    });
    let heights=lips.map(lip=>lip.height);
    for(let pass=0;pass<6;pass++)heights=heights.map((_,i)=>
      [-2,-1,0,1,2].reduce((sum,offset,j)=>sum+[1,4,6,4,1][j]*heights[(i+offset+count)%count],0)/16);
    const clearance=Math.max(0,...constraints.map((c,i)=>c.height-heights[i]))+.025;
    lips.forEach((lip,i)=>lip.height=heights[i]+clearance);
    for(const fraction of radii)for(let i=0;i<count;i++){
      const lip=lips[i],radius=THREE.MathUtils.lerp(lip.radius,CLIFF_CAP_OUTER_RADIUS,fraction);
      const p=pointAt(pond,angles[i],radius),outer=pointAt(pond,angles[i],CLIFF_CAP_OUTER_RADIUS);
      const blend=THREE.MathUtils.smoothstep(fraction,0,1);
      const height=THREE.MathUtils.lerp(lip.height,baseHeight(outer.x,outer.z),blend);
      top.push(p.x,Math.max(height,stoneHeight(p.x,p.z)+.045),p.z);
    }
    for(let row=0;row<radii.length-1;row++)for(let i=0;i<count;i++){
      const a=row*count+i,b=row*count+(i+1)%count,c=a+count,d=b+count;
      topIndices.push(a,b,c,b,d,c);
    }
    const light=new THREE.Color('#b68e62'),dark=new THREE.Color('#866749'),color=new THREE.Color();
    for(let row=0;row<underside.length;row++)for(let i=0;i<count;i++){
      const [inset,depth]=underside[row],angle=angles[i],lip=lips[i];
      const radius=THREE.MathUtils.lerp(lip.radius,Math.max(1.30,lip.radius),inset/.32),p=pointAt(pond,angle,radius);
      if(row===0)soil.push(...top.slice(i*3,i*3+3));
      else soil.push(p.x,lip.height-depth,p.z);
      color.copy(light).lerp(dark,row/(underside.length-1)).multiplyScalar(.97+.03*Math.sin(angle*9+pond.x));
      soilColors.push(color.r,color.g,color.b);
    }
    for(let row=0;row<underside.length-1;row++)for(let i=0;i<count;i++){
      const a=row*count+i,b=row*count+(i+1)%count,c=a+count,d=b+count;
      soilIndices.push(a,c,b,b,c,d);
    }
    // Store the same triangles that are rendered, grouped by angular sector.
    const faces=triangles(top,topIndices),sectors=Array.from({length:count},()=>[]);
    for(let row=0;row<radii.length-1;row++)for(let i=0;i<count;i++)sectors[i].push(...faces.slice((row*count+i)*2,(row*count+i)*2+2));
    return {pond,top,topIndices,soil,soilIndices,soilColors,sectors,lips,angles};
  });
  function roofSample(x,z,out){
    for(const field of cliffOverhangs){
      const {pond,sectors,angles}=field,u=(x-pond.x)/pond.rx,v=(z-pond.z)/pond.rz;
      if(u*u+v*v<.49||u*u+v*v>2.56)continue;
      const radius=pondCliffRadius(x,z,pond);
      if(radius<.60||radius>CLIFF_CAP_OUTER_RADIUS+.02)continue;
      let angle=Math.atan2((z-pond.z)/pond.rz,(x-pond.x)/pond.rx);if(angle<0)angle+=TAU;
      let lo=0,hi=angles.length;while(lo<hi){const mid=(lo+hi)>>>1;if(angles[mid]<=angle)lo=mid+1;else hi=mid;}
      const sector=(lo-1+angles.length)%angles.length;
      for(const shift of [0,-1,1])for(const face of sectors[(sector+shift+angles.length)%angles.length]){
        const {a,b,c,normal,denominator}=face;
        const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/denominator;
        const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/denominator,w=1-u-v;
        if(u< -1e-8||v< -1e-8||w< -1e-8)continue;
        return Object.assign(out,{height:u*a.y+v*b.y+w*c.y,slopeX:-normal.x/normal.y,slopeZ:-normal.z/normal.y,
          nx:normal.x,ny:normal.y,nz:normal.z,cliffCap:true});
      }
    }
    return null;
  }
  const sample=(x,z,out={})=>{
    out.cliffCap=false;
    const roof=roofSample(x,z,out);if(roof)return roof;
    // Past the fitted edge is the cliff, not the old hidden grassy bank.
    // The visible stones provide their own exact collision support.
    if(cliffOverhangs.some(({pond})=>{const r=pondCliffRadius(x,z,pond);return r>.60&&r<1.35;})){
      return Object.assign(out,{height:(terrain.waterLevel??-8)-2.5,slopeX:0,slopeZ:0,nx:0,ny:1,nz:0});
    }
    return baseSample(x,z,out);
  },scratch={};
  return {...terrain,cliffOverhangs,cliffRockLayout,cliffRockPonds:terrain.ponds,sample,height:(x,z)=>sample(x,z,scratch).height};
}

function mergedGeometry(fields,kind){
  const positions=[],indices=[],colors=[];
  for(const field of fields){
    const source=field[kind],offset=positions.length/3;
    for(const value of source)positions.push(value);for(const index of field[`${kind}Indices`])indices.push(index+offset);
    if(kind==='soil')for(const value of field.soilColors)colors.push(value);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(colors.length)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export function createCliffOverhangGeometry(terrain){
  if(!terrain.cliffOverhangs?.length)return null;
  const top=mergedGeometry(terrain.cliffOverhangs,'top'),soil=mergedGeometry(terrain.cliffOverhangs,'soil');
  const p=top.attributes.position,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){uv[i*2]=.5+p.getX(i)/terrain.size;uv[i*2+1]=.5-p.getZ(i)/terrain.size;}
  top.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return {top,soil};
}
