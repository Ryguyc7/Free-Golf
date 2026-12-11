import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGrassBlades, GRASS_RENDER_RADIUS } from '../src/grass-blades.js';
import { grassSurfaceWeights, teeBoxWeight } from '../src/grass-surface.js';
import { createCourse } from '../src/course.js';
import { bunkerRadius, bunkerShader } from '../src/bunkers.js';

const cups=[{x:0,z:0,radius:0}];
const terrain={sample:(x,z)=>({height:x*.02+z*.01,nx:0,ny:1,nz:0})};

test('lower grass settings draw fewer tufts while retaining uniform coverage and full-detail buffers',()=>{
  const grass=createGrassBlades(cups,null,terrain),full=grass.count,buffer=grass.instanceMatrix.array;
  grass.userData.setQuality('low');assert.equal(grass.count,full/4);assert.equal(grass.instanceMatrix.array,buffer);
  const matrix=new THREE.Matrix4();let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<grass.count;i++){grass.getMatrixAt(i,matrix);const p=matrix.elements;minX=Math.min(minX,p[12]);maxX=Math.max(maxX,p[12]);minZ=Math.min(minZ,p[14]);maxZ=Math.max(maxZ,p[14]);}
  assert.ok(maxX-minX>62&&maxZ-minZ>62,'low detail still covers every side of the same patch');
  grass.userData.setQuality('off');assert.equal(grass.visible,false);assert.equal(grass.count,0);
  grass.userData.setQuality('high');assert.equal(grass.visible,true);assert.equal(grass.count,full);assert.equal(grass.instanceMatrix.array,buffer);
});

test('sand has no rooted blades and clips overhanging grass in every detail layer and lip fringe',()=>{
  const {terrain,holes}=createCourse(73,'island'),grass=createGrassBlades(holes,null,terrain),matrix=new THREE.Matrix4();
  const surface=bunkerShader(terrain,{surfaceOnly:true});
  assert.ok(!surface.includes('bunkerPatchCutout'));
  let sandRoots=0,fringeRoots=0;
  grass.traverse(mesh=>{
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    mesh.material.onBeforeCompile(shader);
    assert.ok(shader.fragmentShader.includes(surface),'blades and ground use the same sand boundary');
    assert.ok(shader.fragmentShader.includes('if(bunkerSurface(vGrassWorld.xz).x>0.001)discard;'));
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);const x=matrix.elements[12],z=matrix.elements[14];
      if(mesh.name==='Bunker lip grass'){
        assert.ok(terrain.bunkers.every(bunker=>bunkerRadius(x,z,bunker)>1.04));fringeRoots++;
      }else if(terrain.sandWeight(x,z)>0){
        assert.equal(Math.hypot(...matrix.elements.slice(0,12)),0);sandRoots++;
      }
    }
  });
  assert.ok(sandRoots>100&&fringeRoots>100);
});

test('near and distant grass share the breeze clock without uploading new blade transforms',()=>{
  const grass=createGrassBlades(cups,null,terrain),far=grass.children[0],shaders=[];
  const camera=new THREE.PerspectiveCamera();camera.updateMatrixWorld();
  grass.traverse(mesh=>{
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    mesh.material.onBeforeCompile(shader);shaders.push(shader);
  });
  assert.equal(shaders[0].uniforms.grassBreezeTime,shaders[1].uniforms.grassBreezeTime);
  for(const shader of shaders){
    assert.equal(shader.uniforms.grassBreezeTime,shaders[0].uniforms.grassBreezeTime);
    assert.ok(shader.vertexShader.includes('mvPosition.xyz+=mat3(viewMatrix)*breezeOffset;'));
    assert.ok(shader.vertexShader.includes('vGrassWorld+=breezeOffset;'));
    assert.ok(!shader.vertexShader.includes('#include <project_vertex>'));
  }
  const version=grass.instanceMatrix.version,farVersion=far.instanceMatrix.version;
  const before=grass.instanceMatrix.array.slice();
  grass.onBeforeRender(null,null,camera);const time=shaders[0].uniforms.grassBreezeTime.value;
  far.onBeforeRender(null,null,camera);
  assert.ok(time>0&&shaders[0].uniforms.grassBreezeTime.value>=time);
  assert.equal(grass.instanceMatrix.version,version);assert.equal(far.instanceMatrix.version,farVersion);
  assert.deepEqual(grass.instanceMatrix.array,before);
  grass.traverse(mesh=>{mesh.geometry.dispose();mesh.material.dispose();});
});

test('grass wind honors reduced motion',()=>{
  const previous=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});
  try{
    const grass=createGrassBlades(cups,null,terrain);
    grass.traverse(mesh=>{
      const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
      mesh.material.onBeforeCompile(shader);assert.equal(shader.uniforms.grassBreezeAmount.value,0);
      mesh.geometry.dispose();mesh.material.dispose();
    });
  }finally{if(previous===undefined)delete globalThis.matchMedia;else globalThis.matchMedia=previous;}
});

test('dense taller grass follows terrain and keeps the putting surface short',()=>{
  const grass=createGrassBlades(cups,null,terrain),matrix=new THREE.Matrix4();
  assert.ok(grass.count>=45000);
  let roughHeight=0;
  for(let i=0;i<grass.count;i++){
    grass.getMatrixAt(i,matrix);
    const x=matrix.elements[12],z=matrix.elements[14],y=matrix.elements[13];
    assert.ok(Math.abs(y-(terrain.sample(x,z).height-.006))<1e-6);
    if(Math.hypot(x,z)>12)roughHeight=Math.max(roughHeight,matrix.elements[5]);
  }
  assert.ok(roughHeight>.32&&roughHeight<.38);
  grass.geometry.dispose();grass.material.dispose();
});

test('walking recycles only entering strips while existing blades remain fixed in the world',async()=>{
  const grass=createGrassBlades(cups,null,terrain),before=grass.instanceMatrix.array.slice();
  grass.instanceMatrix.onUploadCallback();
  const camera=new THREE.PerspectiveCamera();camera.position.set(4,2,0);camera.updateMatrixWorld();
  grass.onBeforeRender(null,null,camera);
  // Entering strips now finish over several frame budgets, with no changes
  // to their final positions or the blades already present in the overlap.
  await grass.userData.prepare(camera,async()=>{});
  const matrix=new THREE.Matrix4();let changed=0;
  for(let i=0;i<grass.count;i++){
    grass.getMatrixAt(i,matrix);
    if(matrix.elements.some((v,j)=>v!==before[i*16+j]))changed++;
    assert.ok(matrix.elements[12]>=-28&&matrix.elements[12]<36);
    assert.ok(matrix.elements[14]>=-32&&matrix.elements[14]<32);
  }
  assert.equal(changed,grass.count/16);
  assert.ok(grass.instanceMatrix.updateRanges.length>0);
  grass.geometry.dispose();grass.material.dispose();
});

test('blade shading uses the ground normal on both faces and a smooth geometric distance fade',()=>{
  const grass=createGrassBlades(cups,null,terrain);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  grass.material.onBeforeCompile(shader);
  assert.ok(!shader.fragmentShader.includes('normal *= faceDirection;'));
  assert.ok(shader.vertexShader.includes('transformed*=grassCoverage;'));
  assert.ok(!shader.fragmentShader.includes('grassDither'));
  grass.traverse(mesh=>{
    assert.equal(mesh.receiveShadow,true);
    const layerShader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    mesh.material.onBeforeCompile(layerShader);
    assert.ok(layerShader.vertexShader.includes('grassCoverage=sqrt(max(0.0,grassCoverage));'));
  });
  grass.geometry.dispose();grass.material.dispose();
});

test('distant grass covers two hundred metres, fades broadly and follows camera travel',()=>{
  const grass=createGrassBlades(cups,null,terrain),far=grass.children.at(-1);
  assert.equal(GRASS_RENDER_RADIUS,200);
  assert.ok(far.isInstancedMesh&&far.geometry.attributes.position.count<grass.geometry.attributes.position.count/4);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  far.material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('smoothstep(100.0,200.0,grassDistance)'));
  const camera=new THREE.PerspectiveCamera(),matrix=new THREE.Matrix4();
  for(const [x,z] of [[0,0],[1.99,-1.99],[200.2,-88.9]]){
    camera.position.set(x,2,z);camera.updateMatrixWorld();far.onBeforeRender(null,null,camera);
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=0;i<far.count;i++){
      far.getMatrixAt(i,matrix);const px=matrix.elements[12],pz=matrix.elements[14];
      minX=Math.min(minX,px);maxX=Math.max(maxX,px);minZ=Math.min(minZ,pz);maxZ=Math.max(maxZ,pz);
    }
    assert.ok(x-minX>200&&maxX-x>200&&z-minZ>200&&maxZ-z>200);
  }
  grass.traverse(mesh=>{mesh.geometry.dispose();mesh.material.dispose();});
});

test('fairways have short clipped blades, greens and tee stay clear, and rough keeps taller tufts',()=>{
  const holes=[{x:-28,z:-18,radius:.16},{x:-80,z:-1.25,radius:.16}];
  const grass=createGrassBlades(holes,null,terrain),matrix=new THREE.Matrix4();
  let fairway=0,rough=0,green=0;
  grass.traverse(mesh=>{
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const weights=grassSurfaceWeights(matrix.elements[12],matrix.elements[14],holes),height=matrix.elements[5];
      if(weights.fairway>.99){assert.ok(height>.046&&height<.084);fairway++;}
      if(weights.green>=.5){assert.ok(height<.00002);green++;}
      if(weights.rough>.85){assert.ok(height>.2);rough++;}
    }
    mesh.geometry.dispose();mesh.material.dispose();
  });
  assert.ok(fairway>1000&&rough>1000&&green>100);
  const infinite=createGrassBlades(holes,null,{...terrain,fairwayOnly:true});
  assert.ok(infinite.isInstancedMesh);
  infinite.traverse(mesh=>{
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const tee=teeBoxWeight(matrix.elements[12],matrix.elements[14]),height=matrix.elements[5];
      if(tee>=.5)assert.ok(height<.00002);
      else if(tee<=.25)assert.ok(height>.046&&height<.084);
      else assert.ok(height>0&&height<.084);
    }
    mesh.geometry.dispose();mesh.material.dispose();
  });
});
