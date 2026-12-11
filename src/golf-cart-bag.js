import * as THREE from 'three';

// Keep the actual worn bag and inventory together on the sprung rear rack.
export function createGolfCartBagStowage(bag,chassis,{passenger=false}={}){
  const holder=new THREE.Group();holder.name='Rear golf bag rack';
  // +X is the left side when viewing this +Z-facing cart from behind.
  holder.position.set(passenger?-.23:.23,-.12,-1.40);holder.rotation.y=Math.PI/2;chassis.add(holder);
  chassis.updateWorldMatrix(true,true);
  const origin=chassis.localToWorld(new THREE.Vector3(holder.position.x,.12,holder.position.z));
  const down=new THREE.Vector3(0,-1,0).transformDirection(chassis.matrixWorld);
  const deck=new THREE.Raycaster(origin,down,0,.5).intersectObject(chassis,true)[0];
  if(deck)holder.position.y=chassis.worldToLocal(deck.point.clone()).y+.012;
  let saved=null;
  return {holder,get stowed(){return saved!==null;},setPassenger(value){holder.position.x=value?-.23:.23;},stow(){
    if(saved||bag.available===false)return false;
    const strap=bag.root.getObjectByName('Carrying strap');
    saved={parent:bag.root.parent,position:bag.root.position.clone(),rotation:bag.root.quaternion.clone(),scale:bag.root.scale.clone(),
      visible:bag.root.visible,strap,strapVisible:strap?.visible,clubs:[...bag.clubs.values()].map(club=>[club,club.visible])};
    holder.add(bag.root);bag.root.position.set(0,0,0);bag.root.quaternion.identity();bag.root.scale.setScalar(1);
    bag.stowed=true;bag.root.visible=true;bag.setHeldClub(null);
    // Tuck the shoulder strap away while the bag is secured in the rack.
    if(strap)strap.visible=false;
    return true;
  },restore(){
    if(!saved)return false;
    saved.parent?.add(bag.root);bag.root.position.copy(saved.position);bag.root.quaternion.copy(saved.rotation);bag.root.scale.copy(saved.scale);
    bag.root.visible=saved.visible;if(saved.strap)saved.strap.visible=saved.strapVisible;
    for(const [club,visible] of saved.clubs)club.visible=visible;
    bag.stowed=false;saved=null;return true;
  }};
}
