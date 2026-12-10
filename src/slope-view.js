import * as THREE from 'three';
import { createFlowTrack, flowPoint, sampleSlope, downhillArrow } from './slope-flow.js';

export const SLOPE_RADIUS=5.5;
export const ELEVATION_COLORS=Object.freeze(['#6ea4c4','#9abac3','#b9c9ae','#d5cc9a','#e0b47f']);
const PATCH_HALF=8,GRID_STEP=.5,SEGMENTS=PATCH_HALF*2/GRID_STEP,DOT_STEP=1.25;

export function localElevationScale(terrain,x,z){
  const reference=terrain.height(x,z);let span=.18;
  for(let dz=-SLOPE_RADIUS;dz<=SLOPE_RADIUS;dz+=SLOPE_RADIUS/4)for(let dx=-SLOPE_RADIUS;dx<=SLOPE_RADIUS;dx+=SLOPE_RADIUS/4){
    if(Math.hypot(dx,dz)<=SLOPE_RADIUS)span=Math.max(span,Math.abs(terrain.height(x+dx,z+dz)-reference));
  }
  span=Math.min(2,span);
  return {low:reference-span,high:reference+span,reference};
}

export function elevationFraction(height,scale){return THREE.MathUtils.clamp((height-scale.low)/(scale.high-scale.low),0,1);}

export function groundAlongLook(terrain,origin,direction,maxDistance=45){
  if(origin.y<=terrain.height(origin.x,origin.z))return null;
  let previous=0;
  for(let distance=.75;distance<=maxDistance;distance+=.75){
    const x=origin.x+direction.x*distance,z=origin.z+direction.z*distance;
    if(origin.y+direction.y*distance<=terrain.height(x,z)){
      let low=previous,high=distance;
      for(let i=0;i<18;i++){
        const middle=(low+high)/2,mx=origin.x+direction.x*middle,mz=origin.z+direction.z*middle;
        if(origin.y+direction.y*middle>terrain.height(mx,mz))low=middle;else high=middle;
      }
      const t=(low+high)/2,hx=origin.x+direction.x*t,hz=origin.z+direction.z*t;
      return {x:hx,y:terrain.height(hx,hz),z:hz};
    }
    previous=distance;
  }
  return null;
}

export class SlopeView {
  constructor(terrain,cups=[]){
    this.terrain=terrain;this.enabled=false;this.opacity=0;this.hasFocus=false;this.time=0;
    this.reading=null;this.reference=null;this.tracks=[];
    this.origin=new THREE.Vector3();this.direction=new THREE.Vector3();
    this.focus=new THREE.Vector2();this.target=new THREE.Vector2();this.patchX=this.patchZ=NaN;
    const geometry=new THREE.BufferGeometry(),positions=new Float32Array((SEGMENTS+1)**2*3),indices=[];
    for(let row=0;row<SEGMENTS;row++)for(let col=0;col<SEGMENTS;col++){
      const a=row*(SEGMENTS+1)+col,b=a+1,c=a+SEGMENTS+1,d=c+1;indices.push(a,c,b,b,c,d);
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setIndex(indices);
    const holes=cups.length?cups.map(c=>new THREE.Vector3(c.x,c.z,c.radius)):[new THREE.Vector3(0,0,0)];
    const uniforms={focus:{value:this.focus},radius:{value:SLOPE_RADIUS},opacity:{value:0},
      lowHeight:{value:-.18},highHeight:{value:.18},holes:{value:holes},waterLevel:{value:terrain.waterLevel??-1e6},
      elevationColors:{value:ELEVATION_COLORS.map(color=>new THREE.Color(color))}};
    const clip=`float circularFade=1.0-smoothstep(radius*.7,radius,distance(terrainPoint.xz,focus));
      if(circularFade<.002||terrainPoint.y<waterLevel+.02)discard;
      for(int i=0;i<${holes.length};i++)if(holes[i].z>0.0&&distance(terrainPoint.xz,holes[i].xy)<holes[i].z+.01)discard;`;
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms,
      vertexShader:`varying vec3 terrainPoint;
        void main(){terrainPoint=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`varying vec3 terrainPoint;uniform vec2 focus;
        uniform float radius,opacity,lowHeight,highHeight,waterLevel;
        uniform vec3 elevationColors[5],holes[${holes.length}];
        void main(){${clip}
          vec2 nearest=abs(fract(terrainPoint.xz/1.25-.5)-.5)*1.25;
          vec2 aa=max(fwidth(terrainPoint.xz),vec2(.002));
          vec2 lines=1.0-smoothstep(vec2(.006),vec2(.006)+aa,nearest);
          float grid=max(lines.x,lines.y);
          float ramp=clamp((terrainPoint.y-.003-lowHeight)/(highHeight-lowHeight),0.0,1.0)*4.0;
          vec3 color=elevationColors[0];
          for(int i=1;i<5;i++)color=mix(color,elevationColors[i],clamp(ramp-float(i-1),0.0,1.0));
          gl_FragColor=vec4(color,grid*circularFade*opacity*.32);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    this.mesh=new THREE.Mesh(geometry,material);this.mesh.name='Local ground slope grid';this.mesh.visible=false;this.mesh.renderOrder=2;
    const dotGeometry=new THREE.BufferGeometry(),count=13*13;
    dotGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
    dotGeometry.setAttribute('dotAlpha',new THREE.BufferAttribute(new Float32Array(count),1).setUsage(THREE.DynamicDrawUsage));
    const dotMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...uniforms,pixelHeight:{value:720}},
      vertexShader:`attribute float dotAlpha;varying float flowAlpha;varying vec3 terrainPoint;uniform float pixelHeight;
        void main(){terrainPoint=position;flowAlpha=dotAlpha;vec4 eye=modelViewMatrix*vec4(position,1.0);
          gl_Position=projectionMatrix*eye;gl_PointSize=clamp(.065*pixelHeight*projectionMatrix[1][1]/max(.1,-eye.z),3.0,10.0);}`,
      fragmentShader:`varying float flowAlpha;varying vec3 terrainPoint;uniform vec2 focus;
        uniform float radius,opacity,waterLevel;uniform vec3 holes[${holes.length}];
        void main(){${clip}
          float dotShape=1.0-smoothstep(.22,.49,length(gl_PointCoord-vec2(.5)));
          gl_FragColor=vec4(vec3(1.0,.93,.69),dotShape*flowAlpha*circularFade*opacity*.95);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    this.dots=new THREE.Points(dotGeometry,dotMaterial);this.dots.name='Downhill moving slope dots';this.dots.renderOrder=3;
    this.dots.frustumCulled=false;this.mesh.add(this.dots);
    const size=new THREE.Vector2();
    this.dots.onBeforeRender=renderer=>{renderer.getDrawingBufferSize(size);dotMaterial.uniforms.pixelHeight.value=size.y;};
  }

  toggle(){this.enabled=!this.enabled;return this.enabled;}

  setReference(ball=null){
    const useBall=ball&&Math.hypot(ball.x-this.focus.x,ball.z-this.focus.y)<SLOPE_RADIUS;
    const x=useBall?ball.x:Math.round(this.focus.x/2)*2,z=useBall?ball.z:Math.round(this.focus.y/2)*2;
    const mode=useBall?'ball':'patch';
    if(this.reference&&this.reference.mode===mode&&Math.hypot(x-this.reference.x,z-this.reference.z)<SLOPE_RADIUS*.65)return;
    this.reference={x,z,mode};this.elevationScale=localElevationScale(this.terrain,x,z);
    this.mesh.material.uniforms.lowHeight.value=this.elevationScale.low;
    this.mesh.material.uniforms.highHeight.value=this.elevationScale.high;
  }

  rebuild(){
    const x=Math.floor(this.focus.x/2)*2,z=Math.floor(this.focus.y/2)*2;
    if(x===this.patchX&&z===this.patchZ)return;
    this.patchX=x;this.patchZ=z;
    const positions=this.mesh.geometry.attributes.position;
    for(let row=0;row<=SEGMENTS;row++)for(let col=0;col<=SEGMENTS;col++){
      const px=x-PATCH_HALF+col*GRID_STEP,pz=z-PATCH_HALF+row*GRID_STEP;
      positions.setXYZ(row*(SEGMENTS+1)+col,px,this.terrain.height(px,pz)+.003,pz);
    }
    positions.needsUpdate=true;this.mesh.geometry.computeBoundingSphere();
    this.tracks=[];
    const anchorX=Math.floor(x/DOT_STEP)*DOT_STEP,anchorZ=Math.floor(z/DOT_STEP)*DOT_STEP;
    for(let row=-6;row<=6;row++)for(let col=-6;col<=6;col++)this.tracks.push(createFlowTrack(this.terrain,anchorX+col*DOT_STEP,anchorZ+row*DOT_STEP));
  }

  update(camera,dt,{visible=true,ball=null}={}){
    let hit=null;
    if(this.enabled&&visible){
      this.time+=Math.min(dt,.05);camera.getWorldPosition(this.origin);camera.getWorldDirection(this.direction);
      hit=groundAlongLook(this.terrain,this.origin,this.direction);
    }
    this.opacity+=(Number(!!hit)-this.opacity)*(1-Math.exp(-dt*12));
    if(hit){
      const blend=this.hasFocus?1-Math.exp(-dt*14):1;
      this.focus.lerp(this.target.set(hit.x,hit.z),blend);this.hasFocus=true;
      this.rebuild();this.setReference(ball);
      const slope=sampleSlope(this.terrain,hit.x,hit.z);
      this.reading={slope:slope.slope,arrow:downhillArrow(slope,this.direction)};
    }else this.reading=null;
    this.mesh.visible=this.opacity>.005;this.mesh.material.uniforms.opacity.value=this.opacity;
    if(this.mesh.visible){
      const positions=this.dots.geometry.attributes.position,alpha=this.dots.geometry.attributes.dotAlpha;
      this.tracks.forEach((track,index)=>{
        const point=flowPoint(track,this.time);positions.setXYZ(index,point.x,this.terrain.height(point.x,point.z)+.018,point.z);alpha.setX(index,point.alpha);
      });
      positions.needsUpdate=true;alpha.needsUpdate=true;
    }else{this.hasFocus=false;this.reference=null;}
  }
}
