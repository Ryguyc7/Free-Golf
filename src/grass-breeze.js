import * as THREE from 'three';

// World-space phases keep the breeze continuous when grass cells recycle.
// Tip displacement stays below 4% of blade height; roots never move.
const breezeGLSL=`
uniform float grassBreezeTime,grassBreezeAmount;
vec3 grassBreeze(vec2 root,float tip,float height){
  float phase=dot(root,vec2(2.47,5.31));
  float gust=.7+.3*sin(dot(root,vec2(.17,.11))-grassBreezeTime*.35);
  float flutter=sin(grassBreezeTime*1.67+phase*1.3);
  float along=.028*sin(grassBreezeTime*.90+phase)+.009*flutter;
  float across=.008*flutter;
  vec2 drift=vec2(.84,.54)*along+vec2(-.54,.84)*across;
  return vec3(drift.x,0.0,drift.y)*height*tip*tip*gust*grassBreezeAmount;
}
`;

export function patchGrassBreeze(shader,breeze){
  shader.uniforms.grassBreezeTime=breeze.time;
  shader.uniforms.grassBreezeAmount=breeze.amount;
  shader.vertexShader=breezeGLSL+shader.vertexShader;
  const project=THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;',`
    vec3 breezeOffset=vec3(0.0);
    #ifdef USE_INSTANCING
      vec3 breezeRoot=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
      breezeOffset=grassBreeze(breezeRoot.xz,position.y,length(instanceMatrix[1].xyz))*grassCoverage;
    #endif
    mvPosition=modelViewMatrix*mvPosition;
    mvPosition.xyz+=mat3(viewMatrix)*breezeOffset;
    vGrassWorld+=breezeOffset;
  `);
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',project);
}
