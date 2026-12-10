import * as THREE from 'three';

export function mirrorPlacement(sign,terrain){
  sign.updateWorldMatrix(true,false);
  const position=sign.localToWorld(new THREE.Vector3(-4.8,0,.12));position.y=terrain.height(position.x,position.z);
  return {position,quaternion:sign.getWorldQuaternion(new THREE.Quaternion())};
}
export function nearDressingMirror(root,position){
  root.updateWorldMatrix(true,false);
  const local=root.worldToLocal(position.clone());
  return local.z>.2&&local.z<2.5&&Math.abs(local.x)<1.4&&Math.abs(local.y)<1.2;
}
