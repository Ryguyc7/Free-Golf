import * as THREE from 'three';
import { finishGolfFlag } from './flag-finish.js';
import { attachFlagCloth } from './flag-attachment.js';

// Normalize the supplied asset around the pole, rather than the animated
// cloth bounds, so the visible flagstick matches the cup's collision shape.
export function prepareFlagModel(gltf,cup) {
  const model=gltf.scene;
  model.updateMatrixWorld(true);
  const meshes=[];model.traverse(node=>{if(node.isMesh)meshes.push(node);});
  const pole=meshes.filter(mesh=>!mesh.morphTargetInfluences).sort((a,b)=>{
    return new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3()).y-new THREE.Box3().setFromObject(a).getSize(new THREE.Vector3()).y;
  })[0];
  const cloth=meshes.find(mesh=>mesh.morphTargetInfluences);
  if(!pole||!cloth)throw new Error('The golf flag needs a pole and animated cloth.');
  finishGolfFlag(pole,cloth,cup.id??1);
  const poleBounds=new THREE.Box3().setFromObject(pole);
  const poleSize=poleBounds.getSize(new THREE.Vector3()),poleCentre=poleBounds.getCenter(new THREE.Vector3());
  const scale=cup.poleHeight/poleSize.y;
  const clothCentre=new THREE.Box3().setFromObject(cloth).getCenter(new THREE.Vector3());
  const heading=Math.atan2(-(clothCentre.z-poleCentre.z),clothCentre.x-poleCentre.x);
  const normalized=new THREE.Group();normalized.name='Normalized custom flag';
  normalized.scale.setScalar(scale);
  normalized.position.set(-poleCentre.x*scale,-poleBounds.min.y*scale,-poleCentre.z*scale);
  normalized.add(model);
  // This asset's cylinder is centred locally, allowing its radius to match
  // the existing pole collider without distorting the cloth or its animation.
  pole.scale.x*=cup.poleRadius/(poleSize.x*scale/2);
  pole.scale.z*=cup.poleRadius/(poleSize.z*scale/2);
  attachFlagCloth(pole,cloth);
  model.traverse(node=>{
    if(node.isMesh){node.castShadow=node.receiveShadow=true;node.frustumCulled=false;}
  });
  const root=new THREE.Group();root.name='Custom animated golf flag';root.add(normalized);
  const mixer=new THREE.AnimationMixer(model);
  for(const source of gltf.animations){
    const clip=source.clone();
    // The export starts its keys at 2.54s; remove that idle lead-in on every loop.
    const start=Math.min(...clip.tracks.map(track=>track.times[0]));
    for(const track of clip.tracks)track.shift(-start);
    clip.resetDuration();mixer.clipAction(clip).play();
  }
  const update=(dt,wind,orientation)=>{
    root.rotation.y=orientation-heading;
    mixer.timeScale=THREE.MathUtils.clamp(wind.speed/3,0,1.8);
    mixer.update(dt);
  };
  return {root,pole,cloth,mixer,update};
}
