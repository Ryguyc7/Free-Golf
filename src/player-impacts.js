import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';
import { sweepClubBall } from './club-collision.js';
import { bounceDynamicBall } from './dynamic-ball-collision.js';

export function sweepPlayerSphere(from,to,centre,radius){
  const start=new THREE.Vector3(from.x,from.y,from.z),end=new THREE.Vector3(to.x,to.y,to.z);
  const delta=end.clone().sub(start),offset=start.clone().sub(centre);
  const a=delta.lengthSq(),b=offset.dot(delta),c=offset.lengthSq()-radius*radius;
  let time=0;
  if(c>0){
    const determinant=b*b-a*c;
    if(a<1e-14||determinant<0)return null;
    time=(-b-Math.sqrt(determinant))/a;if(time<0||time>1)return null;
  }
  const ballPosition=start.addScaledVector(delta,time),difference=ballPosition.clone().sub(centre);
  const depth=Math.max(0,radius-difference.length());
  const normal=difference.lengthSq()>1e-12?difference.normalize():delta.clone().negate().normalize();
  if(normal.lengthSq()<.5)normal.set(1,0,0);
  return {time,ballPosition,normal,depth};
}

function spheres(avatar){
  const [head,hip,left,right]=avatar.knockdown.anchors(),result=[{centre:head,radius:.235}];
  for(const t of [0,.35,.7])result.push({centre:hip.clone().lerp(head,t),radius:.16});
  for(const foot of [left,right])for(const t of [.4,.75,1])result.push({centre:hip.clone().lerp(foot,t),radius:.085});
  return result;
}

// Register actual network avatars here when multiplayer is connected. IDs
// exclude the attacking player, and callbacks can forward authoritative hits.
export class PlayerImpacts{
  constructor({terrain,onImpact=()=>{}}){this.terrain=terrain;this.onImpact=onImpact;this.players=new Map();}
  register({id,player,avatar,enabled=()=>true}){
    if(id===undefined||this.players.has(id))throw new Error('Player impact IDs must be unique');
    this.players.set(id,{id,player,avatar,enabled});
    return ()=>this.players.delete(id);
  }
  step(dt){for(const target of this.players.values())target.avatar.knockdown?.step(dt);}
  reset(){for(const target of this.players.values())target.avatar.knockdown?.reset();}
  resolveBall(ball,from,dt,{ownerId=null}={}){
    if(ball.inCup||ball.inWater)return null;
    let nearest=null,targetHit=null;
    for(const target of this.players.values()){
      if(target.id===ownerId||!target.enabled()||!target.avatar.knockdown)continue;
      for(const sphere of spheres(target.avatar)){
        const contact=sweepPlayerSphere(from,ball,sphere.centre,sphere.radius+BALL_RADIUS);
        if(contact&&(!nearest||contact.time<nearest.time)){nearest=contact;targetHit=target;}
      }
    }
    if(!nearest)return null;
    const velocity=new THREE.Vector3(ball.vx,ball.vy,ball.vz),speed=Math.max(0,-velocity.dot(nearest.normal));
    bounceDynamicBall(ball,from,nearest,dt,this.terrain,{restitution:.22});
    if(speed>=2)this.knockDown(targetHit.id,velocity.clone().multiplyScalar(.18),{kind:'ball',ownerId,speed});
    return targetHit.id;
  }
  swing(sweep,{ownerId,canStrike=false}={}){
    if(!canStrike||!(sweep.dt>0))return [];
    const hits=[];
    for(const target of this.players.values()){
      if(target.id===ownerId||!target.enabled()||!target.avatar.knockdown||target.avatar.knockdown.active)continue;
      let nearest=null;
      for(const sphere of spheres(target.avatar)){
        // Cheap broad phase before the actual head/shaft triangle tree.
        if(new THREE.Line3(sweep.from,sweep.to).closestPointToPoint(sphere.centre,true,new THREE.Vector3()).distanceTo(sphere.centre)>sweep.collider.radius+sphere.radius)continue;
        const contact=sweepClubBall({...sweep,ballFrom:sphere.centre,radius:sphere.radius});
        if(contact?.part==='head'&&(!nearest||contact.time<nearest.time))nearest=contact;
      }
      if(!nearest)continue;
      const closing=nearest.velocity.dot(nearest.normal);
      if(closing<1.2)continue;
      if(this.knockDown(target.id,nearest.velocity.clone().multiplyScalar(.5),{kind:'club',ownerId,speed:closing}))hits.push(target.id);
    }
    return hits;
  }
  knockDown(id,velocity,details={}){
    const target=this.players.get(id);
    if(!target||!target.enabled()||!target.avatar.knockdown?.knockDown(velocity))return false;
    this.onImpact({targetId:id,velocity:{x:velocity.x,y:velocity.y,z:velocity.z},...details});return true;
  }
}
