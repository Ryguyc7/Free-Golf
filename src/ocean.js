import * as THREE from 'three';
import { WATER_NOISE_GLSL, OCEAN_DEPTH_GLSL, oceanWaveHeight } from './water-shading.js';
import { createOceanGeometry } from './ocean-geometry.js';
import {createWaterSplash,WATER_SPLASH_RINGS_GLSL} from './water-splash.js';
export { createOceanGeometry } from './ocean-geometry.js';

export function createOcean(terrain,level,{geometry=null,waveAmplitude=1,waveSpeed=1}={}){
  const root=new THREE.Group();root.name='Island ocean';
  const time={value:0},stride=terrain.segments+1;
  const heightMap=new THREE.DataTexture(terrain.heights,stride,stride,THREE.RedFormat,THREE.FloatType);
  heightMap.minFilter=heightMap.magFilter=THREE.NearestFilter;heightMap.needsUpdate=true;
  const material=new THREE.MeshStandardMaterial({color:'#43b6c5',roughness:.72,metalness:0,side:THREE.DoubleSide});
  material.addEventListener('dispose',()=>heightMap.dispose());
  const night={value:0};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,splash.userData.rippleUniforms);
    Object.assign(shader.uniforms,{oceanTime:time,oceanWaveAmplitude:{value:waveAmplitude},oceanWaveSpeed:{value:waveSpeed},oceanNight:night,oceanHeightMap:{value:heightMap},oceanLevel:{value:level},oceanTerrainSize:{value:terrain.size},oceanHeightMapSize:{value:stride}});
    shader.vertexShader=`uniform float oceanTime,oceanWaveAmplitude,oceanWaveSpeed;varying vec3 vOceanWaveNormal;varying vec3 vOceanWorld;\n${WATER_NOISE_GLSL}\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float waveTime=oceanTime*oceanWaveSpeed;
      float wave=waterWave(transformed.xz,waveTime)*oceanWaveAmplitude;
      float slopeX=(waterWave(transformed.xz+vec2(.20,0.0),waveTime)*oceanWaveAmplitude-wave)/.20;
      float slopeZ=(waterWave(transformed.xz+vec2(0.0,.20),waveTime)*oceanWaveAmplitude-wave)/.20;
      vOceanWaveNormal=mat3(modelMatrix)*normalize(vec3(-slopeX,1.0,-slopeZ));
      transformed.y+=wave;
    `).replace('#include <project_vertex>',`
      vOceanWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader=`uniform float oceanTime,oceanNight,oceanLevel,oceanTerrainSize,oceanHeightMapSize;uniform sampler2D oceanHeightMap;varying vec3 vOceanWaveNormal;varying vec3 vOceanWorld;\n${WATER_NOISE_GLSL}\n${OCEAN_DEPTH_GLSL}\n${WATER_SPLASH_RINGS_GLSL}\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float floorHeight=oceanBedHeight(vOceanWorld.xz);
      float depth=max(0.0,vOceanWorld.y-floorHeight);
      vec3 shallow=vec3(.13,.73,.57),deep=vec3(.035,.32,.43);
      vec3 sea=mix(shallow,deep,smoothstep(.15,6.5,depth));
      // Light the moving geometry itself. No scrolling white patches or
      // painted sky reflection; foam stays at the actual sand contact.
      float contactFoam=1.0-smoothstep(.015,.13,depth);
      diffuseColor.rgb=mix(sea,vec3(.65,.85,.74),contactFoam*.55);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // Adjacent triangles interpolate the same wave normals at shared points.
      // Lighting follows the rolling waves without exposing their mesh edges.
      vec3 waveNormal=normalize(vOceanWaveNormal);
      if(!gl_FrontFacing)waveNormal=-waveNormal;
      normal=normalize(mat3(viewMatrix)*waveNormal);
      nonPerturbedNormal=normal;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // The underside forms a continuous water ceiling instead of exposing
      // the sky through a single-sided sheet. Soft transmitted light remains
      // readable even when the sun is above the opposite face.
      if(!gl_FrontFacing){
        float ripples=.5+.5*waterRipple(vOceanWorld.xz,oceanTime)/.034;
        vec3 transmitted=mix(vec3(.09,.32,.29),vec3(.012,.045,.075),oceanNight);
        outgoingLight=transmitted*(.94+ripples*.12);
      }
      if(gl_FrontFacing)outgoingLight=waterSplashRings(outgoingLight,vOceanWorld.xz);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey=()=> 'smooth-turquoise-ocean-v8-surface-ripples';
  const water=new THREE.Mesh(geometry??createOceanGeometry(terrain.seed),material);
  water.position.y=level;root.add(water);
  root.userData.surfaceHeight=(x,z)=>level+oceanWaveHeight(x,z,time.value*waveSpeed)*waveAmplitude;
  const splash=createWaterSplash(root.userData.surfaceHeight);root.add(splash);
  root.userData.splash=(x,z,velocity)=>splash.userData.launch(x,z,velocity);
  root.userData.update=(dt,nightAmount=0)=>{
    time.value+=dt;night.value=THREE.MathUtils.clamp(nightAmount,0,1);
    splash.userData.update(dt);
  };
  return root;
}
