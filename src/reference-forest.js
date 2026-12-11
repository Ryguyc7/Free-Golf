import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createOuterLeafShell, leafBuffers, applyLeafBuffers } from './forest-leaf-shell.js';
import { createTreeAtlas, createTreeImpostorMaterial, TREE_DETAIL_ENTER, TREE_DETAIL_EXIT } from './tree-impostors.js';
import { withTreeFade, patchTreeTransition, stepTreeTransition, treeTransitionCoverage, TREE_TRANSITION_SECONDS } from './tree-lod-transition.js';
import {treePlantingAllowed} from './tree-planting.js';
import {yieldLoadingWork} from './loading-work.js';
import {createTreeCanopyTexture} from './tree-canopy-texture.js';

// Merge only separate wood/interior pieces. All visible trees retain the
// original curved outer leaves and their normal crown.
function prepareTemplate(tree,stableCanopy=false){
  for(const [name,parts] of [
    ['Forest trunk',tree.children.filter(node=>node.name==='Slender branching trunk')],
    ['Forest canopy interior',tree.children.filter(node=>node.name==='Solid leafy canopy interior')],
  ]){
    const geometries=parts.map(part=>{
      // Keep a full, permanent crown under the fine leaf sprays. Only the
      // broadleaf cores need expansion; pine boughs already fill their shape.
      if(stableCanopy&&name==='Forest canopy interior'&&tree.userData.variant!=='pine')part.scale.multiplyScalar(1.16);
      part.updateMatrix();return part.geometry.clone().applyMatrix4(part.matrix);
    });
    const mesh=new THREE.Mesh(mergeGeometries(geometries),parts[0].material);
    if(stableCanopy&&name==='Forest canopy interior'){
      mesh.material.map=createTreeCanopyTexture([...tree.userData.variant].reduce((seed,c)=>Math.imul(seed,31)+c.charCodeAt(0),2731));
      mesh.material.color.multiplyScalar(1.09);
    }
    for(const geometry of geometries)geometry.dispose();
    mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
    for(const part of parts){part.removeFromParent();part.geometry.dispose();}
    tree.add(mesh);
  }
  const leaves=tree.getObjectByName('Small individual tree leaves');
  leaves.userData.normalLeaves=leafBuffers(leaves);
  leaves.userData.outerLeaves=createOuterLeafShell(leaves,tree.userData.model.clumps);
  return tree;
}

function copyTree(template){
  const tree=new THREE.Group();tree.name=`Normal ${template.userData.variant} tree`;
  tree.userData={referenceTree:true,variant:template.userData.variant,detail:'normal',model:template.userData.model};
  const fade=new THREE.InstancedBufferAttribute(new Float32Array(1),1,27600);tree.userData.lodFade=fade;
  for(const source of template.children){
    let mesh;
    if(source.isInstancedMesh){
      // Share immutable leaf transforms/colors as well as geometry instead of
      // allocating 27,600 new matrices for every planted tree.
      mesh=new THREE.InstancedMesh(source.geometry,source.material,0);
      mesh.instanceMatrix=source.instanceMatrix;mesh.instanceColor=source.instanceColor;mesh.count=source.count;
      mesh.boundingSphere=source.boundingSphere.clone();
      mesh.userData.normalLeaves={...source.userData.normalLeaves,geometry:withTreeFade(source.userData.normalLeaves.geometry,fade)};
      mesh.userData.outerLeaves={...source.userData.outerLeaves,geometry:withTreeFade(source.userData.outerLeaves.geometry,fade)};
      mesh.geometry=mesh.userData.normalLeaves.geometry;
    }else mesh=new THREE.Mesh(source.geometry,source.material);
    if(!source.isInstancedMesh)mesh.geometry=withTreeFade(source.geometry,fade);
    mesh.name=source.name;mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;
    mesh.frustumCulled=true;tree.add(mesh);
  }
  return tree;
}

export function createReferenceForest(...args){
  const build=buildReferenceForest(...args);let step;
  do{step=build.next();}while(!step.done);
  return step.value;
}
export async function createReferenceForestAsync(terrain,candidates,options){
  const yieldWork=options.yieldWork??yieldLoadingWork;
  const build=buildReferenceForest(terrain,candidates,options);let step;
  do{step=build.next();if(!step.done)await yieldWork();}while(!step.done);
  return step.value;
}
function* buildReferenceForest(terrain,candidates,{createTree,variants,scale,referencePosition,cups=null,renderer=null,createAtlas=createTreeAtlas,deferAtlas=false,cachedViews=false}){
  const root=new THREE.Group();root.name='Three leafy tree varieties';
  const templates=[];
  for(const variant of variants){templates.push(prepareTemplate(createTree({variant}),!cachedViews));yield;}
  let atlases=null;
  if(renderer&&cachedViews){
    try{atlases=templates.map(template=>createAtlas(renderer,template,{defer:deferAtlas}));}
    catch(error){console.warn('Cached tree views unavailable; using the detailed trees.',error);}
  }
  const cards=atlases?.map(atlas=>({geometry:new THREE.PlaneGeometry(atlas.radius*2,atlas.radius*2),material:createTreeImpostorMaterial(atlas)}));
  for(const template of templates)for(const mesh of template.children)if(cachedViews||mesh.isInstancedMesh)patchTreeTransition(mesh.material,false,
    {bounds:template.userData.model.bounds,instancedLeaves:mesh.isInstancedMesh,leafDetail:!cachedViews});
  const hooks=templates.map(template=>Object.fromEntries(template.children.map(mesh=>[mesh.name,{
    compile:mesh.material.onBeforeCompile,key:mesh.material.customProgramCacheKey,
  }])));
  const referenceAllowed=treePlantingAllowed(terrain,referencePosition.x,referencePosition.z,cups);
  const trees=[...(referenceAllowed?[{...referencePosition,y:terrain.height(referencePosition.x,referencePosition.z),scale,rotation:0,variant:0}]:[]),
    ...candidates.flatMap((tree,index)=>(index%2===0||index%8===1)&&(!referenceAllowed||Math.hypot(tree.x-referencePosition.x,tree.z-referencePosition.z)>4)&&treePlantingAllowed(terrain,tree.x,tree.z,cups)
      ?[{...tree,scale:scale*(.84+tree.seed*.44),variant:Math.floor(index/2)%variants.length}]:[])];
  const objects=[];
  for(const record of trees){
    const template=templates[record.variant],tree=copyTree(template);
    Object.assign(record,{kind:'tree',species:'reference',radius:.125*record.scale,trunkHeight:2.3*record.scale,
      importedModel:template.userData.model});
    tree.position.set(record.x,record.y,record.z);tree.rotation.y=record.rotation;tree.scale.setScalar(record.scale);root.add(tree);
    objects.push({tree,record,opacity:1,ownMaterials:false,impostor:false,normalBatches:[],phase:0,lodReady:false,lodFade:tree.userData.lodFade,
      leaves:tree.getObjectByName('Small individual tree leaves'),interior:tree.getObjectByName('Forest canopy interior')});
    if(objects.length%32===0)yield;
  }
  // Render full-detail trunks and interiors in spatial batches, including the
  // shadow passes. This changes draw calls only, never their actual geometry.
  const patches=new Map(),hidden=new THREE.Matrix4().makeScale(0,0,0);
  for(const object of objects){
    const {record}=object,key=`${record.variant}:${Math.floor(record.x/64)}:${Math.floor(record.z/64)}`;
    if(!patches.has(key))patches.set(key,[]);patches.get(key).push(object);
  }
  for(const members of patches.values()){
    const template=templates[members[0].record.variant];
    if(cards){
      const card=cards[members[0].record.variant],fade=new THREE.InstancedBufferAttribute(new Float32Array(members.length),1);
      const batch=new THREE.InstancedMesh(withTreeFade(card.geometry,fade),card.material,members.length);
      // Billboard depth is not the actual crown's surface. Sampling its own
      // 3D crown shadows makes dark patches crawl even with a stationary view.
      batch.name='Cached leafy tree views';batch.receiveShadow=false;root.add(batch);
      members.forEach((object,index)=>{
        object.tree.updateMatrix();batch.setMatrixAt(index,object.tree.matrix);
        object.card=batch;object.cardIndex=index;object.cardFade=fade;
      });
      batch.computeBoundingSphere();
      // Plane vertices are camera-facing in the shader; use an orientation-
      // independent bound that includes the translated canopy center.
      batch.boundingSphere.radius+=atlases[members[0].record.variant].center.length()*1.6;
      for(let i=0;i<members.length;i++)batch.setMatrixAt(i,hidden);
    }
    for(const name of ['Forest trunk','Forest canopy interior']){
      const source=template.getObjectByName(name),fade=new THREE.InstancedBufferAttribute(new Float32Array(members.length),1);
      const batch=new THREE.InstancedMesh(withTreeFade(source.geometry,fade),source.material,members.length);
      batch.name=`Normal tree batch: ${name}`;
      // Broad, smooth crown lighting stays stable under moving cascades.
      // The separate solid casters still put the complete tree on the ground.
      batch.receiveShadow=cachedViews||name==='Forest trunk';root.add(batch);
      members.forEach((object,index)=>{
        object.tree.updateMatrix();batch.setMatrixAt(index,object.tree.matrix);
        const individual=object.tree.getObjectByName(name);individual.visible=false;
        object.normalBatches.push({batch,index,fade});
        if(name==='Forest canopy interior'){
          object.batch=batch;object.index=index;object.matrix=object.tree.matrix.clone();object.coreHidden=false;
        }
      });
      batch.computeBoundingSphere();
      // Keep real 3D silhouettes in shadows even when a tree uses a cached
      // color view. This layer is invisible to the player's camera.
      const shadow=new THREE.InstancedMesh(source.geometry,source.material,members.length);
      shadow.name='Tree shadow silhouettes';shadow.layers.set(1);shadow.castShadow=true;
      shadow.instanceMatrix.copy(batch.instanceMatrix);shadow.boundingSphere=batch.boundingSphere.clone();root.add(shadow);
    }
    yield;
  }
  const worldCamera=new THREE.Vector3(),local=new THREE.Vector3();
  const cameraLocal=new THREE.Vector3(),bounds=new THREE.Sphere();
  root.userData.layout={trees,rocks:[]};root.userData.treeObjects=objects;root.userData.atlases=atlases;
  root.userData.ready=Promise.all((atlases??[]).map(atlas=>atlas.ready));
  root.userData.impostorsEnabled=!!cards;
  root.userData.stableCanopy=!cachedViews;
  root.userData.setImpostorsEnabled=enabled=>{root.userData.impostorsEnabled=!!cards&&enabled;};
  let detailDistance=TREE_DETAIL_EXIT;
  root.userData.setDetailQuality=quality=>{detailDistance={low:10,medium:20,high:TREE_DETAIL_EXIT}[quality]??TREE_DETAIL_EXIT;};
  root.userData.updateFoliage=(camera,dt=1/60)=>{
    camera.getWorldPosition(worldCamera);cameraLocal.copy(worldCamera);root.worldToLocal(cameraLocal);
    for(const object of objects){
      const {record}=object;
      bounds.copy(object.leaves.boundingSphere).applyMatrix4(object.leaves.matrixWorld);
      const distance=bounds.distanceToPoint(worldCamera);
      const reduced=(!cachedViews||root.userData.impostorsEnabled)&&distance>(object.detailReduced?detailDistance*TREE_DETAIL_ENTER/TREE_DETAIL_EXIT:detailDistance);
      object.detailReduced=reduced;object.impostor=!!cards&&reduced;
      const phase=object.lodReady?stepTreeTransition(object.phase,reduced,dt):(reduced?1:0);
      if(!object.lodReady||phase!==object.phase){
        object.phase=phase;object.lodReady=true;
        const coverage=treeTransitionCoverage(phase),normalVisible=!cachedViews||phase<1,cachedVisible=cachedViews&&phase>0;
        object.leaves.visible=phase<1;
        object.lodFade.setX(0,coverage);object.lodFade.needsUpdate=true;
        for(const {batch,index,fade} of cachedViews?object.normalBatches:[]){
          batch.setMatrixAt(index,!normalVisible||object.coreHidden&&batch===object.batch?hidden:object.matrix);
          batch.instanceMatrix.needsUpdate=true;fade.setX(index,coverage);fade.needsUpdate=true;
        }
        if(object.card){
          object.card.setMatrixAt(object.cardIndex,cachedVisible?object.matrix:hidden);object.card.instanceMatrix.needsUpdate=true;
          object.cardFade.setX(object.cardIndex,coverage);object.cardFade.needsUpdate=true;
        }
      }
      // Keep every outer leaf at its exact normal transform/color. Only fully
      // buried leaves change at distance; entire trees never dither or vanish.
      const shell=distance>(object.shell?40:50);
      if(shell!==!!object.shell){
        object.shell=shell;
        applyLeafBuffers(object.leaves,shell?object.leaves.userData.outerLeaves:object.leaves.userData.normalLeaves);
      }
      const dx=cameraLocal.x-record.x,dy=cameraLocal.y-record.y,dz=cameraLocal.z-record.z;
      if(dx*dx+dy*dy+dz*dz>36*record.scale*record.scale&&!object.ownMaterials)continue;
      const c=Math.cos(record.rotation),s=Math.sin(record.rotation);
      local.set((dx*c-dz*s)/record.scale,dy/record.scale,(dx*s+dz*c)/record.scale);
      let clearance=Infinity;
      for(const c of record.importedModel.clumps)clearance=Math.min(clearance,
        (Math.hypot((local.x-c.x)/c.rx,(local.y-c.y)/c.ry,(local.z-c.z)/c.rz)-1)*Math.min(c.rx,c.ry,c.rz));
      const target=THREE.MathUtils.lerp(.18,1,THREE.MathUtils.smoothstep(clearance,-.22,-.04));
      if(target===1&&!object.ownMaterials)continue;
      if(!object.ownMaterials){
        for(const mesh of [object.leaves,object.interior]){
          mesh.material=mesh.material.clone();
          mesh.material.onBeforeCompile=hooks[record.variant][mesh.name].compile;
          mesh.material.customProgramCacheKey=hooks[record.variant][mesh.name].key;
        }
        object.ownMaterials=true;
      }
      object.opacity+=(target-object.opacity)*(1-Math.exp(-Math.min(dt,.1)*12));
      const transparent=object.opacity<.995;
      for(const mesh of [object.leaves,object.interior])if(mesh.material.transparent!==transparent){
        mesh.material.transparent=transparent;mesh.material.depthWrite=!transparent;mesh.material.needsUpdate=true;
      }
      object.leaves.material.opacity=transparent?object.opacity:1;
      object.interior.material.opacity=transparent?0:1;
      if(transparent!==object.coreHidden){
        object.coreHidden=transparent;object.interior.visible=transparent;
        object.batch.setMatrixAt(object.index,transparent?hidden:object.matrix);object.batch.instanceMatrix.needsUpdate=true;
      }
    }
  };
  // Off-screen map views and loading previews must restore a settled player
  // view before it is shown, rather than leaking a half-finished transition.
  root.userData.settleFoliage=camera=>root.userData.updateFoliage(camera,TREE_TRANSITION_SECONDS);
  root.updateMatrixWorld(true);return root;
}
