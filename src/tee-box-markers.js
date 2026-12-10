import * as THREE from 'three';
import { BALL_OFFSET_Z } from './physics.js';

export const TEE_BOX_FRONT=Object.freeze({x:-.85,z:BALL_OFFSET_Z});

export function createTeeBoxMarkers(terrain,tee=null){
  const root=new THREE.Group();root.name='Tee box markers';
  const radius=.15,geometry=new THREE.SphereGeometry(radius,16,10);
  geometry.translate(0,radius,0);
  const finish=new THREE.MeshStandardMaterial({color:'#cc3936',roughness:.62});
  const up=new THREE.Vector3(0,1,0);
  for(const side of [-1,1]){
    // The range runs toward -X: both markers belong in front of the ball,
    // across the tee's width, rather than one in front and one behind it.
    const yaw=tee?.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw);
    const x=tee?tee.x-.85*c+side*1.4*s:TEE_BOX_FRONT.x,z=tee?tee.z+.85*s+side*1.4*c:TEE_BOX_FRONT.z+side*1.4,surface=terrain.sample(x,z);
    const marker=new THREE.Mesh(geometry,finish);
    marker.name=side<0?'Left tee box marker':'Right tee box marker';
    marker.position.set(x,surface.height,z);
    marker.quaternion.setFromUnitVectors(up,new THREE.Vector3(surface.nx,surface.ny,surface.nz));
    marker.castShadow=marker.receiveShadow=true;root.add(marker);
  }
  return root;
}
