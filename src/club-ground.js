import * as THREE from 'three';

export const CLUB_GROUND_CLEARANCE=.003;
export const CLUB_SWING_DEPTH=.012;
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// Cache the real head, shaft and grip bounds in the rigid club's frame.
// Ground clearance must include the sole, not just the head's origin.
export function createClubGrounding(rig){
  rig.root.updateMatrixWorld(true);
  const inverseRoot=rig.root.matrixWorld.clone().invert(),points=[];
  const corners=box=>{
    const result=[];
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])result.push(new THREE.Vector3(x,y,z));
    return result;
  };
  for(const part of [rig.head,rig.shaft,rig.grip]){
    const bounds=new THREE.Box3(),inversePart=part.matrixWorld.clone().invert();
    part.traverse(mesh=>{
      if(!mesh.isMesh||mesh.userData.collision===false)return;
      mesh.geometry.computeBoundingBox();
      const matrix=inversePart.clone().multiply(mesh.matrixWorld);
      for(const point of corners(mesh.geometry.boundingBox))bounds.expandByPoint(point.applyMatrix4(matrix));
    });
    const matrix=inverseRoot.clone().multiply(part.matrixWorld);
    for(const point of corners(bounds))points.push(point.applyMatrix4(matrix));
  }
  const world=new THREE.Vector3(),identity=new THREE.Matrix4();
  return {
    points,
    apply(pose,motion,terrain,parentMatrix=identity){
      const speed=Math.abs(motion.channels.angle.velocity);
      const swing=motion.held?smooth(.25,1.5,speed)*(1-smooth(.8,1.25,Math.abs(motion.swingAngle))):0;
      const allowance=CLUB_SWING_DEPTH*swing;
      let lift=-Infinity;
      for(const point of points){
        world.copy(point).applyQuaternion(pose.rotation).add(pose.head).applyMatrix4(parentMatrix);
        lift=Math.max(lift,terrain.height(world.x,world.z)+CLUB_GROUND_CLEARANCE-allowance-world.y);
      }
      // A soft maximum eases into clearance without changing angle, angular
      // velocity, spring energy or the face orientation.
      const feather=.012;
      lift=lift<=-feather?0:lift>=feather?lift:(lift+feather)**2/(4*feather);
      pose.groundLift=lift;pose.turfActive=allowance>.002;
      pose.head.y+=lift;pose.hand.y+=lift;
      return lift;
    },
  };
}
