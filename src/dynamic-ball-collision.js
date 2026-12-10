import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';
import { createClubCollider, sweepClubBall } from './club-collision.js';

// Each moving rigid part owns a baked triangle tree. Empty seats/cabins stay
// empty; suspension, steering and wheel rotation use the live object transform.
export function createRigidBallCollider(root){
  const collider=createClubCollider({root,head:root},{surfaceOnly:true});
  const position=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const previousPosition=new THREE.Vector3(),previousRotation=new THREE.Quaternion();
  let captured=false;
  return {capture(){
    root.updateWorldMatrix(true,false);root.getWorldPosition(previousPosition);root.getWorldQuaternion(previousRotation);captured=true;
  },contact(from,to,dt){
    root.updateWorldMatrix(true,false);
    root.getWorldPosition(position);root.getWorldQuaternion(rotation);
    const centre=new THREE.Vector3(from.x,from.y,from.z),end=new THREE.Vector3(to.x,to.y,to.z);
    const travel=captured?position.distanceTo(previousPosition):0;
    if(new THREE.Line3(centre,end).closestPointToPoint(position,true,new THREE.Vector3()).distanceTo(position)>collider.radius+BALL_RADIUS+travel)return null;
    return sweepClubBall({collider,from:captured?previousPosition:position,to:position,
      fromRotation:captured?previousRotation:rotation,toRotation:rotation,ballFrom:from,ballTo:to,dt});
  }};
}

export function bounceDynamicBall(ball,from,contact,dt,terrain,{velocity={x:0,y:0,z:0},restitution=.48}={}){
  const n=contact.normal;
  const closing=(ball.vx-velocity.x)*n.x+(ball.vy-velocity.y)*n.y+(ball.vz-velocity.z)*n.z;
  if(closing<0){
    ball.vx-=(1+restitution)*closing*n.x;
    ball.vy-=(1+restitution)*closing*n.y;
    ball.vz-=(1+restitution)*closing*n.z;
  }
  const remaining=dt*(1-contact.time);
  const centre=contact.ballPosition??new THREE.Vector3(from.x,from.y,from.z).lerp(new THREE.Vector3(ball.x,ball.y,ball.z),contact.time);
  const clearance=(contact.depth??0)+.002;
  ball.x=centre.x+n.x*clearance+ball.vx*remaining;
  ball.z=centre.z+n.z*clearance+ball.vz*remaining;
  ball.groundHeight=terrain?.height(ball.x,ball.z)??0;
  ball.y=Math.max(ball.groundHeight+BALL_RADIUS,centre.y+n.y*clearance+ball.vy*remaining);
  ball.sideSpin*=.65;ball.onTee=false;ball.terrainGrounded=false;
  ball.moving=Math.hypot(ball.vx,ball.vy,ball.vz)>.015;
}

export function resolveCartBall(ball,from,carts,terrain,dt){
  let nearest=null,cartHit=null;
  for(const cart of carts){
    if(!cart.physics)continue;
    cart.syncModel();
    for(const collider of cart.ballColliders??[]){
      const contact=collider.contact(from,ball,dt);
      if(contact&&(!nearest||contact.time<nearest.time)){nearest=contact;cartHit=cart;}
    }
  }
  if(!nearest)return false;
  bounceDynamicBall(ball,from,nearest,dt,terrain,{velocity:{x:cartHit.physics.vx,y:cartHit.physics.vy,z:cartHit.physics.vz}});
  return true;
}
