import * as THREE from 'three';
import { createClouds } from './clouds.js';
import { createNightStars } from './night-stars.js';
import { CloudMotion } from './cloud-motion.js';

export const HORIZON_COLOR = '#e9b691';
export const SUN_OFFSET = { x: -34, y: 13, z: 20 };

export function createSky() {
  const sky=new THREE.Group();sky.name='Day and night sky';
  const sunDirection=new THREE.Vector3(SUN_OFFSET.x,SUN_OFFSET.y,SUN_OFFSET.z).normalize();
  const dome=new THREE.Mesh(new THREE.SphereGeometry(480,40,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{
      horizon:{value:new THREE.Color(HORIZON_COLOR)},
      rose:{value:new THREE.Color('#c194a5')},
      zenith:{value:new THREE.Color('#687bab')},
      below:{value:new THREE.Color('#b49b85')},
      sunDirection:{value:sunDirection},
      sunWarmth:{value:new THREE.Color('#ffd49a')},
      sunStrength:{value:1},
      weatherCover:{value:0},weatherTime:{value:0},cloudDrift:{value:new THREE.Vector2()},cloudDark:{value:new THREE.Color('#697c83')},cloudLight:{value:new THREE.Color('#b7c1c1')},
    },
    vertexShader:`varying vec3 skyDirection;
      void main(){skyDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 skyDirection;
      uniform vec3 horizon,rose,zenith,below,sunDirection,sunWarmth,cloudDark,cloudLight;uniform float sunStrength,weatherCover,weatherTime;
      uniform vec2 cloudDrift;
      float cloudHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float cloudNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(cloudHash(i),cloudHash(i+vec2(1,0)),f.x),mix(cloudHash(i+vec2(0,1)),cloudHash(i+1.0),f.x),f.y);}
      void main(){
        vec3 direction=normalize(skyDirection);
        float altitude=max(0.0,direction.y);
        vec3 color=mix(horizon,rose,smoothstep(0.0,.48,altitude));
        color=mix(color,zenith,smoothstep(.25,.94,altitude));
        if(direction.y<0.0)color=mix(horizon,below,smoothstep(0.0,.55,-direction.y));
        float towardSun=max(0.0,dot(direction,sunDirection));
        float glow=pow(towardSun,24.0)*.42*sunStrength;
        color=mix(color,sunWarmth,glow);
        color+=sunWarmth*pow(towardSun,180.0)*.13*sunStrength;
        vec2 cloudUV=direction.xz/max(.26,direction.y+.36)*3.4-cloudDrift*.004+vec2(weatherTime*.001,0.0);
        float banks=cloudNoise(cloudUV)*.64+cloudNoise(cloudUV*2.1)*.26+cloudNoise(cloudUV*4.0)*.10;
        vec3 overcast=mix(cloudDark,cloudLight,smoothstep(.18,.85,banks));
        color=mix(color,overcast,weatherCover*smoothstep(-.12,.12,direction.y));
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.name='Peach and lavender sky gradient';dome.renderOrder=-100;sky.add(dome);

  const clouds=createClouds(sunDirection);
  const cloudMotion=new CloudMotion(clouds);
  sky.add(...clouds);
  const stars=createNightStars();sky.add(stars);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(5.5,20,12),new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,1.9,.85),fog:false,transparent:true,depthWrite:false}));
  sun.name='Warm low sun';sun.position.copy(sunDirection).multiplyScalar(430);sun.renderOrder=-95;sky.add(sun);
  const moon=new THREE.Mesh(new THREE.SphereGeometry(4.2,24,16),new THREE.MeshBasicMaterial({color:'#d8e4ff',fog:false,transparent:true,depthWrite:false}));
  moon.name='Night moon';moon.renderOrder=-96;moon.visible=false;sky.add(moon);
  const cloudMaterials=[...new Set(clouds.map(cloud=>cloud.material))];
  let time=0,starOpacity=0;
  sky.userData.setEnvironment=state=>{
    const uniforms=dome.material.uniforms;
    for(const key of ['horizon','rose','zenith','below'])uniforms[key].value.copy(state[key]);
    uniforms.weatherCover.value=state.weatherCloud??0;uniforms.cloudDark.value.copy(state.cloudBase);uniforms.cloudLight.value.copy(state.cloudTop);
    sunDirection.copy(state.sunDirection);uniforms.sunWarmth.value.copy(state.sunColor);uniforms.sunStrength.value=state.sunGlow;
    sun.position.copy(state.sunDirection).multiplyScalar(430);sun.material.color.copy(state.sunColor).multiplyScalar(3);
    sun.material.opacity=state.sunOpacity;sun.visible=state.sunOpacity>.001;
    moon.position.copy(state.moonDirection).multiplyScalar(430);moon.material.opacity=state.moonOpacity;moon.visible=state.moonOpacity>.001;
    for(const material of cloudMaterials){
      material.uniforms.sunDirection.value.copy(state.lightDirection).negate();
      material.uniforms.topColor.value.copy(state.cloudTop);material.uniforms.baseColor.value.copy(state.cloudBase);
      material.uniforms.sunlight.value.copy(state.cloudSun);
    }
    starOpacity=state.starOpacity;
    stars.userData.setPhase(state.phase);
  };
  sky.userData.update=(dt,wind,weather)=>{
    time+=dt;
    dome.material.uniforms.weatherTime.value=time;
    cloudMotion.update(dt,wind,weather);dome.material.uniforms.cloudDrift.value.copy(cloudMotion.drift);
    stars.userData.update(dt,starOpacity);
  };
  sky.traverse(node=>{node.frustumCulled=false;});
  return sky;
}
