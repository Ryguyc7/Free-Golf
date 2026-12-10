import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TURF_TILE_CELLS, TURF_CELL_SIZE } from './turf-surface.js';
import { GRASS_COLORS, grassSurfaceWeights, teeBoxWeight } from './grass-surface.js';

function geometryOf(positions,colors){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(colors)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();return geometry;
}

export function createTurfTileGeometry(surface,tile,terrain=null){
  const floor=[];
  const point=(x,z)=>{
    const wx=x*TURF_CELL_SIZE,wz=z*TURF_CELL_SIZE;
    let coverage=0,depth=0,weight=0;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const w=(dx===0?2:1)*(dz===0?2:1);
      coverage+=surface.coverageAtWorld(wx+dx*TURF_CELL_SIZE,wz+dz*TURF_CELL_SIZE)*w;
      for(let half=0;half<2;half++){
        const cut=surface.depthAt(x+dx,z+dz,half);
        if(cut){depth+=cut*w;weight+=w;}
      }
    }
    coverage/=16;depth=weight?depth/weight:.007;
    const blend=Math.max(0,Math.min(1,(coverage-.42)/.53)),bowl=blend*blend*(3-2*blend);
    return [wx-tile.x,(terrain?.height(wx,wz)??0)-.001-depth*bowl,wz-tile.z];
  };
  // Rebuild only the cut area and its apron, not every cell of a metre tile.
  const cells=new Set();
  for(let tz=tile.z-1;tz<=tile.z+1;tz++)for(let tx=tile.x-1;tx<=tile.x+1;tx++){
    const neighbour=surface.tiles.get(`${tx},${tz}`);if(!neighbour)continue;
    for(const index of neighbour.coverageCells){
      const x=tx*TURF_TILE_CELLS+index%TURF_TILE_CELLS,z=tz*TURF_TILE_CELLS+Math.floor(index/TURF_TILE_CELLS);
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        const lx=x+dx-tile.x*TURF_TILE_CELLS,lz=z+dz-tile.z*TURF_TILE_CELLS;
        if(lx>=0&&lx<TURF_TILE_CELLS&&lz>=0&&lz<TURF_TILE_CELLS)cells.add(lz*TURF_TILE_CELLS+lx);
      }
    }
  }
  for(const index of cells){
    const gx=tile.x*TURF_TILE_CELLS+index%TURF_TILE_CELLS,gz=tile.z*TURF_TILE_CELLS+Math.floor(index/TURF_TILE_CELLS);
    const a=point(gx,gz),b=point(gx+1,gz),c=point(gx+1,gz+1),d=point(gx,gz+1);
    floor.push(...a,...c,...b,...a,...d,...c);
  }
  const raw=geometryOf(floor);
  raw.deleteAttribute('normal');
  const smooth=mergeVertices(raw);raw.dispose();smooth.computeVertexNormals();
  return {floor:smooth,walls:geometryOf([])};
}

function simplifyLine(points,tolerance){
  if(points.length<=2)return points;
  const a=points[0],b=points.at(-1),dx=b.x-a.x,dz=b.z-a.z,denominator=dx*dx+dz*dz;
  let maximum=tolerance*tolerance,index=-1;
  for(let i=1;i<points.length-1;i++){
    const p=points[i],t=denominator?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/denominator)):0;
    const distance=(p.x-a.x-dx*t)**2+(p.z-a.z-dz*t)**2;
    if(distance>maximum){maximum=distance;index=i;}
  }
  return index<0?[a,b]:[...simplifyLine(points.slice(0,index+1),tolerance).slice(0,-1),...simplifyLine(points.slice(index),tolerance)];
}

// The occupancy grid remembers what was cut. It is not the visible silhouette:
// trace its boundary, remove cell-size teeth, then round the remaining corners.
export function sodContours(fragment){
  const edges=new Map();
  for(const triangle of fragment.triangles)for(let i=0;i<3;i++){
    const a=triangle.vertices[i],b=triangle.vertices[(i+1)%3],key=[a.key,b.key].sort().join('|');
    if(edges.has(key))edges.delete(key);else edges.set(key,{a,b});
  }
  const outgoing=new Map();
  for(const edge of edges.values()){
    if(!outgoing.has(edge.a.key))outgoing.set(edge.a.key,[]);
    outgoing.get(edge.a.key).push(edge);
  }
  const contours=[];
  while(edges.size){
    const first=edges.values().next().value,loop=[];let edge=first;
    while(edge){
      loop.push(edge.a);edges.delete([edge.a.key,edge.b.key].sort().join('|'));
      if(edge.b.key===first.a.key)break;
      edge=outgoing.get(edge.b.key)?.find(next=>edges.has([next.a.key,next.b.key].sort().join('|')));
    }
    if(loop.length<3)continue;
    let farthest=1;
    for(let i=2;i<loop.length;i++)if((loop[i].x-loop[0].x)**2+(loop[i].z-loop[0].z)**2
      >(loop[farthest].x-loop[0].x)**2+(loop[farthest].z-loop[0].z)**2)farthest=i;
    const tolerance=TURF_CELL_SIZE*1.5;
    let simple=[...simplifyLine(loop.slice(0,farthest+1),tolerance).slice(0,-1),
      ...simplifyLine([...loop.slice(farthest),loop[0]],tolerance).slice(0,-1)];
    if(simple.length<3)simple=loop;
    const rounded=[];
    for(let i=0;i<simple.length;i++){
      const a=simple[i],b=simple[(i+1)%simple.length];
      rounded.push({x:a.x*.8+b.x*.2,z:a.z*.8+b.z*.2},{x:a.x*.2+b.x*.8,z:a.z*.2+b.z*.8});
    }
    contours.push(rounded);
  }
  return contours;
}

export function createSodGeometry(fragment,heading,height,terrain=null,cups=[]){
  const cosine=Math.cos(heading),sine=Math.sin(heading),ground=terrain?.height(fragment.x,fragment.z)??0;
  const contours=sodContours(fragment).map(loop=>loop.map(vertex=>{
    const x=vertex.x-fragment.x,z=vertex.z-fragment.z;
    return new THREE.Vector2(x*cosine-z*sine,x*sine+z*cosine);
  })).sort((a,b)=>Math.abs(THREE.ShapeUtils.area(b))-Math.abs(THREE.ShapeUtils.area(a)));
  if(!contours.length)return geometryOf([]);
  const shape=new THREE.Shape(contours[0]);
  for(const loop of contours.slice(1))shape.holes.push(new THREE.Path(loop));
  const bevel=Math.min(.0025,height*.22,fragment.width*.05,fragment.length*.05);
  const extruded=new THREE.ExtrudeGeometry(shape,{depth:Math.max(.002,height-bevel*2),steps:1,
    bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:1});
  extruded.rotateX(Math.PI/2);extruded.translate(0,height/2-bevel,0);
  const source=extruded.attributes.position,grass=[],soil=[];
  for(let i=0;i<source.count;i+=3){
    const averageY=(source.getY(i)+source.getY(i+1)+source.getY(i+2))/3;
    const target=averageY>=height/2-bevel*.25?grass:soil;
    for(let j=0;j<3;j++){
      const x=source.getX(i+j),z=source.getZ(i+j),wx=fragment.x+x*cosine+z*sine,wz=fragment.z-x*sine+z*cosine;
      target.push(x,source.getY(i+j)+(terrain?.height(wx,wz)??0)-ground,z);
    }
  }
  extruded.dispose();
  const geometry=geometryOf([...grass,...soil]),positions=geometry.attributes.position,uv=[],colors=[],size=terrain?.size??2000;
  const palette=Object.fromEntries(Object.entries(GRASS_COLORS).map(([key,value])=>[key,new THREE.Color(value)]));
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i),wx=fragment.x+x*cosine+z*sine,wz=fragment.z-x*sine+z*cosine;
    uv.push(.5+wx/size,.5-wz/size);
    const tee=terrain?.fairwayEnd?0:teeBoxWeight(wx,wz,cups);
    const weights=terrain?.fairwayOnly?{rough:0,fairway:1-tee,green:tee}:grassSurfaceWeights(wx,wz,cups,terrain?.fairwayEnd);
    const teeTint=Math.min(tee,weights.green);
    if(i<grass.length/3)for(const channel of ['r','g','b'])colors.push(palette.rough[channel]*weights.rough+palette.fairway[channel]*weights.fairway
      +palette.green[channel]*(weights.green-teeTint)+palette.tee[channel]*teeTint);
    else colors.push(1,1,1);
  }
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.addGroup(0,grass.length/3,1);geometry.addGroup(grass.length/3,soil.length/3,0);
  geometry.deleteAttribute('normal');
  const smooth=mergeVertices(geometry);geometry.dispose();smooth.computeVertexNormals();
  const result=smooth.toNonIndexed();smooth.dispose();return result;
}
