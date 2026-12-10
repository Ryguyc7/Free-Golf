import * as THREE from 'three';

export const SPLASH_DURATION=1.55;
const clamp=THREE.MathUtils.clamp;
const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);

// Paint the ripples on the rendered water fragments themselves. Separate
// wave-following rings can intersect the chords of the ocean's larger triangles.
export const WATER_SPLASH_RINGS_GLSL=`
uniform vec2 waterSplashOrigin;
uniform float waterSplashAge,waterSplashPower;
uniform vec3 waterSplashRingColor,waterSplashOuterColor;
vec3 waterSplashRings(vec3 color,vec2 world){
  if(waterSplashAge>=1.55)return color;
  vec2 delta=world-waterSplashOrigin;
  if(dot(delta,delta)>4.0*waterSplashPower*waterSplashPower)return color;
  float distance=length(delta);
  for(int i=0;i<3;i++){
    float t=waterSplashAge-float(i)*.11;
    if(t<0.0||t>=1.38)continue;
    float radius=(.16+sqrt(t)*1.22)*waterSplashPower;
    float r=distance/radius;
    float band=smoothstep(.82,.89,r)*(1.0-smoothstep(.93,1.0,r));
    float opacity=(i==0?.5:.30)*(1.0-smoothstep(.05,1.38,t))*smoothstep(0.0,.07,t);
    color=mix(color,i==0?waterSplashRingColor:waterSplashOuterColor,band*opacity);
  }
  return color;
}`;

export function createWaterSplash(surfaceHeight){
  const root=new THREE.Group();root.name='Ball water splash';root.visible=false;
  const rippleUniforms={
    waterSplashOrigin:{value:new THREE.Vector2()},waterSplashAge:{value:SPLASH_DURATION},waterSplashPower:{value:1},
    waterSplashRingColor:{value:new THREE.Color('#d7f3e9')},waterSplashOuterColor:{value:new THREE.Color('#90d8d0')}
  };
  root.userData.rippleUniforms=rippleUniforms;
  const crownMaterial=new THREE.MeshBasicMaterial({color:'#cef0e7',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
  const segments=40,positions=new Float32Array((segments+1)*3*3),indices=[];
  for(let row=0;row<2;row++)for(let i=0;i<segments;i++){
    const a=row*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;indices.push(a,c,b,b,c,d);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(indices);
  const crown=new THREE.Mesh(geometry,crownMaterial);crown.name='Splash crown';crown.frustumCulled=false;root.add(crown);
  const dropletMaterial=new THREE.MeshBasicMaterial({color:'#c4eee8',transparent:true,opacity:1,depthWrite:false});
  const droplets=new THREE.InstancedMesh(new THREE.SphereGeometry(1,5,4),dropletMaterial,28);
  droplets.name='Splash droplets';droplets.frustumCulled=false;root.add(droplets);
  const particles=[],dummy=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),velocity=new THREE.Vector3();
  let age=SPLASH_DURATION,power=1,driftX=0,driftZ=0,originY=0;
  function draw(){
    rippleUniforms.waterSplashAge.value=Math.min(age,SPLASH_DURATION);
    rippleUniforms.waterSplashPower.value=power;
    root.visible=age<SPLASH_DURATION;if(!root.visible)return;
    const opening=clamp(age/.42,0,1),rise=Math.sin(Math.PI*opening);
    crown.visible=age<.42;crownMaterial.opacity=(1-smooth(.20,.42,age))*.83;
    for(let row=0;row<3;row++)for(let i=0;i<=segments;i++){
      const angle=i/segments*Math.PI*2,irregular=1+.08*Math.sin(angle*5)+.05*Math.sin(angle*9+.7);
      const radius=(row===0?.07:row===1?.17+.15*opening:.24+.28*opening)*power*irregular;
      const x=Math.cos(angle)*radius+driftX*age*.16,z=Math.sin(angle)*radius+driftZ*age*.16;
      const crest=row===1?rise*(.28+.14*Math.sin(angle*7)**2)*power:row===2?rise*.06:0;
      const index=(row*(segments+1)+i)*3;
      positions[index]=x;positions[index+1]=surfaceHeight(root.position.x+x,root.position.z+z)+.022+crest;positions[index+2]=z;
    }
    geometry.attributes.position.needsUpdate=true;
    dropletMaterial.opacity=1-smooth(.50,.95,age);
    particles.forEach((p,index)=>{
      const t=Math.max(0,age-p.delay),x=p.vx*t,z=p.vz*t,y=originY+.035+p.vy*t-4.9*t*t;
      const alive=age>=p.delay&&t<.95&&y>=surfaceHeight(root.position.x+x,root.position.z+z)+.005;
      dummy.position.set(x,y,z);velocity.set(p.vx,p.vy-9.8*t,p.vz).normalize();dummy.quaternion.setFromUnitVectors(up,velocity);
      const size=alive?p.size*(1-smooth(.55,.95,t)):0;dummy.scale.set(size,size*1.6,size);
      dummy.updateMatrix();droplets.setMatrixAt(index,dummy.matrix);
    });
    droplets.instanceMatrix.needsUpdate=true;
  }
  root.userData.launch=(x,z,{vx=0,vy=-8,vz=0}={})=>{
    root.position.set(x,0,z);age=0;originY=surfaceHeight(x,z);
    rippleUniforms.waterSplashOrigin.value.set(x,z);
    const speed=Math.hypot(vx,vy,vz);power=clamp(.6+Math.sqrt(speed)*.11,.65,1.25);
    const horizontal=Math.hypot(vx,vz),drift=clamp(horizontal*.035,0,.7);
    driftX=horizontal>0?vx/horizontal*drift:0;driftZ=horizontal>0?vz/horizontal*drift:0;
    particles.length=0;
    for(let i=0;i<droplets.count;i++){
      const angle=i*2.39996323,spread=(.55+(i%7)*.14)*power;
      particles.push({vx:Math.cos(angle)*spread+driftX,vz:Math.sin(angle)*spread+driftZ,
        vy:(1.5+(i%5)*.25)*power,size:(.013+(i%4)*.004)*power,delay:(i%3)*.012});
    }
    draw();
  };
  root.userData.update=dt=>{age+=Math.max(0,dt);draw();};
  root.userData.dispose=()=>{root.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});};
  return root;
}

export function playWaterSplash(context,speed=8){
  const duration=.32,buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);
  const noise=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain(),now=context.currentTime;
  noise.buffer=buffer;filter.type='lowpass';filter.frequency.setValueAtTime(2200,now);filter.frequency.exponentialRampToValueAtTime(280,now+duration);
  gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(clamp(.045+speed*.003,.045,.13),now+.015);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  noise.connect(filter);filter.connect(gain);gain.connect(context.destination);noise.start(now);noise.stop(now+duration);
  noise.onended=()=>{noise.disconnect();filter.disconnect();gain.disconnect();};
}
