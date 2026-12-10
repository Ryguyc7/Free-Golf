import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { SUN_OFFSET } from './sky.js';

export const COURSE_SHADOW_DISTANCE=300;
export const COURSE_SHADOW_SPLITS=[20,85,COURSE_SHADOW_DISTANCE];

export function createCourseShadows(scene,camera,maxTextureSize=2048){
  const csm=new CSM({parent:scene,camera,cascades:3,maxFar:COURSE_SHADOW_DISTANCE,
    mode:'custom',customSplitsCallback:(_count,_near,far,target)=>{
      for(const distance of COURSE_SHADOW_SPLITS)target.push(Math.min(1,distance/far));
    },
    shadowMapSize:Math.min(2048,maxTextureSize),lightIntensity:2,
    lightDirection:new THREE.Vector3(-SUN_OFFSET.x,-SUN_OFFSET.y,-SUN_OFFSET.z).normalize(),
    lightNear:.1,lightFar:1100,lightMargin:80,shadowBias:-.000003});
  csm.fade=true;csm.updateFrustums();
  csm.lights.forEach((light,index)=>{
    light.name=`Course sunlight ${COURSE_SHADOW_SPLITS[index]} m`;
    light.color.set('#ffd4a0');light.shadow.intensity=.88;light.shadow.radius=2;
    light.shadow.camera.layers.enable(1); // Immutable tree shadow casters.
    light.shadow.bias=[-.000003,-.00001,-.00003][index];
    light.shadow.normalBias=[.003,.025,.09][index];
  });
  const registered=new WeakSet(),observed=new WeakSet();
  const registerMaterials=node=>{
    const materials=Array.isArray(node.material)?node.material:[node.material];
    for(const material of materials){
      if(!material?.isMeshStandardMaterial||registered.has(material))continue;
      const original=material.onBeforeCompile;
      csm.setupMaterial(material);
      const cascadeCompile=material.onBeforeCompile;
      // Ground colors, wind, water waves and the slope overlay keep their own
      // shader patches. Async flag models and new divot materials join once.
      material.onBeforeCompile=function(shader,renderer){cascadeCompile.call(this,shader,renderer);original.call(this,shader,renderer);};
      material.needsUpdate=true;registered.add(material);
    }
  };
  // Register additions once, rather than scanning the entire forest every
  // frame. The draw hook also catches material replacements on existing meshes.
  const observe=node=>{
    if(observed.has(node))return;
    observed.add(node);registerMaterials(node);
    node.addEventListener('childadded',event=>observe(event.child));
    if(node.isMesh){
      const original=node.onBeforeRender;
      node.onBeforeRender=function(...args){
        const result=original.apply(this,args);registerMaterials(this);return result;
      };
    }
    for(const child of node.children)observe(child);
  };
  const setup=()=>{observe(scene);scene.traverse(registerMaterials);};
  observe(scene);
  let projection='';
  const update=(viewCamera=camera)=>{
    csm.camera=viewCamera;viewCamera.updateWorldMatrix(true,false);
    const next=`${viewCamera.fov},${viewCamera.aspect},${viewCamera.near},${viewCamera.far}`;
    if(next!==projection){csm.updateFrustums();projection=next;}
    csm.update();
  };
  const setLighting=state=>{
    csm.lightDirection.copy(state.lightDirection);
    for(const light of csm.lights){
      light.color.copy(state.lightColor);light.intensity=state.lightIntensity;light.shadow.intensity=state.shadowIntensity;
    }
  };
  return {csm,setup,update,setLighting};
}
