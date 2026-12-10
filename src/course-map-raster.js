import {grassSurfaceWeights} from './grass-surface.js';

// Use the playable island's heightfield and surface masks, including its real
// cut bunkers, pond banks and coastline. No approximate stroked route shapes.
export function courseMapSample(course,x,z){
  const surface=course.terrain.sample(x,z),height=surface.height;
  if(height<=course.waterLevel)return {kind:'water',height,depth:course.waterLevel-height};
  const sand=course.terrain.sandWeight(x,z),weights=grassSurfaceWeights(x,z,course.holes,course.terrain.fairwayEnd);
  return {kind:sand>.5?'sand':weights.green>.5?'green':weights.fairway>.5?'fairway':'rough',height,sand,...weights,
    shade:Math.max(.77,Math.min(1.07,.83+.20*surface.ny+.12*surface.nx-.09*surface.nz))};
}

export function courseMapBounds(course,aspect=320/144){
  const source=course.terrain.sceneryBounds;
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(let z=source.minZ;z<=source.maxZ;z+=3)for(let x=source.minX;x<=source.maxX;x+=3){
    if(course.terrain.height(x,z)<=course.waterLevel)continue;
    minX=Math.min(minX,x);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxZ=Math.max(maxZ,z);
  }
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
  const width=Math.max(maxX-minX+20,(maxZ-minZ+20)*aspect),height=width/aspect;
  return {minX:cx-width/2,maxX:cx+width/2,minZ:cz-height/2,maxZ:cz+height/2};
}

export function projectCourseMap(point,bounds,width,height){
  return {x:(point.x-bounds.minX)/(bounds.maxX-bounds.minX)*width,y:(point.z-bounds.minZ)/(bounds.maxZ-bounds.minZ)*height};
}

const water=[64,105,107],shallow=[103,151,139],rough=[79,110,67],fairway=[151,179,104],green=[196,211,142],sand=[224,203,151];
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function courseMapColor(sample){
  if(sample.kind==='water')return blend(shallow,water,Math.min(1,sample.depth/3));
  let color=blend(rough,fairway,sample.fairway);color=blend(color,green,sample.green);color=blend(color,sand,sample.sand);
  // A narrow sandy shore and restrained hill shading keep hazards readable.
  if(sample.height< -5.4)color=blend(color,sand,Math.max(0,(-5.4-sample.height)/1.1)*.65);
  return color.map(value=>Math.round(Math.min(255,value*sample.shade)));
}
