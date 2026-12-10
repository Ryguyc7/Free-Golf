import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';

export function clubFaceSize(profile) {
  if(profile.head==='driver')return {width:.245,height:.107,centreY:-.002,centreZ:-.008};
  if(profile.head==='putter')return {width:.248,height:.039,centreY:0,centreZ:0};
  if(profile.head==='hockey')return {width:.235,height:.082,centreY:.001,centreZ:-.105};
  const wedge=profile.head==='wedge';
  const width=wedge?.266:(profile.name==='5 Iron'?.286:.274);
  return {width:width*.9,height:(wedge?.148:.126)*.82,centreY:-.001,centreZ:-.002};
}

// Measure the simulation's swept sphere contact before the ball launches.
// Keep both contact points in the club's frame at impact, so looking around,
// loft, opening the face and a fast swing cannot move the recorded mark.
export function measureClubImpact({from,to,fromRotation,toRotation,ball,profile,contact}) {
  if(contact){
    const size=clubFaceSize(profile),point=contact.localPoint,normal=contact.localNormal;
    return {time:contact.time,name:profile.name,kind:profile.head,size,
      point:point.clone(),normal:normal.clone(),ballNormal:normal.clone().negate(),
      face:{x:point.z-size.centreZ,y:point.y-size.centreY},
      ball:{x:-normal.z,y:-normal.y},backhand:normal.x>0};
  }
  const start=new THREE.Vector3(from.x,from.y,from.z);
  const travel=new THREE.Vector3(to.x-from.x,to.y-from.y,to.z-from.z);
  const relative=start.clone().sub(new THREE.Vector3(ball.x,ball.y,ball.z));
  const radius=profile.radius+BALL_RADIUS;
  const a=travel.lengthSq(),b=2*relative.dot(travel),c=relative.lengthSq()-radius*radius;
  let time=0;
  if(c>0){
    const discriminant=b*b-4*a*c;
    if(a<1e-16||discriminant<0)return null;
    time=(-b-Math.sqrt(discriminant))/(2*a);
    if(time<0||time>1)return null;
  }
  const rotation=fromRotation.clone().slerp(toRotation,time);
  const head=start.addScaledVector(travel,time);
  const normal=new THREE.Vector3(ball.x,ball.y,ball.z).sub(head);
  if(normal.lengthSq()<1e-16)normal.set(-1,0,0).applyQuaternion(rotation);
  else normal.normalize();
  const localNormal=normal.applyQuaternion(rotation.invert());
  const size=clubFaceSize(profile);
  return {
    time,
    name:profile.name,
    kind:profile.head,
    size,
    // Horizontal +Z is the heel; -Z is the toe when viewing the striking face.
    face:{x:localNormal.z*profile.radius-size.centreZ,y:localNormal.y*profile.radius-size.centreY},
    ball:{x:-localNormal.z,y:-localNormal.y},
    backhand:localNormal.x>0,
  };
}
