import * as THREE from 'three';
import { createClubHead, orientClubHead } from './club-models.js';

export function clubShaftDirection(profile){
  const normalLie=THREE.MathUtils.degToRad(profile.head==='hockey'?55:profile.head==='driver'?58:profile.head==='putter'?66:profile.head==='wedge'?64:62);
  // Fit the shorter shafts to the compact golfer's waist.
  // Keep the head, hosel and collider on the same rigid shaft axis. The
  // narrow hockey blade needs a slightly more upright lie for clean contact.
  const gripRise=profile.head==='hockey'?.74:.70;
  const lie=Math.asin(Math.min(Math.sin(normalLie),gripRise/(.12+profile.length*.91)));
  return new THREE.Vector3(0,Math.sin(lie),Math.cos(lie));
}

export function clubGripOffset(profile){
  const direction=clubShaftDirection(profile);
  const loft=new THREE.Group();orientClubHead(loft,profile);
  return new THREE.Vector3(.015,0,.085).applyQuaternion(loft.quaternion)
    .addScaledVector(direction,.12+profile.length*.91);
}

// Build the shaft, grip and head once in a single rigid coordinate system.
// Swing, face and look rotations belong to root, never to individual parts.
export function createClubRig(profile, materials) {
  const root = new THREE.Group();
  const loft = new THREE.Group();
  orientClubHead(loft,profile);
  const direction = clubShaftDirection(profile);
  const localDirection = direction.clone().applyQuaternion(loft.quaternion.clone().invert());
  const head = createClubHead(profile,materials.metal,materials.dark,localDirection);
  head.quaternion.copy(loft.quaternion);
  const base = new THREE.Vector3(.015,0,.085).applyQuaternion(head.quaternion)
    .addScaledVector(direction,.12);
  const shaftMaterial=materials.shaft.clone();
  if(profile.head==='driver'){shaftMaterial.color.set('#41483e');shaftMaterial.roughness=.94;shaftMaterial.metalness=0;}
  const hockey=profile.head==='hockey';
  if(hockey){shaftMaterial.color.set('#b9945e');shaftMaterial.roughness=.95;shaftMaterial.metalness=0;}
  const shaft = new THREE.Mesh(hockey?new THREE.BoxGeometry(.020,profile.length,.027):new THREE.CylinderGeometry(.0068,.0105,profile.length,16),shaftMaterial);
  shaft.position.copy(base).addScaledVector(direction,profile.length*.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
  if(hockey){
    shaft.name='Wooden hockey shaft';
    const stripeMaterial=shaftMaterial.clone();stripeMaterial.color.set('#713e24');
    for(const x of [-.0102,.0102]){
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(.0005,profile.length*.78,.006),stripeMaterial);
      stripe.position.x=x;stripe.userData.collision=false;shaft.add(stripe);
    }
  }
  const gripLength=profile.length*.22;
  const gripMaterial=materials.rubber.clone();
  if(hockey){gripMaterial.color.set('#e9e0c8');gripMaterial.roughness=.95;gripMaterial.metalness=0;}
  const half=gripLength/2;
  const gripProfile=[[0,-half-.002],[.012,-half-.002],[.0155,-half+.002],[.020,half-.004],[.020,half+.002],[.017,half+.006],[0,half+.006]].map(([r,y])=>new THREE.Vector2(r,y));
  const grip = new THREE.Mesh(hockey?new THREE.BoxGeometry(.029,gripLength,.034):new THREE.LatheGeometry(gripProfile,16),gripMaterial);
  grip.position.copy(clubGripOffset(profile));
  grip.quaternion.copy(shaft.quaternion);
  const bands=hockey?6:4;
  const bandMaterial=gripMaterial.clone();bandMaterial.color.multiplyScalar(.91);
  for(let i=0;i<bands;i++) {
    const radius=.0155+.0045*i/(bands-1);
    const band = new THREE.Mesh(hockey?new THREE.BoxGeometry(.030,.0012,.035):new THREE.TorusGeometry(radius,.00035,3,16),hockey?gripMaterial:bandMaterial);
    if(!hockey)band.rotation.x=Math.PI/2;
    band.position.y=(-.40+i*.80/(bands-1))*gripLength;
    grip.add(band);
  }
  if(hockey){const cap=new THREE.Mesh(new THREE.BoxGeometry(.033,.007,.038),gripMaterial);cap.position.y=gripLength/2;grip.add(cap);}
  const trimMaterial=gripMaterial.clone();trimMaterial.color.set('#b5a27c');trimMaterial.metalness=0;trimMaterial.roughness=.95;
  const trim=new THREE.Mesh(new THREE.CylinderGeometry(.0165,.0165,.008,16),trimMaterial);
  trim.position.y=-gripLength/2+.006;grip.add(trim);
  root.add(head,shaft,grip);
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  return { root, head, shaft, grip };
}
