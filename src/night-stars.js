import * as THREE from 'three';
import { CELESTIAL_POLE } from './day-night-cycle.js';

export const NIGHT_STAR_COUNT=3600;
export function createNightStars(){
  let seed=0x73746172;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const positions=[],colors=[],sizes=[],phases=[];
  const cool=new THREE.Color('#b9d2ff'),warm=new THREE.Color('#fff3de'),color=new THREE.Color();
  for(let i=0;i<NIGHT_STAR_COUNT;i++){
    // Populate the whole celestial sphere so rotation never exposes an empty
    // half. The visible hemisphere keeps roughly the original star density.
    const y=random()*2-1,angle=random()*Math.PI*2,radius=Math.sqrt(1-y*y);
    positions.push(Math.cos(angle)*radius*465,y*465,Math.sin(angle)*radius*465);
    color.copy(cool).lerp(warm,random());colors.push(color.r,color.g,color.b);
    sizes.push(.9+Math.pow(random(),4)*2.5);phases.push(random()*Math.PI*2);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('starSize',new THREE.Float32BufferAttribute(sizes,1));
  geometry.setAttribute('starPhase',new THREE.Float32BufferAttribute(phases,1));
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,
    uniforms:{night:{value:0},time:{value:0},pixelRatio:{value:Math.min(globalThis.devicePixelRatio??1,1.5)}},
    vertexShader:`attribute vec3 color;attribute float starSize,starPhase;
      varying vec3 starColor;varying float phase,altitude;uniform float pixelRatio;
      void main(){starColor=color;phase=starPhase;altitude=normalize(mat3(modelMatrix)*position).y;gl_PointSize=starSize*pixelRatio;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 starColor;varying float phase,altitude;uniform float night,time;
      void main(){float radius=length(gl_PointCoord-.5)*2.0;
        float alpha=(1.0-smoothstep(.12,1.0,radius))*night*smoothstep(0.0,.08,altitude);
        if(alpha<.001)discard;
        float twinkle=.94+.06*sin(time*.65+phase);
        gl_FragColor=vec4(starColor*1.35*twinkle,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const stars=new THREE.Points(geometry,material);stars.name='Night sky stars';stars.visible=false;stars.renderOrder=-98;stars.frustumCulled=false;
  stars.userData.setPhase=phase=>{
    if(Number.isFinite(phase))stars.quaternion.setFromAxisAngle(CELESTIAL_POLE,phase*Math.PI*2);
  };
  stars.userData.update=(dt,opacity)=>{
    material.uniforms.time.value+=dt;material.uniforms.night.value=opacity;stars.visible=opacity>.001;
  };
  return stars;
}
