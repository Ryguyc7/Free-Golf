import * as THREE from 'three';
import { createWindTrail, stepWindTrail, windWispCount, MAX_WIND_WISPS, spacedWindTrails, windTrailNeedsRespawn } from './wind.js';

const SAMPLES=28;
const FADE_IN=.6,FADE_OUT=.75;
const vertexShader=`
  attribute vec3 previous;
  attribute vec3 next;
  attribute vec2 ribbon;
  uniform float width;
  varying float vSide;
  varying float vAlong;
  void main() {
    vec4 centre=modelViewMatrix*vec4(position,1.0);
    vec4 before=modelViewMatrix*vec4(previous,1.0);
    vec4 after=modelViewMatrix*vec4(next,1.0);
    vec2 tangent=after.xy-before.xy;
    tangent=length(tangent)>.0001?normalize(tangent):vec2(1.0,0.0);
    float taper=pow(max(0.0,sin(ribbon.y*3.14159265)),.65);
    centre.xy+=vec2(-tangent.y,tangent.x)*ribbon.x*width*(.06+.94*taper);
    vSide=ribbon.x;
    vAlong=ribbon.y;
    gl_Position=projectionMatrix*centre;
  }
`;
const fragmentShader=`
  uniform float opacity;
  varying float vSide;
  varying float vAlong;
  void main() {
    float edge=pow(max(0.0,1.0-abs(vSide)),.7);
    float ends=smoothstep(0.0,.18,vAlong)*(1.0-smoothstep(.78,1.0,vAlong));
    vec3 color=mix(vec3(.77,.90,.94),vec3(.98,1.0,.98),edge);
    gl_FragColor=vec4(color,opacity*edge*ends);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class WindWisps extends THREE.Group {
  constructor({random=Math.random}={}) {
    super();this.name='Wind wisps';this.view=new THREE.Vector3(0,0,-1);this.random=random;this.strength=0;
    this.trails=Array.from({length:MAX_WIND_WISPS},(_,index)=>{
      const geometry=new THREE.BufferGeometry();
      for(const name of ['position','previous','next']) {
        geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(SAMPLES*2*3),3).setUsage(THREE.DynamicDrawUsage));
      }
      geometry.setAttribute('ribbon',new THREE.BufferAttribute(new Float32Array(SAMPLES*2*2),2).setUsage(THREE.DynamicDrawUsage));
      const indices=[];
      for(let i=0;i<SAMPLES-1;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
      geometry.setIndex(indices);geometry.setDrawRange(0,0);
      const material=new THREE.ShaderMaterial({
        uniforms:{opacity:{value:0},width:{value:.008}},vertexShader,fragmentShader,
        transparent:true,depthWrite:false,side:THREE.DoubleSide,
      });
      const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;this.add(mesh);
      // Capture the renderer's real camera without coupling the wind effect
      // to player movement, shot-follow code, or the terrain implementation.
      mesh.onBeforeRender=(_renderer,_scene,camera)=>camera.getWorldDirection(this.view);
      return {model:createWindTrail(),mesh,layout:{index,view:this.view},densityAlpha:0,visibility:0,retiring:false,
        coastWind:{x:0,z:0,speed:0}};
    });
  }

  update(dt,wind,focus) {
    if(!(dt>0))return;
    const count=windWispCount(wind.speed*3.6);
    this.strength=THREE.MathUtils.damp(this.strength,Math.min(1,wind.speed/10),4,dt);
    const strength=this.strength;
    for(let index=0;index<this.trails.length;index++){
      const trail=this.trails[index],{model,layout}=trail;
      const wanted=index<count&&wind.speed>=.01;
      if(wind.speed>=.01)Object.assign(trail.coastWind,wind);
      if(!model.history.length&&!wanted)continue;
      if(model.history.length&&(!wanted||model.age>=model.lifetime-FADE_OUT||windTrailNeedsRespawn(model,focus,layout)))trail.retiring=true;
      // Existing ribbons must fade fully before their geometry can be moved
      // to another spawn position. Keep them coasting if the wind goes calm.
      layout.allowRespawn=!model.history.length;
      stepWindTrail(model,dt,wind.speed>=.01?wind:trail.coastWind,focus,this.random,layout);
      trail.visibility=THREE.MathUtils.clamp(trail.visibility+(trail.retiring?-dt/FADE_OUT:dt/FADE_IN),0,1);
      if(trail.retiring&&trail.visibility===0){
        model.age=Infinity;model.history.length=0;trail.retiring=false;trail.densityAlpha=0;
        trail.mesh.visible=false;trail.mesh.material.uniforms.opacity.value=0;
      }
    }
    // Prefer established ribbons when enforcing spacing, rather than letting
    // a newly spawned lower-index ribbon repeatedly displace an existing one.
    const candidates=this.trails.filter(trail=>trail.model.history.length>1).sort((a,b)=>b.densityAlpha-a.densityAlpha);
    const spaced=spacedWindTrails(candidates.map(trail=>trail.model),focus);
    this.trails.forEach((trail,index)=>{
      const {model,mesh}=trail;
      const target=spaced.has(model)?1:0;
      trail.densityAlpha+=(target-trail.densityAlpha)*(1-Math.exp(-dt/.4));
      mesh.visible=model.history.length>1&&trail.visibility>0&&trail.densityAlpha>.001;
      if(!mesh.visible)return;
      const points=model.history,n=points.length,attributes=mesh.geometry.attributes;
      const pointAt=i=>i===n-1?model:points[i];
      points.forEach((_point,i)=>{
        // Render the live head between stored tail samples, avoiding 28 Hz
        // jumps even when the display and camera run at a higher frame rate.
        const point=pointAt(i),before=pointAt(Math.max(0,i-1)),after=pointAt(Math.min(n-1,i+1));
        for(let side=0;side<2;side++){
          const vertex=i*2+side;
          attributes.position.setXYZ(vertex,point.x,point.y,point.z);
          attributes.previous.setXYZ(vertex,before.x,before.y,before.z);
          attributes.next.setXYZ(vertex,after.x,after.y,after.z);
          attributes.ribbon.setXY(vertex,side?1:-1,n>1?i/(n-1):0);
        }
      });
      for(const attribute of Object.values(attributes))attribute.needsUpdate=true;
      mesh.geometry.setDrawRange(0,Math.max(0,n-1)*6);
      const fade=THREE.MathUtils.smoothstep(trail.visibility,0,1);
      const variation=.82+(index%7)/7*.32;
      mesh.material.uniforms.opacity.value=fade*(.40+strength*.24)*variation*trail.densityAlpha;
      const distance=Math.hypot(model.x-focus.x,model.y-focus.y,model.z-focus.z);
      const width=(.008+strength*.007)*Math.max(.7,Math.min(6,distance/3))*variation;
      mesh.material.uniforms.width.value=THREE.MathUtils.damp(mesh.material.uniforms.width.value,width,6,dt);
    });
  }
}
