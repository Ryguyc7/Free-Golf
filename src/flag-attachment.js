import * as THREE from 'three';

// Close the export's cloth/pole gap, then pin the hoist in every morph target.
// The rest of the cloth keeps its original animation and printed UV layout.
export function attachFlagCloth(pole,cloth){
  pole.updateWorldMatrix(true,false);cloth.updateWorldMatrix(true,false);
  const geometry=cloth.geometry,positions=geometry.attributes.position,uvs=geometry.attributes.uv;
  const hoist=[];for(let i=0;i<positions.count;i++)if(uvs.getX(i)<1e-6)hoist.push(i);
  if(!hoist.length)throw new Error('Animated flag has no hoist edge to attach.');
  const bounds=new THREE.Box3().setFromObject(pole),axis=bounds.getCenter(new THREE.Vector3());
  const radius=Math.min(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)*.35;
  const edgeCentre=new THREE.Vector3(),clothCentre=new THREE.Vector3(),point=new THREE.Vector3();
  for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i).applyMatrix4(cloth.matrixWorld);clothCentre.add(point);
  }
  clothCentre.divideScalar(positions.count);
  for(const index of hoist)edgeCentre.add(point.fromBufferAttribute(positions,index).applyMatrix4(cloth.matrixWorld));
  edgeCentre.divideScalar(hoist.length);
  const direction=clothCentre.clone().sub(edgeCentre);direction.y=0;direction.normalize();
  const anchor=axis.clone().addScaledVector(direction,radius);
  const shift=new THREE.Vector3(anchor.x-edgeCentre.x,0,anchor.z-edgeCentre.z);
  const inverse=cloth.matrixWorld.clone().invert();
  const localShift=shift.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(inverse));
  for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i).add(localShift);positions.setXYZ(i,point.x,point.y,point.z);
  }
  for(const index of hoist){
    point.fromBufferAttribute(positions,index).applyMatrix4(cloth.matrixWorld);
    point.x=anchor.x;point.z=anchor.z;point.applyMatrix4(inverse);
    positions.setXYZ(index,point.x,point.y,point.z);
    for(const morph of geometry.morphAttributes.position??[]){
      if(geometry.morphTargetsRelative)morph.setXYZ(index,0,0,0);
      else morph.setXYZ(index,point.x,point.y,point.z);
    }
  }
  positions.needsUpdate=true;
  for(const morph of geometry.morphAttributes.position??[])morph.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
}
