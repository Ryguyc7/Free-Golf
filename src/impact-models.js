import * as THREE from 'three';
import { BALL_RADIUS, CLUBS } from './physics.js';

// Share the game's geometry and materials; only the display transforms differ.
export function createImpactModels(rig,ballMesh,impact,cameraPosition=new THREE.Vector3(-1,.245,.19)){
  const profile=Object.values(CLUBS).find(profile=>profile.name===impact.name);
  const root=new THREE.Group(),club=new THREE.Group();
  club.position.z=-.075;
  club.quaternion.copy(rig.head.quaternion).invert();
  const head=rig.head.clone(true),shaft=rig.shaft.clone(false);
  const direction=new THREE.Vector3(0,1,0).applyQuaternion(shaft.quaternion);
  const bottom=shaft.position.clone().addScaledVector(direction,-profile.length/2);
  const stubLength=.23;
  shaft.scale.y*=stubLength/profile.length;
  shaft.position.copy(bottom).addScaledVector(direction,stubLength/2);
  club.add(head,shaft);root.add(club);
  const ball=ballMesh.clone(false);
  ball.position.set(-.015,-.008,.235);ball.quaternion.identity();root.add(ball);

  const geometry=new THREE.CircleGeometry(1,32);
  const edgeMaterial=new THREE.MeshBasicMaterial({color:'#26362a',depthTest:false,depthWrite:false,toneMapped:false});
  const dotMaterial=new THREE.MeshBasicMaterial({color:'#ffb44d',depthTest:false,depthWrite:false,toneMapped:false});
  const mark=(radius)=>{
    const group=new THREE.Group();
    for(const [size,material,z] of [[radius,edgeMaterial,0],[radius*.62,dotMaterial,.0001]]){
      const mesh=new THREE.Mesh(geometry,material);mesh.scale.setScalar(size);mesh.position.z=z;mesh.renderOrder=10;group.add(mesh);
    }
    return group;
  };
  const headMark=mark(.008);
  const depth=profile.head==='hockey'?.016:profile.head==='driver'?.1015:profile.head==='putter'?.048:((profile.head==='wedge'?.060:.047)/2+.0065);
  headMark.position.set(-depth,impact.face.y+impact.size.centreY,impact.face.x+impact.size.centreZ);
  headMark.rotation.y=-Math.PI/2;head.add(headMark);
  if(impact.point){
    headMark.position.copy(impact.point).addScaledVector(impact.normal,.001);
    headMark.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),impact.normal);
  }
  const ballMark=mark(.0105);ballMark.name='Ball contact marker';
  const x=impact.ball.x,y=impact.ball.y;
  const normal=new THREE.Vector3(-Math.sqrt(Math.max(.01,1-x*x-y*y)),y,x).normalize();
  if(impact.ballNormal)normal.copy(impact.ballNormal);
  normal.normalize();
  ballMark.position.copy(normal).multiplyScalar(BALL_RADIUS+.001);
  ballMark.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);ball.add(ballMark);
  // Club and ball are struck on opposite facing surfaces. Show the incoming
  // side of the inspection ball, rather than culling its mark on the far side.
  const view=cameraPosition.clone().sub(ball.position).normalize();
  const incoming=new THREE.Vector3(impact.backhand?-1:1,0,0);
  ball.quaternion.setFromUnitVectors(incoming,view);
  const facing=normal.clone().applyQuaternion(ball.quaternion);
  if(facing.dot(view)<.35){
    const exposed=facing.clone().lerp(view,.65).normalize();
    ball.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(facing,exposed));
  }
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=false;});
  return {root,head,shaft,ball,headMark,ballMark,dispose(){geometry.dispose();edgeMaterial.dispose();dotMaterial.dispose();}};
}
