import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {readRoundHistory,roundLeaderboardHighlights,roundRelative} from './round-history.js';

function leaderboardTexture(storage,renderer){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=1152;
  const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??4);
  const font="'DynaPuff',sans-serif";let alive=true;
  texture.addEventListener('dispose',()=>{alive=false;});
  const draw=()=>{
    if(!alive)return;ctx.setTransform(1.5,0,0,1.5,0,0);
    ctx.fillStyle='#233f30';ctx.fillRect(0,0,1024,768);ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillStyle='#fff3d2';ctx.font=`700 48px ${font}`;ctx.fillText('YOUR ROUND LEADERBOARD',48,63,928);
    ctx.fillStyle='#c7cfab';ctx.font=`600 23px ${font}`;ctx.fillText('PERSONAL BESTS  ·  EVERY ROUND COUNTS',50,117);
    const rounds=readRoundHistory(storage),bests=roundLeaderboardHighlights(rounds);
    if(!bests.length){
      ctx.textAlign='center';ctx.fillStyle='#fff3d2';ctx.font=`700 40px ${font}`;ctx.fillText('Your first score goes here',512,323,900);
      ctx.fillStyle='#c7cfab';ctx.font=`500 25px ${font}`;ctx.fillText('Finish a 9 or 18 hole round to start your board.',512,388,910);
    }else{
      ctx.fillStyle='#c7cfab';ctx.font=`600 20px ${font}`;
      ctx.fillText('RANK / ROUND',48,177);ctx.fillText('PAR',637,177);ctx.fillText('STROKES',745,177);ctx.fillText('SCORE',898,177);
      for(const [i,round] of bests.entries()){
        const y=231+i*64;ctx.fillStyle=i%2?'#2b4636':'#294333';ctx.beginPath();ctx.roundRect(42,y-27,940,58,8);ctx.fill();
        ctx.font=`700 26px ${font}`;ctx.fillStyle=round.rank===1?'#efcc8b':'#fff3d2';ctx.fillText(String(round.rank),62,y);
        ctx.fillStyle='#fff3d2';ctx.font=`600 25px ${font}`;ctx.fillText(round.format,113,y-4);
        ctx.fillStyle='#c7cfab';ctx.font=`500 14px ${font}`;ctx.fillText(new Date(round.completedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),114,y+19);
        ctx.font=`600 26px ${font}`;ctx.fillText(String(round.par),642,y);ctx.fillStyle='#fff3d2';ctx.fillText(String(round.total),775,y);
        ctx.fillStyle=round.relative<0?'#efcc8b':'#fff3d2';ctx.fillText(roundRelative(round.relative),916,y);
      }
    }
    ctx.strokeStyle='#718260';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(48,651);ctx.lineTo(976,651);ctx.stroke();
    ctx.fillStyle='#c7cfab';ctx.font=`600 21px ${font}`;ctx.textAlign='left';ctx.fillText(`${rounds.length} COMPLETED ${rounds.length===1?'ROUND':'ROUNDS'}`,48,690);
    ctx.fillStyle='#fff3d2';ctx.font=`700 28px ${font}`;ctx.fillText('E · VIEW ALL YOUR ROUNDS',48,738);
    texture.needsUpdate=true;
  };
  texture.userData.refresh=draw;draw();document.fonts?.load(`700 48px ${font}`).then(draw).catch(()=>{});return texture;
}

const planes=[{x:1,y:0,z:0,constant:1},{x:-1,y:0,z:0,constant:1},{x:0,y:1,z:0,constant:1},{x:0,y:-1,z:0,constant:1},{x:0,y:0,z:1,constant:1},{x:0,y:0,z:-1,constant:1}];

export function placeRoundLeaderboardSign(scene,chair,course,{storage,renderer=null}={}){
  if(!chair)return null;
  const root=new THREE.Group();root.name='Personal round leaderboard sign';chair.updateWorldMatrix(true,false);
  const right=new THREE.Vector3(1,0,0).transformDirection(chair.matrixWorld);
  root.position.copy(chair.getWorldPosition(new THREE.Vector3())).addScaledVector(right,-9.95);root.position.y=0;
  const tee=course.terrain.tees?.[0]??{x:0,z:-1.25};root.rotation.y=Math.atan2(tee.x-root.position.x,tee.z-root.position.z);
  const feet=[-.96,.96].map(x=>new THREE.Vector3(x,0,-.035).applyQuaternion(root.quaternion).add(root.position));
  root.position.y=Math.max(...feet.map(p=>course.terrain.height(p.x,p.z)));
  const wood=new THREE.MeshStandardMaterial({color:'#a58051',roughness:.96}),post=new THREE.MeshStandardMaterial({color:'#785733',roughness:1}),bolts=new THREE.MeshStandardMaterial({color:'#514532',roughness:.9}),solids=[];
  function add(name,geometry,material,position,solid=false){const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.set(...position);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);if(solid)solids.push(mesh);return mesh;}
  for(const [i,x] of [-.96,.96].entries()){
    const bottom=course.terrain.height(feet[i].x,feet[i].z)-root.position.y-.025,top=2.42;
    add('Leaderboard grounded wooden post',new THREE.CylinderGeometry(.055,.075,top-bottom,8),post,[x,(top+bottom)/2,-.035],true);
  }
  add('Rounded leaderboard wooden frame',new RoundedBoxGeometry(2.44,1.88,.15,2,.035),wood,[0,1.45,0],true);
  for(const y of [.87,2.03])add('Leaderboard rear brace',new RoundedBoxGeometry(2.23,.095,.07,1,.012),post,[0,y,-.10]);
  const texture=leaderboardTexture(storage,renderer),faceMaterial=new THREE.MeshStandardMaterial({map:texture,color:texture?'#ffffff':'#233f30',roughness:1,emissive:'#ffffff',emissiveMap:texture,emissiveIntensity:texture ? .10 : 0});
  add('Painted personal round leaderboard',new THREE.PlaneGeometry(2.21,1.6575),faceMaterial,[0,1.45,.080]).castShadow=false;
  for(const x of [-1.15,1.15])for(const y of [.60,2.30]){const bolt=add('Leaderboard board fixing',new THREE.CylinderGeometry(.014,.014,.009,7),bolts,[x,y,.081]);bolt.rotation.x=Math.PI/2;}
  scene.add(root);root.updateMatrixWorld(true);
  root.userData.obstacles=solids.map(part=>{
    part.geometry.computeBoundingBox();const size=part.geometry.boundingBox.getSize(new THREE.Vector3()),centre=part.getWorldPosition(new THREE.Vector3());
    return {kind:'rock',name:part.name,x:centre.x,z:centre.z,y:centre.y-size.y*.31,rx:size.x/2,ry:size.y/2,rz:size.z/2,rotation:root.rotation.y,importedRock:{planes,tops:[]}};
  });
  root.userData.clearing={x:root.position.x,z:root.position.z,radius:1.85};
  root.userData.interactPoint=root.localToWorld(new THREE.Vector3(0,0,1.3));
  root.userData.refresh=()=>texture?.userData.refresh();
  root.userData.dispose=()=>{const g=new Set(),m=new Set();root.traverse(p=>{if(p.geometry)g.add(p.geometry);if(p.material)m.add(p.material);});for(const resource of [...g,...m])resource.dispose();texture?.dispose();root.removeFromParent();};
  return root;
}

export function roundLeaderboardInReach(sign,position,enabled=true){
  return !!(enabled&&sign&&Math.hypot(position.x-sign.userData.interactPoint.x,position.z-sign.userData.interactPoint.z)<2.1);
}
