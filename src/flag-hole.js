import * as THREE from 'three';
import { CUP } from './cup.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareFlagModel } from './flag-model.js';
import { redrawFlagLabel, smoothFlagLabelTexture } from './flag-labels.js';
import { FlagstickTransition, createFlagstickFade } from './flagstick-transition.js';
import { createCupInterior } from './cup-interior.js';

const flagAssets=new Map();

export function createFlagHole(cup = CUP) {
  const root=new THREE.Group();root.name='Flag and cup';root.position.set(cup.x,cup.y??0,cup.z);
  const flagstick=new THREE.Group();flagstick.name='Liftable flagstick';root.add(flagstick);
  const metal=new THREE.MeshStandardMaterial({color:'#f3f0dd',metalness:.05,roughness:.62});
  const dark=new THREE.MeshStandardMaterial({color:'#20332e',roughness:.72});
  const fallbackParts=[];
  const addFlagstick=part=>{fallbackParts.push(part);flagstick.add(part);};
  // Continue the shaft through the opening while the flagstick is in place.
  const buriedStem=new THREE.Mesh(new THREE.CylinderGeometry(cup.poleRadius+.003,cup.poleRadius+.003,cup.depth,12),metal);
  buriedStem.name='Flagstick inside cup';buriedStem.position.y=-cup.depth/2;
  buriedStem.castShadow=true;flagstick.add(buriedStem);
  for(let i=0;i<7;i++){
    const height=cup.poleHeight/7;
    const bottom=cup.poleRadius+.003*(1-i/7),top=cup.poleRadius+.003*(1-(i+1)/7);
    const segment=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,height,12),i%2?dark:metal);
    segment.position.y=(i+.5)*height;segment.castShadow=true;addFlagstick(segment);
  }
  const finial=new THREE.Mesh(new THREE.SphereGeometry(.029,12,6),metal);
  finial.scale.y=.7;finial.position.y=cup.poleHeight+.015;finial.castShadow=true;addFlagstick(finial);

  root.add(createCupInterior(cup));

  const flagCanvas=document.createElement('canvas');flagCanvas.width=512;flagCanvas.height=288;
  const ctx=flagCanvas.getContext('2d');
  const texture=smoothFlagLabelTexture(new THREE.CanvasTexture(flagCanvas));
  redrawFlagLabel(font=>{
    ctx.fillStyle='#d84232';ctx.fillRect(0,0,512,288);
    ctx.fillStyle='#eb5945';ctx.fillRect(12,5,500,4);ctx.fillRect(12,279,500,4);
    ctx.fillStyle='#f5eed7';ctx.fillRect(0,0,12,288);
    ctx.fillStyle='#fff8e6';ctx.font=font;ctx.textAlign='center';ctx.fillText(String(cup.id??1),270,210);
    texture.needsUpdate=true;
  },180,cup.id??1);
  if(cup.id&&cup.showBadge!==false){
    const badgeCanvas=document.createElement('canvas');badgeCanvas.width=badgeCanvas.height=512;
    const badgeContext=badgeCanvas.getContext('2d');
    const badgeTexture=smoothFlagLabelTexture(new THREE.CanvasTexture(badgeCanvas));
    redrawFlagLabel(font=>{
      badgeContext.clearRect(0,0,512,512);
      badgeContext.fillStyle='#204c32';badgeContext.beginPath();badgeContext.arc(256,256,236,0,Math.PI*2);badgeContext.fill();
      badgeContext.fillStyle='#fff6d8';badgeContext.font=font;badgeContext.textAlign='center';badgeContext.textBaseline='middle';
      badgeContext.fillText(String(cup.id),256,268);badgeTexture.needsUpdate=true;
    },328,cup.id);
    const badge=new THREE.Sprite(new THREE.SpriteMaterial({map:badgeTexture,toneMapped:false}));
    badge.position.y=cup.poleHeight+.25;badge.scale.setScalar(.45);flagstick.add(badge);
  }
  const flagWidth=.87,flagHeight=.52;
  const geometry=new THREE.PlaneGeometry(flagWidth,flagHeight,16,8);
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const flag=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,roughness:1,metalness:0}));
  flag.name='Red number flag';flag.castShadow=true;flag.receiveShadow=true;flag.frustumCulled=false;
  flag.position.set(cup.poleRadius+.005,cup.poleHeight-.36,0);
  const flagPivot=new THREE.Group();flagPivot.add(flag);addFlagstick(flagPivot);
  for(const y of [cup.poleHeight-.61,cup.poleHeight-.11]){
    const clip=new THREE.Mesh(new THREE.TorusGeometry(.025,.004,5,12),dark);
    clip.rotation.x=Math.PI/2;clip.position.y=y;addFlagstick(clip);
  }
  let orientation=0,customFlag=null;
  const transition=new FlagstickTransition(cup.flagRemoved),fade=createFlagstickFade();
  fade.track(flagstick);
  let presentation=transition.step(cup.flagRemoved,0);
  const update=(time,wind,dt)=>{
    presentation=transition.step(cup.flagRemoved,dt);
    flagstick.position.y=presentation.lift*(.25+cup.poleHeight*.6);
    flagstick.visible=presentation.visible;
    fade.apply(presentation.opacity);
    if(!flagstick.visible)return;
    const desired=Math.atan2(-wind.z,wind.x);
    if(wind.speed>.02){
      const turn=Math.atan2(Math.sin(desired-orientation),Math.cos(desired-orientation));
      orientation+=turn*(1-Math.exp(-3*dt));
    }
    flagPivot.rotation.y=orientation;
    if(customFlag){customFlag.update(dt,wind,orientation);return;}
    const strength=1-Math.exp(-wind.speed/3),extension=.72+.28*(1-Math.exp(-wind.speed/1.6));
    const positions=geometry.attributes.position,uvs=geometry.attributes.uv;
    for(let i=0;i<positions.count;i++){
      const u=uvs.getX(i),v=uvs.getY(i);
      const phase=u*9-time*(3+wind.speed*.9);
      const wave=(Math.sin(phase)*.065+Math.sin(u*17-time*(5+wind.speed*1.4))*.016)*strength*u;
      const fold=Math.sin(u*8)*.035*(1-strength)*u;
      const edge=(.012*Math.sin(v*Math.PI*2)+.008*Math.cos(v*Math.PI*4))*u*u*u;
      positions.setXYZ(i,flagWidth*u*extension+edge,(v-.5)*flagHeight-(1-strength)*.12*u*u+Math.sin(phase+.5)*.018*u*strength,wave+fold);
    }
    positions.needsUpdate=true;geometry.computeVertexNormals();
  };
  // Build the attached, draped shape before the first render as well.
  update(0,{x:0,z:0,speed:0},0);
  const loadModel=async url=>{
    if(!flagAssets.has(url))flagAssets.set(url,new GLTFLoader().loadAsync(url));
    const asset=await flagAssets.get(url);
    const model=asset.scene.clone(true);
    // Attachment adjusts UVs, positions and pinned morph vertices. Give each
    // flag its own geometry while sharing the original download.
    model.traverse(node=>{if(node.isMesh)node.geometry=node.geometry.clone();});
    const imported=prepareFlagModel({...asset,scene:model},cup);
    imported.update(0,{speed:0},orientation);
    flagstick.add(imported.root);
    fade.track(imported.root);fade.apply(presentation.opacity);
    customFlag=imported;
    for(const part of fallbackParts)part.visible=false;
    return imported;
  };
  return {root,flagstick,update,loadModel};
}
