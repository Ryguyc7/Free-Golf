import * as THREE from 'three';
import { BALL_RADIUS, BALL_OFFSET_Z, createBall } from './physics.js';

export const TEE_HEIGHT=.09;

// Fresh rounds and missing-shot water fallbacks use the hole's teeing pad.
export function createTeeBall(terrain,position={x:0,z:BALL_OFFSET_Z}){
  const ball=createBall(position.x,position.z,terrain);
  setBallTee(ball,true);
  return ball;
}

// Settings must never interrupt a shot in flight or pull a ball from the cup.
export function setBallTee(ball,enabled){
  if(ball.moving||ball.inCup)return false;
  if(enabled){ball.y=(ball.groundHeight??0)+BALL_RADIUS+TEE_HEIGHT;ball.onTee=true;}
  else if(ball.onTee){ball.y=(ball.groundHeight??0)+BALL_RADIUS;ball.onTee=false;}
  return true;
}

export function createBallTee(){
  const root=new THREE.Group();root.name='Golf tee';
  const wood=new THREE.MeshStandardMaterial({color:'#e9d8b2',roughness:.74});
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.008,.0035,.080,8),wood);
  stem.position.y=.04;root.add(stem);
  const profile=[new THREE.Vector2(.006,.074),new THREE.Vector2(.009,.084),
    new THREE.Vector2(.026,.095),new THREE.Vector2(.024,.097),
    new THREE.Vector2(.014,.092),new THREE.Vector2(0,TEE_HEIGHT)];
  root.add(new THREE.Mesh(new THREE.LatheGeometry(profile,12),wood));
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  return root;
}
