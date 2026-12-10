import { rockSurfaceAt, separateSceneryPlayer } from './scenery-collision.js';
import {resolvePlayerCeilings} from './player-ceilings.js';

const TERRAIN_STEP_HEIGHT=.18;

function separateTerrainWall(position,previous,floorHeight,wasGrounded){
  const reachable=Math.max(previous.y,position.y)+(wasGrounded?TERRAIN_STEP_HEIGHT:.025);
  const allowed=(x,z)=>floorHeight(x,z)<=reachable;
  if(allowed(position.x,position.z))return;
  const targetX=position.x,targetZ=position.z;
  // Keep the feet on their current side of a tall terrain edge. A heightfield
  // can describe its roof, but that roof is not a landing when approached
  // from underneath. Find the last clear point, then allow tangential motion.
  let low=0,high=1;
  if(allowed(previous.x,previous.z))for(let i=0;i<18;i++){
    const middle=(low+high)/2;
    if(allowed(previous.x+(targetX-previous.x)*middle,previous.z+(targetZ-previous.z)*middle))low=middle;else high=middle;
  }
  position.x=previous.x+(targetX-previous.x)*low;
  position.z=previous.z+(targetZ-previous.z)*low;
  if(allowed(targetX,position.z))position.x=targetX;
  if(allowed(position.x,targetZ))position.z=targetZ;
}

function playerSupportAt(object,x,z){
  const direct=rockSurfaceAt(object,x,z);if(direct||!object.stepHeight)return direct;
  // The capsule touches a low porch edge before its centre crosses it. Probe
  // that contact footprint so the existing step-up can happen before the
  // side collision pushes the player back. Walls and ordinary rocks keep
  // their original exact surface checks.
  const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0),dx=x-object.x,dz=z-object.z;
  const localX=dx*c-dz*s,localZ=dx*s+dz*c;
  const edgeX=Math.max(-object.rx+1e-6,Math.min(object.rx-1e-6,localX)),edgeZ=Math.max(-object.rz+1e-6,Math.min(object.rz-1e-6,localZ));
  if(Math.hypot(localX-edgeX,localZ-edgeZ)>.28)return null;
  return rockSurfaceAt(object,object.x+edgeX*c+edgeZ*s,object.z-edgeX*s+edgeZ*c);
}

// Resolve feet in world space so a rock stays solid independently of the
// terrain beneath it. Jump height remains relative to the current ground base.
export function resolvePlayerScenery(position,previous,movement,objects,floorHeight,{wasGrounded=false,followFloor=true}={}){
  resolvePlayerCeilings(position,previous,movement,objects);
  separateTerrainWall(position,previous,floorHeight,wasGrounded);
  const supportAt=()=>{
    const floor=floorHeight(position.x,position.z);
    const crossingFloor=movement.vy<=0&&previous.y>=floor-.025&&position.y<=floor+.002;
    const followingFloor=wasGrounded&&followFloor&&Math.abs(floor-previous.y)<=TERRAIN_STEP_HEIGHT;
    let support=crossingFloor||followingFloor?floor:null;
    for(const object of objects.queryBounds?.(position,position,.28)??objects){
      if(object.kind!=='rock')continue;
      const top=playerSupportAt(object,position.x,position.z);if(!top||top.ny<.45||top.height<floor)continue;
      const crossing=movement.vy<=0&&previous.y>=top.height-.025&&position.y<=top.height+.002;
      const following=wasGrounded&&Math.abs(top.height-previous.y)<=(object.stepHeight||.18);
      if((crossing||following)&&(support===null||top.height>support))support=top.height;
    }
    return support;
  };
  const support=supportAt();if(support!==null)position.y=support;
  // Landing happens first, so horizontal overlap correction cannot knock the
  // player off the surface they have just landed on.
  separateSceneryPlayer(position,objects);
  separateTerrainWall(position,previous,floorHeight,wasGrounded);
  const finalSupport=supportAt();
  if(finalSupport!==null){
    position.y=finalSupport;
    if(!wasGrounded&&movement.vy<0)movement.landing=-Math.min(.07,-movement.vy*.012);
    movement.vy=0;movement.grounded=true;
  }else movement.grounded=false;
  movement.height=Math.max(0,position.y-floorHeight(position.x,position.z));
}
