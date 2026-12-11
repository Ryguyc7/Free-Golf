import * as THREE from 'three';
import {TITLE_POND,TITLE_TEE} from './title-landscape.js';
import {createTeeBoxMarkers} from './tee-box-markers.js';
import {createBallTee} from './ball-tee.js';

// These are small, opaque scene meshes: no reflection camera or render target.
export function createTitleFeatures(terrain){
  const root=new THREE.Group();root.name='Opening pond and starting tee';
  const positions=[TITLE_POND.x,TITLE_POND.waterLevel,TITLE_POND.z],indices=[],segments=96,rings=10;
  for(let ring=1;ring<=rings;ring++)for(let i=0;i<segments;i++){
    const angle=i/segments*Math.PI*2,r=ring/rings*1.10*(1+.055*Math.sin(angle*3)+.035*Math.cos(angle*5));
    positions.push(TITLE_POND.x+Math.cos(angle)*TITLE_POND.rx*r,TITLE_POND.waterLevel,TITLE_POND.z+Math.sin(angle)*TITLE_POND.rz*r);
  }
  for(let i=0;i<segments;i++)indices.push(0,1+(i+1)%segments,1+i);
  for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
    const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;
    indices.push(a,b,c,b,d,c);
  }
  const waterGeometry=new THREE.BufferGeometry();waterGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  waterGeometry.setIndex(indices);waterGeometry.computeVertexNormals();
  const time={value:0},waterMaterial=new THREE.MeshStandardMaterial({color:'#379a99',roughness:.4,metalness:.12,emissive:'#154e54',emissiveIntensity:.16});
  waterMaterial.onBeforeCompile=shader=>{
    shader.uniforms.titleWaterTime=time;
    shader.vertexShader=`varying vec2 titleWaterXZ;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntitleWaterXZ=position.xz;');
    shader.fragmentShader=`varying vec2 titleWaterXZ;uniform float titleWaterTime;\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
      #include <color_fragment>
      float ripple=sin(titleWaterXZ.x*2.1+titleWaterXZ.y*.8+titleWaterTime*.7)
        *sin(titleWaterXZ.x*.4-titleWaterXZ.y*1.6+titleWaterTime*.45);
      diffuseColor.rgb*=1.0+ripple*.045;
    `);
  };
  waterMaterial.customProgramCacheKey=()=> 'opening-pond-ripples-v1';
  const pond=new THREE.Mesh(waterGeometry,waterMaterial);pond.name='Opening water feature';pond.receiveShadow=true;root.add(pond);

  const {width,length,corner:r,x,z}=TITLE_TEE,halfX=width/2,halfZ=length/2,shape=new THREE.Shape();
  shape.moveTo(-halfX+r,-halfZ);shape.lineTo(halfX-r,-halfZ);shape.quadraticCurveTo(halfX,-halfZ,halfX,-halfZ+r);
  shape.lineTo(halfX,halfZ-r);shape.quadraticCurveTo(halfX,halfZ,halfX-r,halfZ);
  shape.lineTo(-halfX+r,halfZ);shape.quadraticCurveTo(-halfX,halfZ,-halfX,halfZ-r);
  shape.lineTo(-halfX,-halfZ+r);shape.quadraticCurveTo(-halfX,-halfZ,-halfX+r,-halfZ);
  const padGeometry=new THREE.ShapeGeometry(shape,12);padGeometry.rotateX(-Math.PI/2);
  const padMaterial=new THREE.MeshStandardMaterial({color:'#7eae53',roughness:1});
  const pad=new THREE.Mesh(padGeometry,padMaterial);pad.name='Short-cut starting tee box';pad.position.set(x,.024,z);pad.receiveShadow=true;root.add(pad);
  root.add(createTeeBoxMarkers(terrain,TITLE_TEE));
  const tee=createBallTee();tee.position.set(x,.025,z);root.add(tee);
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.043,16,10),new THREE.MeshStandardMaterial({color:'#fff9e9',roughness:.68}));
  ball.name='Starting tee ball';ball.position.set(x,.158,z);ball.castShadow=true;root.add(ball);
  return {root,update(dt){time.value+=dt;}};
}
