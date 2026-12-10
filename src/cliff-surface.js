import * as THREE from 'three';
import {pondCliffRadius,pondCliffRadiusGLSL,POND_ROCK_GLSL} from './cliff-rock.js';
import {cliffGrainTexture,CLIFF_STONE_TEXTURE_GLSL} from './rock-texture.js';

// Only genuinely steep ground becomes exposed rock. Rolling fairways stay
// grassy, with a soft stone-to-turf transition along the cap.
export const CLIFF_START_NORMAL_Y=Math.cos(50*Math.PI/180);
export const CLIFF_FULL_NORMAL_Y=Math.cos(58*Math.PI/180);
const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};
export function cliffWeight(normalY){return smooth(CLIFF_START_NORMAL_Y,CLIFF_FULL_NORMAL_Y,normalY);}

export function pondCliffCoverage(x,z,coverage,ponds=[]){
  for(const pond of ponds){
    const radius=pondCliffRadius(x,z,pond);
    if(radius>=1.45)continue;
    const rim=1-smooth(1.22,1.35,radius);
    coverage+=(rim-coverage)*smooth(.88,.98,radius);
  }
  return coverage;
}

// Use the rendered mesh's interpolated slope for both the material and the
// grass roots. No distance-based mesh swap or overlapping rock layer is needed.
export function createCliffSurfaceField(geometry,terrain){
  const segments=terrain?.segments??1,size=terrain?.size??2000,stride=segments+1,step=size/segments;
  const attribute=new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count),1);
  geometry.setAttribute('terrainCliffNormalY',attribute);
  const texture=new THREE.DataTexture(attribute.array,stride,stride,THREE.RedFormat,THREE.FloatType);
  texture.name='Continuous cliff coverage field';texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  const uniforms={terrainCliffMap:{value:texture},terrainCliffBounds:{value:new THREE.Vector4(-size/2,-size/2,step,segments)}};
  let originX=0,originZ=0;
  const attachPondDepth=patch=>{
    const positions=patch.attributes.position,depth=new Float32Array(positions.count);
    if(terrain?.ponds?.length&&terrain.landHeight)for(let i=0;i<positions.count;i++){
      const x=positions.getX(i)+originX,z=positions.getZ(i)+originZ;
      // Depth is only read by the local pond cutout. Evaluating landHeight
      // for the entire kilometre-wide grid needlessly repeats all hill/pad
      // calculations hundreds of thousands of times on every pond map.
      if(!terrain.ponds.some(p=>Math.abs(x-p.x)<p.rx*1.6+2&&Math.abs(z-p.z)<p.rz*1.6+2))continue;
      depth[i]=Math.max(0,terrain.landHeight(x,z)-positions.getY(i));
    }
    patch.setAttribute('terrainPondDepth',new THREE.Float32BufferAttribute(depth,1));
  };
  const field={
    uniforms,
    // Pond walls are model geometry; islands use the small analytic slab
    // shader below. Neither needs the former full-resolution pond texture bake.
    rockGLSL:`
    vec4 islandCliffBlocks(vec3 world){
      ${(terrain?.ponds??[]).map(p=>`{
        vec2 q=(world.xz-vec2(${p.x.toFixed(6)},${p.z.toFixed(6)}))/vec2(${p.rx.toFixed(6)},${p.rz.toFixed(6)});
        if(length(q)<.65){
          float angle=atan(q.y,q.x);
          return rockBlockCell(vec2(angle*1.909859317+12.0,world.y/4.2+sin(angle*3.0)*.24),12.0,${Math.abs(Math.round(p.x*13+p.z*7)).toFixed(1)});
        }
      }`).join('\n')}
      return vec4(1.0,.5,0.0,0.0);
    }
    vec4 cliffBlocksAt(vec3 world){
      return rockBlockCell(vec2((world.x*.8+world.z*.6)/3.5,world.y/3.1),0.0,19.0);
    }`,
    pondGLSL:(terrain?.ponds??[]).map(p=>`{
      float radius=${pondCliffRadiusGLSL('world',p)};
      if(radius<1.45)coverage=mix(coverage,1.0-smoothstep(1.22,1.35,radius),smoothstep(.88,.98,radius));
    }`).join('\n'),
    update(x=0,z=0){
      originX=x;originZ=z;
      const normal=geometry.attributes.normal;
      for(let row=0;row<stride;row++)for(let col=0;col<stride;col++){
        let total=0,weight=0;
        // Smooth the coverage field, not the terrain itself. This removes the
        // alternating triangular teeth along coarse-grid pond/cliff edges,
        // while physics and the visible surface keep the same geometry.
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
          const x=Math.max(0,Math.min(segments,col+dx)),z=Math.max(0,Math.min(segments,row+dz));
          const w=(dx===0?2:1)*(dz===0?2:1);total+=normal.getY(z*stride+x)*w;weight+=w;
        }
        const i=row*stride+col;attribute.setX(i,normal.getY(i)*.5+total/weight*.5);
      }
      attribute.needsUpdate=true;
      texture.needsUpdate=true;uniforms.terrainCliffBounds.value.set(x-size/2,z-size/2,step,segments);
      attachPondDepth(geometry);
    },
    normalY(x,z){
      const gx=(x-originX+size/2)/step,gz=(z-originZ+size/2)/step;
      if(gx<0||gz<0||gx>segments||gz>segments)return 1;
      const col=Math.min(segments-1,Math.floor(gx)),row=Math.min(segments-1,Math.floor(gz));
      const u=gx-col,v=gz-row,i=row*stride+col,a=attribute.array;
      return (a[i]*(1-u)+a[i+1]*u)*(1-v)+(a[i+stride]*(1-u)+a[i+stride+1]*u)*v;
    },
    weight(x,z){
      // Fine island banks must not inherit the coarse terrain's grassy mask.
      // Match the slope used by the bank material so blades stop at the lip.
      const island=terrain?.sample&&(terrain.ponds??[]).some(pond=>pondCliffRadius(x,z,pond)<.65);
      const normalY=island?terrain.sample(x,z).ny:field.normalY(x,z);
      return pondCliffCoverage(x,z,cliffWeight(normalY),terrain?.ponds);
    },
    attach(patch){
      const p=patch.attributes.position,values=new Float32Array(p.count);
      for(let i=0;i<p.count;i++)values[i]=field.normalY(p.getX(i),p.getZ(i));
      patch.setAttribute('terrainCliffNormalY',new THREE.Float32BufferAttribute(values,1));
      attachPondDepth(patch);
    },
    dispose(){texture.dispose();},
  };
  field.update();return field;
}

export const CLIFF_GLSL=`
${POND_ROCK_GLSL}
${CLIFF_STONE_TEXTURE_GLSL}
vec4 cliffBlocksAt(vec3 p);
float cliffCoverage(float normalY){return smoothstep(0.0,1.0,(${CLIFF_START_NORMAL_Y.toFixed(8)}-normalY)/${(CLIFF_START_NORMAL_Y-CLIFF_FULL_NORMAL_Y).toFixed(8)});}
float cliffHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float cliffNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(mix(cliffHash(i),cliffHash(i+vec3(1,0,0)),f.x),
    mix(cliffHash(i+vec3(0,1,0)),cliffHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(cliffHash(i+vec3(0,0,1)),cliffHash(i+vec3(1,0,1)),f.x),
    mix(cliffHash(i+vec3(0,1,1)),cliffHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
vec3 cliffRockColor(vec3 p,vec3 stoneDetail){
  vec4 blocks=cliffBlocksAt(p);
  float weather=cliffNoise(p*2.8+vec3(3.2,0.0,7.1));
  // Mineral color sits on real rock planes; no blurred dark cell outlines.
  vec3 stone=mix(cliffStone,stoneDetail,.30)*(.94+blocks.y*.08);
  float joint=1.0-smoothstep(.2,.9,blocks.x);
  stone*=.97+(weather-.5)*.035;
  return mix(stone,cliffDark,joint*.10);
}`;

export function patchCliffGroundShader(shader,field){
  shader.vertexShader=`attribute float terrainPondDepth;\nvarying float vPondCutDepth;\nvarying vec3 vCliffWorldNormal;\n${shader.vertexShader}`;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPondCutDepth=terrainPondDepth;');
  shader.vertexShader=shader.vertexShader.replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
    vCliffWorldNormal=inverseTransformDirection(transformedNormal,viewMatrix);`);
  shader.uniforms.cliffStoneMap={value:cliffGrainTexture()};
  for(const [name,color] of Object.entries({cliffDark:'#444b40',cliffStone:'#77796b',cliffLight:'#aaa591'}))shader.uniforms[name]={value:new THREE.Color(color)};
  Object.assign(shader.uniforms,field.uniforms);
  // Sample in world space instead of interpolating a mask across the terrain
  // triangles. Manual bilinear filtering works on float textures without
  // relying on optional float-linear filtering support.
  shader.fragmentShader=`varying float vPondCutDepth;\nvarying vec3 vCliffWorldNormal;
    uniform sampler2D terrainCliffMap;
    uniform vec4 terrainCliffBounds;
    uniform vec3 cliffDark,cliffStone,cliffLight;
    float terrainCliffNormalYAt(vec2 world){
      vec2 grid=(world-terrainCliffBounds.xy)/terrainCliffBounds.z;
      if(any(lessThan(grid,vec2(0.0)))||any(greaterThan(grid,vec2(terrainCliffBounds.w))))return 1.0;
      vec2 cell=floor(grid),f=fract(grid);float texel=1.0/(terrainCliffBounds.w+1.0);
      vec2 uv=(cell+.5)*texel;
      float a=texture2D(terrainCliffMap,uv).r,b=texture2D(terrainCliffMap,uv+vec2(texel,0.0)).r;
      float c=texture2D(terrainCliffMap,uv+vec2(0.0,texel)).r,d=texture2D(terrainCliffMap,uv+vec2(texel)).r;
      return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    }
    ${CLIFF_GLSL}
    ${field.rockGLSL}
    float terrainCliffCoverageAt(vec2 world){
      float coverage=cliffCoverage(terrainCliffNormalYAt(world));
      ${field.pondGLSL}
      return coverage;
    }\n${shader.fragmentShader}`;
  // Smooth bank normals carry the lighting; never reintroduce triangle faces.
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    if(cliffAmount>0.001){
    vec3 stoneNormal=normalize(nonPerturbedNormal);
    // The terrain already contains these rock ledges. Deriving another bump
    // normal from their baked texels exposes a repeating quarter-metre grid.
    normal=normalize(mix(normal,stoneNormal,smoothstep(.025,.50,cliffAmount)));
    if(islandCliff>0.001){
      // Broad, slightly tilted stone planes break up the smooth bank lighting.
      // The solid bank silhouette and collision remain a single sealed mesh.
      vec3 worldNormal=normalize(vCliffWorldNormal);
      vec3 tangent=normalize(vec3(worldNormal.z,0.0,-worldNormal.x));
      vec3 planeNormal=normalize(worldNormal+tangent*(islandBlocks.y-.5)*.32+vec3(0.0,islandBlocks.z*.9,0.0));
      normal=normalize(mix(normal,mat3(viewMatrix)*planeNormal,islandCliff*.85));
    }
    }`);
}
