import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCloudLayout } from './cloud-layout.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function softUnion(a,b,radius){
  const blend=clamp(.5+.5*(b-a)/radius,0,1);
  return b+(a-b)*blend-radius*blend*(1-blend);
}

// Sculpt one joined surface per cloud. Overlapping transparent spheres make
// dark seams and separate rock-like lumps; the fused silhouette avoids those.
const cloudTypes=[
  {name:'Puffy cumulus',size:32,height:72,opacity:.74,puffs:[
    [-.48,-.08,.02,.39,.20,.28],
    [0,-.05,0,.56,.24,.34],
    [.48,-.08,-.015,.37,.19,.27],
    [-.22,.13,-.025,.33,.33,.29],
    [.19,.17,.015,.30,.30,.27],
  ]},
  {name:'Billowing cumulus',size:34,height:100,opacity:.77,puffs:[
    [-.45,-.10,0,.40,.23,.32],
    [0,-.05,0,.55,.28,.39],
    [.43,-.08,.02,.40,.24,.32],
    [-.24,.18,-.03,.37,.38,.33],
    [.18,.28,.02,.36,.47,.34],
    [.05,.52,-.01,.27,.30,.26],
  ]},
  {name:'Layered cloud bank',size:40,height:60,opacity:.65,puffs:[
    [-.78,-.04,0,.35,.16,.27],
    [-.37,-.02,.02,.46,.21,.35],
    [.12,0,0,.52,.22,.37],
    [.64,-.03,-.01,.44,.18,.29],
    [-.22,.10,-.04,.35,.23,.30],
    [.40,.08,.03,.33,.20,.29],
  ]},
  {name:'High wispy cloud',size:47,height:154,opacity:.43,puffs:[
    [-.81,-.015,0,.35,.12,.22],
    [-.37,0,.02,.48,.16,.29],
    [.12,.015,0,.53,.17,.30],
    [.65,.045,-.02,.44,.14,.25],
    [.95,.08,-.035,.29,.11,.19],
  ]},
];

function cloudGeometry(type,variant){
  const puffs=type.puffs.map((puff,index)=>{
    const result=[...puff];
    result[0]+=.035*Math.sin(variant*2.3+index*3.7);
    result[1]+=.018*Math.cos(variant*3.1+index*2.1);
    result[2]+=.04*Math.sin(variant+index*1.9);
    return result;
  });
  const field=point=>{
    let distance=10;
    for(const [x,y,z,rx,ry,rz] of puffs){
      const ellipsoid=(Math.hypot((point.x-x)/rx,(point.y-y)/ry,(point.z-z)/rz)-1)*Math.min(rx,ry,rz);
      distance=softUnion(distance,ellipsoid,.13);
    }
    // Round the transition into the flatter underside instead of cutting a
    // sharp rim where the bottom plane meets the puffs.
    return -softUnion(-distance,point.y+.275,.065);
  };
  const geometry=new THREE.IcosahedronGeometry(1,6),vertices=geometry.attributes.position;
  const direction=new THREE.Vector3(),point=new THREE.Vector3();
  for(let i=0;i<vertices.count;i++){
    direction.fromBufferAttribute(vertices,i).normalize();
    let low=0,high=1.7;
    for(let pass=0;pass<15;pass++){
      const middle=(low+high)/2;point.copy(direction).multiplyScalar(middle);
      if(field(point)<0)low=middle;else high=middle;
    }
    point.copy(direction).multiplyScalar((low+high)/2);vertices.setXYZ(i,point.x,point.y,point.z);
  }
  geometry.deleteAttribute('normal');geometry.deleteAttribute('uv');
  const joined=mergeVertices(geometry,1e-4);geometry.dispose();joined.computeVertexNormals();
  return joined;
}

export function createClouds(sunDirection){
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,fog:false,
    uniforms:{
      sunDirection:{value:sunDirection.clone()},
      topColor:{value:new THREE.Color('#fff8ef')},
      baseColor:{value:new THREE.Color('#ddd8e9')},
      sunlight:{value:new THREE.Color('#ffe8d2')},
      opacity:{value:.74},
    },
    vertexShader:`varying vec3 cloudNormal,cloudWorld;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.0);
        cloudWorld=world.xyz;
        cloudNormal=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`varying vec3 cloudNormal,cloudWorld;
      uniform vec3 sunDirection,topColor,baseColor,sunlight;
      uniform float opacity;
      void main(){
        vec3 smoothNormal=normalize(cloudNormal);
        vec3 facetNormal=normalize(cross(dFdx(cloudWorld),dFdy(cloudWorld)));
        vec3 normal=normalize(mix(smoothNormal,facetNormal,.08));
        float upper=smoothstep(-.55,.7,normal.y);
        vec3 color=mix(baseColor,topColor,upper);
        color=mix(color,sunlight,max(0.0,dot(normal,sunDirection))*.13);
        float facing=max(0.0,dot(smoothNormal,normalize(cameraPosition-cloudWorld)));
        float alpha=opacity*mix(.32,1.0,smoothstep(.02,.46,facing));
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const families=cloudTypes.map(type=>{
    const shading=material.clone();shading.uniforms.opacity.value=type.opacity;
    const geometries=Array.from({length:3},(_,index)=>cloudGeometry(type,index));
    const radius=Math.max(...geometries.map(geometry=>{
      geometry.computeBoundingSphere();return geometry.boundingSphere.center.length()+geometry.boundingSphere.radius;
    }));
    return {type,material:shading,geometries,radius};
  });
  material.dispose();
  const layout=createCloudLayout(families.map(({type,radius})=>({...type,radius})));
  return layout.map(placement=>{
    const family=families[placement.family],{type,geometries}=family;
    const cloud=new THREE.Mesh(geometries[placement.variant],family.material);
    cloud.name=type.name;
    cloud.position.set(placement.x,placement.y,placement.z);
    cloud.rotation.set(...placement.rotation);cloud.scale.set(...placement.scale);
    cloud.renderOrder=-90;
    cloud.userData.origin=cloud.position.clone();cloud.userData.phase=placement.phase;
    cloud.userData.clearanceRadius=placement.radius;
    cloud.userData.angularRadius=placement.angularRadius;
    cloud.userData.weatherFade=THREE.MathUtils.smoothstep(cloud.position.y,-30,35);
    cloud.onBeforeRender=()=>{
      cloud.material.uniforms.opacity.value=type.opacity*cloud.userData.weatherFade;
      cloud.material.uniformsNeedUpdate=true;
    };
    return cloud;
  });
}
