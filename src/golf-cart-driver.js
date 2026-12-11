import * as THREE from 'three';
import {createSiegeStickGolfer} from './characters/siege-stick-golfer.js';
import {createStickStyling} from './characters/stick-style.js';
import {PLAYER_LEG_HEIGHT_LOSS} from './player-proportions.js';

export function createGolfCartDriver(style,chassis=null,{passenger=false}={}){
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),seat=new THREE.Group();
  seat.name=passenger?'Cart passenger':'Cart driver';seat.position.set(passenger?-.22:.22,-.27,-.27);seat.rotation.y=Math.PI;
  styling.apply(style);seat.add(character.root);chassis?.add(seat);
  const inverse=new THREE.Matrix4(),relative=new THREE.Matrix4();
  function fit(){
    let seatSurface=.2569,roof=1.2347;
    if(chassis){
      chassis.updateWorldMatrix(true,true);inverse.copy(chassis.matrixWorld).invert();
      const surfaces=(label,start)=>{
        const objects=[];chassis.traverse(part=>{if(part.isMesh&&(part.userData.parts?.includes(label)||part.name.includes('Pele')))objects.push(part);});
        const origin=chassis.localToWorld(new THREE.Vector3(seat.position.x,start,seat.position.z)),direction=new THREE.Vector3(0,-1,0).transformDirection(chassis.matrixWorld);
        return new THREE.Raycaster(origin,direction).intersectObjects(objects,false).map(hit=>hit.point.applyMatrix4(inverse).y);
      };
      seatSurface=surfaces('Rounded bench cushion',1.10)[0]??seatSurface;
      const roofSurfaces=surfaces('Rounded canopy',2.45).filter(y=>y>seatSurface+.5);
      if(roofSurfaces.length)roof=Math.min(...roofSurfaces);
    }
    // Leave a small allowance for the rounded skin beneath the seated shorts.
    seat.position.y=-.27+PLAYER_LEG_HEIGHT_LOSS+seatSurface-.2569+.012;
    character.updateLocomotion(1/60,{seated:true,seatedHeadDrop:.05});
    seat.updateWorldMatrix(true,true);let top=-Infinity;
    character.parts.head.traverseVisible(part=>{
      if(!part.isMesh)return;part.geometry.computeBoundingBox();
      relative.copy(part.matrixWorld);if(chassis)relative.premultiply(inverse);
      top=Math.max(top,part.geometry.boundingBox.clone().applyMatrix4(relative).max.y);
    });
    const drop=.05+Math.max(0,top-roof+.012);
    character.updateLocomotion(1/60,{seated:true,seatedHeadDrop:drop});
  }
  fit();return {character,styling,seat,fit};
}
