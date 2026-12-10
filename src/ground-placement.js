import {cliffWeight,pondCliffCoverage} from './cliff-surface.js';
import {grassSurfaceWeights} from './grass-surface.js';
import {routeDistance} from './course-surfaces.js';

// Use the same authored routes as the visible turf. Clearance includes the
// whole object, not only its trunk or rock centre, and the blended turf edge.
export function sceneryTurfAllowed(terrain,cups,x,z,radius=0){
  if(!cups?.length)return true;
  const clearance=radius+.4;
  if(cups[0]?.route)return cups.every(hole=>
    Math.hypot(x-hole.tee.x,z-hole.tee.z)>5.5+clearance&&
    Math.hypot(x-hole.x,z-hole.z)>(5.4+.48)*(hole.greenScale??1)+clearance&&
    routeDistance(x,z,hole.route)>hole.width+2.5+clearance);
  const safe=(px,pz)=>grassSurfaceWeights(px,pz,cups,terrain?.fairwayEnd).rough>.995;
  if(!safe(x,z))return false;
  // Legacy practice/hub fairways curve procedurally. Sample their shared
  // surface mask across the occupied disk, including its outer boundary.
  const rings=Math.max(1,Math.ceil(clearance/.6));
  for(let ring=1;ring<=rings;ring++)for(let i=0;i<32;i++){
    const angle=i/32*Math.PI*2,distance=clearance*ring/rings;
    if(!safe(x+Math.cos(angle)*distance,z+Math.sin(angle)*distance))return false;
  }
  return true;
}

function closestTrianglePoint(x,z,vertices){
  const [a,b,c]=vertices,cross=(a,b)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);
  const signs=[cross(a,b),cross(b,c),cross(c,a)];
  if(signs.every(v=>v>=0)||signs.every(v=>v<=0))return [x,z];
  let best=null,distance=Infinity;
  for(const [start,end] of [[a,b],[b,c],[c,a]]){
    const dx=end[0]-start[0],dz=end[1]-start[1];
    const t=Math.max(0,Math.min(1,((x-start[0])*dx+(z-start[1])*dz)/(dx*dx+dz*dz)));
    const px=start[0]+dx*t,pz=start[1]+dz*t,d=(px-x)**2+(pz-z)**2;
    if(d<distance){distance=d;best=[px,pz];}
  }
  return best;
}

function safeTerrainTriangles(terrain,x,z,radius,safe){
  if(!terrain?.heights||!terrain.segments)return true;
  const patches=[...(terrain.pondBankPatches??[]),...(terrain.bunkerPatches??[])];
  const grids=[{minX:-terrain.size/2,minZ:-terrain.size/2,columns:terrain.segments,rows:terrain.segments,step:terrain.step},...patches];
  for(const [index,grid] of grids.entries()){
    const {minX,minZ,columns,rows,step}=grid;
    const x0=Math.max(0,Math.floor((x-radius-minX)/step)),x1=Math.min(columns-1,Math.floor((x+radius-minX)/step));
    const z0=Math.max(0,Math.floor((z-radius-minZ)/step)),z1=Math.min(rows-1,Math.floor((z+radius-minZ)/step));
    if(grid.bunker&&Math.hypot(x-grid.bunker.x,z-grid.bunker.z)>radius+1.5*Math.max(grid.bunker.rx,grid.bunker.rz))continue;
    for(let row=z0;row<=z1;row++)for(let col=x0;col<=x1;col++){
      const left=minX+col*step,top=minZ+row*step,right=left+step,bottom=top+step;
      if(index===0&&patches.some(p=>left>=p.minX&&right<=p.maxX&&top>=p.minZ&&bottom<=p.maxZ))continue;
      for(const vertices of [[[left,top],[right,top],[left,bottom]],[[right,bottom],[left,bottom],[right,top]]]){
        const [px,pz]=closestTrianglePoint(x,z,vertices);
        if((px-x)**2+(pz-z)**2>radius*radius)continue;
        const cx=(vertices[0][0]+vertices[1][0]+vertices[2][0])/3,cz=(vertices[0][1]+vertices[1][1]+vertices[2][1])/3;
        // Step just inside this triangle when the closest point is on a shared
        // edge, so both sides of the edge get checked independently.
        if(!safe(px+(cx-px)*1e-5,pz+(cz-pz)*1e-5))return false;
      }
    }
  }
  return true;
}

// Test the whole occupied area, not just a dry centre point on a cliff face.
// Sample terrain normals directly so this also works before scenery/materials
// are built, and on the finer local pond collision meshes.
export function groundPlacementAllowed(terrain,x,z,{radius=0,maxSlope=35,waterLevel=terrain?.waterLevel,dryHeight=.5}={}){
  if(!Number.isFinite(x)||!Number.isFinite(z))return false;
  const minimumNormalY=Math.cos(maxSlope*Math.PI/180),scratch={};
  const safe=(px,pz)=>{
    if(terrain?.isLand&&!terrain.isLand(px,pz))return false;
    const height=terrain?.height?.(px,pz)??0;
    if(!Number.isFinite(height)||(Number.isFinite(waterLevel)&&height<=waterLevel+dryHeight))return false;
    let normalY=terrain?.sample?.(px,pz,scratch)?.ny;
    if(!Number.isFinite(normalY)){
      const epsilon=.01,h=terrain?.height;
      const sx=h?(h(px+epsilon,pz)-h(px-epsilon,pz))/(2*epsilon):0;
      const sz=h?(h(px,pz+epsilon)-h(px,pz-epsilon))/(2*epsilon):0;
      normalY=1/Math.hypot(sx,1,sz);
    }
    return normalY>=minimumNormalY&&pondCliffCoverage(px,pz,cliffWeight(normalY),terrain?.ponds)<.01;
  };
  if(!safe(x,z))return false;
  if(radius>0)for(const distance of [radius*.5,radius])for(let i=0;i<32;i++){
    const angle=i/32*Math.PI*2;
    if(!safe(x+Math.cos(angle)*distance,z+Math.sin(angle)*distance))return false;
  }
  return radius<=0||safeTerrainTriangles(terrain,x,z,radius,safe);
}

export function rockPlacementAllowed(terrain,rock,trees=[],cups=null){
  const radius=Math.hypot(rock.rx,rock.rz);
  return sceneryTurfAllowed(terrain,cups,rock.x,rock.z,radius)
    &&groundPlacementAllowed(terrain,rock.x,rock.z,{radius:radius+.35,dryHeight:3})
    &&trees.every(tree=>Math.hypot(tree.x-rock.x,tree.z-rock.z)>radius+Math.max(.35,tree.radius??0)+.35);
}
