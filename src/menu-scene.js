import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CLUBS, CLUB_ORDER } from './physics.js';
import { createClubRig, clubShaftDirection } from './club-rig.js';
import { createSky, HORIZON_COLOR } from './sky.js';
import { createGrassGround } from './grass.js';
import { createMenuSign } from './menu-sign.js';
import { createGentlemanGolfer } from './characters/gentleman-golfer.js';
import { createGentlemanIdle } from './characters/gentleman-idle.js';
import { createCharacterStyling } from './characters/character-style.js';
import { createClubhouseHub } from './clubhouse-hub.js';

const up=new THREE.Vector3(0,1,0);
const material=(color)=>new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true});
function mesh(parent,geometry,finish,position=[0,0,0]){
  const part=new THREE.Mesh(geometry,finish);part.position.set(...position);
  part.castShadow=part.receiveShadow=true;parent.add(part);return part;
}
function limb(parent,from,to,radius,finish){
  const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a);
  const part=mesh(parent,new THREE.CylinderGeometry(radius*.86,radius,delta.length(),8),finish);
  part.position.copy(a).add(b).multiplyScalar(.5);part.quaternion.setFromUnitVectors(up,delta.normalize());return part;
}

function golfer(scene){
  const loader=new THREE.TextureLoader(),textures={};
  for(const [role,file] of [['tweed','tweed.png'],['knit','knit.png'],['tweedNormal','tweed-normal.png'],['knitNormal','knit-normal.png']]){
    const texture=loader.load(publicAsset('models/gentleman-golfer/'+file));
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;
    if(!role.endsWith('Normal'))texture.colorSpace=THREE.SRGBColorSpace;
    textures[role]=texture;
  }
  const character=createGentlemanGolfer({textures,scale:1.05}),root=character.root;
  root.name='Clubhouse gentleman golfer';root.position.set(3,.16,-1.5);root.rotation.y=-.15;scene.add(root);
  const styling=createCharacterStyling(character);
  const idle=createGentlemanIdle(character);
  return {root,character,styling,parts:character.parts,update:idle.update};
}

function golfBag(scene,finishes,clubUnlocks){
  const root=new THREE.Group();root.name='Golf bag with owned clubs';root.position.set(1.03,.025,.83);root.rotation.set(0,-.22,-.10);scene.add(root);
  const fabric=material('#315949'),trim=material('#cbb98f'),dark=material('#1a302b');
  // A few broad rings soften the ends while twelve sides retain the low-poly silhouette.
  const bagProfile=[[0,.025],[.16,.025],[.205,.04],[.224,.075],[.228,.13],[.24,.86],[.247,.99],[.237,1.055]];
  const body=mesh(root,new THREE.LatheGeometry(bagProfile.map(([r,y])=>new THREE.Vector2(r,y)),12),fabric);body.name='Rounded low-poly golf bag';
  const footProfile=[[.205,.035],[.221,.045],[.232,.07],[.234,.10],[.231,.12]];
  mesh(root,new THREE.LatheGeometry(footProfile.map(([r,y])=>new THREE.Vector2(r,y)),12),trim);
  const opening=mesh(root,new THREE.CylinderGeometry(.219,.219,.025,12),dark,[0,1.05,0]);opening.name='Dark bag opening';
  const rim=mesh(root,new THREE.TorusGeometry(.237,.023,5,12),trim,[0,1.067,0]);rim.rotation.x=Math.PI/2;
  mesh(root,new RoundedBoxGeometry(.34,.45,.095,2,.045),fabric,[0,.43,.235]).name='Simple rounded bag pocket';
  mesh(root,new RoundedBoxGeometry(.15,.10,.008,2,.018),trim,[0,.43,.288]).name='Plain bag patch';
  const strap=new THREE.CatmullRomCurve3([new THREE.Vector3(.15,.91,-.05),new THREE.Vector3(.44,.56,-.06),new THREE.Vector3(.25,.19,-.05)]);
  mesh(root,new THREE.TubeGeometry(strap,12,.035,6,false),trim);
  for(const side of [-1,1])limb(root,[side*.14,.83,-.09],[side*.40,.015,-.40],.013,dark);
  const clubs=CLUB_ORDER.filter(id=>!CLUBS[id].unlock||clubUnlocks.has(id));
  clubs.forEach((id,index)=>{
    const rig=createClubRig(CLUBS[id],finishes).root,angle=index/clubs.length*Math.PI*2;
    rig.name=`Bag club: ${CLUBS[id].name}`;
    rig.position.set(Math.cos(angle)*.16,1.43+(index%3)*.10,Math.sin(angle)*.13);
    const direction=new THREE.Vector3(Math.cos(angle)*.10,-1,Math.sin(angle)*.10).normalize();
    rig.quaternion.setFromUnitVectors(clubShaftDirection(CLUBS[id]),direction);root.add(rig);
  });
  return root;
}

function fairway(scene,renderer){
  const terrain={size:256,segments:1,height:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0}),fairwayEnd:{radius:11,transition:1.5}};
  const lawn=createGrassGround(renderer,[{x:0,z:65,radius:.16}],null,terrain);
  lawn.name='Game fairway and rough in menu';scene.add(lawn);
}

export function createMenuScene({renderer,finishes,clubUnlocks,width,height,reducedMotion=false,onPlay=()=>{},onOptions=()=>{}}){
  // Course shadow defines belong to its materials, not to the menu's lights.
  const menuFinishes={...finishes};
  for(const key of ['metal','dark','shaft','rubber'])menuFinishes[key]=finishes[key].clone();
  const scene=new THREE.Scene();scene.name='Woodland clubhouse menu';scene.background=new THREE.Color(HORIZON_COLOR);scene.fog=new THREE.Fog(HORIZON_COLOR,125,300);
  const camera=new THREE.PerspectiveCamera(65,width/height,.05,650);
  const sky=createSky();scene.add(sky);
  scene.add(new THREE.HemisphereLight('#efdce0','#626746',1.10));
  const sun=new THREE.DirectionalLight('#ffd4a0',2);sun.position.set(-4,9,6);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:75});
  sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;sun.shadow.intensity=.45;sun.shadow.radius=3;scene.add(sun);
  // Side/back light gives the reference's warm bright edge. The previous broad
  // front fill and bright environment erased eye shadows and flattened the face.
  const portraitKey=new THREE.SpotLight('#fff0cf',50,8,.52,.85,2);portraitKey.name='Warm golfer rim light';
  portraitKey.position.set(5.3,3.5,-3.4);portraitKey.target.position.set(3,1.6,-1.5);
  portraitKey.castShadow=true;portraitKey.shadow.mapSize.set(1024,1024);
  portraitKey.shadow.bias=-.00015;portraitKey.shadow.normalBias=.006;portraitKey.shadow.radius=3;
  portraitKey.shadow.camera.near=.2;portraitKey.shadow.camera.far=8;
  scene.add(portraitKey,portraitKey.target);
  const portraitBounce=new THREE.PointLight('#c9defb',6,6,2);portraitBounce.name='Faint cool golfer bounce';
  portraitBounce.position.set(1.2,1.65,2.5);scene.add(portraitBounce);
  fairway(scene,renderer);const sign=createMenuSign(scene);
  const person=golfer(scene),bag=golfBag(scene,menuFinishes,clubUnlocks);bag.position.set(5.6,.025,-2.6);
  const hub=createClubhouseHub({scene,camera,canvas:renderer.domElement,person,sign,onPlay,onOptions,reducedMotion});
  let time=1,viewportWidth=width,viewportHeight=height;
  const resize=(width,height)=>{
    viewportWidth=width;viewportHeight=height;
    camera.aspect=width/height;
    camera.fov=65;
    camera.updateProjectionMatrix();
  };resize(width,height);
  const menuLayout=()=>{
    camera.updateMatrixWorld(true);
    const project=(x,y)=>new THREE.Vector3(x,y,-.61).project(camera);
    const centre=project(-2.85,2.2725),left=project(-5.7,2.2725),right=project(0,2.2725);
    const top=project(-2.85,4.14),bottom=project(-2.85,.405);
    const boardWidth=(right.x-left.x)*viewportWidth/2,boardHeight=(top.y-bottom.y)*viewportHeight/2;
    return {x:(centre.x*.5+.5)*viewportWidth,y:(.5-centre.y*.5)*viewportHeight,
      scale:Math.min(1,boardWidth*.75/380,boardHeight*.86/(380*760/1140+145))};
  };
  return {scene,camera,resize,menuLayout,setVisible:hub.setVisible,update(dt){time+=dt;hub.update(dt);person.update(time,reducedMotion);sky.userData.update?.(dt);}};
}
