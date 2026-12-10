// Small, shared, jittered triangles describe the turf that still exists.
// A removed triangle stays removed, independently of stroke/debris history.
export const TURF_TILE_CELLS=128;
export const TURF_CELL_SIZE=1/TURF_TILE_CELLS;
export const TURF_INDEX_SIZE=1024;
export const TURF_ATLAS_COLUMNS=32;
export const MAX_TURF_TILES=TURF_ATLAS_COLUMNS*TURF_ATLAS_COLUMNS;

export function turfVertex(x,z){
  let hash=Math.imul(x,1664525)^Math.imul(z,1013904223);
  hash=Math.imul(hash^(hash>>>16),0x45d9f3b);hash=(hash^(hash>>>16))>>>0;
  return {x:(x+(hash&1023)/1023*.45-.225)*TURF_CELL_SIZE,
    z:(z+((hash>>>10)&1023)/1023*.45-.225)*TURF_CELL_SIZE,key:`${x},${z}`};
}

export function turfTriangle(x,z,half){
  const a=turfVertex(x,z),b=turfVertex(x+1,z+1);
  const vertices=half?[a,b,turfVertex(x,z+1)]:[a,turfVertex(x+1,z),b];
  const [v0,v1,v2]=vertices;
  const area=Math.abs((v1.x-v0.x)*(v2.z-v0.z)-(v1.z-v0.z)*(v2.x-v0.x))/2;
  return {id:`${x},${z},${half}`,x,z,half,vertices,area,cx:(v0.x+v1.x+v2.x)/3,cz:(v0.z+v1.z+v2.z)/3};
}

export function turfNeighbours(triangle){
  const {x,z,half}=triangle;
  return half?[[x,z,0],[x,z+1,0],[x-1,z,0]]:[[x,z-1,1],[x+1,z,1],[x,z,1]];
}

function insidePolygon(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}

function randomGenerator(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}

export function cutOutline(impact){
  const seed=impact.shapeSeed??(Math.imul(Math.round(impact.x*10000),73856093)^Math.imul(Math.round(impact.z*10000),19349663));
  const random=randomGenerator(seed),count=16,cosine=Math.cos(impact.heading),sine=Math.sin(impact.heading);
  const phaseA=random()*Math.PI*2,phaseB=random()*Math.PI*2;
  const polygon=[];
  for(let i=0;i<count;i++){
    const angle=i/count*Math.PI*2;
    // Broad asymmetry gives a torn shape without dozens of tiny scallops.
    const radius=.92+Math.sin(angle*2+phaseA)*.065+Math.cos(angle*3+phaseB)*.035;
    const z=Math.sin(angle)*impact.length*.5*radius;
    const x=Math.cos(angle)*impact.width*.5*radius*(z>0?.77:1);
    polygon.push({x:impact.x+x*cosine+z*sine,z:impact.z-x*sine+z*cosine});
  }
  // Interpolate the varied outline instead of displaying the occupancy grid.
  const smooth=[];
  for(let i=0;i<count;i++)for(let step=0;step<4;step++){
    const a=polygon[(i+count-1)%count],b=polygon[i],c=polygon[(i+1)%count],d=polygon[(i+2)%count],t=step/4;
    const coordinate=axis=>.5*(2*b[axis]+(-a[axis]+c[axis])*t+(2*a[axis]-5*b[axis]+4*c[axis]-d[axis])*t*t+(-a[axis]+3*b[axis]-3*c[axis]+d[axis])*t*t*t);
    smooth.push({x:coordinate('x'),z:coordinate('z')});
  }
  return smooth;
}

function polygonCoverage(x,z,polygon){
  let distance=Infinity;
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    distance=Math.min(distance,Math.hypot(x-a.x-dx*t,z-a.z-dz*t));
  }
  return Math.round(255*Math.max(0,Math.min(1,.5+(insidePolygon(x,z,polygon)?distance:-distance)/TURF_CELL_SIZE)));
}

function fragmentsOf(triangles,impact){
  const remaining=new Map(triangles.map(triangle=>[triangle.id,triangle])),fragments=[];
  const cosine=Math.cos(impact.heading),sine=Math.sin(impact.heading);
  while(remaining.size){
    const first=remaining.values().next().value,stack=[first],members=[];remaining.delete(first.id);
    while(stack.length){
      const triangle=stack.pop();members.push(triangle);
      for(const [x,z,half] of turfNeighbours(triangle)){
        const key=`${x},${z},${half}`,neighbour=remaining.get(key);
        if(neighbour){remaining.delete(key);stack.push(neighbour);}
      }
    }
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,area=0;
    for(const triangle of members){
      area+=triangle.area;
      for(const vertex of triangle.vertices){
        const x=vertex.x*cosine-vertex.z*sine,z=vertex.x*sine+vertex.z*cosine;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
      }
    }
    const x=(minX+maxX)/2,z=(minZ+maxZ)/2;
    fragments.push({triangles:members,area,x:x*cosine+z*sine,z:-x*sine+z*cosine,width:maxX-minX,length:maxZ-minZ});
  }
  return fragments;
}

export class TurfSurface {
  constructor(){this.tiles=new Map();this.removedArea=0;}

  tileAt(x,z,create=false){
    const tx=Math.floor(x/TURF_TILE_CELLS),tz=Math.floor(z/TURF_TILE_CELLS),key=`${tx},${tz}`;
    let tile=this.tiles.get(key);
    if(!tile&&create&&this.tiles.size<MAX_TURF_TILES&&tx>=-TURF_INDEX_SIZE/2&&tx<TURF_INDEX_SIZE/2&&tz>=-TURF_INDEX_SIZE/2&&tz<TURF_INDEX_SIZE/2){
      tile={x:tx,z:tz,key,slot:this.tiles.size,mask:new Uint8Array(TURF_TILE_CELLS**2),coverage:new Uint8Array(TURF_TILE_CELLS**2),coverageCells:new Set(),depths:new Float32Array(TURF_TILE_CELLS**2*2)};
      this.tiles.set(key,tile);
    }
    return tile;
  }

  cellIndex(x,z,tile){return (z-tile.z*TURF_TILE_CELLS)*TURF_TILE_CELLS+x-tile.x*TURF_TILE_CELLS;}
  depthAt(x,z,half){
    const tile=this.tileAt(x,z);if(!tile)return 0;
    return tile.depths[this.cellIndex(x,z,tile)*2+half];
  }

  coverageAt(x,z){
    const tile=this.tileAt(x,z);
    return tile?tile.coverage[this.cellIndex(x,z,tile)]/255:0;
  }

  // Same bilinear reconstruction as the grass shader, including tile seams.
  coverageAtWorld(x,z){
    const gx=x/TURF_CELL_SIZE-.5,gz=z/TURF_CELL_SIZE-.5,ix=Math.floor(gx),iz=Math.floor(gz),fx=gx-ix,fz=gz-iz;
    const a=this.coverageAt(ix,iz)*(1-fx)+this.coverageAt(ix+1,iz)*fx;
    const b=this.coverageAt(ix,iz+1)*(1-fx)+this.coverageAt(ix+1,iz+1)*fx;
    return a*(1-fz)+b*fz;
  }

  remove(impact,cup){
    const polygon=cutOutline(impact),minX=Math.min(...polygon.map(p=>p.x)),maxX=Math.max(...polygon.map(p=>p.x));
    const minZ=Math.min(...polygon.map(p=>p.z)),maxZ=Math.max(...polygon.map(p=>p.z));
    const triangles=[],dirty=new Set();let fullArea=0,area=0;
    for(let z=Math.floor(minZ/TURF_CELL_SIZE)-1;z<=Math.ceil(maxZ/TURF_CELL_SIZE);z++){
      for(let x=Math.floor(minX/TURF_CELL_SIZE)-1;x<=Math.ceil(maxX/TURF_CELL_SIZE);x++)for(let half=0;half<2;half++){
        const triangle=turfTriangle(x,z,half);
        if(!insidePolygon(triangle.cx,triangle.cz,polygon))continue;
        if(cup&&(Array.isArray(cup)?cup:[cup]).some(hole=>Math.hypot(triangle.cx-hole.x,triangle.cz-hole.z)<hole.radius+TURF_CELL_SIZE))continue;
        fullArea+=triangle.area;
        const tile=this.tileAt(x,z,true);if(!tile)continue;
        const index=this.cellIndex(x,z,tile),bit=1<<half;
        if(tile.mask[index]&bit)continue;
        tile.mask[index]|=bit;tile.depths[index*2+half]=impact.depth;
        triangle.depth=impact.depth;triangles.push(triangle);area+=triangle.area;dirty.add(tile.key);
      }
    }
    if(!triangles.length)return null;
    for(let z=Math.floor(minZ/TURF_CELL_SIZE)-1;z<=Math.ceil(maxZ/TURF_CELL_SIZE);z++){
      for(let x=Math.floor(minX/TURF_CELL_SIZE)-1;x<=Math.ceil(maxX/TURF_CELL_SIZE);x++){
        const wx=(x+.5)*TURF_CELL_SIZE,wz=(z+.5)*TURF_CELL_SIZE;
        if(cup&&(Array.isArray(cup)?cup:[cup]).some(hole=>Math.hypot(wx-hole.x,wz-hole.z)<hole.radius+TURF_CELL_SIZE))continue;
        const coverage=polygonCoverage(wx,wz,polygon);if(!coverage)continue;
        const tile=this.tileAt(x,z,true);if(!tile)continue;
        const index=this.cellIndex(x,z,tile);
        tile.coverage[index]=Math.max(tile.coverage[index],coverage);tile.coverageCells.add(index);dirty.add(tile.key);
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
          const apron=this.tileAt(x+dx,z+dz,true);if(apron)dirty.add(apron.key);
        }
      }
    }
    this.removedArea+=area;
    const fragments=fragmentsOf(triangles,impact);
    return {...impact,area,fullArea,fraction:area/fullArea,triangles,fragments,dirty:[...dirty]};
  }

  *removedTriangles(tile){
    for(let index=0;index<tile.mask.length;index++)if(tile.mask[index])for(let half=0;half<2;half++){
      if(!(tile.mask[index]&(1<<half)))continue;
      const x=tile.x*TURF_TILE_CELLS+index%TURF_TILE_CELLS,z=tile.z*TURF_TILE_CELLS+Math.floor(index/TURF_TILE_CELLS);
      yield {...turfTriangle(x,z,half),depth:tile.depths[index*2+half]};
    }
  }
}
