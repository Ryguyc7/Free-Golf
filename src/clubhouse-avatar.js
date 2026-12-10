import * as THREE from 'three';
import { createGentlemanGolfer } from './characters/gentleman-golfer.js';
import { createCharacterStyling } from './characters/character-style.js';

// Share the preview's texture assets, but give the player's body its own materials.
export function createClubhouseAvatar(preview,{reducedMotion=false}={}){
  const materials=preview.materials;
  const character=createGentlemanGolfer({scale:.75,textures:{
    tweed:materials.tweed.map,tweedNormal:materials.tweed.normalMap,
    knit:materials.knit.map,knitNormal:materials.knit.normalMap,
  }});
  const root=new THREE.Group();root.name='Your first-person clubhouse golfer';
  root.add(character.root);character.root.rotation.y=Math.PI;character.root.position.z=.16;
  const styling=createCharacterStyling(character);
  const visibleParts=new Set(['Brown base','Knitted vest','Shirt collar','Vest V trim','Bow tie','Shirt button','Left hand','Right hand']);
  // Keep the torso in the shadow pass without drawing it over the view when
  // looking down. Hands keep their normal material and remain visible.
  for(const name of visibleParts){
    if(name.endsWith(' hand'))continue;
    character.parts[name].traverse(node=>{
      if(!node.isMesh)return;
      node.material.colorWrite=false;node.material.depthWrite=false;
    });
  }
  for(const side of [-1,1])character.parts[`${side<0?'Left':'Right'} hand`].position.set(side*.71,1.42,.62);
  let stride=0;
  return {root,character,apply(style){
    styling.apply(style);
    for(const [name,part] of Object.entries(character.parts))part.visible=visibleParts.has(name);
  },update(position,yaw,dt,moving,visible){
    root.visible=visible;root.position.set(position.x,0,position.z);root.rotation.y=yaw;
    stride+=moving?Math.min(dt,.05)*9:0;
    const bob=moving&&!reducedMotion?Math.sin(stride)*.018:0;
    character.root.position.y=THREE.MathUtils.damp(character.root.position.y,bob,12,dt);
    for(const side of [-1,1])character.parts[`${side<0?'Left':'Right'} hand`].position.z=THREE.MathUtils.damp(
      character.parts[`${side<0?'Left':'Right'} hand`].position.z,.62+(moving&&!reducedMotion?Math.sin(stride+side)*.08:0),12,dt);
  }};
}
