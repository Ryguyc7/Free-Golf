import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createReferenceForest,createReferenceForestAsync } from '../src/reference-forest.js';
import { createReferenceTree, REFERENCE_TREE_VARIANTS } from '../src/reference-tree.js';
import { createTreeAtlas, patchTreeImpostorShader, createTreeImpostorMaterial, TREE_DETAIL_ENTER, TREE_DETAIL_EXIT, TREE_ATLAS_COLUMNS, TREE_ATLAS_ROWS, TREE_ATLAS_TILE } from '../src/tree-impostors.js';
import { TREE_TRANSITION_SECONDS, stepTreeTransition, treeTransitionCoverage, patchTreeTransition } from '../src/tree-lod-transition.js';

function atlas(_renderer,tree){
  const sphere=tree.userData.model.bounds.getBoundingSphere(new THREE.Sphere());
  return {color:{texture:new THREE.Texture()},normal:{texture:new THREE.Texture()},center:sphere.center,radius:sphere.radius,bounds:tree.userData.model.bounds.clone()};
}

test('each distant tree view has an isolated mip chain, including the smallest mip levels',()=>{
  const rendered=[],viewport=new THREE.Vector4(),scissor=new THREE.Vector4();let target=null,layer=0;
  const renderer={worldAssets:new Map(),autoClear:true,toneMapping:THREE.ACESFilmicToneMapping,shadowMap:{enabled:true},
    getRenderTarget:()=>target,getViewport:out=>out.copy(viewport),getScissor:out=>out.copy(scissor),getScissorTest:()=>false,
    getClearColor:out=>out.set(0x123456),getClearAlpha:()=>1,setClearColor(){},
    setRenderTarget(value,index=0){target=value;layer=index;},setViewport(...values){values.length===1?viewport.copy(values[0]):viewport.set(...values);},
    setScissor(...values){values.length===1?scissor.copy(values[0]):scissor.set(...values);},setScissorTest(){},clear(){},
    render(){rendered.push({target,layer,viewport:viewport.clone(),mips:target.texture.generateMipmaps});},
  };
  const result=createTreeAtlas(renderer,createReferenceTree());
  assert.equal(createTreeAtlas(renderer,{userData:{variant:'spire'}}),result,'another world reuses the completed GPU atlas');
  assert.equal(rendered.length,TREE_ATLAS_COLUMNS*TREE_ATLAS_ROWS*2,'cached views do not render again on a hole change');
  const count=TREE_ATLAS_COLUMNS*TREE_ATLAS_ROWS;
  for(const target of [result.color,result.normal]){
    assert.equal(target.texture.isDataArrayTexture,true);
    assert.equal(target.width,TREE_ATLAS_TILE);assert.equal(target.height,TREE_ATLAS_TILE);assert.equal(target.depth,count);
    const views=rendered.filter(view=>view.target===target);
    assert.deepEqual(views.map(view=>view.layer),Array.from({length:count},(_,i)=>i));
    assert.ok(views.every(view=>view.viewport.equals(new THREE.Vector4(0,0,TREE_ATLAS_TILE,TREE_ATLAS_TILE))));
    assert.ok(views.slice(0,-1).every(view=>!view.mips));assert.equal(views.at(-1).mips,true);
    target.dispose();
  }
  assert.equal(renderer.getRenderTarget(),null);assert.equal(renderer.shadowMap.enabled,true);
  assert.ok(result.bounds.isBox3,'near and cached representations share actual model bounds');
});

test('incremental forest construction preserves its exact layout and meshes while yielding between batches',async()=>{
  const terrain={height:()=>0},candidates=[{x:5,z:5,y:0,scale:1,rotation:0,seed:.3},{x:20,z:5,y:0,scale:1,rotation:.5,seed:.7}];
  const options={createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,scale:1.15,referencePosition:{x:0,z:0},renderer:{},createAtlas:atlas,cachedViews:true};
  const sync=createReferenceForest(terrain,candidates,options);let yields=0;
  const asyncForest=await createReferenceForestAsync(terrain,candidates,{...options,yieldWork:async()=>{yields++;}});
  assert.ok(yields>=REFERENCE_TREE_VARIANTS.length,'expensive templates and batches do not run in one long task');
  assert.deepEqual(asyncForest.userData.layout,sync.userData.layout);
  assert.deepEqual(asyncForest.children.map(c=>[c.name,c.count]),sync.children.map(c=>[c.name,c.count]));
});

test('deferred tree baking draws small batches and restores renderer state before every loading paint',async()=>{
  const viewport=new THREE.Vector4(2,3,800,600),scissor=viewport.clone(),clear=new THREE.Color('#123456');
  const savedTarget={name:'game'},waiters=[];let target=savedTarget,draws=0,yields=0;
  const renderer={autoClear:true,toneMapping:THREE.ACESFilmicToneMapping,shadowMap:{enabled:true},
    getRenderTarget:()=>target,getViewport:o=>o.copy(viewport),getScissor:o=>o.copy(scissor),getScissorTest:()=>true,
    getClearColor:o=>o.copy(clear),getClearAlpha:()=>1,setClearColor(){},
    setRenderTarget:value=>{target=value;},setViewport(...v){v.length===1?viewport.copy(v[0]):viewport.set(...v);},
    setScissor(...v){v.length===1?scissor.copy(v[0]):scissor.set(...v);},setScissorTest(){},clear(){},render(){draws++;},
  };
  const result=createTreeAtlas(renderer,createReferenceTree(),{defer:true,yieldWork:()=>new Promise(resolve=>waiters.push(resolve))});
  assert.equal(draws,0,'creation itself does not synchronously bake all views');
  while(waiters.length){
    assert.equal(target,savedTarget);assert.equal(renderer.autoClear,true);assert.equal(renderer.shadowMap.enabled,true);
    assert.ok(viewport.equals(new THREE.Vector4(2,3,800,600)));
    const before=draws;waiters.shift()();await Promise.resolve();
    assert.ok(draws-before<=4);yields++;
  }
  await result.ready;assert.equal(draws,TREE_ATLAS_COLUMNS*TREE_ATLAS_ROWS*2);assert.equal(yields,30);
  result.color.dispose();result.normal.dispose();
});

test('cached distant trees replace leaf work while keeping real shadow geometry and restoring near detail',()=>{
  const forest=createReferenceForest({height:()=>0},[],{createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,
    scale:1.15,referencePosition:{x:0,z:0},renderer:{},createAtlas:atlas,cachedViews:true});
  const object=forest.userData.treeObjects[0],camera=new THREE.PerspectiveCamera(),matrix=new THREE.Matrix4();
  assert.equal(object.card.receiveShadow,false,'a flat cached view cannot sample shadows at the full crown surface');
  const shadows=forest.children.filter(node=>node.name==='Tree shadow silhouettes');
  const shadowMatrices=shadows.map(mesh=>mesh.instanceMatrix.array.slice());
  const settle=()=>{for(let i=0;i<90;i++)forest.userData.updateFoliage(camera,1/60);};
  camera.position.set(0,1.65,4);camera.updateMatrixWorld();forest.userData.updateFoliage(camera);
  assert.equal(object.impostor,false);assert.equal(object.leaves.visible,true);
  for(const distance of [100,500,1000]){
    camera.position.set(0,24,distance);camera.updateMatrixWorld();settle();
    assert.equal(object.impostor,true);assert.equal(object.leaves.visible,false);
    object.card.getMatrixAt(object.cardIndex,matrix);assert.ok(matrix.elements.every((value,i)=>Math.abs(value-object.matrix.elements[i])<1e-7));
    for(const {batch,index} of object.normalBatches){batch.getMatrixAt(index,matrix);assert.equal(matrix.elements[0],0);}
    shadows.forEach((mesh,i)=>assert.deepEqual(mesh.instanceMatrix.array,shadowMatrices[i]));
    assert.ok(object.card.geometry.index.count<=6);
  }
  const bounds=object.leaves.boundingSphere.clone().applyMatrix4(object.leaves.matrixWorld);
  const between=()=>{camera.position.copy(bounds.center).add(new THREE.Vector3(0,0,bounds.radius+(TREE_DETAIL_ENTER+TREE_DETAIL_EXIT)/2));camera.updateMatrixWorld();forest.userData.updateFoliage(camera);};
  between();assert.equal(object.impostor,true);
  camera.position.set(0,1.65,4);camera.updateMatrixWorld();settle();
  assert.equal(object.impostor,false);assert.equal(object.leaves.visible,true);assert.equal(object.leaves.count,27600);
  object.card.getMatrixAt(object.cardIndex,matrix);assert.equal(matrix.elements[0],0);
  for(const {batch,index} of object.normalBatches){batch.getMatrixAt(index,matrix);assert.ok(Math.abs(matrix.elements[0]-object.matrix.elements[0])<1e-7);}
  between();assert.equal(object.impostor,false);
  for(const shadow of shadows){assert.ok(shadow.castShadow);assert.equal(shadow.layers.mask,2);}
  forest.userData.setImpostorsEnabled(false);camera.position.set(0,24,500);camera.updateMatrixWorld();settle();
  assert.equal(object.impostor,false);assert.equal(object.leaves.visible,true);
});

test('tree transitions progress smoothly in both directions, preserve shared coverage and never change shadows',()=>{
  const forest=createReferenceForest({height:()=>0},[],{createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,
    scale:1.15,referencePosition:{x:0,z:0},renderer:{},createAtlas:atlas,cachedViews:true});
  const object=forest.userData.treeObjects[0],camera=new THREE.PerspectiveCamera();
  camera.position.set(0,1.65,4);camera.updateMatrixWorld();forest.userData.updateFoliage(camera);
  camera.position.set(0,24,100);camera.updateMatrixWorld();
  let previous=0;
  for(let i=0;i<20;i++){
    forest.userData.updateFoliage(camera,1/60);
    assert.ok(object.phase>previous&&object.phase-previous<.025);previous=object.phase;
    assert.equal(object.leaves.visible,true);assert.ok(object.phase<1);
    const fade=object.lodFade.getX(0);
    assert.equal(object.cardFade.getX(object.cardIndex),fade);
    for(const {fade:attribute,index} of object.normalBatches)assert.equal(attribute.getX(index),fade);
    assert.ok(object.leaves.geometry.attributes.treeLodFade===object.lodFade);
  }
  const atReverse=object.phase;
  camera.position.set(0,1.65,4);camera.updateMatrixWorld();forest.userData.updateFoliage(camera,1/60);
  assert.ok(object.phase<atReverse&&object.phase>atReverse-.025);
  for(let i=0;i<60;i++)forest.userData.updateFoliage(camera,1/60);
  assert.equal(object.phase,0);assert.equal(object.lodFade.getX(0),0);
  const version=object.lodFade.version;
  for(let i=0;i<60;i++)forest.userData.updateFoliage(camera,1/60);
  assert.equal(object.lodFade.version,version);
  assert.ok(TREE_TRANSITION_SECONDS>=.6);
});

test('transition timing is frame-rate independent and uses a stable height boundary without pixel noise',()=>{
  let a=0,b=0;
  for(let i=0;i<18;i++)a=stepTreeTransition(a,true,1/60);
  for(let i=0;i<36;i++)b=stepTreeTransition(b,true,1/120);
  assert.ok(Math.abs(a-b)<1e-12);assert.ok(Math.abs(treeTransitionCoverage(a)-treeTransitionCoverage(b))<1e-12);
  const shaders=[false,true].map(cached=>{
    const material=new THREE.MeshStandardMaterial();patchTreeTransition(material,cached);
    const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(shader);return shader;
  });
  for(const shader of shaders){
    assert.ok(!shader.fragmentShader.includes('gl_FragCoord'));
    assert.ok(!shader.fragmentShader.includes('treeCoverageRank'));
    assert.ok(shader.fragmentShader.includes('fwidth(vTreeLodHeight)'));
    assert.ok(shader.fragmentShader.includes('if(vTreeLodFade<=0.0)'));
    assert.ok(shader.fragmentShader.includes('if(vTreeLodFade>=1.0)'));
    assert.ok(!shader.fragmentShader.includes('uniform float time'));
  }
  assert.ok(shaders[0].fragmentShader.includes('float treeCoverage=1.0-treeCachedCoverage;'));
  assert.ok(shaders[1].fragmentShader.includes('float treeCoverage=treeCachedCoverage;'));
  const material=createTreeImpostorMaterial({color:{texture:{}},normal:{texture:{}},center:new THREE.Vector3()});
  assert.equal(material.alphaToCoverage,true);
});

test('transition height stays attached to each tree under camera motion and nested leaf instancing',()=>{
  const bounds=new THREE.Box3(new THREE.Vector3(-1,-.04,-1),new THREE.Vector3(1,5,1));
  const treeMatrix=new THREE.Matrix4().compose(new THREE.Vector3(37,12,-48),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.8),new THREE.Vector3(1.3,1.3,1.3));
  const worldPoint=new THREE.Vector3(.4,3,.2).applyMatrix4(treeMatrix);
  for(const position of [[0,1.65,4],[20,18,80],[-100,60,40]]){
    const camera=new THREE.PerspectiveCamera();camera.position.set(...position);camera.lookAt(worldPoint);camera.updateMatrixWorld();
    const viewPoint=worldPoint.clone().applyMatrix4(camera.matrixWorldInverse),view=camera.matrixWorldInverse.elements;
    const worldY=new THREE.Vector3(view[4],view[5],view[6]).dot(viewPoint.sub(new THREE.Vector3(view[12],view[13],view[14])));
    assert.ok(Math.abs((worldY-12)/1.3-3)<1e-12,'height does not move with the camera');
  }
  for(const instancedLeaves of [false,true]){
    const material=new THREE.MeshStandardMaterial();patchTreeTransition(material,false,{bounds,instancedLeaves});
    const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(shader);
    assert.equal(shader.vertexShader.includes('treeLodMatrix*=instanceMatrix'),!instancedLeaves,'leaf transforms must not replace the tree origin');
    assert.ok(shader.vertexShader.includes('/5.040000;'));assert.equal(material.alphaToCoverage,true);
    assert.ok(!shader.vertexShader.includes('--'),'negative model bounds must not emit a GLSL decrement operator');
    assert.ok(material.alphaTest>0);assert.equal(material.transparent,false);assert.equal(material.depthWrite,true);
  }
});

test('cached views have hysteresis and use the normal lighting/shadow pipeline with coverage-correct atlas edges',()=>{
  assert.ok(TREE_DETAIL_ENTER<TREE_DETAIL_EXIT);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  patchTreeImpostorShader(shader,{color:{texture:{}},normal:{texture:{}},center:new THREE.Vector3()});
  assert.ok(!shader.vertexShader.includes('--0.'));
  assert.ok(shader.vertexShader.includes('worldPosition=vec4(treeBillboardWorld,1.0)'));
  assert.ok(shader.fragmentShader.includes('#include <lights_fragment_begin>'));
  assert.ok(shader.fragmentShader.includes('normal=normalize(mat3(viewMatrix)*treeWorldNormal)'));
  assert.ok(shader.fragmentShader.includes('color+=c*weight'));
  assert.ok(shader.fragmentShader.includes('sampler2DArray treeColorAtlas,treeNormalAtlas'));
  assert.ok(shader.fragmentShader.includes('texture(treeColorAtlas,sampleUv)'));
  assert.ok(!shader.fragmentShader.includes('forestDither'));
});

test('default forest keeps a permanent 3D crown and trunk while only fine leaves change detail',()=>{
  const forest=createReferenceForest({height:()=>0},[],{createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,
    scale:1.15,referencePosition:{x:0,z:0},renderer:{},createAtlas:()=>{throw new Error('Default trees must not bake or swap flat cards');}});
  const camera=new THREE.PerspectiveCamera(),object=forest.userData.treeObjects[0];
  assert.equal(forest.userData.stableCanopy,true);assert.equal(forest.userData.impostorsEnabled,false);
  assert.equal(forest.children.some(node=>node.name==='Cached leafy tree views'),false);
  const snapshots=object.normalBatches.map(({batch})=>({batch,matrices:batch.instanceMatrix.array.slice(),version:batch.instanceMatrix.version}));
  const crown=object.normalBatches.find(({batch})=>batch.name.endsWith('Forest canopy interior')).batch;
  assert.ok(crown.material.map.isDataTexture);
  assert.equal(crown.material.map.minFilter,THREE.LinearMipmapLinearFilter,'distant leaf marks are filtered instead of sparkling');
  for(const distance of [4,40,12,400,6,80]){
    camera.position.set(0,1.65,distance);camera.updateMatrixWorld();forest.userData.settleFoliage(camera);
    assert.equal(object.impostor,false);
    assert.equal(object.phase,distance>32?1:0,'off-screen views settle fully before display');
    assert.equal(object.leaves.visible,distance<=32);
    for(const {batch,matrices,version} of snapshots){
      assert.deepEqual(batch.instanceMatrix.array,matrices,'solid crown cannot shrink, turn into a card, or disappear');
      assert.equal(batch.instanceMatrix.version,version,'no repeated crown buffer uploads');
      assert.ok(!batch.material.customProgramCacheKey().includes('stable-tree-lod'),'the crown material never fades with leaf detail');
    }
  }
  const material=new THREE.MeshStandardMaterial();patchTreeTransition(material,false,{leafDetail:true,instancedLeaves:true});
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('float treeCoverage=1.0-vTreeLodFade;'),'fine detail fades uniformly instead of cutting horizontally through the whole crown');
  assert.equal(stepTreeTransition(0,true,1),1);assert.equal(stepTreeTransition(1,false,1),0);
});
