import * as THREE from 'three';

export const TREE_TRANSITION_SECONDS=.75;

export function stepTreeTransition(phase,cached,dt){
  const step=Math.max(0,Math.min(.1,dt))/TREE_TRANSITION_SECONDS;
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

export function patchTreeTransition(material,cached=false){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.vertexShader=`attribute float treeLodFade; varying float vTreeLodFade;\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTreeLodFade=treeLodFade;');
    shader.fragmentShader=`varying float vTreeLodFade;\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      // One fixed screen-space coverage mask, shared by both representations.
      // No animated noise, transparent sorting, or overlapping depth surfaces.
      float treeCoverageRank=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      ${cached?'if(vTreeLodFade<=treeCoverageRank)discard;':'if(vTreeLodFade>treeCoverageRank)discard;'}
    `);
  };
  material.customProgramCacheKey=()=>`${key}-smooth-tree-lod-${cached?'cached':'normal'}-v1`;
}
