import * as THREE from 'three';

const cross=(ax,az,bx,bz)=>ax*bz-az*bx;
function hull(points){
  points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const half=source=>{const result=[];for(const p of source){while(result.length>1){const a=result.at(-2),b=result.at(-1);if(cross(b[0]-a[0],b[1]-a[1],p[0]-b[0],p[1]-b[1])>1e-10)break;result.pop();}result.push(p);}return result;};
  if(points.length<3)return [];
  const lower=half(points),upper=half([...points].reverse());lower.pop();upper.pop();return lower.concat(upper);
}

// Slice the posed body and clothes once when the avatar is made. Runtime fitting
// only looks up these small outlines; it never raycasts the skinned mesh.
export function createStrapClearance(body,space,{surfaces=[],ropeRadius=.012}={}){
  space.updateMatrixWorld(true);
  const transform=new THREE.Matrix4().copy(space.matrixWorld).invert().multiply(body.matrixWorld),triangles=[];
  let bottom=Infinity,top=-Infinity;
  for(const mesh of [body,...surfaces]){
    const toSpace=new THREE.Matrix4().copy(space.matrixWorld).invert().multiply(mesh.matrixWorld);
    const vertices=[],position=mesh.geometry.attributes.position,indices=mesh.geometry.index;
    for(let i=0;i<position.count;i++){
      const p=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(toSpace);vertices.push(p);
      bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);
    }
    const count=indices?.count??position.count;
    for(let i=0;i<count;i+=3)triangles.push([0,1,2].map(j=>vertices[indices?indices.getX(i+j):i+j]));
  }
  const centre=new THREE.Vector3().setFromMatrixPosition(transform),minY=bottom+(top-bottom)*.28;
  const rows=40,step=(top-minY)/(rows-1),sections=Array.from({length:rows},()=>[]);
  for(const points of triangles){
    const low=Math.min(...points.map(p=>p.y)),high=Math.max(...points.map(p=>p.y));
    const first=Math.max(0,Math.ceil((low-minY)/step)),last=Math.min(rows-1,Math.floor((high-minY)/step));
    for(let row=first;row<=last;row++){
      const y=minY+row*step;
      for(let edge=0;edge<3;edge++){
        const a=points[edge],b=points[(edge+1)%3];if(Math.abs(b.y-a.y)<1e-9||y<Math.min(a.y,b.y)||y>Math.max(a.y,b.y))continue;
        const t=(y-a.y)/(b.y-a.y);sections[row].push([THREE.MathUtils.lerp(a.x,b.x,t),THREE.MathUtils.lerp(a.z,b.z,t)]);
      }
    }
  }
  const profiles=sections.map(hull);
  const interpolate=(a,b,t)=>a===null?b:b===null?a:THREE.MathUtils.lerp(a,b,t);
  const readFront=(outline,x)=>{
    let nearest=Infinity;
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      if(Math.abs(b[0]-a[0])<1e-9||x<Math.min(a[0],b[0])||x>Math.max(a[0],b[0]))continue;
      nearest=Math.min(nearest,THREE.MathUtils.lerp(a[1],b[1],(x-a[0])/(b[0]-a[0])));
    }
    return nearest===Infinity?null:nearest;
  };
  const frontAt=(x,y)=>{
    const row=(y-minY)/step;if(row<0||row>rows-1)return null;
    const i=Math.min(rows-2,Math.floor(row));return interpolate(readFront(profiles[i],x),readFront(profiles[i+1],x),row-i);
  };
  const readRadius=(outline,dx,dz)=>{
    let farthest=0;
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length],ex=b[0]-a[0],ez=b[1]-a[1],denom=cross(dx,dz,ex,ez);
      if(Math.abs(denom)<1e-9)continue;
      const ax=a[0]-centre.x,az=a[1]-centre.z,t=cross(ax,az,ex,ez)/denom,u=cross(ax,az,dx,dz)/denom;
      if(t>0&&u>=0&&u<=1)farthest=Math.max(farthest,t);
    }
    return farthest||null;
  };
  const radiusAt=(dx,dz,y)=>{
    const row=(y-minY)/step;if(row<0||row>rows-1)return null;
    const i=Math.min(rows-2,Math.floor(row));return interpolate(readRadius(profiles[i],dx,dz),readRadius(profiles[i+1],dx,dz),row-i);
  };
  // A diagonal rope has a circular cross-section, not a full square envelope.
  // Keep a small safety margin without pushing it away from the shirt.
  const widths=[-ropeRadius*.65,0,ropeRadius*.65],heights=[-ropeRadius*.65,0,ropeRadius*.65];
  return {fit(point,bob,front){
    const y=point.y-bob;
    if(front){
      let z=Infinity;
      for(const xOffset of widths)for(const yOffset of heights){
        const surface=frontAt(point.x+xOffset,y+yOffset);if(surface!==null)z=Math.min(z,surface);
      }
      if(z!==Infinity)point.z=z-ropeRadius-.004;
    }else{
      const x=point.x-centre.x,z=point.z-centre.z,length=Math.hypot(x,z);if(length<1e-6)return;
      let radius=0;
      for(const offset of heights)radius=Math.max(radius,radiusAt(x/length,z/length,y+offset)??0);
      // Allow for the rope radius and for the shorts moving with the upper
      // legs. The chest keeps its tighter, separately fitted front run.
      const padding=ropeRadius+.008+.012*(1-THREE.MathUtils.smoothstep(y,.52,.62))*(1-Math.abs(z/length));
      if(radius&&length<radius+padding){const factor=(radius+padding)/length;point.x=centre.x+x*factor;point.z=centre.z+z*factor;}
    }
  }};
}
