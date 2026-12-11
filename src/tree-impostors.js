import * as THREE from 'three';
import { patchTreeTransition } from './tree-lod-transition.js';
import {yieldLoadingWork} from './loading-work.js';

export const TREE_ATLAS_COLUMNS=12,TREE_ATLAS_ROWS=5,TREE_ATLAS_TILE=256;
export const TREE_DETAIL_ENTER=24,TREE_DETAIL_EXIT=32;
const PITCH_START=-.10,PITCH_STEP=.40;

function captureMaterial(source,normal){
  if(!normal)return new THREE.MeshBasicMaterial({color:source.color,vertexColors:source.vertexColors,side:source.side});
  const material=new THREE.MeshNormalMaterial({side:source.side});
  material.onBeforeCompile=shader=>{
    // Retain the actual canopy-normal blend used by the individual leaves.
    source.onBeforeCompile(shader);
    shader.fragmentShader=shader.fragmentShader.replace(
      'gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );',
      'gl_FragColor = vec4( normalize( normal * mat3( viewMatrix ) ) * 0.5 + 0.5, diffuseColor.a );');
  };
  material.customProgramCacheKey=()=>`tree-world-normal-${source.customProgramCacheKey()}`;
  return material;
}

// Bake the actual tree's albedo and normals, rather than a replacement crown.
// The normal atlas lets the cached view respond to the same dynamic sunlight,
// hemisphere light and cascading shadows as ordinary MeshStandardMaterial.
export function createTreeAtlas(renderer,template,{defer=false,yieldWork=yieldLoadingWork}={}){
  const cache=renderer.worldAssets,key=`tree-atlas-v3:${template.userData.variant}`;
  if(cache?.has(key))return cache.get(key);
  const scene=new THREE.Scene(),tree=new THREE.Group();scene.add(tree);
  const finishes=[];
  for(const source of template.children){
    let mesh;
    if(source.isInstancedMesh){
      mesh=new THREE.InstancedMesh(source.geometry,source.material,0);
      mesh.instanceMatrix=source.instanceMatrix;mesh.instanceColor=source.instanceColor;mesh.count=source.count;
      mesh.boundingSphere=source.boundingSphere.clone();
    }else mesh=new THREE.Mesh(source.geometry,source.material);
    tree.add(mesh);finishes.push({mesh,color:captureMaterial(source.material,false),normal:captureMaterial(source.material,true)});
  }
  const bounds=template.userData.model.bounds,sphere=bounds.getBoundingSphere(new THREE.Sphere());
  const radius=sphere.radius*1.045,center=sphere.center.clone();
  const camera=new THREE.OrthographicCamera(-radius,radius,radius,-radius,.01,radius*8);
  const makeTarget=()=>{
    // Separate array layers have independent mip chains. A packed atlas blends
    // neighboring views together at small mip levels, making far trees sparkle.
    const target=new THREE.WebGLArrayRenderTarget(TREE_ATLAS_TILE,TREE_ATLAS_TILE,TREE_ATLAS_COLUMNS*TREE_ATLAS_ROWS,{depthBuffer:true,
      minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
    target.texture.colorSpace=THREE.LinearSRGBColorSpace;return target;
  };
  const color=makeTarget(),normal=makeTarget();
  const drawBatch=(target,role,first,count)=>{
    const saved={target:renderer.getRenderTarget(),viewport:renderer.getViewport(new THREE.Vector4()),
    scissor:renderer.getScissor(new THREE.Vector4()),scissorTest:renderer.getScissorTest(),
    clear:renderer.getClearColor(new THREE.Color()),alpha:renderer.getClearAlpha(),autoClear:renderer.autoClear,
    toneMapping:renderer.toneMapping,shadow:renderer.shadowMap.enabled};
  try{
    renderer.autoClear=false;renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.enabled=false;
    renderer.setClearColor(0x000000,0);
      for(const finish of finishes)finish.mesh.material=finish[role];
      for(let index=first;index<first+count;index++){
        const row=Math.floor(index/TREE_ATLAS_COLUMNS),col=index%TREE_ATLAS_COLUMNS;
        renderer.setRenderTarget(target,row*TREE_ATLAS_COLUMNS+col);
        renderer.setScissorTest(false);renderer.clear();
        const yaw=col/TREE_ATLAS_COLUMNS*Math.PI*2,pitch=PITCH_START+row*PITCH_STEP,distance=radius*3;
        camera.position.set(Math.sin(yaw)*Math.cos(pitch)*distance,Math.sin(pitch)*distance,Math.cos(yaw)*Math.cos(pitch)*distance).add(center);
        camera.lookAt(center);camera.updateMatrixWorld();
        renderer.setViewport(0,0,TREE_ATLAS_TILE,TREE_ATLAS_TILE);
        target.texture.generateMipmaps=row===TREE_ATLAS_ROWS-1&&col===TREE_ATLAS_COLUMNS-1;
        renderer.render(scene,camera);
      }
  }finally{
    renderer.setRenderTarget(saved.target);renderer.setViewport(saved.viewport);renderer.setScissor(saved.scissor);renderer.setScissorTest(saved.scissorTest);
    renderer.setClearColor(saved.clear,saved.alpha);renderer.autoClear=saved.autoClear;renderer.toneMapping=saved.toneMapping;renderer.shadowMap.enabled=saved.shadow;
  }
  };
  const disposeFinishes=()=>{for(const finish of finishes){finish.color.dispose();finish.normal.dispose();}};
  const atlas={color,normal,center,radius,bounds:bounds.clone()};
  const views=TREE_ATLAS_COLUMNS*TREE_ATLAS_ROWS;
  if(defer){
    atlas.ready=(async()=>{
      try{
        for(const [target,role] of [[color,'color'],[normal,'normal']])for(let first=0;first<views;first+=4){
          await yieldWork();drawBatch(target,role,first,Math.min(4,views-first));
        }
      }finally{disposeFinishes();}
    })();
  }else{
    try{for(const [target,role] of [[color,'color'],[normal,'normal']])drawBatch(target,role,0,views);}
    finally{disposeFinishes();}
    atlas.ready=Promise.resolve();
  }
  cache?.set(key,atlas);
  atlas.ready.catch(()=>cache?.delete(key));
  return atlas;
}

export function createTreeImpostorMaterial(atlas){
  const material=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,side:THREE.DoubleSide,alphaTest:.08});
  material.alphaToCoverage=true;
  material.onBeforeCompile=shader=>patchTreeImpostorShader(shader,atlas);
  material.customProgramCacheKey=()=> 'lit-leafy-tree-array-v2';
  const radius=atlas.radius??2.5;
  const bounds=new THREE.Box3(atlas.center.clone().addScalar(-radius),atlas.center.clone().addScalar(radius));
  patchTreeTransition(material,true,{bounds:atlas.bounds??bounds});
  return material;
}

export function patchTreeImpostorShader(shader,atlas){
  Object.assign(shader.uniforms,{treeColorAtlas:{value:atlas.color.texture},treeNormalAtlas:{value:atlas.normal.texture},treeCenter:{value:atlas.center}});
  const varying='varying vec2 vTreeUv; varying vec4 vTreeView; varying vec2 vTreeTurn;';
  shader.vertexShader=`${varying}\nuniform vec3 treeCenter;\n${shader.vertexShader}`;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
    mat4 treeMatrix=modelMatrix*instanceMatrix;
    vec3 treeWorldCenter=(treeMatrix*vec4(treeCenter,1.0)).xyz;
    float treeScale=length(treeMatrix[0].xyz);
    vTreeTurn=vec2(treeMatrix[0].x,-treeMatrix[0].z)/treeScale;
    vec3 viewDirection=normalize(cameraPosition-treeWorldCenter);
    vec3 localView=vec3(viewDirection.x*vTreeTurn.x-viewDirection.z*vTreeTurn.y,viewDirection.y,
      viewDirection.x*vTreeTurn.y+viewDirection.z*vTreeTurn.x);
    float yaw=mod(atan(localView.x,localView.z)/6.28318530718+1.0,1.0)*${TREE_ATLAS_COLUMNS.toFixed(1)};
    float pitch=clamp((asin(clamp(localView.y,-1.0,1.0))-(${PITCH_START.toFixed(2)}))/${PITCH_STEP.toFixed(2)},0.0,${(TREE_ATLAS_ROWS-1).toFixed(1)});
    vTreeView=vec4(floor(yaw),floor(pitch),fract(yaw),fract(pitch));vTreeUv=uv;
    vec4 mvPosition=viewMatrix*vec4(treeWorldCenter,1.0);
    mvPosition.xy+=position.xy*treeScale;
    vec3 treeBillboardWorld=treeWorldCenter+vec3(position.x*treeScale,position.y*treeScale,0.0)*mat3(viewMatrix);
    gl_Position=projectionMatrix*mvPosition;
  `);
  shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',
    'vec4 worldPosition=vec4(treeBillboardWorld,1.0);');
  shader.fragmentShader=`${varying}
    uniform highp sampler2DArray treeColorAtlas,treeNormalAtlas;
    void treeSample(vec2 tile,float weight,inout vec4 color,inout vec3 normal){
      vec3 sampleUv=vec3(vTreeUv,tile.y*${TREE_ATLAS_COLUMNS.toFixed(1)}+tile.x);
      vec4 c=texture(treeColorAtlas,sampleUv);
      // Filtered atlas edges already contain coverage-weighted RGB. Avoid
      // multiplying alpha twice, which would put dark rims around the leaves.
      color+=c*weight;
      vec4 n=texture(treeNormalAtlas,sampleUv);
      normal+=(n.rgb/max(n.a,.0001)*2.0-1.0)*c.a*weight;
    }
    ${shader.fragmentShader}`;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 a=vTreeView.xy,b=vec2(mod(a.x+1.0,${TREE_ATLAS_COLUMNS.toFixed(1)}),min(a.y+1.0,${(TREE_ATLAS_ROWS-1).toFixed(1)}));
    vec4 treeColor=vec4(0.0);vec3 treeNormal=vec3(0.0);
    treeSample(a,(1.0-vTreeView.z)*(1.0-vTreeView.w),treeColor,treeNormal);
    treeSample(vec2(b.x,a.y),vTreeView.z*(1.0-vTreeView.w),treeColor,treeNormal);
    treeSample(vec2(a.x,b.y),(1.0-vTreeView.z)*vTreeView.w,treeColor,treeNormal);
    treeSample(b,vTreeView.z*vTreeView.w,treeColor,treeNormal);
    diffuseColor*=vec4(treeColor.rgb/max(treeColor.a,.0001),treeColor.a);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    treeNormal=normalize(treeNormal);
    vec3 treeWorldNormal=vec3(treeNormal.x*vTreeTurn.x+treeNormal.z*vTreeTurn.y,treeNormal.y,
      -treeNormal.x*vTreeTurn.y+treeNormal.z*vTreeTurn.x);
    normal=normalize(mat3(viewMatrix)*treeWorldNormal);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.065;');
}
