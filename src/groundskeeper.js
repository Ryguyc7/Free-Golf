import * as THREE from 'three';
import { createGroundskeeperCharacter } from './groundskeeper-character.js';

export const KEEPER_GREETING=[
  '…hm?',
  'Mm...? Oh! Didn’t hear you coming over the sound of all that peace and quiet.',
  'You here for the golf? Good. The course could use a little company.',
  'It’s free to play. Just remember: around here, you play with what I give you. Keeps things interesting.',
  'Take a look around, get comfortable. I’ll be right here… resting my eyes.',
];
const KEEPER_RETURN=['…hm?','Back already? That’s the trouble with golf. One good shot and you’re hooked.','Take your time out there. The grass isn’t going anywhere.'];

export class GroundskeeperConversation{
  constructor(){this.phase='sleeping';this.elapsed=0;this.index=0;this.visited=false;this.lines=KEEPER_GREETING;}
  get active(){return this.phase==='waking'||this.phase==='talking';}
  canInteract(distance,enabled=true){return enabled&&!this.active&&distance<2.25;}
  interact(distance,enabled=true){
    if(!this.canInteract(distance,enabled))return false;
    this.phase='waking';this.elapsed=0;this.index=0;this.lines=this.visited?KEEPER_RETURN:KEEPER_GREETING;
    return 'open';
  }
  update(dt,distance,enabled=true){
    this.elapsed+=dt;
    if(!enabled)return;
    if(this.phase==='waking'&&this.elapsed>=.85){this.phase='talking';this.elapsed=0;return 'line';}
    if(this.phase==='awake'&&this.elapsed>5){this.phase='sleeping';this.elapsed=0;}
  }
  advance(){
    if(this.phase!=='talking')return false;
    if(this.index<this.lines.length-1){this.index++;return 'line';}
    // Only finishing the greeting unlocks return dialogue. Closing a menu,
    // losing pointer lock or leaving during the wake-up must not skip it.
    this.visited=true;
    this.close();return 'close';
  }
  close(){this.phase='awake';this.elapsed=0;}
}

function sleepTexture(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.font='700 100px DynaPuff, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#f6eac5';ctx.fillText('Z',64,68);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

export function createSleepingGroundskeeper(chair,{zTexture=sleepTexture()}={}){
  if(!chair)return null;
  const root=new THREE.Group();root.name='Sleeping groundskeeper';chair.add(root);
  const appearance=createGroundskeeperCharacter(chair),{character,styling,head}=appearance;root.add(character.root);
  const zs=Array.from({length:3},(_,i)=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:zTexture,color:'#fff6dc',transparent:true,depthWrite:false}));
    sprite.name='Floating sleep Z';sprite.userData.sleepOffset=i/3;root.add(sprite);return sprite;
  });
  const state=new GroundskeeperConversation();let time=0,wake=0;
  const chairPosition=new THREE.Vector3();
  const distanceTo=playerPosition=>{
    chair.updateWorldMatrix(true,false);chair.getWorldPosition(chairPosition);
    return Math.hypot(playerPosition.x-chairPosition.x,playerPosition.z-chairPosition.z);
  };
  return {root,state,head,zs,character,styling,
    canInteract(playerPosition,{enabled=true}={}){return state.canInteract(distanceTo(playerPosition),enabled);},
    interact(playerPosition,{enabled=true}={}){return state.interact(distanceTo(playerPosition),enabled);},
    update(dt,playerPosition,{enabled=true}={}){
    time+=dt;const distance=distanceTo(playerPosition);
    const event=state.update(dt,distance,enabled),sleeping=state.phase==='sleeping';
    wake=THREE.MathUtils.damp(wake,sleeping?0:1,4,dt);
    appearance.update(dt,wake,state.phase==='talking',time);
    for(const z of zs){const phase=(time/3.5+z.userData.sleepOffset)%1;
      z.position.set(.19+phase*.23,1.57+phase*.58,.015);z.scale.setScalar(.065+phase*.13);
      z.material.opacity=Math.sin(phase*Math.PI)*.85*(1-wake);z.visible=z.material.opacity>.005;
    }
    return event;
  },destroy(){
    // Golfer skin and clothing geometry are cached and shared with players.
    const geometries=new Set(),materials=new Set();root.traverse(part=>{if(part.geometry&&!part.isSkinnedMesh)geometries.add(part.geometry);if(part.material)materials.add(part.material);});
    for(const material of Object.values(character.face.materials))materials.add(material);
    character.parts.body.skeleton.dispose();
    for(const geometry of geometries)geometry.dispose();for(const material of materials)material.dispose();zTexture?.dispose();root.removeFromParent();
  }};
}
