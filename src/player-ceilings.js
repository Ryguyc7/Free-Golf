import {rockPlanesFor} from './rock-shapes.js';
import {PLAYER_HEIGHT} from './player-proportions.js';

// Intersect the top sphere of the player capsule with the underside of a
// convex solid. Expanded planes include the rounded head at roof edges too.
function ceilingFeetHeight(object,x,z,radius){
  const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0),dx=x-object.x,dz=z-object.z;
  let low=-Infinity,high=Infinity;
  for(const plane of rockPlanesFor(object)){
    const px=plane.x/object.rx,py=plane.y/object.ry,pz=plane.z/object.rz,length=Math.hypot(px,py,pz);
    const nx=(px*c+pz*s)/length,ny=py/length,nz=(-px*s+pz*c)/length;
    const remaining=plane.constant/length+radius-nx*dx-nz*dz;
    if(Math.abs(ny)<1e-8){if(remaining<0)return null;continue;}
    const height=remaining/ny;
    if(ny<0)low=Math.max(low,height);else high=Math.min(high,height);
  }
  if(!Number.isFinite(low)||low>high)return null;
  return object.y+object.ry*.62+low-(PLAYER_HEIGHT-radius);
}

export function resolvePlayerCeilings(position,previous,movement,objects,radius=.28){
  // Integration can end a frame with negative velocity while the feet still
  // rose overall across the jump apex. That frame can hit a low ceiling too.
  if(position.y<=previous.y)return false;
  let ceiling=Infinity;
  for(const object of objects.queryBounds?.(previous,position,radius)??objects){
    if(object.kind!=='rock')continue;
    const feet=ceilingFeetHeight(object,position.x,position.z,radius);
    if(feet!==null&&previous.y<=feet+.025&&position.y>feet)ceiling=Math.min(ceiling,feet);
  }
  if(!Number.isFinite(ceiling))return false;
  position.y=ceiling-.002;movement.vy=0;return true;
}
