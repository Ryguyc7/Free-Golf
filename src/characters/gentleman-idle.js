import * as THREE from 'three';

export function createGentlemanIdle(character){
  const {root,parts}=character;
  parts.Hat.visible=false;
  const body=new THREE.Group();body.name='Gentleman breathing body';root.add(body);
  const hands=[parts['Left hand'],parts['Right hand']];
  for(const part of Object.values(parts))if(!hands.includes(part))body.add(part);
  const homes=hands.map(hand=>{
    const position=hand.position.clone();position.x=Math.sign(position.x)*1.16;
    hand.position.copy(position);return position;
  });
  const update=(time,reducedMotion=false)=>{
    // A slow breath expands from the feet. Clothes and facial features share
    // the same transform so their joins stay aligned throughout the cycle.
    const phase=time*Math.PI*2/4.4;
    const inhale=reducedMotion?0:(1-Math.cos(phase))*.5;
    body.scale.set(1+inhale*.006,1+inhale*.013,1+inhale*.008);
    const handRise=reducedMotion?0:(1-Math.cos(phase-.22))*.0075;
    hands.forEach((hand,index)=>{
      hand.position.copy(homes[index]);
      hand.position.x+=Math.sign(homes[index].x)*inhale*.007;
      hand.position.y+=handRise;
      hand.rotation.z=reducedMotion?0:Math.sign(homes[index].x)*Math.sin(phase-.22)*.012;
    });
  };
  update(0,true);
  return {body,update};
}
