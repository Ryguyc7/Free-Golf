import * as THREE from 'three';
import {createTeeTitleSign} from './tee-title-sign.js';
import {createGrassGround} from './grass.js';
import {createSky} from './sky.js';
import {sampleDayNight} from './day-night-cycle.js';
import {createReferenceTree,REFERENCE_TREE_VARIANTS,REFERENCE_TREE_SCALE} from './reference-tree.js';
import {createReferenceForestAsync} from './reference-forest.js';
import {titleCameraLayout} from './title-layout.js';
import {createTitleTerrain,createTitleTreeLayout} from './title-landscape.js';
import {trackLoadingAssets,yieldLoadingWork} from './loading-work.js';
import {waitForGpu} from './render-warmup.js';
import {collectWorldResources,disposeWorldResources} from './world-runtime.js';

export async function createTitleScene(canvas,{width,height,progress=()=>{}}){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.worldAssets=new Map();renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio??1,1.25));
  renderer.setSize(width,height);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  const assets=trackLoadingAssets(THREE.DefaultLoadingManager);
  const scene=new THREE.Scene();scene.name='Forest title screen';
  const light=sampleDayNight((16.5-6)/24);
  scene.background=light.horizon.clone();scene.fog=new THREE.Fog(light.horizon,70,185);
  const camera=new THREE.PerspectiveCamera(42,width/height,.05,650);
  const resize=(w,h)=>{
    const layout=titleCameraLayout(w,h);camera.aspect=layout.aspect;camera.fov=layout.fov;
    camera.position.copy(layout.position);camera.lookAt(layout.target.x,layout.target.y,layout.target.z);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);renderer.setSize(w,h);
  };resize(width,height);
  const sky=createSky();sky.userData.setEnvironment(light);sky.position.copy(camera.position);scene.add(sky);
  scene.add(new THREE.HemisphereLight(light.ambientSky,light.ambientGround,light.ambientIntensity));
  const sun=new THREE.DirectionalLight(light.lightColor,light.lightIntensity);
  sun.position.copy(light.lightDirection).multiplyScalar(-40);sun.target.position.set(0,0,-6);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.layers.enable(1);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:20,bottom:-20,near:.1,far:120});
  sun.shadow.bias=-.0001;sun.shadow.normalBias=.015;sun.shadow.intensity=.65;
  scene.add(sun,sun.target);
  const terrain=createTitleTerrain();
  const sign=createTeeTitleSign(scene,terrain);sign.position.set(0,0,-3);sign.rotation.set(0,0,0);
  progress('Growing the forest…');await yieldLoadingWork();
  const trees=createTitleTreeLayout(terrain);
  const forest=await createReferenceForestAsync(terrain,trees,{createTree:createReferenceTree,variants:REFERENCE_TREE_VARIANTS,
    scale:REFERENCE_TREE_SCALE,referencePosition:{x:18,z:-14},renderer,deferAtlas:true});
  forest.name='Title forest';scene.add(forest);await forest.userData.ready;
  progress('Preparing the fairway…');await yieldLoadingWork();
  const ground=createGrassGround(renderer,[{x:0,z:70,radius:0}],null,terrain,{deferGrass:true});
  ground.name='Title fairway and rough';scene.add(ground);
  await ground.userData.prepare(camera,yieldLoadingWork);await assets.wait();assets.destroy();
  scene.updateMatrixWorld(true);forest.userData.updateFoliage(camera,1);
  await renderer.compileAsync(scene,camera);renderer.render(scene,camera);await waitForGpu(renderer);
  const draw=dt=>{sky.userData.update(dt);renderer.render(scene,camera);};
  return {scene,camera,resize(w,h){resize(w,h);sky.position.copy(camera.position);forest.userData.updateFoliage(camera,1);},draw,
    destroy(){
      disposeWorldResources(collectWorldResources(scene));ground.userData.cliffs?.dispose();
      for(const atlas of renderer.worldAssets.values()){atlas.color?.dispose();atlas.normal?.dispose();}
      renderer.worldAssets.clear();renderer.dispose();renderer.forceContextLoss();scene.clear();
    }};
}
