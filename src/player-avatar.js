import * as THREE from 'three';
import { createSiegeStickGolfer } from './characters/siege-stick-golfer.js';
import { EYE_HEIGHT } from './club-pose.js';
import { createPlayerGolfBag } from './player-golf-bag.js';
import { createStickStyling, readStickStyle } from './characters/stick-style.js';
import { PLAYER_HEIGHT } from './player-proportions.js';
import { createAvatarKnockdown } from './player-knockdown.js';

export const PLAYER_AVATAR_HEIGHT=PLAYER_HEIGHT;

export function createPlayerAvatar(player,{isLocal=true,clubRigs,clubUnlocks,storage,impacts,id=player.uuid,impactEnabled}={}){
  const character=createSiegeStickGolfer({height:PLAYER_AVATAR_HEIGHT});
  if(storage===undefined)try{storage=globalThis.localStorage;}catch{}
  const styling=createStickStyling(character);styling.apply(readStickStyle(storage));
  const body=character.root;body.name='In-game golfer';body.position.z=.1;
  player.add(body);
  const bag=createPlayerGolfBag({clubRigs,clubUnlocks,strapBody:character.parts.body,strapSpace:player,
    strapSurfaces:[character.clothing.shirt,character.clothing.shorts]});player.add(bag.root);
  const worldClubs=new THREE.Group();worldClubs.name='Golfer club in external views';player.add(worldClubs);
  const copies=new Map(),bodyMaterials=new Set();
  body.traverse(node=>{if(node.isMesh){node.castShadow=node.receiveShadow=true;bodyMaterials.add(node.material);}});
  for(const material of Object.values(character.face?.materials??{}))bodyMaterials.add(material);
  bag.root.traverse(node=>{if(node.isMesh)for(const material of Array.isArray(node.material)?node.material:[node.material])bodyMaterials.add(material);});
  const cameraPosition=new THREE.Vector3(),eye=new THREE.Vector3(0,EYE_HEIGHT,0);
  const parentInverse=new THREE.Matrix4(),localClub=new THREE.Matrix4();
  const previousPosition=new THREE.Vector3(),worldPosition=new THREE.Vector3(),velocity=new THREE.Vector3(),facing=new THREE.Quaternion();
  let external=false,positionReady=false,previousYaw=player.rotation.y,equipmentAvailable=true;
  const knockdown=impacts?createAvatarKnockdown(player,character,bag,worldClubs,impacts.terrain):null;
  const avatar={body,worldClubs,character,bag,styling,knockdown,get external(){return external;},get equipmentAvailable(){return equipmentAvailable;},
    setEquipmentAvailable(value){equipmentAvailable=!!value;bag.available=equipmentAvailable;bag.root.visible=equipmentAvailable;if(!equipmentAvailable)worldClubs.visible=false;},
    update({camera,rig,clubId='driver',clubVisible=true,showWorldClub=true,dt=0,grounded=true,verticalSpeed=0,moving=true}){
    player.getWorldPosition(worldPosition);velocity.set(0,0,0);
    if(positionReady&&dt>0&&moving){
      velocity.subVectors(worldPosition,previousPosition);velocity.y=0;
      // Teleports and tee resets must not kick the legs into a sprint.
      if(velocity.length()/dt<=10){
        player.getWorldQuaternion(facing).invert();velocity.divideScalar(dt).applyQuaternion(facing);
      }else velocity.set(0,0,0);
    }
    previousPosition.copy(worldPosition);positionReady=true;
    character.updateLocomotion(dt,{x:knockdown?.active?0:velocity.x,z:knockdown?.active?0:velocity.z,grounded,verticalSpeed});
    const yaw=player.rotation.y,turn=positionReady&&dt>0?Math.atan2(Math.sin(yaw-previousYaw),Math.cos(yaw-previousYaw))/dt:0;
    previousYaw=yaw;
    bag.setHeldClub(bag.stowed?null:clubId);
    if(!bag.stowed&&!knockdown?.active)bag.update(dt,{gait:character.gait,turnRate:turn,verticalSpeed});
    knockdown?.apply();
    player.updateMatrixWorld(true);camera.getWorldPosition(cameraPosition);player.worldToLocal(cameraPosition);
    // Hide the body's color/depth at eye distance, but leave its shadow pass
    // enabled. Distance also handles the early drone/ball-follow transition.
    external=!isLocal||cameraPosition.distanceTo(eye)>1.1;
    for(const material of bodyMaterials){material.colorWrite=external;material.depthWrite=external&&!material.userData.flatFaceDecal;}
    if(bag.stowed)bag.root.traverse(node=>{if(node.isMesh)for(const material of Array.isArray(node.material)?node.material:[node.material]){material.colorWrite=true;material.depthWrite=true;}});
    parentInverse.copy(player.matrixWorld).invert();
    // Drone/follow hide the first-person club. Show a world copy at exactly
    // the same pose instead, without changing the swing or its collider.
    bag.root.visible=equipmentAvailable;
    worldClubs.visible=equipmentAvailable&&showWorldClub&&external&&!clubVisible&&!knockdown?.active;
    if(worldClubs.visible){
      if(!copies.has(rig)){
        const copy=rig.root.clone(true);copy.name='Held world club';worldClubs.add(copy);copies.set(rig,copy);
      }
      for(const [source,copy] of copies){
        copy.visible=source===rig;
        if(copy.visible){
          localClub.multiplyMatrices(parentInverse,rig.root.matrixWorld);
          localClub.decompose(copy.position,copy.quaternion,copy.scale);
        }
      }
    }
    worldClubs.updateMatrixWorld(true);
  }};
  avatar.unregisterImpacts=impacts?.register({id,player,avatar,enabled:impactEnabled});
  return avatar;
}
