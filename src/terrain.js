export const TERRAIN_SIZE=1024;
import { withCourseBunkers } from './bunkers.js';
import { withPondBanks } from './pond-banks.js';
import {pondCliffRadius} from './cliff-rock.js';
import {withCliffOverhang} from './cliff-overhang.js';
export const TERRAIN_STEP=2;
export const TERRAIN_SEGMENTS=TERRAIN_SIZE/TERRAIN_STEP;

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const smooth=(min,max,value)=>{const t=clamp((value-min)/(max-min),0,1);return t*t*(3-2*t);};

// The physics samples the same two triangles per grid square as the rendered
// mesh, avoiding invisible bumps, floating balls and mismatched ground contact.
export function createTerrain(seed=2731,greens=[],{island=false,landRadius=null,tees=null,ponds=[],courseHills=[],bunkers,bunkerStep=.125}={}){
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const phases=Array.from({length:4},()=>random()*Math.PI*2);
  const hills=Array.from({length:48},()=>({x:(random()-.5)*740,z:(random()-.5)*740,radius:16+random()*40,height:(random()-.38)*9}));
  // Keep visible rolling ground throughout the playable range as well as
  // the wider landscape, with a different arrangement for each seed.
  for(let i=0;i<12;i++)hills.push({x:-15-random()*230,z:(random()-.5)*140,radius:22+random()*17,height:(random()-.24)*6});
  hills.push(...courseHills);
  const coastline=landRadius??((x,z)=>islandRadius(x,z,seed));
  const base=(x,z)=>{
    let y=Math.sin(x*.037+phases[0])*Math.cos(z*.031+phases[1])*1.5
      +Math.sin(x*.084+z*.055+phases[2])*.55
      +Math.sin(x*.48+phases[3])*Math.cos(z*.41+phases[0])*.11;
    for(const hill of hills){const r2=((x-hill.x)**2+(z-hill.z)**2)/(hill.radius**2);if(r2<8)y+=hill.height*Math.exp(-r2);}
    return y;
  };
  const pads=greens.map(point=>{
    const angle=random()*Math.PI*2,grade=.018+random()*.016;
    const height=base(point.x,point.z);
    return {...point,y:island?Math.max(ISLAND_WATER_LEVEL+3.85,height):height,
      slopeX:Math.cos(angle)*grade,slopeZ:Math.sin(angle)*grade,inner:3.2*(point.greenScale??1),outer:7*(point.greenScale??1)};
  });
  // The playground hub follows the natural elevation instead of carving a
  // zero-height tee into whatever hill this seed puts beneath it. Its level
  // centre covers the sign/carts and feathers into a much wider hillside.
  for(const tee of tees??[{x:0,z:-1.25,inner:11,outer:32}]){
    const y=tee.y??base(tee.x,tee.z);
    pads.push({...tee,y:island?Math.max(ISLAND_WATER_LEVEL+3.85,y):y,slopeX:0,slopeZ:0,inner:tee.inner??4,outer:tee.outer??9});
  }
  const landHeight=(x,z)=>{
    let y=base(x,z);
    for(const pad of pads){
      const dx=x-pad.x,dz=z-pad.z,weight=1-smooth(pad.inner,pad.outer,Math.hypot(dx,dz));
      const greenHeight=pad.y+dx*pad.slopeX+dz*pad.slopeZ;
      y+=(greenHeight-y)*weight;
    }
    if(island){
      const shore=smooth(.79,1.045,coastline(x,z));
      const dry=Math.max(ISLAND_WATER_LEVEL+3.5,y);
      y=dry+(ISLAND_WATER_LEVEL-8-dry)*shore;
    }
    // Authored tee and green pads must stay level even near the outer coast.
    if(landRadius)for(const pad of pads){
      const dx=x-pad.x,dz=z-pad.z,weight=1-smooth(pad.inner,pad.outer,Math.hypot(dx,dz));
      y+=(pad.y+dx*pad.slopeX+dz*pad.slopeZ-y)*weight;
    }
    return y;
  };
  const rawHeight=(x,z)=>{
    let y=landHeight(x,z);
    for(const pond of ponds){
      const radius=pondCliffRadius(x,z,pond);
      if(radius>1.44)continue;
      let protection=1;
      // Keep a playable island around a green surrounded by water.
      for(const pad of pads){
        const distance=Math.hypot(x-pad.x,z-pad.z);
        if(distance<pad.outer)protection*=smooth(pad.inner,pad.outer,distance);
      }
      // The rock meshes form the exposed cliff. Keep the original turf level
      // right up to them; the former broad, raised bank made a second green
      // wall behind the stones even when its rock material was hidden.
      // Keep the drop on the pond side of the slabs. Carving behind their
      // outer footprint leaves a narrow trench that a walking capsule can
      // fall into between the turf and the rock collision surface.
      y+=(ISLAND_WATER_LEVEL-2.5-y)*(1-smooth(.94,1.08,radius))*protection;
    }
    return y;
  };
  const stride=TERRAIN_SEGMENTS+1,heights=new Float32Array(stride**2);
  for(let row=0;row<stride;row++)for(let col=0;col<stride;col++)heights[row*stride+col]=rawHeight(col*TERRAIN_STEP-TERRAIN_SIZE/2,row*TERRAIN_STEP-TERRAIN_SIZE/2);
  const sample=(x,z,out={})=>{
    const px=clamp((x+TERRAIN_SIZE/2)/TERRAIN_STEP,0,TERRAIN_SEGMENTS-1e-7),pz=clamp((z+TERRAIN_SIZE/2)/TERRAIN_STEP,0,TERRAIN_SEGMENTS-1e-7);
    const col=Math.floor(px),row=Math.floor(pz),u=px-col,v=pz-row,index=row*stride+col;
    const h00=heights[index],h10=heights[index+1],h01=heights[index+stride],h11=heights[index+stride+1];
    let gx,gz,height;
    if(u+v<=1){gx=(h10-h00)/TERRAIN_STEP;gz=(h01-h00)/TERRAIN_STEP;height=h00+(h10-h00)*u+(h01-h00)*v;}
    else{gx=(h11-h01)/TERRAIN_STEP;gz=(h11-h10)/TERRAIN_STEP;height=h11+(h01-h11)*(1-u)+(h10-h11)*(1-v);}
    const inverse=1/Math.hypot(gx,1,gz);
    Object.assign(out,{height,slopeX:gx,slopeZ:gz,nx:-gx*inverse,ny:inverse,nz:-gz*inverse});return out;
  };
  const scratch={};
  const pondTerrain=withPondBanks({seed,heights,size:TERRAIN_SIZE,segments:TERRAIN_SEGMENTS,step:TERRAIN_STEP,sample,
    waterLevel:island?ISLAND_WATER_LEVEL:null,coastRadius:island?coastline:null,
    tees,ponds,landHeight,isLand:island?(x,z)=>coastline(x,z)<.84&&(!ponds.length||sample(x,z,scratch).height>ISLAND_WATER_LEVEL+2.7):()=>true,
    height:(x,z)=>sample(x,z,scratch).height},rawHeight);
  return withCliffOverhang(withCourseBunkers(pondTerrain,bunkers,{step:bunkerStep}));
}
import { islandRadius, ISLAND_WATER_LEVEL } from './maps.js';

