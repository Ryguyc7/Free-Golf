import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// A camera effect, including detached ball/drone cameras. Swimming state alone
// cannot tell whether the viewer's eyes are actually below a moving wave.
export function createUnderwaterView({reducedMotion=false}={}){
  const pass=new ShaderPass({
    uniforms:{tDiffuse:{value:null},amount:{value:0},time:{value:0},night:{value:0},motion:{value:reducedMotion?0:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float amount,time,night,motion;varying vec2 vUv;
      void main(){
        vec2 offset=vUv-.5;
        float edge=smoothstep(.02,.5,dot(offset,offset));
        vec2 ripple=vec2(sin(vUv.y*15.0+time*.85),sin(vUv.x*13.0-time*.7));
        vec2 uv=clamp(vUv+ripple*.0016*amount*motion*(.35+edge),vec2(.002),vec2(.998));
        vec3 color=texture2D(tDiffuse,uv).rgb;
        // Absorb warm wavelengths, keeping nearby objects and the club legible.
        vec3 submerged=color*vec3(.57,.94,1.015);
        submerged+=mix(vec3(.002,.012,.014),vec3(.001,.003,.006),night);
        submerged*=1.0-edge*.18;
        gl_FragColor=vec4(mix(color,submerged,amount),1.0);
      }`,
  });
  pass.enabled=false;
  const eye=new THREE.Vector3(),fogColor=new THREE.Color(),savedFogColor=new THREE.Color(),savedBackground=new THREE.Color();
  const dayColor=new THREE.Color('#397f7c'),nightColor=new THREE.Color('#102d40');
  let sampleSurface=null,amount=0,submerged=false;
  return {pass,
    setSurface(sample){sampleSurface=typeof sample==='function'?sample:null;},
    get amount(){return amount;},
    update(dt,camera,night=0){
      camera.getWorldPosition(eye);
      const surface=sampleSurface?.(eye.x,eye.z);
      const depth=Number.isFinite(surface)?surface-eye.y:-Infinity;
      // A small dead band and exponential blend stop waterline chatter.
      if(depth>.045)submerged=true;
      else if(depth<-.045)submerged=false;
      const target=submerged?1:0;
      const elapsed=Number.isFinite(dt)?Math.max(0,Math.min(dt,.1)):0;
      amount+=(target-amount)*(1-Math.exp(-elapsed*12));
      if(Math.abs(target-amount)<.0005)amount=target;
      pass.enabled=amount>0;
      pass.uniforms.amount.value=amount;pass.uniforms.night.value=THREE.MathUtils.clamp(night,0,1);
      if(!reducedMotion)pass.uniforms.time.value+=elapsed;
      fogColor.copy(dayColor).lerp(nightColor,pass.uniforms.night.value);
    },
    render(scene,draw){
      const fog=scene.fog,background=scene.background;
      if(!pass.enabled||!fog?.isFog)return draw();
      const near=fog.near,far=fog.far;
      savedFogColor.copy(fog.color);
      if(background?.isColor)savedBackground.copy(background);
      // Extinction works in world metres, rather than painting a flat veil
      // over the whole screen. Close objects stay sharp; the seabed fades out.
      fog.near=THREE.MathUtils.lerp(near,.35,amount);
      fog.far=THREE.MathUtils.lerp(far,24,amount);
      fog.color.lerp(fogColor,amount);
      if(background?.isColor)background.lerp(fogColor,amount);
      try{return draw();}
      finally{
        fog.near=near;fog.far=far;fog.color.copy(savedFogColor);
        if(background?.isColor)background.copy(savedBackground);
      }
    },
  };
}
