import * as THREE from 'three';

// Canopy cores use .82-scale perturbed ico spheres. A .70-scale ellipsoid
// stays safely inside their smallest triangulated surface. Erode that volume
// by the whole leaf's bounding sphere before classifying a leaf as hidden.
export function leafBuriedInCanopy(position,radius,clumps){
  return clumps.some(c=>{
    const inset=.70-radius/Math.min(c.rx,c.ry,c.rz);
    return inset>0&&Math.hypot((position.x-c.x)/(c.rx*inset),
      (position.y-c.y)/(c.ry*inset),(position.z-c.z)/(c.rz*inset))<1;
  });
}

export function createOuterLeafShell(leaves,clumps){
  leaves.geometry.computeBoundingSphere();
  const leafBounds=leaves.geometry.boundingSphere,matrix=new THREE.Matrix4(),sphere=new THREE.Sphere();
  const sourceIndices=[];
  for(let index=0;index<leaves.count;index++){
    leaves.getMatrixAt(index,matrix);sphere.copy(leafBounds).applyMatrix4(matrix);
    if(!leafBuriedInCanopy(sphere.center,sphere.radius,clumps))sourceIndices.push(index);
  }
  const geometry=leaves.geometry.clone(),matrices=new Float32Array(sourceIndices.length*16),colors=new Float32Array(sourceIndices.length*3);
  const normals=new Float32Array(sourceIndices.length*3),sourceNormals=leaves.geometry.attributes.leafCanopyNormal.array;
  sourceIndices.forEach((index,slot)=>{
    matrices.set(leaves.instanceMatrix.array.subarray(index*16,index*16+16),slot*16);
    colors.set(leaves.instanceColor.array.subarray(index*3,index*3+3),slot*3);
    normals.set(sourceNormals.subarray(index*3,index*3+3),slot*3);
  });
  geometry.setAttribute('leafCanopyNormal',new THREE.InstancedBufferAttribute(normals,3));
  return {geometry,instanceMatrix:new THREE.InstancedBufferAttribute(matrices,16),
    instanceColor:new THREE.InstancedBufferAttribute(colors,3),count:sourceIndices.length,sourceIndices};
}

export function leafBuffers(leaves){
  return {geometry:leaves.geometry,instanceMatrix:leaves.instanceMatrix,instanceColor:leaves.instanceColor,count:leaves.count};
}

export function applyLeafBuffers(leaves,buffers){
  leaves.geometry=buffers.geometry;leaves.instanceMatrix=buffers.instanceMatrix;
  leaves.instanceColor=buffers.instanceColor;leaves.count=buffers.count;
}
