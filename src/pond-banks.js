import * as THREE from 'three';

const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const apron=4;
const contains=(p,x,z)=>x>=p.minX&&x<=p.maxX&&z>=p.minZ&&z<=p.maxZ;
const influence=(p,x,z)=>smooth(Math.min(x-p.minX,p.maxX-x,z-p.minZ,p.maxZ-z)/apron);

function smoothBankHeights(heights,columns,rows,step,bounds){
  const stride=columns+1,weights=[1,4,6,4,1],horizontal=new Float32Array(heights.length),result=new Float32Array(heights.length);
  // A half-metre filter rounds undersampled joints instead of leaving small
  // staircase cuts in their silhouettes. Keep the coarse-grid apron intact.
  for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
    let sum=0;for(let k=-2;k<=2;k++)sum+=heights[row*stride+Math.max(0,Math.min(columns,col+k))]*weights[k+2];
    horizontal[row*stride+col]=sum/16;
  }
  for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
    let sum=0;for(let k=-2;k<=2;k++)sum+=horizontal[Math.max(0,Math.min(rows,row+k))*stride+col]*weights[k+2];
    const i=row*stride+col,weight=influence(bounds,bounds.minX+col*step,bounds.minZ+row*step);
    result[i]=THREE.MathUtils.lerp(heights[i],sum/16,weight);
  }
  return result;
}

// Refine only the curved pond banks. The rest of the island keeps its original
// grid, while walking, ball contact and rendering share these finer triangles.
export function withPondBanks(terrain,rawHeight){
  if(!terrain.ponds?.length)return terrain;
  const coarseHeight=terrain.height,coarseSample=terrain.sample,step=.25,alignment=terrain.step;
  const bounds=[];
  for(const pond of terrain.ponds){
    const region={minX:Math.floor((pond.x-pond.rx*1.35-apron)/alignment)*alignment,
      maxX:Math.ceil((pond.x+pond.rx*1.35+apron)/alignment)*alignment,
      minZ:Math.floor((pond.z-pond.rz*1.35-apron)/alignment)*alignment,
      maxZ:Math.ceil((pond.z+pond.rz*1.35+apron)/alignment)*alignment};
    // Overlapping refinements form one patch, avoiding duplicate surfaces.
    for(let i=0;i<bounds.length;i++){
      const p=bounds[i];
      if(region.minX>p.maxX||region.maxX<p.minX||region.minZ>p.maxZ||region.maxZ<p.minZ)continue;
      region.minX=Math.min(region.minX,p.minX);region.maxX=Math.max(region.maxX,p.maxX);
      region.minZ=Math.min(region.minZ,p.minZ);region.maxZ=Math.max(region.maxZ,p.maxZ);
      bounds.splice(i,1);i=-1;
    }
    bounds.push(region);
  }
  const patches=bounds.map(p=>{
    const columns=Math.round((p.maxX-p.minX)/step),rows=Math.round((p.maxZ-p.minZ)/step),stride=columns+1;
    const height=(x,z)=>THREE.MathUtils.lerp(coarseHeight(x,z),rawHeight(x,z),influence(p,x,z));
    const heights=new Float32Array(stride*(rows+1));
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++)heights[row*stride+col]=height(p.minX+col*step,p.minZ+row*step);
    return {...p,columns,rows,stride,step,heights:smoothBankHeights(heights,columns,rows,step,p)};
  });
  const sample=(x,z,out={})=>{
    const p=patches.find(p=>contains(p,x,z));
    if(!p)return coarseSample(x,z,out);
    const gx=Math.min(p.columns-1e-7,(x-p.minX)/step),gz=Math.min(p.rows-1e-7,(z-p.minZ)/step);
    const col=Math.floor(gx),row=Math.floor(gz),u=gx-col,v=gz-row,j=row*p.stride+col,h=p.heights;
    const a=h[j],b=h[j+1],c=h[j+p.stride],d=h[j+p.stride+1];
    const sx=(u+v<=1?b-a:d-c)/step,sz=(u+v<=1?c-a:d-b)/step;
    const height=u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
    const inverse=1/Math.hypot(sx,1,sz);
    return Object.assign(out,{height,slopeX:sx,slopeZ:sz,nx:-sx*inverse,ny:inverse,nz:-sz*inverse});
  };
  const scratch={};
  return {...terrain,coarseHeight,pondBankPatches:patches,sample,height:(x,z)=>sample(x,z,scratch).height};
}

// Remove the original faces instead of drawing almost coplanar terrain on top
// of them. The aligned, unchanged apron meets the coarse grid without flicker.
export function removePondBankFaces(geometry,terrain){
  if(!terrain.pondBankPatches?.length)return;
  const positions=geometry.attributes.position,index=geometry.index,indices=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const x=(positions.getX(a)+positions.getX(b)+positions.getX(c))/3;
    const z=(positions.getZ(a)+positions.getZ(b)+positions.getZ(c))/3;
    if(!terrain.pondBankPatches.some(p=>contains(p,x,z)))indices.push(a,b,c);
  }
  geometry.setIndex(indices);
}

export function createPondBankGeometry(terrain,baseGeometry){
  const positions=[],uv=[],normals=[],indices=[],baseNormals=baseGeometry.attributes.normal;
  const stride=terrain.segments+1,a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3();
  for(const p of terrain.pondBankPatches){
    const offset=positions.length/3;
    for(let row=0;row<=p.rows;row++)for(let col=0;col<=p.columns;col++){
      const x=p.minX+col*p.step,z=p.minZ+row*p.step,weight=influence(p,x,z);
      positions.push(x,p.heights[row*p.stride+col],z);uv.push(.5+x/terrain.size,.5-z/terrain.size);
      // Light the rounded heightfield itself, rather than the sharper original
      // function. Otherwise normal highlights reveal cuts absent from the mesh.
      const left=Math.max(0,col-1),right=Math.min(p.columns,col+1),top=Math.max(0,row-1),bottom=Math.min(p.rows,row+1);
      const sx=(p.heights[row*p.stride+right]-p.heights[row*p.stride+left])/((right-left)*p.step);
      const sz=(p.heights[bottom*p.stride+col]-p.heights[top*p.stride+col])/((bottom-top)*p.step);
      n.set(-sx,1,-sz).normalize();
      if(weight<1){
        const gx=Math.max(0,Math.min(terrain.segments-1e-7,(x+terrain.size/2)/terrain.step));
        const gz=Math.max(0,Math.min(terrain.segments-1e-7,(z+terrain.size/2)/terrain.step));
        const column=Math.floor(gx),r=Math.floor(gz),u=gx-column,v=gz-r,j=r*stride+column;
        if(u+v<=1){
          a.fromBufferAttribute(baseNormals,j).multiplyScalar(1-u-v);
          b.fromBufferAttribute(baseNormals,j+1).multiplyScalar(u);c.fromBufferAttribute(baseNormals,j+stride).multiplyScalar(v);
        }else{
          a.fromBufferAttribute(baseNormals,j+stride+1).multiplyScalar(u+v-1);
          b.fromBufferAttribute(baseNormals,j+1).multiplyScalar(1-v);c.fromBufferAttribute(baseNormals,j+stride).multiplyScalar(1-u);
        }
        n.copy(a.add(b).add(c).lerp(n,weight));
      }
      normals.push(n.x,n.y,n.z);
    }
    for(let row=0;row<p.rows;row++)for(let col=0;col<p.columns;col++){
      const a=offset+row*p.stride+col,b=a+1,c=a+p.stride,d=c+1;indices.push(a,c,b,b,c,d);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
  return geometry;
}
