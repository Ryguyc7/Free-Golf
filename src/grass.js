import * as THREE from 'three';
import { GRASS_COLORS, grassSurfaceGLSL, patchGrassShader } from './grass-surface.js';
import { createGrassBlades } from './grass-blades.js';
import { WATER_NOISE_GLSL } from './water-shading.js';
import { bunkerShader, createBunkerPatchGeometry } from './bunkers.js';
import { createFairwayMowing } from './fairway-mowing.js';
import { cartParkingGLSL } from './cart-parking.js';
import {createCliffSurfaceField,patchCliffGroundShader} from './cliff-surface.js';
import {createCliffRoughField,patchCliffRoughShader} from './cliff-rough.js';
import {createPondBankGeometry,removePondBankFaces} from './pond-banks.js';
import {createCliffRimField} from './cliff-rim.js';
import {createCliffOverhangGeometry} from './cliff-overhang.js';

export function createGrassGround(renderer,cup={x:0,z:0,radius:0},turfUniforms=null,terrain=null,{deferGrass=false}={}){
  const cups=Array.isArray(cup)&&cup.length?cup:[Array.isArray(cup)?{x:0,z:0,radius:0}:cup];
  const mowing=createFairwayMowing(cups);
  const cliffRim=createCliffRimField(terrain??{});
  const size=512,colorCanvas=document.createElement('canvas'),heightCanvas=document.createElement('canvas');
  colorCanvas.width=heightCanvas.width=size;colorCanvas.height=heightCanvas.height=size;
  const color=colorCanvas.getContext('2d'),height=heightCanvas.getContext('2d');
  let seed=293;const random=()=>{seed=seed*16807%2147483647;return (seed-1)/2147483646;};
  color.fillStyle='#f4f7ee';color.fillRect(0,0,size,size);
  height.fillStyle='#808080';height.fillRect(0,0,size,size);
  // Fine, low-contrast detail blends the dense blades into the distant turf.
  for(let i=0;i<4200;i++){
    const x=random()*size,y=random()*size,light=random()>.35;
    const length=3+random()*5,lean=(random()-.5)*4,alpha=.025+random()*.045;
    for(const ctx of [color,height]){
      ctx.fillStyle=ctx===color?(light?`rgba(255,255,244,${alpha})`:`rgba(68,96,57,${alpha})`):(light?'#898989':'#797979');
      for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
        for(let blade=0;blade<3;blade++){
          const bx=x+ox+(blade-1)*2.7,by=y+oy+Math.abs(blade-1)*1.5;
          ctx.beginPath();ctx.moveTo(bx-1,by);ctx.quadraticCurveTo(bx+lean*.3,by-length*.45,bx+lean+(blade-1)*2,by-length*(blade===1?1:.7));
          ctx.quadraticCurveTo(bx+1.3,by-length*.25,bx+1,by);ctx.fill();
        }
      }
    }
  }
  const texture=new THREE.CanvasTexture(colorCanvas),bump=new THREE.CanvasTexture(heightCanvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  for(const map of [texture,bump]){
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.repeat.set((terrain?.size??2000)/2,(terrain?.size??2000)/2);
    map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  }
  const material=new THREE.MeshPhysicalMaterial({map:texture,bumpMap:bump,bumpScale:.0015,roughness:1,metalness:0});
  const shadeGround=(shader,isBunkerPatch=false,isCliffCap=false)=>{
    patchGrassShader(shader,cups,turfUniforms);
    patchCliffGroundShader(shader,cliffs);
    patchCliffRoughShader(shader,terrain);
    for(const [key,value] of Object.entries(GRASS_COLORS))shader.uniforms[`grass${key}`]={value:new THREE.Color(value)};
    Object.assign(shader.uniforms,cliffRim.uniforms);
    shader.fragmentShader=`float rockyPondRadius(vec2 q,float phase,float scale);\n${cliffRim.glsl}\nuniform vec3 grassrough;\nuniform vec3 grassfairway;\nuniform vec3 grassgreen;\nuniform vec3 grasstee;\n${mowing.glsl}\n${grassSurfaceGLSL(cups.length,terrain?.fairwayEnd,cups)}\n${shader.fragmentShader}`;
    // The cup declaration must precede the surface function that reads it.
    shader.fragmentShader=shader.fragmentShader.replace(`uniform vec3 grassCups[${cups.length}];`,'');
    shader.fragmentShader=`uniform vec3 grassCups[${cups.length}];\n${cartParkingGLSL(terrain?.cartParking)}\n${shader.fragmentShader}`;
    if(terrain?.bunkers?.length){
      shader.fragmentShader=`${bunkerShader(terrain)}\n${shader.fragmentShader}`;
      if(!isBunkerPatch)shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif(bunkerPatchCutout(vGrassWorld.xz))discard;');
    }
    if(Number.isFinite(terrain?.waterLevel))shader.fragmentShader=`${WATER_NOISE_GLSL}\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 surface=${terrain?.fairwayOnly?'vec3(0.0,1.0-teeBoxWeight(vGrassWorld.xz),teeBoxWeight(vGrassWorld.xz))':'grassSurface(vGrassWorld.xz)'};
      ${isCliffCap?'':'if(pondOverhangCover(vGrassWorld.xz)>.5)discard;'}
      float rockOpening=${isCliffCap?'0.0':'pondRockOpening(vGrassWorld.xz,normalize(vCliffWorldNormal).y,vPondCutDepth)'};
      if(rockOpening>.5&&surface.z<.01)discard;
      float cliffSetback=surface.y*max(clamp(vTerrainCliffRough,0.0,1.0),pondRoughSetback(vGrassWorld.xz));
      surface.x+=cliffSetback;surface.y-=cliffSetback;
      vec3 turfColor=grassrough*surface.x+grassfairway*surface.y+grassgreen*surface.z;
      float teeTint=${terrain?.fairwayEnd?'0.0':'min(teeBoxWeight(vGrassWorld.xz),surface.z)'};
      turfColor+=(grasstee-grassgreen)*teeTint;
      turfColor*=fairwayMowing(vGrassWorld.xz,surface.y);
      ${Number.isFinite(terrain?.waterLevel)?`
      if(vGrassWorld.y<${terrain.waterLevel+4.0}){
        float shoreNoise=waterNoise(vGrassWorld.xz*.17)-.5;
        float wet=1.0-smoothstep(${terrain.waterLevel+.08},${terrain.waterLevel+.85}+shoreNoise*.3,vGrassWorld.y);
        vec3 sand=mix(vec3(.652,.539,.296),vec3(.39,.40,.28),wet*.55);
        turfColor=mix(sand,turfColor,smoothstep(${terrain.waterLevel+.55}+shoreNoise*.3,${terrain.waterLevel+2.65}+shoreNoise*.8,vGrassWorld.y));
      }`:''}
      ${terrain?.bunkers?.length?`vec2 bunkerWeights=bunkerSurface(vGrassWorld.xz);
      vec3 bunkerColor=vec3(.66,.51,.29)*(1.0+.018*sin(vGrassWorld.x*7.1+vGrassWorld.z*3.4));
      turfColor=mix(turfColor,bunkerColor,bunkerWeights.x);
      turfColor=mix(turfColor,vec3(.23,.15,.075),bunkerWeights.y);`:''}
      vec2 parking=cartParkingWear(vGrassWorld.xz);
      vec3 parkingSoil=vec3(.26,.20,.12)*(1.0+.04*sin(vGrassWorld.x*8.1)*sin(vGrassWorld.z*6.3));
      parkingSoil*=1.0-parking.y*.18;
      turfColor=mix(turfColor,parkingSoil,parking.x*.94);
      float variation=sin(vGrassWorld.x*.19+sin(vGrassWorld.z*.13))*sin(vGrassWorld.z*.23);
      float cliffAmount=terrainCliffCoverageAt(vGrassWorld.xz);
      // Outer pond walls use their rock meshes. A central green island has
      // its own solid bank: expose stone on its steep sides using the fine
      // bank normals, leaving the level green and rounded shoulder grassy.
      cliffAmount*=1.0-pondCliffRegion(vGrassWorld.xz);
      float islandCliff=pondIslandRegion(vGrassWorld.xz)*cliffCoverage(normalize(vCliffWorldNormal).y);
      cliffAmount=max(cliffAmount,islandCliff);
      ${terrain?.bunkers?.length?'cliffAmount*=1.0-max(bunkerWeights.x,bunkerWeights.y);':''}
      cliffAmount*=1.0-parking.x;
      diffuseColor.rgb*=turfColor*(1.0+variation*.012);
      // Sample outside the varying cliff branch so neighbouring fragments
      // agree on implicit texture gradients at the grass-to-stone edge.
      vec3 stoneDetail=cliffStoneDetail(vGrassWorld,vCliffWorldNormal);
      vec4 islandBlocks=vec4(1.0,.5,0.0,0.0);
      if(cliffAmount>0.001){
      vec3 rock=cliffRockColor(vGrassWorld,stoneDetail);
      if(islandCliff>0.001){
        islandBlocks=islandCliffBlocks(vGrassWorld);
        vec3 islandRock=mix(cliffStone,stoneDetail,.55)*(.76+islandBlocks.y*.34);
        float joint=1.0-smoothstep(.015,.30,islandBlocks.x);
        float bevel=smoothstep(.02,.28,islandBlocks.x)*(1.0-smoothstep(.40,.90,islandBlocks.x));
        islandRock*=1.0-joint*.14+bevel*.04;
        rock=mix(rock,islandRock,islandCliff);
      }
      // A continuous turf-to-stone edge, without a dark dirt collar or noisy
      // jagged breakup. Stone detail is mapped in world space on every face.
      float rockBlend=smoothstep(.025,.50,cliffAmount);
      diffuseColor.rgb=mix(diffuseColor.rgb,rock,rockBlend);
      }
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*.12*(1.0-cliffAmount);
    `);
  };
  material.onBeforeCompile=shader=>shadeGround(shader);
  material.customProgramCacheKey=()=>`soft-shore-grass-v28-island-stone-${cups.length}-${!!turfUniforms}-${!!terrain}-${!!terrain?.fairwayOnly}-${terrain?.waterLevel}-${terrain?.fairwayEnd?.z}-${terrain?.fairwayEnd?.transition}-${terrain?.bunkers?.length??0}-${JSON.stringify(terrain?.cartParking??[])}-${JSON.stringify(terrain?.ponds??[])}-${mowing.glsl}`;
  material.addEventListener('dispose',()=>cliffRim.dispose());
  const geometry=terrain?new THREE.PlaneGeometry(terrain.size,terrain.size,terrain.segments,terrain.segments):new THREE.PlaneGeometry(2000,2000);
  geometry.rotateX(-Math.PI/2);
  if(terrain){
    const vertices=geometry.attributes.position;
    const baseHeight=terrain.coarseHeight??terrain.baseHeight??terrain.height;
    for(let i=0;i<vertices.count;i++)vertices.setY(i,baseHeight(vertices.getX(i),vertices.getZ(i)));
    geometry.computeVertexNormals();
  }
  const cliffs=createCliffSurfaceField(geometry,terrain);
  const cliffRough=createCliffRoughField(geometry,terrain);
  if(terrain)terrain.cliffRoughWeight=cliffRough.weight;
  const baseCacheKey=material.customProgramCacheKey;
  material.customProgramCacheKey=()=>`${baseCacheKey()}-cliff-rough-v1`;
  const ground=new THREE.Mesh(geometry,material);ground.receiveShadow=true;
  ground.userData.cliffs=cliffs;
  ground.userData.cliffRough=cliffRough;
  const blades=createGrassBlades(cups,turfUniforms,terrain,cliffs,{deferInitialization:deferGrass});ground.add(blades);
  ground.userData.prepare=blades.userData.prepare;
  ground.userData.setWeather=state=>blades.userData.setWeather(state);
  ground.userData.setGrassQuality=quality=>blades.userData.setQuality(quality);
  if(terrain?.pondBankPatches?.length){
    const patchGeometry=createPondBankGeometry(terrain,geometry);
    cliffs.attach(patchGeometry);cliffRough.attach(patchGeometry);
    const patch=new THREE.Mesh(patchGeometry,material);patch.name='Smooth pond banks';patch.receiveShadow=true;ground.add(patch);
    removePondBankFaces(geometry,terrain);
  }
  const overhang=createCliffOverhangGeometry(terrain??{});
  if(overhang){
    cliffs.attach(overhang.top);cliffRough.attach(overhang.top);
    const capMaterial=material.clone();capMaterial.onBeforeCompile=shader=>shadeGround(shader,false,true);
    capMaterial.polygonOffset=true;capMaterial.polygonOffsetFactor=-1;capMaterial.polygonOffsetUnits=-1;
    capMaterial.customProgramCacheKey=()=>`${material.customProgramCacheKey()}-continuous-grass-cap`;
    const cap=new THREE.Mesh(overhang.top,capMaterial);cap.name='Continuous grass cliff overhang';cap.castShadow=cap.receiveShadow=true;
    const dirtMaterial=new THREE.MeshLambertMaterial({vertexColors:true,emissive:'#755033',emissiveIntensity:.45});
    dirtMaterial.name='Soft soil beneath cliff turf';
    const dirt=new THREE.Mesh(overhang.soil,dirtMaterial);dirt.name='Rounded dirt underside returning into cliff';dirt.castShadow=dirt.receiveShadow=true;
    // A little ambient fill keeps the recessed soil readable, like the turf.
    // It fades with night lighting instead of glowing under the overhang.
    dirt.onBeforeRender=(_renderer,scene)=>{dirtMaterial.emissiveIntensity=THREE.MathUtils.lerp(.45,.025,scene.userData.nightAmount??0);};
    ground.add(cap,dirt);
  }
  if(terrain?.bunkerPatches?.length){
    const patchMaterial=material.clone();patchMaterial.onBeforeCompile=shader=>shadeGround(shader,true);
    // Resolve the shared apron consistently instead of alternating between
    // two nearly coplanar surfaces along the rectangular join.
    patchMaterial.polygonOffset=true;patchMaterial.polygonOffsetFactor=-1;patchMaterial.polygonOffsetUnits=-1;
    patchMaterial.customProgramCacheKey=()=>`${material.customProgramCacheKey()}-bunker-patch`;
    const patchGeometry=createBunkerPatchGeometry(terrain,geometry);cliffs.attach(patchGeometry);
    cliffRough.attach(patchGeometry);
    const patch=new THREE.Mesh(patchGeometry,patchMaterial);patch.name='Practice bunker bowl';patch.receiveShadow=true;ground.add(patch);
  }
  return ground;
}

export function recenterGrassGround(ground,terrain,focus){
  if(!terrain.infinite)return;
  const x=Math.floor(focus.x/256)*256,z=Math.floor(focus.z/256)*256;
  if(ground.position.x===x&&ground.position.z===z)return;
  const vertices=ground.geometry.attributes.position,baseHeight=terrain.baseHeight??terrain.height;
  for(let i=0;i<vertices.count;i++)vertices.setY(i,baseHeight(vertices.getX(i)+x,vertices.getZ(i)+z));
  vertices.needsUpdate=true;ground.geometry.computeVertexNormals();ground.geometry.computeBoundingSphere();
  ground.userData.cliffs?.update(x,z);
  ground.userData.cliffRough?.update(x,z);
  ground.position.set(x,0,z);
  // Grass roots and the practice bunker are already anchored in world space.
  for(const child of ground.children)child.position.set(-x,0,-z);
}
