import * as THREE from 'three';
import { grassSurfaceWeights } from './grass-surface.js';
import { treeLeafClumps, treeWoodSegments, createLeafGeometry, createPineGeometry, createRockGeometry, createTrunkGeometry, PINE_TIER_COUNT } from './scenery-shapes.js';
import { createBarkMaterial } from './bark-material.js';
import { createFoliageVisibility } from './foliage-visibility.js';
import { bunkerRadius } from './bunkers.js';
import { ROCK_VARIANTS, createRockMaterial, rockSizeFor } from './rock-shapes.js';
import { importedLayout } from './tree-pack.js';
import { createImportedSceneryPatch } from './imported-scenery.js';
import { nearCartParking } from './cart-parking.js';
import {treePlantingAllowed} from './tree-planting.js';
import {rockPlacementAllowed} from './ground-placement.js';

export const MAX_SCENERY_TREES=2600;
export const FOLIAGE_DETAIL_FAR=260;
export const FOLIAGE_DETAIL_NEAR=220;

export function createSceneryLayout(terrain,cups,seed=terrain?.seed??1){
  let state=(seed^0x71b2a93)>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const trees=[],rocks=[],occupied=new Map(),cellSize=4;
  const bounds=terrain?.sceneryBounds;
  const allowed=(x,z,clearance)=>Math.hypot(x,z+1.25)>clearance
    &&(terrain?.bunkers??[]).every(bunker=>bunkerRadius(x,z,bunker)>1.4)
    &&(terrain?.isLand?.(x,z)??true)
    &&cups.every(cup=>Math.hypot(x-cup.x,z-cup.z)>8)
    &&(terrain?.tees??[]).every(tee=>Math.hypot(x-tee.x,z-tee.z)>clearance)
    &&grassSurfaceWeights(x,z,cups).rough>.82;
  const neighbours=(x,z)=>{
    const result=[],cx=Math.floor(x/cellSize),cz=Math.floor(z/cellSize);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)result.push(...(occupied.get(`${cx+dx},${cz+dz}`)??[]));
    return result;
  };
  const plant=(x,z)=>{
    if(trees.length>=MAX_SCENERY_TREES||!allowed(x,z,11)||neighbours(x,z).some(tree=>Math.hypot(tree.x-x,tree.z-z)<3.4))return;
    const scale=.74+random()*.62,variation=random();
    const pineChance=.43+Math.sin(x*.037+z*.029)*.15;
    const species=variation<pineChance?'pine':variation<.78?'oak':'birch';
    const tree={x,z,y:terrain?.height(x,z)??0,scale,species,tall:species!=='oak',rotation:random()*Math.PI*2,
      radius:(species==='pine'?.23:species==='birch'?.2:.29)*scale,
      trunkHeight:(species==='pine'?7.3:species==='birch'?5.5:4.9)*scale,seed:random(),kind:'tree'};
    tree.radius*=.8+tree.seed*.5;
    trees.push(tree);
    const key=`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`;
    if(!occupied.has(key))occupied.set(key,[]);occupied.get(key).push(tree);
  };
  const groves=bounds?[]:[{x:9,z:-17},{x:17,z:9},{x:-12,z:18},{x:-17,z:-23}];
  for(let i=0;i<58;i++)groves.push(bounds?{x:bounds.minX+random()*(bounds.maxX-bounds.minX),z:bounds.minZ+random()*(bounds.maxZ-bounds.minZ)}:{x:-335+random()*430,z:-135+random()*270});
  for(const grove of groves)for(let i=0;i<30;i++){
    const angle=random()*Math.PI*2,distance=Math.sqrt(random())*17;
    plant(grove.x+Math.cos(angle)*distance,grove.z+Math.sin(angle)*distance);
  }
  // Fill between groves too, so the island reads as a forest with golf lanes
  // through it instead of small disconnected clusters in an otherwise empty field.
  const fill=[];
  for(let z=bounds?.minZ??-150;z<(bounds?.maxZ??151);z+=bounds?.spacing??4.6)for(let x=bounds?.minX??-360;x<(bounds?.maxX??110);x+=bounds?.spacing??4.6)fill.push({x:x+(random()-.5)*2.1,z:z+(random()-.5)*2.1});
  for(let i=fill.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[fill[i],fill[j]]=[fill[j],fill[i]];}
  for(const point of fill)plant(point.x,point.z);
  for(let i=0;i<900&&rocks.length<300;i++){
    const x=bounds?bounds.minX+random()*(bounds.maxX-bounds.minX):-280+random()*340,z=bounds?bounds.minZ+random()*(bounds.maxZ-bounds.minZ):-100+random()*200;
    if(!allowed(x,z,9)||neighbours(x,z).some(tree=>Math.hypot(tree.x-x,tree.z-z)<1.6)
      ||rocks.some(rock=>Math.hypot(rock.x-x,rock.z-z)<2.2))continue;
    // Keep the authored pack sizes: pebbles stay small, boulders stay large.
    // One mild uniform scale also keeps the original shape and bevel normals.
    // Consume the same seeded values so existing rock positions do not move.
    const scale=.94+(random()+random()+random()+random())*.03;
    const variant=rocks.length%ROCK_VARIANTS,[width,height,depth]=rockSizeFor(variant);
    rocks.push({x,z,y:terrain?.height(x,z)??0,rx:scale*width/2,
      ry:scale*height/1.65,rz:scale*depth/2,rotation:random()*Math.PI*2,variant,kind:'rock'});
  }
  const clear=object=>!nearCartParking(object.x,object.z,terrain?.cartParking,1.2)
    &&!(terrain?.propClearings??[]).some(p=>Math.hypot(object.x-p.x,object.z-p.z)<p.radius+(object.kind==='tree'?object.radius:Math.max(object.rx,object.rz))+.7);
  const planted=trees.filter(tree=>clear(tree)&&treePlantingAllowed(terrain,tree.x,tree.z,cups,Math.max(3.5,tree.scale*2.6)));
  return {trees:planted,rocks:rocks.filter(rock=>clear(rock)&&rockPlacementAllowed(terrain,rock,planted,cups))};
}

export function createCourseScenery(terrain,cups,seed,treePack=null){
  return createSceneryFromLayout(createSceneryLayout(terrain,cups,seed),treePack);
}

export function createSceneryFromLayout(layout,treePack=null){
  if(treePack)layout=importedLayout(layout,treePack);
  const root=new THREE.Group();root.name='Woodland trees and rocks';
  const patches=new Map(),shared=createSceneryResources(treePack),patchSize=treePack?128:64;
  for(const kind of ['trees','rocks'])for(const object of layout[kind]){
    const key=`${Math.floor(object.x/patchSize)},${Math.floor(object.z/patchSize)}`;
    if(!patches.has(key))patches.set(key,{trees:[],rocks:[]});
    patches.get(key)[kind].push(object);
  }
  // Cull separate patches against the camera and the small shadow frustum.
  // A forest-wide instance batch otherwise draws every tree in both passes.
  for(const patch of patches.values())root.add(createSceneryPatch(patch,shared));
  const visibility=createFoliageVisibility(root,root.children.flatMap(patch=>patch.userData.foliageTrees));
  const foliage=[];root.traverse(mesh=>{
    if(mesh.isInstancedMesh&&mesh.name.startsWith('Angular broadleaf crown'))foliage.push({mesh,near:shared.crown,far:shared.distantCrown});
    if(mesh.isInstancedMesh&&mesh.name==='Layered pine boughs')foliage.push({mesh,near:shared.pine,far:shared.distantPine});
  });
  const cameraPosition=new THREE.Vector3(),centre=new THREE.Vector3();
  root.userData.updateFoliage=(camera,dt)=>{
    camera.getWorldPosition(cameraPosition);
    for(const {mesh,near,far} of foliage){
      centre.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      const distance=cameraPosition.distanceTo(centre)-mesh.boundingSphere.radius;
      const threshold=mesh.geometry===near?FOLIAGE_DETAIL_FAR:FOLIAGE_DETAIL_NEAR;
      mesh.geometry=distance<threshold?near:far;
    }
    visibility.update(cameraPosition,dt);
  };
  root.userData.layout=layout;return root;
}

function createSceneryResources(treePack){
  if(treePack)return {treePack,stone:createRockMaterial(),boulders:Array.from({length:ROCK_VARIANTS},(_,variant)=>createRockGeometry({variant}))};
  const bark=createBarkMaterial();
  const leafColors=['#ffffff','#f6ffe8','#edffe8'];
  const leaves=leafColors.map(color=>new THREE.MeshStandardMaterial({color,roughness:1,vertexColors:true,flatShading:true,side:THREE.DoubleSide,
    emissive:'#65843f',emissiveIntensity:.04}));
  const needles=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,vertexColors:true,flatShading:true,side:THREE.DoubleSide,
    emissive:'#4f8058',emissiveIntensity:.025});
  const stone=createRockMaterial();
  const cylinder=createTrunkGeometry(),branchGeometry=createTrunkGeometry({branch:true}),crown=createLeafGeometry(),
    distantCrown=createLeafGeometry({detailed:false}),pine=createPineGeometry(),distantPine=createPineGeometry({detailed:false});
  const boulders=Array.from({length:ROCK_VARIANTS},(_,variant)=>createRockGeometry({variant}));
  return {bark,leaves,needles,stone,cylinder,branchGeometry,crown,distantCrown,pine,distantPine,boulders};
}

function createSceneryPatch(layout,resources){
  if(resources.treePack)return createImportedSceneryPatch(layout,resources);
  const {bark,leaves,needles,stone,cylinder,branchGeometry,crown,pine,boulders}=resources;
  const root=new THREE.Group();root.name='Culled scenery patch';
  const foliageTrees=[];
  const batch=(geometry,material,count,name)=>{
    const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;if(count)root.add(mesh);return mesh;
  };
  const broadleafCount=layout.trees.filter(tree=>tree.species!=='pine').length,pineCount=layout.trees.length-broadleafCount;
  const trunks=batch(cylinder,bark,layout.trees.length,'Tapered tree trunks');
  const branches=batch(branchGeometry,bark,broadleafCount*2,'Joined tapered branches');
  const canopies=Array.from({length:5},(_,i)=>batch(crown,leaves[i%leaves.length],broadleafCount,`Angular broadleaf crown ${i+1}`));
  const pines=batch(pine,needles,pineCount*PINE_TIER_COUNT,'Layered pine boughs');
  const stones=boulders.map((geometry,variant)=>batch(geometry,stone,layout.rocks.filter(rock=>(rock.variant??0)===variant).length,'Low-poly boulders'));
  const transform=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),delta=new THREE.Vector3();
  const limb=(mesh,index,{from,to,radius,oval},rotation)=>{
    delta.subVectors(to,from);transform.position.copy(from).add(to).multiplyScalar(.5);
    transform.quaternion.setFromUnitVectors(up,delta.clone().normalize());
    transform.rotateY(rotation);transform.scale.set(radius,delta.length(),radius*oval);
    transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);
    mesh.setColorAt(index,new THREE.Color().setScalar(.92+radius*.2));
  };
  let broadleafIndex=0,pineIndex=0;
  layout.trees.forEach((tree,index)=>{
    const foliageTree={clumps:[]};foliageTrees.push(foliageTree);
    const wood=treeWoodSegments(tree);
    limb(trunks,index,wood[0],tree.rotation);
    for(let branch=1;branch<wood.length;branch++)limb(branches,broadleafIndex*2+branch-1,wood[branch],tree.rotation+branch*.7);
    for(const clump of treeLeafClumps(tree)){
      transform.position.set(clump.x,clump.y,clump.z);
      transform.rotation.set(0,clump.rotation,0);
      transform.scale.set(clump.rx,clump.ry,clump.rz);
      transform.updateMatrix();
      const tint=new THREE.Color().setScalar(.91+tree.seed*.18);
      if(tree.species==='pine'){
        tint.setScalar(.88+tree.seed*.13+.035*Math.sin(clump.index*2.1+tree.seed*8));
        const slot=pineIndex*PINE_TIER_COUNT+clump.index;pines.setMatrixAt(slot,transform.matrix);pines.setColorAt(slot,tint);
        foliageTree.clumps.push({...clump,mesh:pines,index:slot,matrix:transform.matrix.clone()});
      }else{
        canopies[clump.index].setMatrixAt(broadleafIndex,transform.matrix);canopies[clump.index].setColorAt(broadleafIndex,tint);
        foliageTree.clumps.push({...clump,mesh:canopies[clump.index],index:broadleafIndex,matrix:transform.matrix.clone()});
      }
    }
    if(tree.species==='pine')pineIndex++;else broadleafIndex++;
  });
  const stoneSlots=Array(ROCK_VARIANTS).fill(0);
  layout.rocks.forEach((rock,index)=>{
    const stonesMesh=stones[rock.variant??0],slot=stoneSlots[rock.variant??0]++;
    transform.position.set(rock.x,rock.y+rock.ry*.62,rock.z);
    transform.rotation.set(0,rock.rotation,0);
    transform.scale.set(rock.rx,rock.ry,rock.rz);transform.updateMatrix();stonesMesh.setMatrixAt(slot,transform.matrix);
    stonesMesh.setColorAt(slot,new THREE.Color().setScalar(.93+(index%7)*.018));
  });
  for(const mesh of root.children){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
  root.userData.layout=layout;
  root.userData.foliageTrees=foliageTrees;
  return root;
}
