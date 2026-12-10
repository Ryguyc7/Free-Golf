// Smooth, low-frequency variation shared by the sea and its wet-sand edge.
const fract=value=>value-Math.floor(value);
const hash=(x,z)=>fract(Math.sin(x*127.1+z*311.7)*43758.5453);
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,z){
  const ix=Math.floor(x),iz=Math.floor(z);let u=fract(x),v=fract(z);
  u=u*u*u*(u*(u*6-15)+10);v=v*v*v*(v*(v*6-15)+10);
  return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}

// The splash rides the same broad waves instead of clipping through their crests.
export function oceanWaveHeight(x,z,time){
  const warp=noise(x*.046+time*.018,z*.046-time*.012);
  const crossing=noise(x*.071-time*.012+37,z*.071+time*.009-19);
  const amplitude=.82+crossing*.18;
  return (Math.sin(x*.30+z*.12-time*1.25+warp*2.2+crossing*.5)*.46
    +Math.sin(x*-.18+z*.28-time*.92+crossing*1.7)*.22
    +Math.sin(x*.07+z*.05-time*.4)*.10
    +Math.sin(x*.51-z*.37-time*1.6+warp*3)*.06)*amplitude;
}

export const WATER_NOISE_GLSL=`
float waterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float waterNoise(vec2 p){
  vec2 cell=floor(p),f=fract(p);
  f=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(waterHash(cell),waterHash(cell+vec2(1.0,0.0)),f.x),
    mix(waterHash(cell+vec2(0.0,1.0)),waterHash(cell+vec2(1.0)),f.x),f.y);
}
float waterWave(vec2 p,float time){
  float warp=waterNoise(p*.046+vec2(time*.018,-time*.012));
  float crossing=waterNoise(p*.071+vec2(-time*.012+37.0,time*.009-19.0));
  float amplitude=.82+crossing*.18;
  return (sin(dot(p,vec2(.30,.12))-time*1.25+warp*2.2+crossing*.5)*.46
    +sin(dot(p,vec2(-.18,.28))-time*.92+crossing*1.7)*.22
    +sin(dot(p,vec2(.07,.05))-time*.4)*.10
    +sin(dot(p,vec2(.51,-.37))-time*1.6+warp*3.0)*.06)*amplitude;
}
float waterRipple(vec2 p,float time){
  return sin(dot(p,vec2(.91,.37))-time*1.25+sin(dot(p,vec2(.12,-.17))+time*.28)*.7)*.022
    +sin(dot(p,vec2(-.63,1.31))+time*.86)*.012;
}
`;

// DataTexture texels are heightfield vertices, including both end vertices.
// Interpolate the same triangles as the ground instead of showing texel blocks.
export const OCEAN_DEPTH_GLSL=`
float oceanBedHeight(vec2 world){
  float segments=oceanHeightMapSize-1.0;
  vec2 grid=clamp(world/oceanTerrainSize+.5,0.0,1.0)*segments;
  vec2 cell=min(floor(grid),vec2(segments-1.0)),f=grid-cell;
  vec2 uv=(cell+.5)/oceanHeightMapSize;
  float stepSize=1.0/oceanHeightMapSize;
  float a=texture2D(oceanHeightMap,uv).r;
  float b=texture2D(oceanHeightMap,uv+vec2(stepSize,0.0)).r;
  float c=texture2D(oceanHeightMap,uv+vec2(0.0,stepSize)).r;
  float d=texture2D(oceanHeightMap,uv+vec2(stepSize)).r;
  if(f.x+f.y<=1.0)return a+(b-a)*f.x+(c-a)*f.y;
  return d+(c-d)*(1.0-f.x)+(b-d)*(1.0-f.y);
}
`;
