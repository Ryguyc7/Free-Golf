import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VISUAL_PRESETS, visualPresetId } from './visual-presets.js';
import { createDroneFilter } from './drone-filter.js';
import { createPowerUpFilter } from './power-up-filter.js';
import { createUnderwaterView } from './underwater-view.js';
import {compileForRenderTarget} from './render-warmup.js';
import {createRenderSizeQueue} from './render-size-queue.js';

export function createPostProcessing(renderer,scene,camera){
  const size=renderer.getSize(new THREE.Vector2());
  const target=new THREE.WebGLRenderTarget(size.x,size.y,{type:THREE.HalfFloatType,samples:Math.min(2,renderer.capabilities.maxSamples)});
  const composer=new EffectComposer(renderer,target);
  const renderPass=new RenderPass(scene,camera);composer.addPass(renderPass);
  const bloom=new UnrealBloomPass(new THREE.Vector2(size.x,size.y),.22,.55,1.05);
  composer.addPass(bloom);
  const grade=new ShaderPass({
    uniforms:{tDiffuse:{value:null},resolution:{value:size.clone()},saturation:{value:1.035},
      tint:{value:new THREE.Vector3(1.035,1,.965)},lift:{value:new THREE.Vector3(.007,.003,.009)},
      vignetteStrength:{value:.13},softness:{value:0},chromatic:{value:0},contrast:{value:1},gain:{value:1},nightAmount:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;
      uniform vec2 resolution;uniform vec3 tint,lift;
      uniform float saturation,vignetteStrength,softness,chromatic,contrast,gain,nightAmount;
      void main(){
        vec2 offset=vUv-.5;
        vec3 color=texture2D(tDiffuse,vUv).rgb;
        if(softness>0.0){
          vec2 pixel=1.0/resolution;
          vec3 blurred=(texture2D(tDiffuse,vUv+vec2(pixel.x,0.0)).rgb+texture2D(tDiffuse,vUv-vec2(pixel.x,0.0)).rgb
            +texture2D(tDiffuse,vUv+vec2(0.0,pixel.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.0,pixel.y)).rgb)*.25;
          color=mix(color,blurred,softness);
        }
        if(chromatic>0.0){
          vec2 shift=offset*dot(offset,offset)*chromatic;
          color.r=mix(color.r,texture2D(tDiffuse,vUv+shift).r,.65);
          color.b=mix(color.b,texture2D(tDiffuse,vUv-shift).b,.65);
        }
        float luminance=dot(color,vec3(.2126,.7152,.0722));
        color=mix(vec3(luminance),color,saturation);
        color*=tint;
        color+=lift*mix(1.0,.4,nightAmount)*(1.0-smoothstep(.05,.55,luminance));
        color=max(vec3(0.0),(color-.18)*contrast+.18)*gain;
        // Keep the grass's daytime fill from reading as a green glow at night.
        // Keep color separation under blue moonlight, rather than washing
        // most of the scene into pale gray. The HTML HUD is unaffected.
        float nightLuminance=dot(color,vec3(.2126,.7152,.0722));
        vec3 nightTint=color*vec3(.56,.76,1.22);
        vec3 moonlit=mix(nightTint,vec3(nightLuminance)*vec3(.48,.68,1.16),.22);
        color=mix(color,moonlit,nightAmount);
        float vignette=1.0-vignetteStrength*smoothstep(.12,.52,dot(offset,offset));
        gl_FragColor=vec4(max(color*vignette,vec3(0.0)),1.0);
      }`,
  });
  composer.addPass(grade);
  const underwater=createUnderwaterView({reducedMotion:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false});
  composer.addPass(underwater.pass);
  const powerUpFilter=createPowerUpFilter();composer.addPass(powerUpFilter.pass);
  const droneFilter=createDroneFilter({width:size.x,height:size.y,reducedMotion:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false});
  composer.addPass(droneFilter.pass);
  composer.addPass(new OutputPass());
  const originalFog=scene.fog?{near:scene.fog.near,far:scene.fog.far,color:scene.fog.color.clone()}:null;
  const setPreset=id=>{
    const selected=visualPresetId(id),preset=VISUAL_PRESETS[selected],uniforms=grade.uniforms;
    bloom.strength=preset.bloom;bloom.radius=preset.radius;bloom.threshold=preset.threshold;
    for(const key of ['saturation','softness','chromatic','contrast','gain'])uniforms[key].value=preset[key];
    uniforms.tint.value.fromArray(preset.tint);uniforms.lift.value.fromArray(preset.lift);
    uniforms.vignetteStrength.value=preset.vignette;
    if(scene.fog&&originalFog){
      const fog=preset.fog??originalFog;scene.fog.near=fog.near;scene.fog.far=fog.far;scene.fog.color.set(fog.color);
    }
    return selected;
  };
  const resize=(width,height)=>{
    // Keep the HDR/bloom buffers bounded on high-DPI displays.
    composer.setPixelRatio(Math.min(renderer.getPixelRatio(),1.5));
    composer.setSize(width,height);
    grade.uniforms.resolution.value.set(width,height).multiplyScalar(Math.min(renderer.getPixelRatio(),1.5));
    droneFilter.resize(width,height);
  };
  resize(size.x,size.y);
  const renderSize=createRenderSizeQueue(renderer,resize);
  let renderStats={calls:0,triangles:0};
  return {render:(dt,viewScene=scene,viewCamera=camera)=>{
    renderSize.flush();
    underwater.update(dt,viewCamera,grade.uniforms.nightAmount.value);
    powerUpFilter.update(dt);droneFilter.update(dt);renderPass.scene=viewScene;renderPass.camera=viewCamera;
    const autoReset=renderer.info.autoReset;renderer.info.autoReset=false;renderer.info.reset();
    try{powerUpFilter.render(viewCamera,()=>underwater.render(viewScene,()=>composer.render(dt)));
      renderStats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }finally{renderer.info.autoReset=autoReset;}
  },get stats(){return renderStats;},resize,requestResolution:renderSize.request,setPreset,setBloom:enabled=>{bloom.enabled=!!enabled;},setDroneView:droneFilter.setActive,
    compileScene:()=>compileForRenderTarget(renderer,scene,camera,composer.readBuffer),
    dispose(){for(const pass of composer.passes)pass.dispose?.();composer.dispose();},
    setWaterSurface:underwater.setSurface,
    setPowerUpVision:powerUpFilter.setActive,
    setNightAmount:value=>{grade.uniforms.nightAmount.value=THREE.MathUtils.clamp(value,0,1);}};
}
