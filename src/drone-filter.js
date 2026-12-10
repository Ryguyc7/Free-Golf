import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// The filter touches the camera image only. Range labels and controls stay crisp.
export function createDroneFilter({width=1280,height=720,reducedMotion=false}={}){
  const pass=new ShaderPass({
    uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(width,height)},time:{value:0}},
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float time;varying vec2 vUv;
      float noise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        float rows=min(360.0,resolution.y*.75);
        vec2 grid=vec2(max(1.0,floor(rows*resolution.x/resolution.y)),rows);
        vec2 cell=floor(vUv*grid),uv=(cell+.5)/grid;
        // Tiny horizontal signal wobble, rather than movement of the whole view.
        float tick=floor(time*8.0);
        uv.x+=(noise(vec2(floor(cell.y/6.0),tick))-.5)/resolution.x;
        vec3 color=texture2D(tDiffuse,clamp(uv,vec2(0.0),vec2(1.0))).rgb;
        // Keep the real course colors, with only a little old-camera softness.
        vec3 signal=pow(clamp(color,vec3(0.0),vec3(1.0)),vec3(1.0/2.2));
        signal=floor(signal*48.0+.5)/48.0;
        float luminance=dot(signal,vec3(.299,.587,.114));
        signal=mix(vec3(luminance),signal,.90);
        signal+=(noise(cell+vec2(tick*17.0,tick*3.0))-.5)*.018;
        float scan=.5+.5*cos(vUv.y*rows*6.2831853);
        signal=clamp(signal-scan*.018+.006,0.0,1.0);
        vec3 sensor=pow(signal,vec3(2.2))*vec3(.98,1.0,.97);
        vec2 offset=vUv-.5;
        float corners=1.0-.22*smoothstep(.12,.50,dot(offset,offset));
        float tracking=1.0-smoothstep(.0,.018,abs(vUv.y-fract(time*.045)));
        sensor+=tracking*.009;
        gl_FragColor=vec4(max(sensor*corners,vec3(0.0)),1.0);
      }`,
  });
  pass.enabled=false;
  return {pass,
    setActive(active){pass.enabled=!!active;},
    resize(width,height){pass.uniforms.resolution.value.set(Math.max(1,width),Math.max(1,height));},
    update(dt){if(pass.enabled&&!reducedMotion)pass.uniforms.time.value+=Math.max(0,Math.min(dt,.1));},
  };
}
