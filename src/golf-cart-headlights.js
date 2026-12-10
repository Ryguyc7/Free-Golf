import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function bezelGeometry(){
  const rounded=(path,w,h,r)=>{
    const x=w/2,y=h/2;
    path.moveTo(-x+r,-y);path.lineTo(x-r,-y);path.quadraticCurveTo(x,-y,x,-y+r);
    path.lineTo(x,y-r);path.quadraticCurveTo(x,y,x-r,y);path.lineTo(-x+r,y);
    path.quadraticCurveTo(-x,y,-x,y-r);path.lineTo(-x,-y+r);path.quadraticCurveTo(-x,-y,-x+r,-y);
    return path;
  };
  const shape=rounded(new THREE.Shape(),.215,.108,.027);
  shape.holes.push(rounded(new THREE.Path(),.187,.080,.021));
  return new THREE.ExtrudeGeometry(shape,{depth:.009,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:1,curveSegments:5});
}

export function createGolfCartHeadlights(chassis,{frame,metal}={}){
  const root=new THREE.Group();root.name='Automatic golf cart headlights';chassis.add(root);
  const housing=frame??new THREE.MeshStandardMaterial({color:'#26372f',roughness:.7});
  const rim=metal??new THREE.MeshStandardMaterial({color:'#b4b7a5',roughness:.38,metalness:.6});
  const reflector=new THREE.MeshStandardMaterial({color:'#a8aa9b',roughness:.27,metalness:.75});
  const bulb=new THREE.MeshStandardMaterial({color:'#e5dfc8',emissive:'#ffdfac',emissiveIntensity:0,roughness:.28});
  const glass=new THREE.MeshPhysicalMaterial({color:'#e9e3cf',roughness:.16,metalness:0,transparent:true,
    opacity:.27,depthWrite:false,clearcoat:1,clearcoatRoughness:.12,emissive:'#ffe6bc',emissiveIntensity:0});
  const lights=[],lenses=[];
  const add=(parent,geometry,material,name,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.set(x,y,z);
    mesh.castShadow=false;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  };
  for(const side of [-1,1]){
    const lamp=new THREE.Group();lamp.name=side<0?'Right recessed headlight':'Left recessed headlight';
    lamp.position.set(side*.275,.690-.55,1.060);lamp.rotation.x=-.50;root.add(lamp);
    add(lamp,new RoundedBoxGeometry(.237,.133,.045,2,.033),housing,'Headlight housing');
    add(lamp,bezelGeometry(),rim,'Rounded headlight bezel',0,0,.022);
    add(lamp,new RoundedBoxGeometry(.188,.080,.012,2,.022),reflector,'Inset reflector',0,0,.023);
    for(const x of [-.053,0,.053]){
      const led=add(lamp,new THREE.SphereGeometry(.017,12,8),bulb,'Warm projector',x,0,.034);led.scale.z=.42;
    }
    const lens=add(lamp,new RoundedBoxGeometry(.192,.084,.012,2,.023),glass,'Curved glass lens',0,0,.043);
    lens.renderOrder=2;lenses.push(lens);
    const light=new THREE.SpotLight('#ffe4b7',0,18,THREE.MathUtils.degToRad(25),.72,1.7);
    light.name='Headlight ground beam';light.position.set(side*.275,.16,1.11);
    // Aim the optics at the road independently of the sloping hood panel.
    light.target.position.set(side*.55,-.54,12.5);light.castShadow=true;
    light.shadow.mapSize.set(512,512);
    light.shadow.camera.near=.05;light.shadow.camera.far=18;
    light.shadow.bias=-.00006;light.shadow.normalBias=.008;
    light.shadow.radius=1.6;light.shadow.intensity=1;
    light.shadow.autoUpdate=false;light.shadow.needsUpdate=true;
    root.add(light,light.target);lights.push(light);
  }
  let amount=0,nearShadow=true;
  const position=new THREE.Vector3(),viewPosition=new THREE.Vector3();
  const updateShadows=camera=>{
    if(camera){
      camera.getWorldPosition(viewPosition);root.getWorldPosition(position);
      nearShadow=viewPosition.distanceToSquared(position)<(nearShadow?34:28)**2;
    }
    for(const light of lights){
      const enabled=amount>0&&nearShadow;
      if(enabled&&!light.shadow.autoUpdate)light.shadow.needsUpdate=true;
      light.shadow.autoUpdate=enabled;
    }
  };
  const setNightAmount=value=>{
    const t=THREE.MathUtils.smoothstep(Number.isFinite(value)?value:0,.22,.78);
    if(t===amount)return;
    amount=t;bulb.emissiveIntensity=t*4.5;glass.emissiveIntensity=t*.24;
    for(const light of lights)light.intensity=t*210;
    updateShadows();
  };
  return {root,lights,lenses,setNightAmount,updateShadows,get amount(){return amount;}};
}
