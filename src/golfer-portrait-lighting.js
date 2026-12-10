import * as THREE from 'three';

// Keep the scene's light count unchanged. Adding/removing portrait lights
// otherwise requests a new GPU program for every lit material in the course.
export function createGolferPortraitLighting(subjects=[]){
  const uniforms={golferPortraitAmount:{value:0},
    golferPortraitKey:{value:new THREE.Vector3()},golferPortraitFill:{value:new THREE.Vector3()},
    golferPortraitKeyColor:{value:new THREE.Color('#fff1db').multiplyScalar(.9)},
    golferPortraitFillColor:{value:new THREE.Color('#d5eaff').multiplyScalar(.35)}};
  const materials=new Set(),patches=[];
  const keyWorld=new THREE.Vector3(),fillWorld=new THREE.Vector3();
  for(const root of subjects)root.traverse(node=>{
    for(const material of node.userData.portraitMaterials??[])if(material?.isMeshStandardMaterial)materials.add(material);
    if(node.isMesh)for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(material?.isMeshStandardMaterial)materials.add(material);
    }
  });
  for(const material of materials){
    const originalCompile=material.onBeforeCompile,originalKey=material.customProgramCacheKey;
    const compile=function(shader,renderer){
      originalCompile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
      shader.fragmentShader=`uniform float golferPortraitAmount;
        uniform vec3 golferPortraitKey,golferPortraitFill,golferPortraitKeyColor,golferPortraitFillColor;
        ${shader.fragmentShader}`;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec3 portraitLight=golferPortraitKeyColor*max(0.0,dot(normal,golferPortraitKey))
          +golferPortraitFillColor*max(0.0,dot(normal,golferPortraitFill));
        reflectedLight.directDiffuse+=golferPortraitAmount*material.diffuseColor*portraitLight;`);
    };
    const cacheKey=function(){return `${originalKey.call(this)}|golfer-portrait-v1`;};
    material.onBeforeCompile=compile;material.customProgramCacheKey=cacheKey;material.needsUpdate=true;
    patches.push({material,originalCompile,originalKey,compile,cacheKey});
  }
  return {uniforms,get amount(){return uniforms.golferPortraitAmount.value;},
    setAmount(value){uniforms.golferPortraitAmount.value=THREE.MathUtils.clamp(value,0,1);},
    setCamera(camera,facing){
      keyWorld.set(-1.3,1.5,-1.8).normalize().applyQuaternion(facing);
      fillWorld.set(1.7,.6,-.9).normalize().applyQuaternion(facing);
      uniforms.golferPortraitKey.value.copy(keyWorld).transformDirection(camera.matrixWorldInverse);
      uniforms.golferPortraitFill.value.copy(fillWorld).transformDirection(camera.matrixWorldInverse);
    },destroy(){
      uniforms.golferPortraitAmount.value=0;
      for(const {material,originalCompile,originalKey,compile,cacheKey} of patches){
        if(material.onBeforeCompile===compile)material.onBeforeCompile=originalCompile;
        if(material.customProgramCacheKey===cacheKey)material.customProgramCacheKey=originalKey;
        material.needsUpdate=true;
      }
    }};
}
