import * as THREE from 'three';
import { createGolferHats } from './golfer-hats.js';

export function createGolferHeadAccessories(head){
  const radius=head.geometry.parameters.radius,root=new THREE.Group();root.name='Golfer ears';head.add(root);
  const earGeometry=new THREE.SphereGeometry(1,16,12);
  for(const side of [-1,1]){
    const ear=new THREE.Mesh(earGeometry,head.material);ear.name=side<0?'Left ear':'Right ear';
    ear.position.set(side*radius*.975,-radius*.04,radius*.035);ear.scale.set(radius*.19,radius*.25,radius*.145);ear.rotation.z=side*-.12;root.add(ear);
  }
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  const hats=createGolferHats(head);
  return {root,hats,styles:hats.styles,apply:style=>hats.apply(style)};
}
