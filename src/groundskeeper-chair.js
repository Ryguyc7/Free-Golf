import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Local +Z is the front: an open, armless chair with room for the keeper.
export function createGroundskeeperChair(){
  const root=new THREE.Group();root.name='Groundskeeper wooden chair';
  const wood=['#997146','#a47c4d','#ad8655'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.94}));
  const endWood=new THREE.MeshStandardMaterial({color:'#795632',roughness:1});
  const grainMaterial=new THREE.MeshStandardMaterial({color:'#785731',roughness:1});
  const parts=[];
  const beam=(name,size,position,tone=0)=>{
    const mesh=new THREE.Mesh(new RoundedBoxGeometry(...size,1,.007),wood[tone]);
    mesh.name=name;mesh.position.set(...position);mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);parts.push(mesh);return mesh;
  };
  // The rear legs continue upwards as the backrest posts.
  for(const side of [-1,1]){
    beam('Front chair leg',[.085,.455,.085],[side*.315,.2275,.275]);
    beam('Rear chair leg and back post',[.085,1.24,.085],[side*.315,.62,-.275]);
    beam('Side seat rail',[.065,.10,.61],[side*.315,.4075,0]);
    beam('Lower side stretcher',[.05,.055,.57],[side*.315,.18,0]);
  }
  beam('Front seat rail',[.64,.10,.065],[0,.4075,.275]);
  beam('Rear seat rail',[.64,.10,.065],[0,.4075,-.275]);
  beam('Lower cross stretcher',[.62,.05,.05],[0,.18,-.14]);
  // Four broad seat boards, with clean gaps rather than a noisy wood texture.
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.177;
    beam(`Seat plank ${i+1}`,[.78,.055,.165],[0,.4825,z],i%3);
    for(const x of [-.314,.314]){
      const peg=new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.002,7),endWood);
      peg.name='Wooden seat peg';peg.position.set(x,.511,z);root.add(peg);
    }
    for(let line=0;line<2;line++){
      const points=Array.from({length:7},(_,n)=>new THREE.Vector3(-.33+n*.11,.511,z+(line-.5)*.055+.002*Math.sin(n*1.6+i)));
      const grain=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),8,.0012,3,false),grainMaterial);
      grain.name='Subtle seat wood grain';root.add(grain);
    }
  }
  for(let i=0;i<3;i++){
    const y=.79+i*.175;
    beam(`Backrest plank ${i+1}`,[.755,.145,.06],[0,y,-.258],(i+1)%3);
    for(let line=0;line<2;line++){
      const points=Array.from({length:7},(_,n)=>new THREE.Vector3(-.33+n*.11,y+(line-.5)*.053+.002*Math.sin(n*1.4+i),-.227));
      const grain=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),8,.0012,3,false),grainMaterial);
      grain.name='Subtle backrest wood grain';root.add(grain);
    }
    for(const x of [-.313,.313]){
      const peg=new THREE.Mesh(new THREE.CylinderGeometry(.010,.010,.002,7),endWood);
      peg.name='Wooden backrest peg';peg.rotation.x=Math.PI/2;peg.position.set(x,y,-.226);root.add(peg);
    }
  }
  root.userData.seat={position:new THREE.Vector3(0,.51,.015),width:.78,depth:.70};
  root.userData.solidParts=parts;
  return root;
}

const boxPlanes=[{x:1,y:0,z:0,constant:1},{x:-1,y:0,z:0,constant:1},{x:0,y:1,z:0,constant:1},
  {x:0,y:-1,z:0,constant:1},{x:0,y:0,z:1,constant:1},{x:0,y:0,z:-1,constant:1}];
const top=(a,b,c)=>({a:new THREE.Vector3(...a),b:new THREE.Vector3(...b),c:new THREE.Vector3(...c),normal:new THREE.Vector3(0,1,0),denom:(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])});
const boxTops=[top([-1,1,-1],[1,1,-1],[1,1,1]),top([-1,1,-1],[1,1,1],[-1,1,1])];

export function placeGroundskeeperChair(scene,sign,terrain){
  if(!sign)return null;
  sign.updateWorldMatrix(true,false);
  const chair=createGroundskeeperChair(),origin=sign.getWorldPosition(new THREE.Vector3());
  const right=new THREE.Vector3(1,0,0).transformDirection(sign.matrixWorld),front=new THREE.Vector3(0,0,1).transformDirection(sign.matrixWorld);
  chair.position.copy(origin).addScaledVector(right,-4.05).addScaledVector(front,.65);
  chair.rotation.y=Math.atan2(front.x,front.z)+.10;
  const feet=[];
  for(const x of [-.315,.315])for(const z of [-.275,.275]){
    const foot=new THREE.Vector3(x,0,z).applyQuaternion(chair.quaternion).add(chair.position);
    feet.push(terrain.height(foot.x,foot.z));
  }
  chair.position.y=Math.max(...feet)-.012;
  // Extend each foot to the actual slope while keeping the seat level.
  for(const mesh of chair.userData.solidParts){
    if(!mesh.name.includes('chair leg'))continue;
    const foot=new THREE.Vector3(mesh.position.x,0,mesh.position.z).applyQuaternion(chair.quaternion).add(chair.position);
    const bottom=terrain.height(foot.x,foot.z)-chair.position.y-.012;
    const original=mesh.geometry.parameters.height;
    mesh.scale.y=(original-bottom)/original;mesh.position.y=(original+bottom)/2;
  }
  scene.add(chair);chair.updateMatrixWorld(true);
  chair.userData.obstacles=chair.userData.solidParts.map(part=>{
    const bounds=new THREE.Box3().setFromObject(part),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    return {kind:'rock',name:part.name,x:center.x,z:center.z,y:center.y-size.y*.31,rx:size.x/2,ry:size.y/2,rz:size.z/2,rotation:0,
      importedRock:{planes:boxPlanes,tops:boxTops}};
  });
  chair.userData.clearing={x:chair.position.x,z:chair.position.z,radius:.8};
  return chair;
}
