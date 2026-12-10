import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { createMenuSign } from './menu-sign.js';
import { EYE_HEIGHT } from './club-pose.js';

export function openingTeeSignView(sign,terrain){
  sign.updateWorldMatrix(true,true);
  const logo=sign.getObjectByName('Free Golf logo');
  const target=logo.getWorldPosition(new THREE.Vector3());
  const front=new THREE.Vector3(0,0,1).transformDirection(sign.matrixWorld);
  const position=target.clone().addScaledVector(front,4.75);
  position.y=terrain.height(position.x,position.z);
  const direction=target.clone().sub(position);direction.y-=EYE_HEIGHT;
  return {position,yaw:Math.atan2(-direction.x,-direction.z),
    pitch:Math.atan2(direction.y,Math.hypot(direction.x,direction.z))-.12};
}

export function applyOpeningTeeSignView(sign,terrain,player,camera){
  if(!sign)return null;
  const view=openingTeeSignView(sign,terrain);
  player.position.copy(view.position);player.rotation.set(0,view.yaw,0);
  camera.position.set(0,EYE_HEIGHT,0);camera.rotation.set(view.pitch,0,0);
  player.updateMatrixWorld(true);
  return view;
}

// Behind the tee, facing back toward the ball and the playable island.
export function createTeeTitleSign(scene,terrain){
  const sign=createMenuSign(scene);
  sign.name='Free Golf tee sign';
  sign.position.set(8.5,terrain.height(8.5,-1.25),-1.25);
  sign.rotation.y=-Math.PI/2;
  sign.scale.setScalar(.7);
  const logo=new THREE.TextureLoader().load(publicAsset('images/free-golf-logo.png'));
  logo.colorSpace=THREE.SRGBColorSpace;
  logo.repeat.set(1140/1254,760/1254);
  logo.offset.set(45/1254,(1254-1045)/1254);
  const label=new THREE.Mesh(new THREE.PlaneGeometry(4.8,3.2),new THREE.MeshStandardMaterial({
    map:logo,transparent:true,alphaTest:.02,roughness:1,depthWrite:false,
    emissive:'#ffffff',emissiveMap:logo,emissiveIntensity:.08,
  }));
  label.name='Free Golf logo';label.position.set(0,2.2725,.115);
  sign.add(label);
  return sign;
}
