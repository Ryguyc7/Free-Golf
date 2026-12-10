import * as THREE from 'three';
import { TURF_MASK_GLSL } from './turf-mask.js';
import { courseTeeWeight, routeFairwayWeight, courseSurfaceGLSL } from './course-surfaces.js';

export const GRASS_COLORS={rough:'#57863f',fairway:'#82b455',green:'#a1c875',tee:'#7eae53'};
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};

// The level tee pad is its own short-cut surface, separate from the fairway.
export function teeBoxWeight(x,z,cups=null){return cups?.[0]?.route?courseTeeWeight(x,z,cups):1-smooth(3.2,5.5,Math.hypot(x,z+1.25));}

export function puttingGreenWeight(x,z,hole,index=0){
  if(hole.radius<=0)return 0;
  const scale=hole.greenScale??1,gx=(x-hole.x)/scale,gz=(z-hole.z)*1.12/scale,angle=Math.atan2(gz,gx);
  const edge=Math.sin(angle*3+index)*.3+Math.cos(angle*5-index)*.18;
  return 1-smooth(3.5,5.4,Math.hypot(gx,gz)+edge);
}

// Shared world-space regions keep the painted surface and real blades aligned.
export function grassSurfaceWeights(x,z,cups,fairwayEnd=null){
  if(cups[0]?.route){
    let fairway=0,green=teeBoxWeight(x,z,cups);
    cups.forEach((hole,i)=>{
      const b=hole.bounds;if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)return;
      fairway=Math.max(fairway,routeFairwayWeight(x,z,hole));
      green=Math.max(green,puttingGreenWeight(x,z,hole,i));
    });
    return {rough:(1-fairway)*(1-green),fairway:fairway*(1-green),green};
  }
  if(fairwayEnd?.radius){
    const blend=fairwayEnd.transition??1.5,rough=smooth(fairwayEnd.radius-blend,fairwayEnd.radius+blend,Math.hypot(x,z));
    return {rough,fairway:1-rough,green:0};
  }
  const teeDistance=Math.hypot(x,z+1.25);
  let fairway=fairwayEnd?1-smooth(3,7,teeDistance):0,green=0;
  cups.forEach((hole,i)=>{
    if(hole.radius<=0)return;
    const dx=hole.x,dz=hole.z+1.25,length=Math.hypot(dx,dz)||1;
    const t=Math.max(0,Math.min(1,(x*dx+(z+1.25)*dz)/(length*length)));
    const bend=Math.sin(t*Math.PI)*Math.sin(t*Math.PI*2+i*1.7)*2.5;
    const cx=dx*t-dz/length*bend,cz=-1.25+dz*t+dx/length*bend;
    const width=5.4+Math.sin(t*Math.PI)*1.4;
    fairway=Math.max(fairway,1-smooth(width-1.5,width+2.5,Math.hypot(x-cx,z-cz)));
    green=Math.max(green,puttingGreenWeight(x,z,hole,i));
  });
  if(!fairwayEnd){
    fairway*=smooth(6.5,8.5,teeDistance);
    // Use the existing short-cut turf channel so grass, sod and ground agree.
    green=Math.max(green,teeBoxWeight(x,z));
  }else{
    const clearing=smooth(fairwayEnd.z-fairwayEnd.transition,fairwayEnd.z,z);
    fairway*=clearing;green*=clearing;
  }
  return {rough:(1-fairway)*(1-green),fairway:fairway*(1-green),green};
}

export function grassSurfaceGLSL(count,fairwayEnd=null,cups=null){
  if(cups?.[0]?.route)return courseSurfaceGLSL(cups);
  if(fairwayEnd?.radius){const blend=fairwayEnd.transition??1.5;return `
float teeBoxWeight(vec2 p){return 0.0;}
vec3 grassSurface(vec2 p){float rough=smoothstep(${(fairwayEnd.radius-blend).toFixed(4)},${(fairwayEnd.radius+blend).toFixed(4)},length(p));return vec3(rough,1.0-rough,0.0);}`;}
  return `
float teeBoxWeight(vec2 p){return 1.0-smoothstep(3.2,5.5,distance(p,vec2(0.0,-1.25)));}
vec3 grassSurface(vec2 p){
  float teeDistance=distance(p,vec2(0.0,-1.25));
  float fairway=${fairwayEnd?'1.0-smoothstep(3.0,7.0,teeDistance)':'0.0'};
  float green=0.0;
  for(int i=0;i<${count};i++){
    if(grassCups[i].z<=0.0)continue;
    vec2 delta=grassCups[i].xy-vec2(0.0,-1.25);
    float routeLength=max(length(delta),1.0);
    float t=clamp(dot(p-vec2(0.0,-1.25),delta)/(routeLength*routeLength),0.0,1.0);
    float bend=sin(t*3.14159265)*sin(t*6.2831853+float(i)*1.7)*2.5;
    vec2 centre=vec2(0.0,-1.25)+delta*t+vec2(-delta.y,delta.x)/routeLength*bend;
    float width=5.4+sin(t*3.14159265)*1.4;
    fairway=max(fairway,1.0-smoothstep(width-1.5,width+2.5,distance(p,centre)));
    vec2 offset=(p-grassCups[i].xy)*vec2(1.0,1.12);
    float angle=atan(offset.y,offset.x);
    float edge=sin(angle*3.0+float(i))*.3+cos(angle*5.0-float(i))*.18;
    green=max(green,1.0-smoothstep(3.5,5.4,length(offset)+edge));
  }
  ${fairwayEnd?`float clearing=smoothstep(${(fairwayEnd.z-fairwayEnd.transition).toFixed(4)},${fairwayEnd.z.toFixed(4)},p.y);
  fairway*=clearing;green*=clearing;`:`fairway*=smoothstep(6.5,8.5,teeDistance);
  green=max(green,teeBoxWeight(p));`}
  return vec3((1.0-fairway)*(1.0-green),fairway*(1.0-green),green);
}`;}

export function patchGrassShader(shader,cups,turfUniforms,{blades=false,fadeStart=10,fadeEnd=14,appearStart=0,appearEnd=0}={}){
  shader.uniforms.grassCups={value:cups.map(hole=>new THREE.Vector3(hole.x,hole.z,hole.radius))};
  shader.vertexShader=`varying vec3 vGrassWorld;\n${shader.vertexShader}`;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
    ${blades?`
    #ifdef USE_INSTANCING
      vec3 grassRoot=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
      float grassDistance=distance(cameraPosition.xz,grassRoot.xz);
      float grassCoverage=1.0-smoothstep(${fadeStart.toFixed(1)},${fadeEnd.toFixed(1)},grassDistance);
      ${appearEnd>appearStart?`grassCoverage*=smoothstep(${appearStart.toFixed(1)},${appearEnd.toFixed(1)},grassDistance);`:''}
      // Width and height both scale here: sqrt keeps projected coverage linear
      // across the overlapping layers instead of leaving a half-empty ring.
      grassCoverage=sqrt(max(0.0,grassCoverage));
      transformed*=grassCoverage;
    #endif
    `:''}
    vec4 grassPosition=vec4(transformed,1.0);
    #ifdef USE_INSTANCING
      grassPosition=instanceMatrix*grassPosition;
    #endif
    vGrassWorld=(modelMatrix*grassPosition).xyz;
    #include <project_vertex>
  `);
  shader.fragmentShader=`varying vec3 vGrassWorld;\nuniform vec3 grassCups[${cups.length}];\n${turfUniforms?TURF_MASK_GLSL:''}\n${shader.fragmentShader}`;
  if(turfUniforms)Object.assign(shader.uniforms,turfUniforms);
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    ${turfUniforms?'if(turfRemoved(vGrassWorld.xz))discard;':''}
    for(int i=0;i<${cups.length};i++){
      if(grassCups[i].z>0.0&&distance(vGrassWorld.xz,grassCups[i].xy)<grassCups[i].z)discard;
    }
  `);
}
