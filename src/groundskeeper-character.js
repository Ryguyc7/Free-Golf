import * as THREE from 'three';
import { createSiegeStickGolfer } from './characters/siege-stick-golfer.js';
import { createStickStyling } from './characters/stick-style.js';

// The caretaker is another golfer, with the same proportions, painted face
// and clothing. Only his white facial hair is specific to this character.
export function createGroundskeeperCharacter(chair){
  const character=createSiegeStickGolfer(),styling=createStickStyling(character);
  styling.apply({skin:'tan',shirt:'forest',pants:'ochre',outfit:'polo',eyes:'sleepy',mouth:'none',brows:'none',nose:'none',hat:'none'});
  character.root.name='Groundskeeper golfer';character.root.rotation.y=Math.PI;
  character.updateLocomotion(1/60,{grounded:true,seated:true});
  character.root.updateMatrixWorld(true);
  const body=character.parts.body,point=new THREE.Vector3();let underside=Infinity;
  for(let i=0;i<body.geometry.attributes.position.count;i++){
    body.getVertexPosition(i,point).applyMatrix4(body.matrixWorld);
    if(point.y<.75)underside=Math.min(underside,point.y);
  }
  const seat=chair.userData.seat?.position??new THREE.Vector3(0,.51,.015);
  character.root.position.y+=seat.y+.008-underside;
  character.root.position.z=seat.z-.09;
  const head=character.parts.head,headY=head.position.y;
  const hair=new THREE.MeshStandardMaterial({color:'#eee8d5',roughness:.94});
  const ink=new THREE.MeshStandardMaterial({color:'#27352f',roughness:.86});
  const sphere=new THREE.SphereGeometry(1,24,16);
  const blob=(name,material,position,scale)=>{
    const mesh=new THREE.Mesh(sphere,material);mesh.name=name;mesh.position.set(...position);mesh.scale.set(...scale);
    mesh.castShadow=mesh.receiveShadow=true;head.add(mesh);return mesh;
  };
  blob('Keeper big white beard',hair,[0,-.177,-.155],[.19,.15,.115]);
  blob('Keeper rounded beard tip',hair,[0,-.279,-.153],[.108,.078,.075]);
  for(const side of [-1,1]){
    blob('Keeper white moustache',hair,[side*.063,-.063,-.263],[.083,.026,.026]).rotation.z=side*-.16;
    const x=side*.077,y=.13,z=-Math.sqrt(.28**2-x*x-y*y)-.005;
    blob('Keeper white eyebrow',hair,[x,y,z],[.051,.011,.010]).rotation.z=side*.10;
  }
  blob('Keeper round nose',head.material,[0,-.018,-.283],[.030,.032,.023]);
  const mouth=blob('Keeper talking mouth',ink,[0,-.105,-.258],[.021,.005,.006]);
  let awake=false;
  return {character,styling,head,update(dt,wake,talking,time){
    const nextAwake=wake>=.65;
    if(nextAwake!==awake){awake=nextAwake;styling.apply({...styling.style,eyes:awake?'round':'sleepy'});}
    character.face.update(dt,{grounded:true});
    head.rotation.x=THREE.MathUtils.lerp(-.19,0,wake)+Math.sin(time*1.4)*.012*(1-wake);
    head.rotation.z=THREE.MathUtils.lerp(-.09,0,wake);
    head.position.y=headY+Math.sin(time*1.4)*.004*(1-wake);
    mouth.scale.y=talking?.005+.006*(.5+.5*Math.sin(time*16)):.005;
  }};
}
