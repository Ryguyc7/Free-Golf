import * as THREE from 'three';

export const TREE_TRANSITION_SECONDS=.75;

export function stepTreeTransition(phase,cached,dt){
  const step=Math.max(0,Math.min(TREE_TRANSITION_SECONDS,dt))/TREE_TRANSITION_SECONDS;
  return cached?Math.min(1,phase+step):Math.max(0,phase-step);
}
export function treeTransitionCoverage(phase){return phase*phase*(3-2*phase);}

// Clone the small geometry wrapper only. Vertex/leaf buffers stay shared;
// each tree or batch gets its own tiny, independent transition attribute.
export function withTreeFade(geometry,attribute){
  const copy=new THREE.BufferGeometry();copy.index=geometry.index;
  for(const [name,value] of Object.entries(geometry.attributes))copy.setAttribute(name,value);
  copy.setAttribute('treeLodFade',attribute);copy.boundingBox=geometry.boundingBox;copy.boundingSphere=geometry.boundingSphere;
  return copy;
}

export function patchTreeTransition(material,cached=false,{bounds,instancedLeaves=false,leafDetail=false}={}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  const bottom=bounds?.min.y??0,height=Math.max(.01,(bounds?.max.y??5)-bottom);
  // Keep opaque depth/lighting and let MSAA soften just the moving boundary.
  // A screen-door mask swims across leaves whenever camera pixels move.
  material.alphaToCoverage=true;
  material.alphaTest=Math.max(material.alphaTest,.0001);
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.vertexShader=`attribute float treeLodFade; varying float vTreeLodFade; varying float vTreeLodHeight;\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTreeLodFade=treeLodFade;');
    shader.vertexShader=shader.vertexShader.replace('#include <logdepthbuf_vertex>',`
      mat4 treeLodMatrix=modelMatrix;
      ${instancedLeaves?'':'#ifdef USE_INSTANCING\n treeLodMatrix*=instanceMatrix;\n #endif'}
      // Recover world Y from the final view-space vertex, including the
      // cached billboard orientation. Leaves share their parent tree origin.
      float treeWorldY=dot(viewMatrix[1].xyz,mvPosition.xyz-viewMatrix[3].xyz);
      vTreeLodHeight=((treeWorldY-treeLodMatrix[3].y)/max(length(treeLodMatrix[1].xyz),.0001)-(${bottom.toFixed(6)}))/${height.toFixed(6)};
      #include <logdepthbuf_vertex>
    `);
    shader.fragmentShader=`varying float vTreeLodFade; varying float vTreeLodHeight;\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      // Sweep one shared height boundary through the tree, with no random
      // pixel holes. Fully settled views remain completely opaque.
      float treeBoundary=vTreeLodFade*1.04-.02;
      float treeEdge=max(fwidth(vTreeLodHeight),.002);
      float treeCachedCoverage=1.0-smoothstep(treeBoundary-treeEdge,treeBoundary+treeEdge,vTreeLodHeight);
      float treeCoverage=${leafDetail?'1.0-vTreeLodFade':cached?'treeCachedCoverage':'1.0-treeCachedCoverage'};
      if(vTreeLodFade<=0.0)treeCoverage=${cached?'0.0':'1.0'};
      if(vTreeLodFade>=1.0)treeCoverage=${cached?'1.0':'0.0'};
      if(treeCoverage<=0.0)discard;
      diffuseColor.a*=treeCoverage;
    `);
  };
  material.customProgramCacheKey=()=>`${key}-stable-tree-lod-${leafDetail?'leaf-detail':cached?'cached':'normal'}-${instancedLeaves}-${bottom}-${height}-v3`;
}
