import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CLUBS} from './physics.js';
import {createClubRig,clubShaftDirection} from './club-rig.js';
import {createClubMaterials} from './club-materials.js';

export function createWallClubRack(){
  const root=new THREE.Group();root.name='Wall-mounted golf club rack';
  const wood=new THREE.MeshStandardMaterial({color:'#79583b',roughness:.94});
  const pegMaterial=new THREE.MeshStandardMaterial({color:'#baa17a',roughness:.91});
  for(const y of [1.25,1.50]){
    const rail=new THREE.Mesh(new RoundedBoxGeometry(.89,.085,.055,3,.016),wood);
    rail.name='Rounded wooden club rail';rail.position.set(0,y,0);rail.castShadow=rail.receiveShadow=true;root.add(rail);
  }
  const materials=createClubMaterials(),batches=new Map(),discardGeometry=new Set(),discardMaterial=new Set(Object.values(materials));
  root.userData.clubs=[];
  for(const [index,id] of ['driver','wedge','putter'].entries()){
    const rig=createClubRig(CLUBS[id],materials),x=(index-1)*.27;
    rig.root.quaternion.setFromUnitVectors(clubShaftDirection(CLUBS[id]),new THREE.Vector3(0,-1,0));
    rig.root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2));
    rig.root.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(rig.root),size=bounds.getSize(new THREE.Vector3());
    const scale=Math.min(.95,.235/size.x);rig.root.scale.setScalar(scale);
    rig.root.position.set(x-(bounds.min.x+bounds.max.x)*scale/2,1.68-bounds.max.y*scale,.17);
    rig.root.updateMatrixWorld(true);
    const fitted=new THREE.Box3().setFromObject(rig.root);
    root.userData.clubs.push({id,min:fitted.min.toArray(),max:fitted.max.toArray()});
    // Bake static club details into material batches. There are no club
    // animations or separate groove/grip-ring draws on this display.
    rig.root.traverse(part=>{
      if(!part.isMesh)return;
      const source=part.geometry,material=part.material;
      discardGeometry.add(source);discardMaterial.add(material);
      const geometry=source.index?source.toNonIndexed():source.clone();geometry.applyMatrix4(part.matrixWorld);
      for(const attribute of Object.keys(geometry.attributes))if(!['position','normal'].includes(attribute))geometry.deleteAttribute(attribute);
      const key=[material.color.getHexString(),material.roughness,material.metalness].join('/');
      if(!batches.has(key))batches.set(key,{material:material.clone(),geometries:[]});
      batches.get(key).geometries.push(geometry);
    });
    const shaft=rig.shaft.getWorldPosition(new THREE.Vector3());
    for(const y of [1.25,1.50]){
      const depth=Math.max(.08,shaft.z);
      const peg=new THREE.Mesh(new THREE.CylinderGeometry(.014,.018,depth,10),pegMaterial);
      peg.name='Rounded club retaining peg';peg.rotation.x=Math.PI/2;peg.position.set(shaft.x,y,depth/2);peg.castShadow=true;root.add(peg);
      const clip=new THREE.Mesh(new THREE.TorusGeometry(.020,.005,6,14,Math.PI*1.5),pegMaterial);
      clip.name='Soft round shaft clip';clip.rotation.x=Math.PI/2;clip.position.set(shaft.x,y,shaft.z);clip.castShadow=true;root.add(clip);
    }
  }
  for(const {material,geometries} of batches.values()){
    const mesh=new THREE.Mesh(mergeGeometries(geometries),material);mesh.name='Static wall club details';mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
    for(const geometry of geometries)geometry.dispose();
  }
  for(const resource of [...discardGeometry,...discardMaterial])resource.dispose();
  return root;
}
