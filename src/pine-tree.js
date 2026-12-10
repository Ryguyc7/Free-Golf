import * as THREE from 'three';
import {createBarkTexture} from './bark-material.js';

export const PINE_COLORS={shadow:'#1d4b54',needles:'#326d62',tips:'#508b66'};
export const PINE_BOUGHS=[
  {x:0,z:0,base:.98,radius:1.20,height:1.75},
  {x:-.035,z:.015,base:1.60,radius:1.04,height:1.71},
  {x:.025,z:-.025,base:2.25,radius:.85,height:1.65},
  {x:-.015,z:-.01,base:2.91,radius:.65,height:1.52},
  {x:.025,z:.01,base:3.59,radius:.44,height:1.35},
];

function boughGeometry(layer,index){
  const positions=[],colors=[],uv=[],indices=[],sides=48;
  const profile=[[0,.08],[.76,.015],[1,.065],[.91,.20],[.73,.39],[.50,.62],[.26,.82],[0,1]];
  const dark=new THREE.Color(PINE_COLORS.shadow),middle=new THREE.Color(PINE_COLORS.needles),light=new THREE.Color(PINE_COLORS.tips),color=new THREE.Color();
  for(let ring=0;ring<profile.length;ring++){
    const [radius,t]=profile[ring];
    for(let i=0;i<=sides;i++){
      const angle=i/sides*Math.PI*2;
      const uneven=1+.025*Math.sin(angle*5+index*1.8)+.018*Math.sin(angle*9-index)+(i%2?.014:-.014);
      const fringe=(.026*Math.sin(angle*11+index)+.018*(i%2?1:-1))*Math.pow(1-t,3);
      const y=layer.base+layer.height*t+(radius?fringe:0);
      positions.push(Math.cos(angle)*radius*layer.radius*uneven,y,Math.sin(angle)*radius*layer.radius*uneven);
      uv.push(i/sides,t);
      color.copy(dark).lerp(middle,.26+.50*y/4.94).lerp(light,Math.max(0,(y-2.4)/2.54)*.57);
      color.multiplyScalar((ring<2?.84:1)*(.98+.025*Math.sin(angle*4+index)));
      colors.push(color.r,color.g,color.b);
    }
    if(ring)for(let i=0;i<sides;i++){
      const a=(ring-1)*(sides+1)+i,b=a+1,c=a+sides+1,d=c+1;
      indices.push(a,c,b,b,c,d);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  // The duplicated UV seam shares its lighting, so it cannot read as a cut.
  const normal=new THREE.Vector3(),other=new THREE.Vector3(),normals=geometry.attributes.normal;
  for(let ring=0;ring<profile.length;ring++){
    const a=ring*(sides+1),b=a+sides;
    normal.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,normal.x,normal.y,normal.z);normals.setXYZ(b,normal.x,normal.y,normal.z);
  }
  return geometry;
}

function needleGeometry(){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,-.5,-.13,.025,-.14,.13,.025,-.14,-.10,.018,.24,.10,.018,.24,0,0,.5,
  ],3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array(18).fill(1),3));
  geometry.setIndex([0,1,2,1,3,2,2,3,4,3,5,4]);geometry.computeVertexNormals();return geometry;
}

export function createPineTree({scale=1.15}={}){
  const root=new THREE.Group();root.name='Layered blue-green pine';
  root.userData={referenceTree:true,variant:'pine',detail:'normal'};
  const bark=new THREE.MeshStandardMaterial({color:'#80664b',map:createBarkTexture(),vertexColors:true,roughness:1});
  const trunkGeometry=new THREE.CylinderGeometry(.022,.145,4.20,10,8);
  const trunkPoints=trunkGeometry.attributes.position;
  for(let i=0;i<trunkPoints.count;i++){
    const y=trunkPoints.getY(i)+2.06;
    trunkPoints.setXYZ(i,trunkPoints.getX(i)+.025*Math.sin(y*1.6),y,trunkPoints.getZ(i));
  }
  trunkGeometry.setAttribute('color',new THREE.Float32BufferAttribute(Array(trunkPoints.count*3).fill(1),3));
  trunkGeometry.computeVertexNormals();
  const trunk=new THREE.Mesh(trunkGeometry,bark);trunk.name='Slender branching trunk';trunk.castShadow=trunk.receiveShadow=true;root.add(trunk);
  const coreMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:1,
    emissive:PINE_COLORS.shadow,emissiveIntensity:.05});
  PINE_BOUGHS.forEach((layer,index)=>{
    const core=new THREE.Mesh(boughGeometry(layer,index),coreMaterial);core.name='Solid leafy canopy interior';
    core.position.set(layer.x,0,layer.z);core.castShadow=core.receiveShadow=true;root.add(core);
  });
  const material=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:1,side:THREE.DoubleSide,
    emissive:PINE_COLORS.shadow,emissiveIntensity:.035});
  const perLayer=192,count=perLayer*PINE_BOUGHS.length;
  const leaves=new THREE.InstancedMesh(needleGeometry(),material,count);leaves.name='Small individual tree leaves';leaves.receiveShadow=true;
  const canopyNormals=new Float32Array(count*3);
  leaves.geometry.setAttribute('leafCanopyNormal',new THREE.InstancedBufferAttribute(canopyNormals,3));
  let seed=0x70696e65;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const transform=new THREE.Object3D(),normal=new THREE.Vector3(),direction=new THREE.Vector3(),across=new THREE.Vector3(),basis=new THREE.Matrix4();
  const dark=new THREE.Color(PINE_COLORS.shadow),middle=new THREE.Color(PINE_COLORS.needles),light=new THREE.Color(PINE_COLORS.tips),color=new THREE.Color();
  PINE_BOUGHS.forEach((layer,tier)=>{
    for(let j=0;j<perLayer;j++){
      const angle=random()*Math.PI*2,t=j<perLayer*.63?.065+random()*.14:.20+random()*.50;
      const radius=layer.radius*(1.06-.98*t)*(1+.025*Math.sin(angle*5+tier*1.8));
      transform.position.set(layer.x+Math.cos(angle)*radius,layer.base+layer.height*t,layer.z+Math.sin(angle)*radius);
      direction.set(Math.cos(angle),-.30-random()*.32,Math.sin(angle)).normalize();
      across.set(Math.sin(angle),0,-Math.cos(angle));normal.crossVectors(direction,across).normalize();
      basis.makeBasis(across,normal,direction);transform.quaternion.setFromRotationMatrix(basis);
      transform.rotateZ((random()-.5)*.65);
      const length=.12+random()*.07;transform.scale.set(length*.55,length,length);transform.updateMatrix();
      const index=tier*perLayer+j;leaves.setMatrixAt(index,transform.matrix);
      const y=transform.position.y;
      color.copy(dark).lerp(middle,.26+.50*y/4.94).lerp(light,Math.max(0,(y-2.4)/2.54)*.57)
        .multiplyScalar(.88+random()*.06);leaves.setColorAt(index,color);
      canopyNormals.set([normal.x,normal.y,normal.z],index*3);
    }
  });
  leaves.instanceMatrix.needsUpdate=true;leaves.computeBoundingSphere();root.add(leaves);root.updateMatrixWorld(true);
  root.userData.model={bounds:new THREE.Box3().setFromObject(root),clumps:PINE_BOUGHS.map(layer=>({
    x:layer.x,y:layer.base+layer.height*.40,z:layer.z,rx:layer.radius*1.04,ry:layer.height*.62,rz:layer.radius*1.04,
  }))};
  const view=new THREE.Vector3();let opacity=1;
  root.userData.updateFoliage=(camera,dt=1/60)=>{
    camera.getWorldPosition(view);root.worldToLocal(view);
    const clearance=Math.min(...root.userData.model.clumps.map(c=>(Math.hypot((view.x-c.x)/c.rx,(view.y-c.y)/c.ry,(view.z-c.z)/c.rz)-1)*Math.min(c.rx,c.ry,c.rz)));
    const target=THREE.MathUtils.lerp(.18,1,THREE.MathUtils.smoothstep(clearance,-.22,-.04));
    opacity+=(target-opacity)*(1-Math.exp(-Math.min(dt,.1)*12));
    const transparent=opacity<.995;
    for(const finish of [material,coreMaterial])if(finish.transparent!==transparent){
      finish.transparent=transparent;finish.depthWrite=!transparent;finish.needsUpdate=true;
    }
    material.opacity=transparent?opacity:1;coreMaterial.opacity=transparent?0:1;
  };
  root.scale.setScalar(scale);return root;
}
