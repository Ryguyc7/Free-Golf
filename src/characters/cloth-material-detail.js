import * as THREE from 'three';

export const CLOTH_PATTERNS=['solid','stripes','checks','argyle','leaves','dots'];
export const SHIRT_CUTS=['plain','polo','striped','cuffed','camp'];
export const SHORTS_CUTS=['classic','rolled','chino'];
export const GOLFER_CLOTH_COLORS={sage:'#87966d',ochre:'#bf9e5c',clay:'#ae7860'};

const fabricShader=`
  varying vec3 vClothPoint;
  uniform float clothPattern,clothCut;
  uniform vec3 clothAccent,clothStitch;
  float clothLine(float distanceToLine,float width){
    float aa=max(fwidth(distanceToLine)*.7,.00025);
    return 1.0-smoothstep(width-aa,width+aa,distanceToLine);
  }
  float clothBand(float y,float low,float high){
    float aa=max(fwidth(y),.0005);
    return smoothstep(low-aa,low+aa,y)*(1.0-smoothstep(high-aa,high+aa,y));
  }
  float clothRoundBox(vec2 p,vec2 halfSize,float radius){
    vec2 q=abs(p)-halfSize+radius;
    return length(max(q,0.0))+min(max(q.x,q.y),0.0)-radius;
  }
  float fabricMark(vec2 p){
    if(clothPattern<.5)return 0.0;
    vec2 cell=fract(p/.055)-.5;
    if(clothPattern<1.5)return clothBand(fract(p.y/.055),.48,.96);
    if(clothPattern<2.5){
      vec2 c=sin(p/.065*6.283185);
      return smoothstep(-.2,.2,c.x)*smoothstep(-.2,.2,c.y);
    }
    if(clothPattern<3.5){
      vec2 d=abs(fract(p/.075)-.5);
      float diamond=1.0-smoothstep(.35,.41,d.x+d.y);
      float thread=1.0-smoothstep(.016,.034,abs(d.x+d.y-.5));
      return max(diamond,thread*.45);
    }
    if(clothPattern<4.5){
      vec2 a=cell-vec2(-.10,-.04),b=cell-vec2(.11,.12);
      a=mat2(.85,-.53,.53,.85)*a;b=mat2(.85,.53,-.53,.85)*b;
      float leafA=1.0-smoothstep(.88,1.02,length(a/vec2(.105,.19)));
      float leafB=1.0-smoothstep(.88,1.02,length(b/vec2(.105,.19)));
      float stem=(1.0-smoothstep(.012,.03,abs(cell.x-cell.y*.22)))*(1.0-smoothstep(.20,.26,abs(cell.y)));
      return max(max(leafA,leafB),stem*.55);
    }
    return 1.0-smoothstep(.065,.11,length(cell));
  }
`;

// Painted details use the same lit fabric material, not floating decals or
// extra lights. Stable relaxed-cloth coordinates follow the animated mesh.
export function createClothMaterialDetail(material,kind){
  const uniforms={clothPattern:{value:0},clothCut:{value:0},clothAccent:{value:new THREE.Color()},clothStitch:{value:new THREE.Color()}};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute vec3 clothPoint;varying vec3 vClothPoint;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvClothPoint=clothPoint;');
    shader.fragmentShader=fabricShader+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 fabric=vClothPoint;
      vec2 fabricUV=vec2(atan(fabric.x,-fabric.z)*.12,fabric.y);
      float printMark=fabricMark(fabricUV);
      if(clothPattern>.5)diffuseColor.rgb=mix(diffuseColor.rgb*.94,clothAccent,printMark*.62);
      float front=1.0-smoothstep(-.09,-.035,fabric.z);
      ${kind==='shirt'?`
        float hem=clothBand(fabric.y,.619,.644);
        if(clothCut>2.5)diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,hem);
        if(clothCut>3.5){
          float pocket=clothRoundBox(fabric.xy-vec2(-.057,.91),vec2(.025,.030),.009);
          float seam=clothLine(abs(pocket),.0008)*front;
          float pocketTop=clothBand(fabric.y,.931,.936)*(1.0-smoothstep(.022,.025,abs(fabric.x+.057)))*front;
          diffuseColor.rgb=mix(diffuseColor.rgb,clothStitch,seam*.45);
          diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,pocketTop*.7);
        }
        if(abs(clothCut-1.0)<.1||clothCut>3.5){
          float placket=clothBand(fabric.y,.968,1.065)*(1.0-smoothstep(.007,.009,abs(fabric.x)))*front;
          diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,placket*.45);
          for(int i=0;i<3;i++){
            float button=1.0-smoothstep(.0024,.0035,length(fabric.xy-vec2(0.0,1.046-float(i)*.029)));
            diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,button*front);
          }
        }
      `:`
        // A small curved fly seam and rounded zipper pull, rather than a
        // deep crease shaped into the centre of the shorts.
        float flyX=.006+.003*smoothstep(.485,.535,fabric.y);
        float fly=clothLine(abs(fabric.x-flyX),.0008)*clothBand(fabric.y,.488,.608)*front;
        float flyBottom=clothLine(abs(length((fabric.xy-vec2(.001,.499))/vec2(1.0,1.15))-.008),.0007)*clothBand(fabric.y,.486,.499)*front;
        diffuseColor.rgb=mix(diffuseColor.rgb,clothStitch,max(fly,flyBottom)*.48);
        float pull=1.0-smoothstep(-.0002,.0006,clothRoundBox(fabric.xy-vec2(.002,.581),vec2(.0028,.007),.002));
        diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,pull*front*.8);
        if(clothCut>.5&&clothCut<1.5){
          float cuff=clothBand(fabric.y,.340,.375);
          diffuseColor.rgb=mix(diffuseColor.rgb,clothAccent,cuff);
          diffuseColor.rgb=mix(diffuseColor.rgb,clothStitch,clothLine(abs(fabric.y-.375),.0007)*.3);
        }
        if(clothCut>1.5){
          float pocketX=.112-.032*clamp((.607-fabric.y)/.076,0.0,1.0);
          float pocket=clothLine(abs(abs(fabric.x)-pocketX),.0009)*clothBand(fabric.y,.529,.607)*front;
          diffuseColor.rgb=mix(diffuseColor.rgb,clothStitch,pocket*.48);
        }
      `}`);
  };
  material.customProgramCacheKey=()=>`soft-golfer-fabric-${kind}-v1`;
  const controller={uniforms,apply(style){
    const pattern=kind==='shirt'?style.shirtPattern:style.shortsPattern;
    uniforms.clothPattern.value=Math.max(0,CLOTH_PATTERNS.indexOf(pattern));
    if(kind==='shirt'&&style.outfit==='striped'&&(!pattern||pattern==='solid'))uniforms.clothPattern.value=1;
    uniforms.clothCut.value=Math.max(0,(kind==='shirt'?SHIRT_CUTS:SHORTS_CUTS).indexOf(kind==='shirt'?style.outfit:style.pantsStyle));
    uniforms.clothAccent.value.copy(material.color).lerp(new THREE.Color('#f2e2ba'),.36);
    uniforms.clothStitch.value.copy(material.color).multiplyScalar(.54);
  }};
  material.userData.clothDetail=controller;return controller;
}
