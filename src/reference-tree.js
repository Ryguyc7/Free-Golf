import * as THREE from 'three';
import { createSceneryFromLayout, createSceneryLayout } from './scenery.js';
import { GRASS_COLORS } from './grass-surface.js';
import { createReferenceForest,createReferenceForestAsync } from './reference-forest.js';
import { createBarkTexture } from './bark-material.js';
import {rockPlacementAllowed} from './ground-placement.js';
import {createPineTree} from './pine-tree.js';

export const REFERENCE_TREE_POSITION={x:-3.5,z:-9};
export const REFERENCE_TREE_SCALE=1.15;
const CANOPY=[
  {x:-.42,y:1.85,z:.10,rx:.76,ry:.36,rz:.62,count:4800},
  {x:.38,y:2.08,z:-.10,rx:.67,ry:.40,rz:.60,count:4200},
  {x:.05,y:2.45,z:-.30,rx:.56,ry:.48,rz:.56,count:3000},
  {x:-.27,y:2.92,z:.03,rx:.62,ry:.48,rz:.54,count:4000},
  {x:.38,y:3.25,z:.02,rx:.53,ry:.46,rz:.47,count:3400},
  {x:-.18,y:3.70,z:-.04,rx:.46,ry:.40,rz:.43,count:3400},
  {x:.04,y:4.16,z:.03,rx:.33,ry:.38,rz:.32,count:2400},
  {x:.66,y:2.48,z:.08,rx:.38,ry:.27,rz:.34,count:2400},
];
export const REFERENCE_TREE_VARIANTS=['spire','round','spreading','pine'];
const CANOPIES={spire:CANOPY,round:[
  {x:0,y:2.83,z:0,rx:1.04,ry:1.06,rz:.97,count:12000},
  {x:-.64,y:2.64,z:.13,rx:.72,ry:.76,rz:.76,count:7800},
  {x:.61,y:2.91,z:-.13,rx:.72,ry:.83,rz:.73,count:7800},
],spreading:[
  {x:-.64,y:2.69,z:.10,rx:.95,ry:.78,rz:.85,count:7800},
  {x:.60,y:2.80,z:-.12,rx:.92,ry:.88,rz:.83,count:7800},
  {x:-.03,y:3.29,z:-.28,rx:.83,ry:.77,rz:.78,count:7000},
  {x:.06,y:2.52,z:.57,rx:.75,ry:.65,rz:.70,count:5000},
]};

function leafGeometry(){
  // Shared vertices give the small lance-shaped leaves a curved surface and
  // smooth lighting, rather than the hard triangular folds of the old chips.
  const positions=[0,-.008,-.5],colors=[.95,.95,.95],indices=[];
  for(const t of [.22,.50,.78])for(const side of [-1,0,1]){
    const width=.22*Math.pow(Math.sin(t*Math.PI),.8);
    positions.push(side*width,.045*Math.sin(t*Math.PI)*(1-side*side*.65)-.045*t*t,t-.5);
    const tint=.95+t*.045;colors.push(tint,tint,tint);
  }
  positions.push(0,-.045,.5);colors.push(1,1,1);
  indices.push(0,2,1,0,3,2);
  for(let row=0;row<2;row++)for(let col=0;col<2;col++){
    const a=1+row*3+col,b=a+1,c=a+3,d=c+1;indices.push(a,b,c,b,d,c);
  }
  indices.push(7,8,10,8,9,10);
  for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();return geometry;
}

function softenLeafLighting(material){
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`attribute vec3 leafCanopyNormal;\nvarying vec3 vLeafCanopyNormal;\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nvLeafCanopyNormal=normalMatrix*leafCanopyNormal;');
    shader.fragmentShader=`varying vec3 vLeafCanopyNormal;\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,normalize(vLeafCanopyNormal),.40));');
  };
  material.customProgramCacheKey=()=> 'soft-clustered-reference-leaves-v1';
}

function branch(root,points,radii,material){
  const positions=[],uv=[],colors=[],indices=[],sides=8,stride=sides+1;
  let length=0;
  points.forEach(([x,y,z],ring)=>{
    if(ring)length+=Math.hypot(x-points[ring-1][0],y-points[ring-1][1],z-points[ring-1][2]);
    for(let i=0;i<=sides;i++){
      const angle=i/sides*Math.PI*2;positions.push(x+Math.cos(angle)*radii[ring],y,z+Math.sin(angle)*radii[ring]);
      uv.push(i/sides,length/1.4);
      const tint=.97+.03*Math.sin(angle*3+ring*.4);colors.push(tint,tint,tint);
    }
    if(ring)for(let i=0;i<sides;i++){
      const a=(ring-1)*stride+i,b=a+1,c=ring*stride+i,d=c+1;
      indices.push(a,c,b,b,c,d);
    }
  });
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  // Duplicate the texture seam but share its lighting, keeping the trunk soft.
  const normals=geometry.attributes.normal,normal=new THREE.Vector3(),other=new THREE.Vector3();
  for(let ring=0;ring<points.length;ring++){
    const a=ring*stride,b=a+sides;
    normal.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,normal.x,normal.y,normal.z);normals.setXYZ(b,normal.x,normal.y,normal.z);
  }
  const mesh=new THREE.Mesh(geometry,material);mesh.name='Slender branching trunk';mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
}

export function createReferenceTree({variant='spire'}={}){
  if(variant==='pine')return createPineTree({scale:REFERENCE_TREE_SCALE});
  variant=REFERENCE_TREE_VARIANTS.includes(variant)?variant:'spire';
  const canopy=CANOPIES[variant];
  const root=new THREE.Group();root.name='Single reference tree';root.userData.referenceTree=true;
  root.userData.variant=variant;root.userData.detail='normal';
  const bark=new THREE.MeshStandardMaterial({color:'#876441',map:createBarkTexture(),vertexColors:true,
    roughness:1,emissive:'#593c24',emissiveIntensity:.045});
  branch(root,[[0,-.04,0],[.02,.75,.01],[.12,1.55,-.01],[.10,2.22,-.03],[.27,3.12,-.08]],[.125,.103,.081,.055,.014],bark);
  branch(root,[[.09,1.48,0],[-.18,1.95,.02],[-.58,2.68,.10],[-.71,3.12,.12]],[.063,.043,.022,.008],bark);
  branch(root,[[.12,1.92,-.02],[.42,2.28,-.08],[.79,2.78,-.12]],[.043,.029,.008],bark);
  const material=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:1,side:THREE.DoubleSide,
    emissive:GRASS_COLORS.rough,emissiveIntensity:.065});
  softenLeafLighting(material);
  const dark=new THREE.Color(GRASS_COLORS.rough).lerp(new THREE.Color('#82a55f'),.50);
  const light=new THREE.Color(GRASS_COLORS.fairway).lerp(new THREE.Color('#b5c77e'),.45);
  material.emissive.copy(dark);
  // A continuous inner crown closes the sky holes without hiding the small
  // individual leaves that form the outside silhouette.
  const interiorMaterial=new THREE.MeshStandardMaterial({color:dark.clone().lerp(light,.38),roughness:1,
    emissive:dark,emissiveIntensity:.10});
  canopy.forEach((lobe,index)=>{
    const geometry=new THREE.IcosahedronGeometry(1,2),positions=geometry.attributes.position,normals=geometry.attributes.normal;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const uneven=1+.075*Math.sin(x*7+y*4+index)+.045*Math.sin(z*9-y*5);
      positions.setXYZ(i,x*uneven,y*uneven,z*uneven);
      const inverse=1/Math.hypot(x,y,z);normals.setXYZ(i,x*inverse,y*inverse,z*inverse);
    }
    const core=new THREE.Mesh(geometry,interiorMaterial);core.name='Solid leafy canopy interior';
    core.position.set(lobe.x,lobe.y,lobe.z);core.scale.set(lobe.rx*.82,lobe.ry*.82,lobe.rz*.82);
    core.castShadow=core.receiveShadow=true;root.add(core);
  });
  const count=canopy.reduce((sum,lobe)=>sum+lobe.count,0),leaves=new THREE.InstancedMesh(leafGeometry(),material,count);
  const canopyNormals=new Float32Array(count*3);
  leaves.geometry.setAttribute('leafCanopyNormal',new THREE.InstancedBufferAttribute(canopyNormals,3));
  // The inner crown supplies the broad tree shadow, avoiding thousands of
  // harsh little self-shadows between individual leaves.
  leaves.name='Small individual tree leaves';leaves.receiveShadow=true;root.add(leaves);
  let seed=0x726f756e;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const transform=new THREE.Object3D(),normal=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),color=new THREE.Color();
  const rootPosition=new THREE.Vector3(),radial=new THREE.Vector3(),stem=new THREE.Vector3(),side=new THREE.Vector3(),tangent=new THREE.Vector3();
  const direction=new THREE.Vector3(),across=new THREE.Vector3(),faceNormal=new THREE.Vector3(),basis=new THREE.Matrix4();
  let clusterY=0,clusterTint=0,spread=0,reach=0;
  let index=0;
  for(const lobe of canopy)for(let i=0;i<lobe.count;i++){
    const slot=i%8;
    if(slot===0){
      const y=random()*2-1,angle=random()*Math.PI*2,ring=Math.sqrt(1-y*y),x=Math.cos(angle)*ring,z=Math.sin(angle)*ring;
      const radius=.80+random()*.18;
      const irregular=1+.055*Math.sin(angle*5+y*4)+.035*Math.sin(angle*9-y*7);
      rootPosition.set(lobe.x+x*lobe.rx*radius*irregular,lobe.y+y*lobe.ry*radius,lobe.z+z*lobe.rz*radius*irregular);
      radial.set(x,y,z);normal.copy(radial).addScaledVector(up,.35).normalize();
      // Each small spray has its own direction. Randomly scattered leaves
      // around it avoid the repeated paired rows of the old radial brush.
      side.crossVectors(up,radial);
      if(side.lengthSq()<.01)side.set(Math.cos(angle),0,Math.sin(angle));
      side.normalize();tangent.crossVectors(normal,side).normalize();
      const turn=random()*Math.PI*2;
      stem.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(tangent,Math.sin(turn))
        .addScaledVector(radial,.25+random()*.25).addScaledVector(up,.10).normalize();
      spread=.065+random()*.055;reach=.035+random()*.065;
      clusterY=y;clusterTint=random();
    }
    const angle=random()*Math.PI*2,distance=Math.sqrt(random())*spread;
    direction.copy(stem).multiplyScalar(.55).addScaledVector(side,(random()-.5)*1.1)
      .addScaledVector(tangent,(random()-.5)*.9).normalize();
    faceNormal.copy(normal).addScaledVector(side,(random()-.5)*.9).addScaledVector(tangent,(random()-.5)*.9).normalize();
    direction.addScaledVector(faceNormal,-direction.dot(faceNormal)).normalize();
    across.crossVectors(faceNormal,direction).normalize();faceNormal.crossVectors(direction,across).normalize();
    basis.makeBasis(across,faceNormal,direction);transform.quaternion.setFromRotationMatrix(basis);
    transform.rotateOnWorldAxis(direction,(random()-.5)*.7);
    const length=.075+random()*.035;transform.scale.setScalar(length);
    transform.position.copy(rootPosition).addScaledVector(stem,random()*reach)
      .addScaledVector(side,Math.cos(angle)*distance).addScaledVector(tangent,Math.sin(angle)*distance)
      .addScaledVector(normal,(random()-.35)*.045).addScaledVector(direction,length*.25);
    transform.updateMatrix();leaves.setMatrixAt(index,transform.matrix);
    color.copy(dark).lerp(light,.30+clusterTint*.27+Math.max(0,clusterY)*.18+random()*.06);leaves.setColorAt(index,color);
    canopyNormals.set([normal.x,normal.y,normal.z],index*3);index++;
  }
  leaves.instanceMatrix.needsUpdate=true;leaves.computeBoundingSphere();
  root.updateMatrixWorld(true);
  root.userData.model={bounds:new THREE.Box3().setFromObject(root),clumps:canopy.map(({count,...clump})=>clump)};
  const view=new THREE.Vector3();let opacity=1;
  root.userData.updateFoliage=(camera,dt=1/60)=>{
    camera.getWorldPosition(view);root.worldToLocal(view);
    const clearance=Math.min(...canopy.map(c=>(Math.hypot((view.x-c.x)/c.rx,(view.y-c.y)/c.ry,(view.z-c.z)/c.rz)-1)*Math.min(c.rx,c.ry,c.rz)));
    // Approaching the tree must keep its leafy surface intact. Only make
    // leaves see-through once the camera is actually inside the canopy.
    const target=THREE.MathUtils.lerp(.18,1,THREE.MathUtils.smoothstep(clearance,-.22,-.04));
    opacity+=(target-opacity)*(1-Math.exp(-Math.min(dt,.1)*12));
    const transparent=opacity<.995;
    for(const finish of [material,interiorMaterial]){
      if(finish.transparent!==transparent){finish.transparent=transparent;finish.depthWrite=!transparent;finish.needsUpdate=true;}
    }
    material.opacity=transparent?opacity:1;
    // The filler is never a visible substitute for faded leaves. Keep its
    // geometry for the canopy shadow, but remove it from the color pass.
    interiorMaterial.opacity=transparent?0:1;
  };
  // Keep collision data in model space; the scene's tree descriptor applies
  // this same uniform scale to the trunk and each canopy collision volume.
  root.scale.setScalar(REFERENCE_TREE_SCALE);
  return root;
}

export function createReferenceScenery(terrain,cups,seed,{rocks=true,renderer=null,deferAtlas=false}={}){
  const layout=createSceneryLayout(terrain,cups,seed);
  const forest=createReferenceForest(terrain,layout.trees,{
    createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,scale:REFERENCE_TREE_SCALE,referencePosition:REFERENCE_TREE_POSITION,cups,renderer,deferAtlas,
  });
  return finishReferenceScenery(forest,layout,terrain,cups,rocks);
}

export async function createReferenceSceneryAsync(terrain,cups,seed,{rocks=true,renderer=null,deferAtlas=false}={}){
  const layout=createSceneryLayout(terrain,cups,seed);
  const forest=await createReferenceForestAsync(terrain,layout.trees,{
    createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,scale:REFERENCE_TREE_SCALE,referencePosition:REFERENCE_TREE_POSITION,cups,renderer,deferAtlas,
  });
  return finishReferenceScenery(forest,layout,terrain,cups,rocks);
}
function finishReferenceScenery(forest,layout,terrain,cups,rocks){
  // Include the fixed showcase tree and final trunk sizes in rock clearance.
  const stoneLayout=rocks?layout.rocks.filter(rock=>rockPlacementAllowed(terrain,rock,forest.userData.layout.trees,cups)):[];
  const root=createSceneryFromLayout({trees:[],rocks:stoneLayout});
  root.name='Leafy course forest and rocks';
  root.add(forest);root.userData.layout.trees=forest.userData.layout.trees;
  root.userData.updateFoliage=forest.userData.updateFoliage;
  root.userData.settleFoliage=forest.userData.settleFoliage;
  root.userData.setDetailQuality=forest.userData.setDetailQuality;
  root.userData.ready=forest.userData.ready;
  return root;
}
