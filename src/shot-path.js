import * as THREE from 'three';

const pitchAxis=new THREE.Vector3(1,0,0);

// Reference only the depth motion inherent in the neutral circular swing.
// Wrist movement, an intentionally changed swing plane and body movement
// remain in the measured path; they must not be flattened into a straight hit.
export function neutralSwingTangent({axis,gripOffset,angle,viewTilt=0,point=null}){
  const view=new THREE.Quaternion().setFromAxisAngle(pitchAxis,viewTilt);
  const swing=new THREE.Quaternion().setFromAxisAngle(axis,angle).premultiply(view);
  const offset=(point?point.clone():new THREE.Vector3()).sub(gripOffset).applyQuaternion(swing);
  const carriedAxis=axis.clone().applyQuaternion(view);
  return new THREE.Vector3().crossVectors(carriedAxis,offset);
}

export function correctedSwingPath(velocity,bodyVelocity,tangent){
  const path=new THREE.Vector3(velocity.x,0,velocity.z);
  if(Math.abs(tangent.x)>1e-6){
    const angularSpeed=(velocity.x-bodyVelocity.x)/tangent.x;
    path.z-=tangent.z*angularSpeed;
  }
  return path;
}

export function golfSwingPath({contact,pose,fromAngle,toAngle,headRotation,playerRotation,bodyVelocity}){
  const inverse=playerRotation.clone().invert();
  const measured=contact.velocity.clone().applyQuaternion(inverse);
  const body=bodyVelocity.clone().applyQuaternion(inverse);
  const point=contact.forgiving?null:contact.localPoint.clone().applyQuaternion(headRotation);
  // Both measured velocities use a tick-wide chord, not an instantaneous
  // velocity at first touch. The reference therefore uses the angular midpoint.
  const tangent=neutralSwingTangent({axis:pose.swingAxis,gripOffset:pose.gripOffset,
    angle:(fromAngle+toAngle)*.5,viewTilt:pose.tilt+pose.lookCarry,point});
  return correctedSwingPath(measured,body,tangent).applyQuaternion(playerRotation);
}
