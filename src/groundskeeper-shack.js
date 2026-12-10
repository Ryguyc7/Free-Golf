import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {updateRackClothes} from './gear-rack-clothes.js';
import {createWallClubRack} from './wall-club-rack.js';

const planes=[{x:1,y:0,z:0,constant:1},{x:-1,y:0,z:0,constant:1},{x:0,y:1,z:0,constant:1},{x:0,y:-1,z:0,constant:1},{x:0,y:0,z:1,constant:1},{x:0,y:0,z:-1,constant:1}];
const corners=[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(p=>new THREE.Vector3(...p));
const tops=[[0,1,2],[0,2,3]].map(ids=>{const [a,b,c]=ids.map(i=>corners[i]);return {a,b,c,normal:new THREE.Vector3(0,1,0),denom:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)};});

// Match the yawed wooden solids, including a walkable porch floor. Do not put
// a single enclosing collision box across the open front or the empty room.
function boxObstacle(part){
  part.updateWorldMatrix(true,false);part.geometry.computeBoundingBox();
  const bounds=part.geometry.boundingBox,size=bounds.getSize(new THREE.Vector3()).multiply(part.getWorldScale(new THREE.Vector3()));
  const centre=part.localToWorld(bounds.getCenter(new THREE.Vector3()));
  const surfaceOffset=part.userData.walkSurfaceOffset??0;size.y+=surfaceOffset;centre.y+=surfaceOffset/2;
  const rotation=new THREE.Euler().setFromQuaternion(part.getWorldQuaternion(new THREE.Quaternion()),'YXZ').y;
  const tilt=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rotation).invert().multiply(part.getWorldQuaternion(new THREE.Quaternion()));
  let shape={planes,tops};
  if(tilt.angleTo(new THREE.Quaternion())>1e-7){
    // Keep the roof's real pitch. A yaw-only box leaves a low invisible
    // ceiling on one side and lets heads penetrate the other side.
    const half=size.clone().multiplyScalar(.5);
    const tiltedPlanes=planes.map(plane=>{
      const normal=new THREE.Vector3(plane.x,plane.y,plane.z).applyQuaternion(tilt).multiply(half);
      const axisHalf=plane.x?half.x:plane.y?half.y:half.z;normal.divideScalar(axisHalf);
      return {x:normal.x,y:normal.y,z:normal.z,constant:1};
    });
    const vertices=corners.map(corner=>corner.clone().multiply(half).applyQuaternion(tilt).divide(half));
    const normal=new THREE.Vector3(0,1,0).applyQuaternion(tilt).multiply(half).normalize();
    const tiltedTops=[[0,1,2],[0,2,3]].map(ids=>{const [a,b,c]=ids.map(i=>vertices[i]);return {a,b,c,normal,denom:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)};});
    shape={planes:tiltedPlanes,tops:tiltedTops};
  }
  return {kind:'rock',name:part.name,x:centre.x,z:centre.z,y:centre.y-size.y*.31,rx:size.x/2,ry:size.y/2,rz:size.z/2,rotation,stepHeight:surfaceOffset ? .18 : 0,importedRock:shape};
}

function lettering(root,text,width,height,position){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;
  const context=canvas.getContext('2d');context.fillStyle='#fff0cd';context.font='700 62px DynaPuff, sans-serif';context.textAlign='center';context.textBaseline='middle';
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const draw=()=>{context.clearRect(0,0,768,128);context.fillText(text,384,66,740);texture.needsUpdate=true;};draw();
  let alive=true;texture.addEventListener('dispose',()=>{alive=false;});document.fonts?.ready.then(()=>{if(alive)draw();});
  const label=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshStandardMaterial({map:texture,transparent:true,depthWrite:false,roughness:1,emissive:'#ffffff',emissiveMap:texture,emissiveIntensity:.15}));
  label.name=text;label.position.set(...position);root.add(label);
}

export function placeGroundskeeperShack(scene,chair,terrain){
  if(!chair)return null;
  chair.updateWorldMatrix(true,false);
  const root=new THREE.Group();root.name='Open-front groundskeeper porch';root.quaternion.copy(chair.quaternion);
  const right=new THREE.Vector3(1,0,0).applyQuaternion(root.quaternion),front=new THREE.Vector3(0,0,1).applyQuaternion(root.quaternion);
  root.position.copy(chair.position).addScaledVector(right,-.70).addScaledVector(front,-.25);
  const heights=[];
  for(const x of [-2.05,0,2.05])for(const z of [-1.35,0,1.35]){const p=new THREE.Vector3(x,0,z).applyQuaternion(root.quaternion).add(root.position);heights.push(terrain.height(p.x,p.z));}
  root.position.y=Math.max(...heights)+.025;
  const wood=['#a27a4e','#ac8457','#997049'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.95}));
  const dark=new THREE.MeshStandardMaterial({color:'#725234',roughness:1}),roof=new THREE.MeshStandardMaterial({color:'#52644c',roughness:.97});
  const cream=new THREE.MeshStandardMaterial({color:'#dbc99d',roughness:.95}),metal=new THREE.MeshStandardMaterial({color:'#494e3c',roughness:.75});
  const solids=[];
  const box=(name,size,position,material=wood[0],solid=false,radius=.014)=>{
    const part=new THREE.Mesh(new RoundedBoxGeometry(...size,2,Math.min(radius,Math.min(...size)*.2)),material);part.name=name;part.position.set(...position);part.castShadow=part.receiveShadow=true;root.add(part);if(solid)solids.push(part);return part;
  };
  const deck=box('Solid walkable porch deck',[4.1,.10,2.7],[0,-.05,0],dark,true);
  deck.userData.walkSurfaceOffset=.0345; // align feet with the tops of the floorboards
  for(let i=0;i<13;i++)box('Rounded porch floorboard',[.31,.045,2.68],[(i-6)*.315,.012,0],wood[i%3]);
  for(const x of [-1.94,1.94])for(const z of [-1.23,1.23])box('Porch corner post',[.13,2.48,.13],[x,1.22,z],dark,true);
  // Three walls. The entire fourth side stays open from deck to beam.
  box('Solid back wall',[4,.1,1],[0,-.15,-1.25],dark); // low rear foundation
  for(let i=0;i<13;i++)box('Back wall plank',[.303,2.19,.085],[(i-6)*.307,1.12,-1.25],wood[(i+1)%3]);
  box('Back wall collision',[3.99,2.25,.08],[0,1.12,-1.25],wood[0],true).visible=false;
  for(const x of [-1.97,1.97]){
    for(let i=0;i<8;i++)box('Side wall plank',[.085,2.19,.295],[x,1.12,-1.07+i*.305],wood[i%3]);
    box('Side wall collision',[.08,2.25,2.47],[x,1.12,0],wood[0],true).visible=false;
    for(const y of [.20,2.17])box('Side wall framing rail',[.13,.11,2.54],[x,y,0],dark);
  }
  for(const y of [.20,2.17])box('Back wall framing rail',[4,.11,.13],[0,y,-1.20],dark);
  for(const z of [-1.24,1.24])box('Porch roof beam',[4.20,.17,.16],[0,2.36,z],wood[0]);
  const canopy=box('Rounded moss-green porch roof',[4.58,.14,3.12],[0,2.54,0],roof,true,.035);canopy.rotation.x=-.035;
  for(const x of [-2.27,2.27])box('Roof edge trim',[.10,.17,3.14],[x,2.54,0],dark);
  box('Roof front trim',[4.6,.17,.10],[0,2.59,1.53],dark);
  lettering(root,"KEEPER'S PORCH",2.5,.27,[0,2.36,1.33]);

  // A small outfitting corner to the keeper's left: hanging garments, hats,
  // a shelf and folded clothes, in the same muted cloth/wood palette.
  const rack=new THREE.Group();rack.name='Clothes and gear-up rack';rack.position.set(-1.08,0,-.60);root.add(rack);
  const localBox=(name,size,position,material)=>{const part=box(name,size,position,material);root.remove(part);rack.add(part);return part;};
  for(const x of [-.64,.64])localBox('Gear rail upright',[.065,1.65,.065],[x,.85,0],dark);
  localBox('Clothing hanger rail',[1.45,.065,.065],[0,1.65,0],dark);
  localBox('Folded clothes shelf',[1.48,.075,.50],[0,.34,0],wood[1]);
  for(const x of [-.57,.57])localBox('Gear shelf leg',[.07,.34,.39],[x,.17,0],dark);
  const blue=new THREE.MeshStandardMaterial({color:'#658e9a',roughness:1}),sage=new THREE.MeshStandardMaterial({color:'#839270',roughness:1});
  const garment=(name,x,y)=>{
    const part=new THREE.Group();part.name=name;part.position.set(x,y,.07);rack.add(part);
    const hook=new THREE.Mesh(new THREE.TorusGeometry(.047,.009,4,12,Math.PI*1.6),metal);hook.name='Round clothes hanger hook';hook.position.set(x,1.60,.03);rack.add(hook);
    return part;
  };
  const hangingShirt=garment('Soft blue hanging golf shirt',-.33,.78),hangingShorts=garment('Cream hanging golf shorts',.34,.93);
  localBox('Shirt hanger rounded stem',[.018,.18,.024],[-.33,1.49,.06],metal);
  localBox('Shorts wooden clip hanger',[.46,.035,.045],[.34,1.35,.07],wood[1]);
  localBox('Shorts hanger stem',[.018,.20,.024],[.34,1.48,.06],metal);
  for(const x of [.18,.50])localBox('Rounded shorts hanger clip',[.032,.066,.035],[x,1.32,.10],metal);
  for(let i=0;i<3;i++)localBox('Neatly folded shirts',[.43,.055,.32],[-.32,.41+i*.061,.02],i===1?blue:sage);
  const hat=new THREE.Mesh(new THREE.SphereGeometry(.18,12,6,0,Math.PI*2,0,Math.PI/2),sage);hat.name='Sage golf cap';hat.position.set(.35,.41,.02);hat.castShadow=true;rack.add(hat);
  localBox('Rounded golf cap peak',[.34,.035,.28],[.35,.42,.14],sage);
  localBox('Gear up wooden plaque',[1.22,.22,.06],[0,1.99,0],dark);
  lettering(rack,'GEAR UP',1.05,.17,[0,1.99,.037]);
  const wallClubs=createWallClubRack();wallClubs.position.set(-1.89,0,.08);wallClubs.rotation.y=Math.PI/2;root.add(wallClubs);
  root.userData.setOutfit=character=>updateRackClothes(hangingShirt,hangingShorts,character.clothing);
  const bucket=new THREE.Mesh(new THREE.CylinderGeometry(.16,.125,.34,10),sage);bucket.name='Spare golf ball bucket';bucket.position.set(-1.55,.19,.60);bucket.castShadow=true;root.add(bucket);
  for(let i=0;i<5;i++){const ball=new THREE.Mesh(new THREE.SphereGeometry(.038,8,5),cream);ball.position.set(-1.55+Math.sin(i*2.4)*.09,.36,.60+Math.cos(i*2.4)*.09);root.add(ball);}
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.075,10,6),new THREE.MeshStandardMaterial({color:'#f5d698',emissive:'#f5bd6d',emissiveIntensity:.6,roughness:.5}));lamp.name='Warm porch lamp';lamp.position.set(0,2.33,0);root.add(lamp);
  box('Porch lamp wooden mount',[.19,.055,.19],[0,2.43,0],dark);
  const light=new THREE.PointLight('#ffe1ac',1.4,5,1.5);light.name='Centered porch ceiling light';light.position.set(0,2.30,0);root.add(light);
  // A separate, empty writing/serving table in front of the keeper. The left
  // side remains an open route to the rack and the shelf behind his chair.
  box('Keeper front table top',[1.28,.075,.58],[.80,.755,.99],wood[1],true,.022);
  for(const x of [.28,1.32])for(const z of [.79,1.19])box('Keeper front table leg',[.075,.68,.075],[x,.3775,z],dark,true);
  for(const z of [.79,1.19])box('Keeper table under-rail',[1.11,.08,.055],[.80,.68,z],wood[0]);
  for(const z of [.895,1.085])box('Subtle table plank joint',[1.22,.0015,.002],[.80,.7934,z],dark);
  scene.add(root);root.updateMatrixWorld(true);
  // Put the chair on the level deck, with all four feet resting on the boards.
  chair.position.y=root.position.y+.035;
  for(const leg of chair.userData.solidParts)if(leg.name.includes('chair leg')){leg.scale.y=1;leg.position.y=leg.geometry.parameters.height/2;}
  chair.updateMatrixWorld(true);chair.userData.obstacles=chair.userData.solidParts.map(boxObstacle);
  root.userData.obstacles=solids.map(boxObstacle);
  root.userData.gearPoint=root.localToWorld(new THREE.Vector3(-1.08,.04,.45));
  root.userData.clearing={x:root.position.x,z:root.position.z,radius:2.6};
  root.userData.dispose=()=>{const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(part=>{if(part.geometry)geometries.add(part.geometry);if(part.material){materials.add(part.material);if(part.material.map)textures.add(part.material.map);}});for(const item of [...geometries,...materials,...textures])item.dispose();root.removeFromParent();};
  return root;
}

export function gearRackAvailable(shack,chair,position,enabled=true){
  if(!enabled||!shack)return false;
  const gear=shack.userData.gearPoint,distance=Math.hypot(position.x-gear.x,position.z-gear.z);
  return distance<1.55&&distance+.2<Math.hypot(position.x-chair.position.x,position.z-chair.position.z);
}

export function gearRackPreviewPose(shack){
  if(!shack)return null;
  shack.updateWorldMatrix(true,false);
  // One clear patch of decking in front of the rack. Keep the rotating body,
  // hat and bag away from the bucket, walls, hanging clothes and keeper.
  return {position:shack.localToWorld(new THREE.Vector3(-.85,.035,.65)),
    facing:shack.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI))};
}
