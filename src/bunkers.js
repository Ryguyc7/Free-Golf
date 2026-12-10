import * as THREE from 'three';

export const TEST_BUNKER=Object.freeze({x:-12,z:-10,rx:4.6,rz:3.4,rotation:.22,depth:.65});
export const BUNKER_LAYOUT=Object.freeze([
  TEST_BUNKER,
  {x:-40,z:7,rx:2.6,rz:1.9,rotation:-.5,depth:.5},
  {x:-67,z:-24,rx:4.2,rz:2.8,rotation:.65,depth:.65},
  {x:-97,z:17,rx:6.2,rz:3.3,rotation:-.3,depth:.8},
  {x:-132,z:-22,rx:3.1,rz:2.2,rotation:.9,depth:.55},
  {x:-162,z:12,rx:5.5,rz:3.7,rotation:.35,depth:.75},
  {x:-193,z:-25,rx:3.8,rz:2.6,rotation:-.7,depth:.6},
  {x:-232,z:12,rx:6.6,rz:4.2,rotation:.2,depth:.85},
].map(Object.freeze));
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};

function bunkerHeight(x,z,bunker,bench,baseHeight){
  const r=bunkerRadius(x,z,bunker),base=baseHeight(x,z);
  // A rounded cut bank without the tight, raised roll that folded over at
  // grid intersections. The wider shoulder still leaves a distinct sand lip.
  const bowl=bench-bunker.depth+.38*smooth(.34,.90,r)
    +(bunker.depth-.38+.07)*smooth(.90,1.10,r)-.07*smooth(1.10,1.33,r);
  return THREE.MathUtils.lerp(base,bowl,1-smooth(1.05,1.45,r));
}

export function bunkerRadius(x,z,bunker){
  const dx=x-bunker.x,dz=z-bunker.z,c=Math.cos(bunker.rotation),s=Math.sin(bunker.rotation);
  const u=(dx*c-dz*s)/bunker.rx,v=(dx*s+dz*c)/bunker.rz,angle=Math.atan2(v,u);
  return Math.hypot(u,v)/(1+.075*Math.sin(angle*3)+.035*Math.cos(angle*5));
}

export function bunkerSandWeight(x,z,bunkers=[]){
  let sand=0;
  for(const bunker of bunkers){
    if(Math.abs(x-bunker.x)>bunker.rx*1.6||Math.abs(z-bunker.z)>bunker.rx*1.6)continue;
    sand=Math.max(sand,1-smooth(.94,1.04,bunkerRadius(x,z,bunker)));
  }
  return sand;
}

// A finer local heightfield resolves the rolled turf lip without scalloped
// grid-cell bumps along its otherwise continuous contour.
// Rendering, walking and ball collisions share its triangle planes on either map.
export function withCourseBunkers(terrain,layout=BUNKER_LAYOUT,{step=.125}={}){
  const bunkers=layout.map(bunker=>({...bunker})),baseHeight=terrain.height,baseSample=terrain.sample;
  const patches=bunkers.map((bunker,bunkerIndex)=>{
    const cosine=Math.cos(bunker.rotation),sine=Math.sin(bunker.rotation);
    // Bound each rotated shape independently instead of filling a large square
    // around narrow bunkers with unnecessary high-resolution apron triangles.
    const reachX=1.65*Math.hypot(bunker.rx*cosine,bunker.rz*sine)+.5;
    const reachZ=1.65*Math.hypot(bunker.rx*sine,bunker.rz*cosine)+.5;
    const minX=Math.floor((bunker.x-reachX)/2)*2,minZ=Math.floor((bunker.z-reachZ)/2)*2;
    const maxX=Math.ceil((bunker.x+reachX)/2)*2,maxZ=Math.ceil((bunker.z+reachZ)/2)*2;
    const columns=Math.round((maxX-minX)/step),rows=Math.round((maxZ-minZ)/step),stride=columns+1;
    const heights=new Float32Array(stride*(rows+1)),localHeight=baseHeight(bunker.x,bunker.z);
    const bench=layout===BUNKER_LAYOUT&&bunkerIndex===0?Math.max(0,localHeight):localHeight;
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
      const x=minX+col*step,z=minZ+row*step;
      heights[row*stride+col]=bunkerHeight(x,z,bunker,bench,baseHeight);
    }
    return {bunker,bench,minX,minZ,maxX,maxZ,columns,rows,stride,heights,step};
  });
  const sample=(x,z,out={})=>{
    const patch=patches.find(p=>x>=p.minX&&x<=p.maxX&&z>=p.minZ&&z<=p.maxZ);
    if(!patch)return baseSample(x,z,out);
    const gx=Math.min(patch.columns-1e-7,(x-patch.minX)/step),gz=Math.min(patch.rows-1e-7,(z-patch.minZ)/step);
    const col=Math.floor(gx),row=Math.floor(gz),u=gx-col,v=gz-row,index=row*patch.stride+col,h=patch.heights;
    const a=h[index],b=h[index+1],c=h[index+patch.stride],d=h[index+patch.stride+1];
    let sx,sz,height;
    if(u+v<=1){sx=(b-a)/step;sz=(c-a)/step;height=a+(b-a)*u+(c-a)*v;}
    else{sx=(d-c)/step;sz=(d-b)/step;height=d+(c-d)*(1-u)+(b-d)*(1-v);}
    const inverse=1/Math.hypot(sx,1,sz);
    return Object.assign(out,{height,slopeX:sx,slopeZ:sz,nx:-sx*inverse,ny:inverse,nz:-sz*inverse});
  };
  const scratch={};
  return {...terrain,baseHeight,bunkers,bunkerPatches:patches,sample,height:(x,z)=>sample(x,z,scratch).height,
    sandWeight:(x,z)=>bunkerSandWeight(x,z,bunkers)};
}

export function createBunkerPatchGeometry(terrain,baseGeometry=null){
  const positions=[],uv=[],indices=[],influences=[];
  for(const patch of terrain.bunkerPatches){
    const offset=positions.length/3;
    for(let row=0;row<=patch.rows;row++)for(let col=0;col<=patch.columns;col++){
      const x=patch.minX+col*patch.step,z=patch.minZ+row*patch.step;
      positions.push(x,patch.heights[row*patch.stride+col],z);uv.push(.5+x/terrain.size,.5-z/terrain.size);
      if(baseGeometry)influences.push(1-smooth(1.05,1.4,bunkerRadius(x,z,patch.bunker)));
    }
    for(let row=0;row<patch.rows;row++)for(let col=0;col<patch.columns;col++){
      const a=offset+row*patch.stride+col,b=a+1,c=a+patch.stride,d=c+1;
      indices.push(a,c,b,b,c,d);
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  // Shade the continuous contour instead of averaging square-grid triangles.
  // Otherwise the steep bank changes brightness at every grid intersection.
  let vertex=0;
  const surfaceNormals=geometry.attributes.normal,epsilon=.01;
  for(const patch of terrain.bunkerPatches){
    const height=(x,z)=>bunkerHeight(x,z,patch.bunker,patch.bench,terrain.baseHeight);
    for(let row=0;row<=patch.rows;row++)for(let col=0;col<=patch.columns;col++,vertex++){
      const x=positions[vertex*3],z=positions[vertex*3+2];
      if(bunkerRadius(x,z,patch.bunker)>=1.4)continue;
      const sx=(height(x+epsilon,z)-height(x-epsilon,z))/(2*epsilon);
      const sz=(height(x,z+epsilon)-height(x,z-epsilon))/(2*epsilon),inverse=1/Math.hypot(sx,1,sz);
      surfaceNormals.setXYZ(vertex,-sx*inverse,inverse,-sz*inverse);
    }
  }
  if(baseGeometry){
    // The unchanged apron must use the surrounding coarse mesh's interpolated
    // normals. Recomputing them on a finer grid exposes a rectangular seam.
    const normals=geometry.attributes.normal,baseNormals=baseGeometry.attributes.normal;
    const stride=terrain.segments+1,step=terrain.size/terrain.segments;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3();
    for(let i=0;i<positions.length/3;i++){
      const x=positions[i*3],z=positions[i*3+2];
      const influence=influences[i];
      if(influence===1)continue;
      const gx=Math.max(0,Math.min(terrain.segments-1e-7,(x+terrain.size/2)/step));
      const gz=Math.max(0,Math.min(terrain.segments-1e-7,(z+terrain.size/2)/step));
      const col=Math.floor(gx),row=Math.floor(gz),u=gx-col,v=gz-row,j=row*stride+col;
      if(u+v<=1){
        a.fromBufferAttribute(baseNormals,j).multiplyScalar(1-u-v);
        b.fromBufferAttribute(baseNormals,j+1).multiplyScalar(u);
        c.fromBufferAttribute(baseNormals,j+stride).multiplyScalar(v);
      }else{
        a.fromBufferAttribute(baseNormals,j+stride+1).multiplyScalar(u+v-1);
        b.fromBufferAttribute(baseNormals,j+1).multiplyScalar(1-v);
        c.fromBufferAttribute(baseNormals,j+stride).multiplyScalar(1-u);
      }
      a.add(b).add(c);n.fromBufferAttribute(normals,i);
      // Keep the unnormalized interpolation at the outer seam, matching the
      // base mesh's varyings before the fragment shader normalizes them.
      a.lerp(n,influence);normals.setXYZ(i,a.x,a.y,a.z);
    }
  }
  return geometry;
}

export function bunkerShader(terrain,{surfaceOnly=false}={}){
  const number=value=>Number(value).toFixed(5);
  const regions=terrain.bunkers.map(b=>`{
    vec2 delta=p-vec2(${number(b.x)},${number(b.z)});
    if(all(lessThan(abs(delta),vec2(${number(b.rx*1.6)})))){
      vec2 q=vec2(delta.x*${number(Math.cos(b.rotation))}-delta.y*${number(Math.sin(b.rotation))},
        delta.x*${number(Math.sin(b.rotation))}+delta.y*${number(Math.cos(b.rotation))})/vec2(${number(b.rx)},${number(b.rz)});
      float angle=atan(q.y,q.x),radius=length(q)/(1.0+.075*sin(angle*3.0)+.035*cos(angle*5.0));
      sand=max(sand,1.0-smoothstep(.985,1.035,radius));
      bank=max(bank,.80*exp(-pow((radius-1.012)/.022,2.0)));
    }
  }`).join('\n');
  const surface=`vec2 bunkerSurface(vec2 p){float sand=0.0,bank=0.0;${regions}return vec2(sand,bank);}`;
  if(surfaceOnly)return surface;
  // Keep a quarter-metre of shared, unchanged ground under the apron. An exact
  // shader cut at its mesh boundary can expose subpixel cracks at grazing angles.
  const clips=terrain.bunkerPatches.map(p=>`(p.x>=${number(p.minX+.25)}&&p.x<=${number(p.maxX-.25)}&&p.y>=${number(p.minZ+.25)}&&p.y<=${number(p.maxZ-.25)})`).join('||');
  return `${surface}
    bool bunkerPatchCutout(vec2 p){return ${clips};}`;
}
