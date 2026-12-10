import * as THREE from 'three';

// Fixed pools keep tire marks and wheelspin dust bounded on an infinite map.
export class GolfCartEffects extends THREE.Group{
  constructor(terrain,{trackCount=1200,dustCount=128}={}){
    super();this.terrain=terrain;this.trackCount=trackCount;this.dustCount=dustCount;this.clock=0;this.nextTrack=0;this.nextDust=0;
    this.last=Array(4).fill(null);this.emit=Array(4).fill(0);
    this.trackBirth=new Float64Array(trackCount).fill(-100);this.trackStrength=new Float32Array(trackCount);
    const positions=new Float32Array(trackCount*12),alpha=new Float32Array(trackCount*4),colors=new Float32Array(trackCount*12),indices=[];
    for(let i=0;i<trackCount;i++){const v=i*4;indices.push(v,v+2,v+1,v+1,v+2,v+3);}
    this.trackGeometry=new THREE.BufferGeometry();this.trackGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    this.trackGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3));this.trackGeometry.setAttribute('trackAlpha',new THREE.BufferAttribute(alpha,1));this.trackGeometry.setIndex(indices);
    const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float trackAlpha; varying float vTrackAlpha;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTrackAlpha=trackAlpha;');
      shader.fragmentShader='varying float vTrackAlpha;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vTrackAlpha;');
    };
    const tracks=new THREE.Mesh(this.trackGeometry,material);tracks.name='Cart tire tracks';tracks.frustumCulled=false;this.add(tracks);
    this.particles=Array.from({length:dustCount},()=>({age:10,life:1,x:0,y:-100,z:0,vx:0,vy:0,vz:0,size:0}));
    this.dustGeometry=new THREE.BufferGeometry();this.dustGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(dustCount*3),3));
    this.dustGeometry.setAttribute('dustSize',new THREE.BufferAttribute(new Float32Array(dustCount),1));this.dustGeometry.setAttribute('dustAlpha',new THREE.BufferAttribute(new Float32Array(dustCount),1));
    const dustMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{scale:{value:500}},
      vertexShader:'attribute float dustSize; attribute float dustAlpha; varying float vAlpha; uniform float scale; void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(60.,dustSize*scale/max(.2,-p.z));vAlpha=dustAlpha;}',
      fragmentShader:'varying float vAlpha; void main(){float d=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.18,1.,d))*vAlpha;if(a<.005)discard;gl_FragColor=vec4(.52,.41,.25,a);#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
    // Preprocessor directives must start on their own lines.
    dustMaterial.fragmentShader=dustMaterial.fragmentShader.replace(';#include',';\n#include');
    this.dustMaterial=dustMaterial;const dust=new THREE.Points(this.dustGeometry,dustMaterial);dust.name='Spinning tire dirt';dust.frustumCulled=false;this.add(dust);
  }
  update(dt,physics,{enabled=true,height=720}={}){
    if(!(dt>0))return;this.clock+=dt;this.dustMaterial.uniforms.scale.value=height*.8;
    physics.wheels.forEach((w,i)=>{
      const point={x:w.worldX,z:w.worldZ};
      if(!enabled||!w.contact){this.last[i]=null;this.emit[i]=0;return;}
      const previous=this.last[i],travel=previous?Math.hypot(point.x-previous.x,point.z-previous.z):0;
      if(previous&&travel>=.16&&travel<1.5){
        const dx=(point.x-previous.x)/travel,dz=(point.z-previous.z)/travel,width=.065,index=this.nextTrack++%this.trackCount;
        const corners=[[previous.x-dz*width,previous.z+dx*width],[previous.x+dz*width,previous.z-dx*width],
          [point.x-dz*width,point.z+dx*width],[point.x+dz*width,point.z-dx*width]];
        const sand=this.terrain.sandWeight?.(point.x,point.z)??0,color=new THREE.Color(sand>.4?'#8b704b':'#514c2f');
        corners.forEach(([x,z],j)=>{
          this.trackGeometry.attributes.position.setXYZ(index*4+j,x,this.terrain.height(x,z)+.014,z);
          this.trackGeometry.attributes.color.setXYZ(index*4+j,color.r,color.g,color.b);
        });
        this.trackBirth[index]=this.clock;this.trackStrength[index]=.13+w.dirt*.35+sand*.08;
        this.trackGeometry.attributes.position.needsUpdate=this.trackGeometry.attributes.color.needsUpdate=true;
        this.last[i]=point;
      }else if(!previous||travel>=1.5)this.last[i]=point;
      const activity=w.dirt+(w.front?0:Math.min(.12,physics.speed*.012));
      this.emit[i]+=dt*activity*22;
      while(this.emit[i]>=1){this.emit[i]--;this.spawnDust(w,physics,activity);}
    });
    const alpha=this.trackGeometry.attributes.trackAlpha;
    for(let i=0;i<this.trackCount;i++){
      const age=this.clock-this.trackBirth[i],a=this.trackStrength[i]*Math.max(0,Math.min(1,(22-age)/8));
      for(let j=0;j<4;j++)alpha.setX(i*4+j,a);
    }
    alpha.needsUpdate=true;
    const position=this.dustGeometry.attributes.position,size=this.dustGeometry.attributes.dustSize,opacity=this.dustGeometry.attributes.dustAlpha;
    this.particles.forEach((p,i)=>{
      p.age+=dt;if(p.age<p.life){
        p.vy-=1.2*dt;p.vx*=Math.exp(-2*dt);p.vz*=Math.exp(-2*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
        p.y=Math.max(p.y,this.terrain.height(p.x,p.z)+.035);position.setXYZ(i,p.x,p.y,p.z);
        const t=p.age/p.life;size.setX(i,p.size*(1+t*2));opacity.setX(i,(1-t)**2*.38);
      }else{size.setX(i,0);opacity.setX(i,0);}
    });
    position.needsUpdate=size.needsUpdate=opacity.needsUpdate=true;
  }
  spawnDust(w,physics,activity){
    const p=this.particles[this.nextDust++%this.dustCount],s=Math.sin(physics.yaw),c=Math.cos(physics.yaw),kick=Math.min(2.8,Math.abs(w.spinSpeed*w.radius)*.18+activity);
    Object.assign(p,{age:0,life:.5+Math.random()*.55,x:w.worldX,y:w.ground+.08,z:w.worldZ,
      vx:physics.vx*.15-s*kick+(Math.random()-.5)*1.1,vy:.5+Math.random()*.8,vz:physics.vz*.15-c*kick+(Math.random()-.5)*1.1,size:.07+Math.random()*.08});
  }
  breakTracks(){this.last.fill(null);}
}
