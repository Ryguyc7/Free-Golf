import * as THREE from 'three';

function bakedGarment(source){
  source.parent?.updateWorldMatrix(true,true);source.updateWorldMatrix(true,false);source.skeleton?.update();
  const geometry=source.geometry.clone(),p=geometry.attributes.position,point=new THREE.Vector3();
  for(let i=0;i<p.count;i++){source.getVertexPosition(i,point);p.setXYZ(i,point.x,point.y,point.z);}
  geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');geometry.computeVertexNormals();
  // The player fabric has duplicated print seams. Keep the static copy just
  // as softly shaded rather than exposing its individual triangles.
  const normals=geometry.attributes.normal,sums=new Map(),keys=[];
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(',');keys.push(key);
    if(!sums.has(key))sums.set(key,new THREE.Vector3());sums.get(key).add(point.fromBufferAttribute(normals,i));
  }
  for(const normal of sums.values())normal.normalize();
  for(let i=0;i<p.count;i++){const normal=sums.get(keys[i]);normals.setXYZ(i,normal.x,normal.y,normal.z);}
  // Keep clothPoint unchanged: the exact player print, pockets and stitching
  // use these relaxed fabric coordinates, independently of display scale.
  const material=source.material.clone();material.onBeforeCompile=source.material.onBeforeCompile;
  material.customProgramCacheKey=source.material.customProgramCacheKey;
  const mesh=new THREE.Mesh(geometry,material);mesh.name=source.name;mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData.sourceGarment=source;
  return mesh;
}

function clear(group){
  group.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});group.clear();
}

export function updateRackClothes(shirtRoot,shortsRoot,clothing){
  if(!clothing)return;
  for(const [root,source,height] of [[shirtRoot,clothing.shirt,.64],[shortsRoot,clothing.shorts,.39]]){
    const key=source.geometry.uuid+(root===shirtRoot?String(clothing.collar.visible):'');
    if(root.userData.garmentKey===key){
      root.traverse(part=>{if(part.isMesh)part.material.color.copy(part.userData.sourceGarment.material.color);});continue;
    }
    clear(root);
    root.userData.garmentKey=key;
    const mesh=bakedGarment(source);root.add(mesh);
    mesh.geometry.computeBoundingBox();const bounds=mesh.geometry.boundingBox,centre=bounds.getCenter(new THREE.Vector3());
    const scale=height/(bounds.max.y-bounds.min.y);
    const fit=new THREE.Group();fit.name='Static player garment display';root.remove(mesh);fit.add(mesh);root.add(fit);
    mesh.position.set(-centre.x,-bounds.min.y,-centre.z);fit.scale.setScalar(scale);fit.rotation.y=Math.PI;
    if(root===shirtRoot&&clothing.collar.visible)clothing.collar.traverse(part=>{
      if(!part.isMesh)return;const collar=bakedGarment(part);collar.position.copy(mesh.position);fit.add(collar);
    });
  }
}
