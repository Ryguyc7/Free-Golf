import * as THREE from 'three';

// A small, static overcast environment gives the water film broad cloud
// reflections without rendering the entire course into a cubemap every frame.
function createWetEnvironment(){
  const images=[];
  for(let face=0;face<6;face++){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(64,64),direction=new THREE.Vector3();
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const u=(x+.5)/32-1,v=(y+.5)/32-1;
      if(face===0)direction.set(1,-v,-u);if(face===1)direction.set(-1,-v,u);
      if(face===2)direction.set(u,1,v);if(face===3)direction.set(u,-1,-v);
      if(face===4)direction.set(u,-v,1);if(face===5)direction.set(-u,-v,-1);direction.normalize();
      const cloud=.86+.08*Math.sin(direction.x*11+direction.z*7)*Math.sin(direction.z*13-direction.y*8);
      const sky=THREE.MathUtils.smoothstep(direction.y,-.1,.25),i=(y*64+x)*4;
      pixels.data[i]=THREE.MathUtils.lerp(72,168*cloud,sky);pixels.data[i+1]=THREE.MathUtils.lerp(91,186*cloud,sky);pixels.data[i+2]=THREE.MathUtils.lerp(65,194*cloud,sky);pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);images.push(canvas);
  }
  const map=new THREE.CubeTexture(images);map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;return map;
}

export function createWetGround(ground){
  const map=createWetEnvironment(),materials=new Set(),wetness={value:0};
  ground.traverse(mesh=>{if(mesh.isMesh&&mesh.material?.isMeshPhysicalMaterial)materials.add(mesh.material);});
  for(const material of materials){
    material.envMap=map;material.envMapIntensity=0;material.needsUpdate=true;
    const shade=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      shade(shader);shader.uniforms.weatherWetness=wetness;
      shader.fragmentShader='uniform float weatherWetness;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float wetPatch=.5+.5*sin(vGrassWorld.x*.73+sin(vGrassWorld.z*.31))*sin(vGrassWorld.z*.57);
        roughnessFactor=mix(roughnessFactor,mix(.68,.84,wetPatch),weatherWetness);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb*=1.0-weatherWetness*.15;`);
    };
    const cacheKey=material.customProgramCacheKey.bind(material);material.customProgramCacheKey=()=>`${cacheKey()}-rain-wet-v2`;
  }
  return {update(state,night=0){
    wetness.value=state.wetness;
    // Wet turf has a broad, faint sheen rather than a smooth varnished film.
    // Suppress the sharp grazing-angle highlight that could bloom to white.
    for(const material of materials){material.clearcoat=state.wetness>.005?state.wetness*.12:0;material.clearcoatRoughness=.62;material.envMapIntensity=state.wetness*.20*(1-night*.8);}
  },destroy(){map.dispose();}};
}
