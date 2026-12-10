import * as THREE from 'three';

// A head/torso and two independently swinging legs, matching the armless
// golfer. Distance constraints preserve limb lengths instead of stretching.
export class PlayerKnockdown{
  constructor(terrain){this.terrain=terrain;this.active=false;this.age=0;}
  start(anchors,velocity){
    if(this.active)return false;
    this.active=true;this.age=0;this.recovering=false;this.previousStep=1/180;
    const speed=Math.hypot(velocity.x,velocity.z),scale=Math.min(1,4/Math.max(.01,speed));
    this.nodes=anchors.map((position,i)=>({position:position.clone(),previous:position.clone().addScaledVector(
      new THREE.Vector3(velocity.x*scale,i===0?1.4:.5,velocity.z*scale),-1/180),radius:i===0?.235:i===1?.16:.085}));
    this.links=[[0,1],[1,2],[1,3]].map(([a,b])=>({a,b,length:anchors[a].distanceTo(anchors[b])}));
    return true;
  }
  step(dt){
    if(!this.active||!(dt>0))return;
    const count=Math.ceil(dt/(1/180)),step=dt/count;
    for(let tick=0;tick<count;tick++){
      this.age+=step;
      if(this.age>=3.2){this.recovering=true;continue;}
      for(const node of this.nodes){
        const p=node.position,delta=p.clone().sub(node.previous).multiplyScalar(Math.exp(-1.2*step)*step/this.previousStep);
        node.previous.copy(p);p.add(delta);p.y-=9.81*step*step;
      }
      this.previousStep=step;
      for(let pass=0;pass<12;pass++){
        for(const link of this.links){
          const a=this.nodes[link.a].position,b=this.nodes[link.b].position,delta=b.clone().sub(a),length=delta.length();
          if(length>1e-8){delta.multiplyScalar((length-link.length)/length*.5);a.add(delta);b.sub(delta);}
        }
        for(const node of this.nodes){
          const floor=this.terrain.height(node.position.x,node.position.z)+node.radius;
          if(node.position.y<floor){
            node.position.y=floor;
            node.previous.x=THREE.MathUtils.lerp(node.previous.x,node.position.x,.12);
            node.previous.z=THREE.MathUtils.lerp(node.previous.z,node.position.z,.12);
            node.previous.y=node.position.y;
          }
        }
      }
    }
    if(this.age>=4.1)this.active=false;
  }
  reset(){this.active=false;this.age=0;}
}

// Optional avatar adapter. No remote/dummy golfers are spawned here.
export function createAvatarKnockdown(player,character,bag,worldClubs,terrain){
  const physics=new PlayerKnockdown(terrain),presentation=new THREE.Group();presentation.name='Golfer knockdown pose';player.add(presentation);
  const pieces=[character.root,bag.root,worldClubs];
  character.root.updateMatrix();
  const rest=character.ragdollAnchors.map(point=>point.clone().applyMatrix4(character.root.matrix));
  const rotation=new THREE.Quaternion(),up=rest[0].clone().sub(rest[1]).normalize();
  let attached=false,recovery=null,lastFeet=null;
  const anchors=()=>{
    player.updateWorldMatrix(true,true);
    return physics.active?physics.nodes.map(n=>n.position.clone()):rest.map(p=>player.localToWorld(p.clone()));
  };
  const restore=()=>{presentation.position.set(0,0,0);presentation.quaternion.identity();character.resetRagdollLegs();};
  return {physics,anchors,get active(){return physics.active;},
    knockDown(velocity){
      if(physics.active)return false;
      const points=anchors();
      if(!attached){for(const piece of pieces)presentation.add(piece);attached=true;}
      restore();recovery=null;
      return physics.start(points,velocity);
    },
    step:dt=>physics.step(dt),
    apply(){
      if(!physics.active){if(attached){restore();for(const piece of pieces)player.add(piece);attached=false;}return;}
      if(physics.recovering){
        if(!recovery){
          // Stand up where the body landed, never pull it back to its old spot.
          const old=player.getWorldPosition(new THREE.Vector3()),hip=physics.nodes[1].position;
          const next=new THREE.Vector3(hip.x,terrain.height(hip.x,hip.z),hip.z);
          player.position.copy(player.parent?player.parent.worldToLocal(next.clone()):next);
          player.updateWorldMatrix(true,false);
          presentation.position.add(player.worldToLocal(old));
          recovery={position:presentation.position.clone(),rotation:presentation.quaternion.clone()};
        }
        const t=THREE.MathUtils.smoothstep(physics.age,3.2,4.1);
        presentation.position.copy(recovery.position).multiplyScalar(1-t);presentation.quaternion.copy(recovery.rotation).slerp(new THREE.Quaternion(),t);
        if(lastFeet)character.poseRagdollLegs(lastFeet,1-t);
        return;
      }
      player.updateWorldMatrix(true,false);
      const points=physics.nodes.map(n=>player.worldToLocal(n.position.clone()));
      rotation.setFromUnitVectors(up,points[0].clone().sub(points[1]).normalize());
      presentation.quaternion.copy(rotation);presentation.position.copy(points[1]).sub(rest[1].clone().applyQuaternion(rotation));
      presentation.updateWorldMatrix(true,true);
      lastFeet=physics.nodes.slice(2).map(n=>character.root.worldToLocal(n.position.clone()));
      character.poseRagdollLegs(lastFeet);
    },
    reset(){physics.reset();restore();if(attached){for(const piece of pieces)player.add(piece);attached=false;}},
  };
}
