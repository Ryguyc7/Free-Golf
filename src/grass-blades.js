import * as THREE from 'three';
import { GRASS_COLORS, grassSurfaceWeights, teeBoxWeight, patchGrassShader } from './grass-surface.js';
import { patchGrassBreeze } from './grass-breeze.js';
import { GRASS_DISTANCE_LAYERS } from './grass-distance.js';
import { bunkerRadius, bunkerShader } from './bunkers.js';
import { createFairwayMowing } from './fairway-mowing.js';
import { forEachEnteringGrassCell } from './grass-recycle.js';
import { cartParkingWeight } from './cart-parking.js';
import {applyCliffRough} from './cliff-rough.js';
import {cliffWeight} from './cliff-surface.js';
import {pondCliffRadius} from './cliff-rock.js';
import {createGrassWorkQueue} from './grass-work-queue.js';
import {yieldLoadingWork} from './loading-work.js';
export { GRASS_RENDER_RADIUS } from './grass-distance.js';

// Full tufts transition through matching simpler shapes, then fade over the
// last hundred metres instead of ending at a visible circle near the player.
const random=(x,z,salt)=>{
  let h=Math.imul(x,374761393)^Math.imul(z,668265263)^Math.imul(salt,1274126177);
  h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;
};

// A fixed fringe follows the actual turf cap even where the surrounding
// fairway is clipped short. Reuse each distance layer's geometry and breeze.
function createBunkerFringe(geometry,material,terrain,widthScale){
  const roots=[];
  for(const [index,bunker] of (terrain?.bunkers??[]).entries()){
    const count=Math.ceil(Math.PI*(bunker.rx+bunker.rz)/.28);
    for(let i=0;i<count;i++){
      const angle=(i+random(i,0,index+71)*.7)/count*Math.PI*2;
      const c=Math.cos(bunker.rotation),s=Math.sin(bunker.rotation);
      const u=Math.cos(angle)*bunker.rx,v=Math.sin(angle)*bunker.rz;
      const dx=u*c+v*s,dz=-u*s+v*c;
      const scale=(1.06+random(i,0,index+91)*.035)/bunkerRadius(bunker.x+dx,bunker.z+dz,bunker);
      roots.push({x:bunker.x+dx*scale,z:bunker.z+dz*scale,variation:random(i,0,index+113)});
    }
  }
  if(!roots.length)return null;
  const mesh=new THREE.InstancedMesh(geometry,material,roots.length),transform=new THREE.Object3D();
  const color=new THREE.Color(GRASS_COLORS.fairway);
  mesh.name='Bunker lip grass';mesh.receiveShadow=true;
  roots.forEach(({x,z,variation},i)=>{
    const height=.065+variation*.035;
    transform.position.set(x,terrain.height(x,z)-.004,z);
    transform.rotation.set(0,variation*Math.PI*2,0);
    transform.scale.set(height*widthScale,height,height*widthScale);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
    mesh.setColorAt(i,color.clone().multiplyScalar(.98+variation*.035));
  });
  return mesh;
}

export function createGrassBlades(cups,turfUniforms,terrain,cliffs=null,{deferInitialization=false}={}){
  const reducedMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const breeze={time:{value:0},amount:{value:reducedMotion?0:1}};
  const [near,...others]=GRASS_DISTANCE_LAYERS.map(layer=>createGrassLayer(cups,turfUniforms,terrain,{...layer,breeze,cliffs,deferInitialization}));
  const prepareLayer=near.userData.prepare;
  near.userData.prepare=async(camera,yieldWork=yieldLoadingWork)=>{
    await prepareLayer(camera,yieldWork);
    for(const layer of others)await layer.userData.prepare(camera,yieldWork);
  };
  near.add(...others);near.userData.setWeather=state=>{breeze.amount.value=reducedMotion?0:1+(state.storm??0)*2.5;};
  near.userData.setQuality=quality=>{
    near.visible=quality!=='off';
    const density={off:0,low:.25,medium:.55,high:1}[quality]??1;
    for(const layer of [near,...others])layer.userData.setDensity(density);
  };
  return near;
}

function createGrassLayer(cups,turfUniforms,terrain,{side:SIDE,perCell:PER_CELL,cellSize,widthScale,detail,breeze,cliffs,deferInitialization,...fade}){
  const far=detail==='far',simple=detail!=='near';
  const positions=[],colors=[],normals=[];
  for(let blade=0;blade<(far?2:3);blade++){
    const angle=far?blade*Math.PI/2:blade*Math.PI*2/3,dx=Math.cos(angle),dz=Math.sin(angle);
    const height=[1,.82,.94][blade];
    const levels=simple?[[0,.085],[1,0]]:[[0,.085],[.55,.065],[1,0]];
    const vertex=(level,side)=>{
      const [y,width]=levels[level],across=width*side,lean=.23*y*y;
      positions.push(dx*across-dz*lean,y*height,dz*across+dx*lean);
      // A shallow fold catches light across the blade while keeping both
      // faces mostly upward-lit, so the tufts never become black cutouts.
      const fold=side*.12,inverse=1/Math.hypot(fold,1);
      normals.push(dx*fold*inverse,inverse,dz*fold*inverse);
      const tint=(.88+Math.pow(y,.7)*.18)*(1+side*.025);colors.push(tint,tint,tint);
    };
    if(simple){vertex(0,-1);vertex(0,1);vertex(1,0);}
    else for(let segment=0;segment<levels.length-1;segment++){
      if(segment===levels.length-2){vertex(segment,-1);vertex(segment,1);vertex(segment+1,0);}
      else{
        vertex(segment,-1);vertex(segment,1);vertex(segment+1,-1);
        vertex(segment+1,-1);vertex(segment,1);vertex(segment+1,1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  const material=new THREE.MeshStandardMaterial({roughness:1,side:THREE.DoubleSide,vertexColors:true});
  material.onBeforeCompile=shader=>{
    patchGrassShader(shader,cups,turfUniforms,{blades:true,...fade});
    patchGrassBreeze(shader,breeze);
    shader.vertexShader='varying float vGrassBladeHeight;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGrassBladeHeight=clamp(position.y,0.0,1.0);');
    shader.fragmentShader='varying float vGrassBladeHeight;\n'+shader.fragmentShader;
    // Soft ambient occlusion at the roots gives overlapping tufts depth.
    // This costs no shadow pass, extra geometry or per-frame instance updates.
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse*=mix(.90,1.0,smoothstep(.02,.60,vGrassBladeHeight));
    `);
    if(terrain?.bunkers?.length){
      // Test the drawn blade, not only its root: tilted/leaning blades and
      // the lip fringe must never extend across the visible sand boundary.
      shader.fragmentShader=`${bunkerShader(terrain,{surfaceOnly:true})}\n${shader.fragmentShader}`;
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif(bunkerSurface(vGrassWorld.xz).x>0.001)discard;');
    }
    // Double-sided blades share the same gently folded lighting on both faces.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;',''));
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*.12;
    `);
  };
  const programKey=`extended-grass-v9-${detail}-${cups.length}-${!!turfUniforms}-${terrain?.fairwayEnd?.z}-${terrain?.fairwayEnd?.transition}-${JSON.stringify(terrain?.bunkers??[])}`;
  material.customProgramCacheKey=()=>programKey;
  const mesh=new THREE.InstancedMesh(geometry,material,SIDE*SIDE*PER_CELL);
  mesh.userData.setDensity=fraction=>{mesh.count=SIDE*SIDE*Math.max(0,Math.min(PER_CELL,Math.ceil(PER_CELL*fraction)));};
  mesh.name=far?'Distant grass to 200 m':simple?'Middle blended grass':'Dense blended grass';mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  let uploaded=false;mesh.instanceMatrix.onUpload(()=>{uploaded=true;});
  const transform=new THREE.Object3D(),color=new THREE.Color(),cameraPosition=new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0),normal=new THREE.Vector3();
  const palette=Object.fromEntries(Object.entries(GRASS_COLORS).map(([key,value])=>[key,new THREE.Color(value)]));
  const mowing=createFairwayMowing(cups);
  const work=createGrassWorkQueue(SIDE,(cellX,cellZ)=>{
      for(let n=0;n<PER_CELL;n++){
      const slotX=(cellX%SIDE+SIDE)%SIDE,slotZ=(cellZ%SIDE+SIDE)%SIDE;
      // Store one tuft from every cell before storing the next tuft layer.
      // Reducing the draw count now thins grass uniformly across the course,
      // with no new meshes, allocations or empty strips at lower settings.
      const index=n*SIDE*SIDE+slotZ*SIDE+slotX;
      const x=(cellX+random(cellX,cellZ,n*4))*cellSize,z=(cellZ+random(cellX,cellZ,n*4+1))*cellSize;
      const tee=terrain?.fairwayOnly?teeBoxWeight(x,z):0;
      const weights=terrain?.fairwayOnly?{rough:0,fairway:1-tee,green:tee}:grassSurfaceWeights(x,z,cups,terrain?.fairwayEnd);
      applyCliffRough(weights,x,z,terrain);
      const teeTint=terrain?.fairwayEnd?0:Math.min(teeBoxWeight(x,z,cups),weights.green);
      const variation=.72+random(cellX,cellZ,n*4+2)*.56;
      // Broad, short tufts give the fairway visible cut grass at the existing
      // instance density. Blend into tall rough and clear the putting green.
      const roughCoverage=THREE.MathUtils.smoothstep(weights.rough,.55,.82);
      const greenCoverage=THREE.MathUtils.smoothstep(weights.green,.25,.5);
      let height=Math.max(.00001,THREE.MathUtils.lerp(.065,.29,roughCoverage)*variation*(1-greenCoverage));
      if((terrain?.sandWeight?.(x,z)??0)>0)height=0;
      height*=1-cartParkingWeight(x,z,terrain?.cartParking);
      for(const clearing of terrain?.propClearings??[]){
        const edge=THREE.MathUtils.smoothstep(Math.hypot(x-clearing.x,z-clearing.z),clearing.radius*.7,clearing.radius*1.3);
        height*=THREE.MathUtils.lerp(.18,1,edge);
      }
      const surface=terrain?.sample(x,z)??{height:0,nx:0,ny:1,nz:0};
      if(terrain?.cliffOverhangs?.length&&!surface.cliffCap&&(terrain.ponds??[]).some(pond=>pondCliffRadius(x,z,pond)<1.35))height=.00001;
      if(cliffs){
        // Pond stone is now separate geometry. Its old broad material mask
        // also covered the flat turf rim, leaving a bald strip beside the
        // cliffs. Only the actual ground slope should clear these roots.
        const pondRim=(terrain?.ponds??[]).some(pond=>pondCliffRadius(x,z,pond)<1.55);
        const rock=pondRim?cliffWeight(surface.ny):cliffs.weight(x,z);
        const cap=1-THREE.MathUtils.smoothstep(rock,.06,.50);
        // Short, dense existing tufts form the cap; exposed faces stay bare.
        height=Math.min(height,THREE.MathUtils.lerp(height,.115*variation,THREE.MathUtils.smoothstep(rock,0,.25)))*cap;
      }
      if(Number.isFinite(terrain?.waterLevel)&&surface.height<terrain.waterLevel+2.4)height=.00001;
      transform.position.set(x,surface.height-.006,z);
      transform.quaternion.setFromUnitVectors(up,normal.set(surface.nx,surface.ny,surface.nz));
      transform.rotateY(random(cellX,cellZ,n*4+3)*Math.PI*2);
      const width=height*widthScale*THREE.MathUtils.lerp(1.65,1,roughCoverage);
      transform.scale.set(width,height,width);transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);
      for(const channel of ['r','g','b'])color[channel]=palette.rough[channel]*weights.rough+palette.fairway[channel]*weights.fairway
        +palette.green[channel]*(weights.green-teeTint)+palette.tee[channel]*teeTint;
      color.multiplyScalar((.95+variation*.045)*mowing.shade(x,z,weights.fairway));mesh.setColorAt(index,color);
      if(uploaded){
        mesh.instanceMatrix.addUpdateRange(index*16,16);
        mesh.instanceColor.addUpdateRange(index*3,3);
      }
      }
  });
  let lastX=Infinity,lastZ=Infinity;
  const update=(cameraX,cameraZ)=>{
    const recycleStep=Math.max(4,cellSize);
    const centreX=Math.round(cameraX/recycleStep)*recycleStep/cellSize,centreZ=Math.round(cameraZ/recycleStep)*recycleStep/cellSize;
    if(lastX===centreX&&lastZ===centreZ)return;
    forEachEnteringGrassCell(SIDE,centreX,centreZ,lastX,lastZ,(x,z)=>work.add(x,z));
    lastX=centreX;lastZ=centreZ;
  };
  const flush=budget=>{
    if(!work.drain(budget))return;
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  };
  if(!deferInitialization){update(0,0);flush(Infinity);}
  mesh.userData.prepare=async(camera,yieldWork)=>{
    camera.getWorldPosition(cameraPosition);update(cameraPosition.x,cameraPosition.z);
    while(work.size){flush(4);if(work.size)await yieldWork();}
  };
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    breeze.time.value=performance.now()*.001;
    camera.getWorldPosition(cameraPosition);update(cameraPosition.x,cameraPosition.z);
    // Only entering strips are queued; bound their CPU work even after a
    // fast cart ride, ball-camera jump or reversal before the prior strip ends.
    flush(1.2);
  };
  const fringe=createBunkerFringe(geometry,material,terrain,widthScale);
  if(fringe)mesh.add(fringe);
  return mesh;
}
