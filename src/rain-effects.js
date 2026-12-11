import * as THREE from 'three';

export const RAIN_DROP_COUNT=10000;
const COUNT=RAIN_DROP_COUNT,SPLASHES=240,MAP_SIZE=32,SPAN=80;
export function createRainEffects(scene,terrain,waterLevel){
  const root=new THREE.Group();root.name='Weather rain and ground splashes';scene.add(root);
  const heights=new Float32Array(MAP_SIZE*MAP_SIZE),heightMap=new THREE.DataTexture(heights,MAP_SIZE,MAP_SIZE,THREE.RedFormat,THREE.FloatType);
  heightMap.minFilter=heightMap.magFilter=THREE.NearestFilter;heightMap.needsUpdate=true;
  const geometry=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  const seeds=new Float32Array(COUNT*4);let seed=87231;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<seeds.length;i++)seeds[i]=random();
  geometry.setAttribute('rainSeed',new THREE.InstancedBufferAttribute(seeds,4));geometry.instanceCount=COUNT;
  const uniforms={rainFall:{value:0},rainDrift:{value:new THREE.Vector2()},rainAmount:{value:0},rainStorm:{value:0},rainFocus:{value:new THREE.Vector3()},rainWind:{value:new THREE.Vector2()},
    rainGround:{value:heightMap},rainMapOrigin:{value:new THREE.Vector2()},rainNight:{value:0},rainShelters:{value:[new THREE.Vector4(0,0,0,-1000),new THREE.Vector4(0,0,0,-1000)]}};
  const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute vec4 rainSeed;uniform float rainFall,rainAmount,rainStorm;uniform vec3 rainFocus;uniform vec2 rainWind,rainDrift;
      varying vec2 dropUv;varying vec3 dropWorld;varying float dropAlpha;
      void main(){
        dropUv=uv;float speed=mix(12.0,22.0,rainStorm)*(0.85+rainSeed.w*.3);
        vec3 head;head.xz=rainFocus.xz+mod(rainSeed.xz*64.0+rainDrift-rainFocus.xz+32.0,64.0)-32.0;
        head.y=rainFocus.y+20.0-mod(rainSeed.y*36.0+rainFall*(.85+rainSeed.w*.3)+rainFocus.y+20.0,36.0);
        vec3 fall=normalize(vec3(rainWind.x*.65,-speed,rainWind.y*.65));
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 world=head+right*position.x*mix(.026,.048,rainSeed.w)+fall*position.y*mix(.14,.32,rainStorm);
        float distanceToEye=length(world-rainFocus);
        dropAlpha=(1.0-smoothstep(22.0,31.0,distanceToEye))*smoothstep(.35,1.1,distanceToEye);
        dropAlpha*=smoothstep(rainSeed.w-.04,rainSeed.w+.04,rainAmount);
        dropWorld=world;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
      }`,
    fragmentShader:`uniform sampler2D rainGround;uniform vec2 rainMapOrigin;uniform float rainNight;uniform vec4 rainShelters[2];
      varying vec2 dropUv;varying vec3 dropWorld;varying float dropAlpha;
      void main(){
        float floorY=texture2D(rainGround,(dropWorld.xz-rainMapOrigin)/80.0).r;
        if(dropWorld.y<floorY+.012)discard;
        for(int i=0;i<2;i++){vec4 roof=rainShelters[i];vec2 delta=dropWorld.xz-roof.xy;
          vec2 p=vec2(delta.x*cos(roof.z)-delta.y*sin(roof.z),delta.x*sin(roof.z)+delta.y*cos(roof.z));
          if(abs(p.x)<.87&&abs(p.y)<1.42&&dropWorld.y<roof.w)discard;}
        float core=1.0-smoothstep(.05,.5,abs(dropUv.x-.5));
        float alpha=core*sin(dropUv.y*3.14159265)*dropAlpha*.72;
        if(alpha<.008)discard;
        vec3 blue=mix(vec3(.075,.23,.46),vec3(.15,.40,.70),core*.5);
        gl_FragColor=vec4(mix(blue,vec3(.035,.12,.25),rainNight*.75),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const rain=new THREE.Mesh(geometry,material);rain.name='Wind driven rain streaks';rain.frustumCulled=false;root.add(rain);
  const splashGeometry=new THREE.PlaneGeometry(1,1),age=new Float32Array(SPLASHES),variation=new Float32Array(SPLASHES);
  const lives=new Float32Array(SPLASHES);for(let i=0;i<SPLASHES;i++){age[i]=1;variation[i]=random();lives[i]=.38+random()*.22;}
  splashGeometry.setAttribute('splashAge',new THREE.InstancedBufferAttribute(age,1));splashGeometry.setAttribute('splashVariation',new THREE.InstancedBufferAttribute(variation,1));
  const splashMaterial=new THREE.ShaderMaterial({uniforms:{rainAmount:uniforms.rainAmount,rainNight:uniforms.rainNight},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute float splashAge,splashVariation;varying vec2 rippleUv;varying float rippleAge,rippleAlpha;
      uniform float rainAmount;
      void main(){rippleUv=uv;rippleAge=splashAge;rippleAlpha=smoothstep(splashVariation-.05,splashVariation+.05,rainAmount);
        vec3 p=position;p.xy*=mix(.025,.27,splashAge)*(0.7+splashVariation*.4);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.0);}`,
    fragmentShader:`varying vec2 rippleUv;varying float rippleAge,rippleAlpha;uniform float rainNight;
      void main(){float r=length(rippleUv-.5);float ring=(1.0-smoothstep(.025,.07,abs(r-.36)));
        float impact=(1.0-smoothstep(.02,.18,r))*(1.0-smoothstep(.02,.20,rippleAge));
        float alpha=max(ring,impact)*pow(1.0-rippleAge,1.5)*rippleAlpha*.64;
        gl_FragColor=vec4(mix(vec3(.10,.29,.50),vec3(.03,.11,.20),rainNight*.8),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const splashes=new THREE.InstancedMesh(splashGeometry,splashMaterial,SPLASHES);splashes.name='Rain impact ripples';splashes.frustumCulled=false;root.add(splashes);
  const sprayGeometry=new THREE.PlaneGeometry(1,1),sprayAge=new Float32Array(SPLASHES*3),spraySeeds=new Float32Array(SPLASHES*6);
  sprayAge.fill(1);
  for(let i=0;i<SPLASHES;i++)for(let j=0;j<3;j++){spraySeeds[(i*3+j)*2]=variation[i];spraySeeds[(i*3+j)*2+1]=j/3;}
  sprayGeometry.setAttribute('sprayAge',new THREE.InstancedBufferAttribute(sprayAge,1));sprayGeometry.setAttribute('spraySeed',new THREE.InstancedBufferAttribute(spraySeeds,2));
  const sprayMaterial=new THREE.ShaderMaterial({uniforms:{rainAmount:uniforms.rainAmount,rainNight:uniforms.rainNight},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute float sprayAge;attribute vec2 spraySeed;uniform float rainAmount;
      varying vec2 sprayUv;varying float sprayAlpha;
      void main(){float t=clamp(sprayAge/.65,0.0,1.0),angle=(spraySeed.y+spraySeed.x)*6.2831853;
        vec3 launch=vec3(cos(angle),sin(angle),0.0)*t*(.075+spraySeed.x*.065);
        launch.z=4.0*t*(1.0-t)*(.045+spraySeed.x*.035);
        vec4 world=modelMatrix*instanceMatrix*vec4(launch,1.0);
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        world.xyz+=(right*position.x+up*position.y)*mix(.024,.014,t);
        sprayUv=uv;sprayAlpha=(1.0-smoothstep(.48,.65,sprayAge))*smoothstep(0.0,.035,sprayAge)*smoothstep(spraySeed.x-.05,spraySeed.x+.05,rainAmount);
        gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`varying vec2 sprayUv;varying float sprayAlpha;uniform float rainNight;
      void main(){float circle=1.0-smoothstep(.22,.5,length(sprayUv-.5));
        gl_FragColor=vec4(mix(vec3(.12,.35,.62),vec3(.04,.13,.27),rainNight*.75),circle*sprayAlpha*.76);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const spray=new THREE.InstancedMesh(sprayGeometry,sprayMaterial,SPLASHES*3);spray.name='Bouncing blue rain splash droplets';spray.frustumCulled=false;root.add(spray);
  const transform=new THREE.Object3D(),normal=new THREE.Vector3(),up=new THREE.Vector3(0,0,1),focus=new THREE.Vector3();
  let mapX=Infinity,mapZ=Infinity,nextSplash=0,impactCredit=0;
  function spawn(i,x,z,dropSeed){
    const surface=terrain.sample(x,z),onWater=Number.isFinite(waterLevel)&&surface.height<waterLevel;
    transform.position.set(x,(onWater?waterLevel:surface.height)+.014,z);
    normal.set(onWater?0:surface.nx,onWater?1:surface.ny,onWater?0:surface.nz);
    transform.quaternion.setFromUnitVectors(up,normal);transform.updateMatrix();splashes.setMatrixAt(i,transform.matrix);
    age[i]=0;variation[i]=dropSeed;
    for(let j=0;j<3;j++){spray.setMatrixAt(i*3+j,transform.matrix);spraySeeds[(i*3+j)*2]=dropSeed;}
  }
  const mod=(n,d)=>((n%d)+d)%d;
  let quality='high',dropCount=COUNT;
  return {root,setQuality(value){
    quality=value;dropCount=quality==='off'?0:quality==='low'?2500:COUNT;geometry.instanceCount=dropCount;
    splashes.count=quality==='high'?SPLASHES:60;spray.count=splashes.count*3;
    if(!dropCount)root.visible=false;
  },update(dt,camera,state,wind,{night=0,carts=[]}={}){
    if(!dropCount){root.visible=false;return;}
    camera.getWorldPosition(focus);const fallStep=dt*(12+10*state.storm);uniforms.rainFall.value+=fallStep;
    uniforms.rainDrift.value.x=(uniforms.rainDrift.value.x+wind.x*dt*.65)%64000;uniforms.rainDrift.value.y=(uniforms.rainDrift.value.y+wind.z*dt*.65)%64000;
    uniforms.rainFocus.value.copy(focus);uniforms.rainWind.value.set(wind.x,wind.z);
    uniforms.rainAmount.value=state.rain*(1-THREE.MathUtils.smoothstep(focus.y,130,200));uniforms.rainStorm.value=state.storm;uniforms.rainNight.value=night;
    root.visible=uniforms.rainAmount.value>.002;if(!root.visible){age.fill(1);return;}
    const x=Math.floor(focus.x/8)*8-SPAN/2,z=Math.floor(focus.z/8)*8-SPAN/2;
    if(x!==mapX||z!==mapZ){mapX=x;mapZ=z;uniforms.rainMapOrigin.value.set(x,z);
      for(let row=0;row<MAP_SIZE;row++)for(let col=0;col<MAP_SIZE;col++){
        const ground=terrain.height(x+(col+.5)/MAP_SIZE*SPAN,z+(row+.5)/MAP_SIZE*SPAN);
        heights[row*MAP_SIZE+col]=Number.isFinite(waterLevel)?Math.max(ground,waterLevel):ground;
      }heightMap.needsUpdate=true;
    }
    for(let i=0;i<2;i++){
      const cart=carts[i],p=cart?.physics?.position;
      uniforms.rainShelters.value[i].set(p?.x??0,p?.z??0,cart?.physics?.yaw??0,p?p.y+1.78:-1000);
    }
    for(let i=0;i<SPLASHES;i++)age[i]=Math.min(1,age[i]+dt/lives[i]);
    impactCredit=Math.min(18,impactCredit+dt*(90+360*state.rain));
    // Emit at the same positions and crossing times as the falling GPU drops,
    // rather than scattering unrelated ripple animations over the ground.
    for(let i=0;i<dropCount;i++){
      if(impactCredit<1)break;
      const s=i*4,dropSeed=seeds[s+3];if(dropSeed>uniforms.rainAmount.value)continue;
      const x=focus.x+mod(seeds[s]*64+uniforms.rainDrift.value.x-focus.x+32,64)-32;
      const z=focus.z+mod(seeds[s+2]*64+uniforms.rainDrift.value.y-focus.z+32,64)-32;
      if((x-focus.x)**2+(z-focus.z)**2>14**2)continue;
      const y=focus.y+20-mod(seeds[s+1]*36+uniforms.rainFall.value*(.85+dropSeed*.3)+focus.y+20,36);
      const col=THREE.MathUtils.clamp(Math.floor((x-mapX)/SPAN*MAP_SIZE),0,MAP_SIZE-1),row=THREE.MathUtils.clamp(Math.floor((z-mapZ)/SPAN*MAP_SIZE),0,MAP_SIZE-1);
      const floor=heights[row*MAP_SIZE+col],step=fallStep*(.85+dropSeed*.3);
      if(Math.abs(y-floor)>step+1.1)continue;
      const surface=terrain.height(x,z),height=Number.isFinite(waterLevel)?Math.max(surface,waterLevel):surface;
      if(y>height||y+step<height)continue;
      let sheltered=false;
      for(const roof of uniforms.rainShelters.value){
        const dx=x-roof.x,dz=z-roof.y,lx=dx*Math.cos(roof.z)-dz*Math.sin(roof.z),lz=dx*Math.sin(roof.z)+dz*Math.cos(roof.z);
        if(Math.abs(lx)<.87&&Math.abs(lz)<1.42&&height<roof.w){sheltered=true;break;}
      }
      if(!sheltered){spawn(nextSplash,x,z,dropSeed);nextSplash=(nextSplash+1)%SPLASHES;impactCredit--;}
    }
    for(let i=0;i<SPLASHES;i++)for(let j=0;j<3;j++)sprayAge[i*3+j]=age[i];
    splashGeometry.attributes.splashAge.needsUpdate=true;splashGeometry.attributes.splashVariation.needsUpdate=true;splashes.instanceMatrix.needsUpdate=true;
    sprayGeometry.attributes.sprayAge.needsUpdate=true;sprayGeometry.attributes.spraySeed.needsUpdate=true;spray.instanceMatrix.needsUpdate=true;
  },destroy(){root.removeFromParent();geometry.dispose();material.dispose();heightMap.dispose();splashGeometry.dispose();splashMaterial.dispose();sprayGeometry.dispose();sprayMaterial.dispose();}};
}
