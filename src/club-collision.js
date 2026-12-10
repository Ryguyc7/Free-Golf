import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';

export const CONTACT_SKIN=.001;

function buildTree(items){
  const bounds=new THREE.Box3();for(const item of items)bounds.union(item.bounds);
  if(items.length<=12)return {bounds,items};
  const size=bounds.getSize(new THREE.Vector3());
  const axis=size.x>size.y?(size.x>size.z?'x':'z'):(size.y>size.z?'y':'z');
  items.sort((a,b)=>a.centre[axis]-b.centre[axis]);
  const middle=Math.floor(items.length/2);
  return {bounds,left:buildTree(items.slice(0,middle)),right:buildTree(items.slice(middle))};
}

// Bake the actual rigid assembly into the head's local frame once. A small
// triangle tree keeps precise face, sole, edge, hosel and shaft checks cheap.
export function createClubCollider(rig,{surfaceOnly=false}={}){
  rig.root.updateMatrixWorld(true);
  const inverse=rig.head.matrixWorld.clone().invert(),items=[];
  rig.root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.geometry.type==='ShapeGeometry'||mesh.userData.collision===false)return;
    const matrix=inverse.clone().multiply(mesh.matrixWorld);
    const positions=mesh.geometry.attributes.position,index=mesh.geometry.index;
    const count=index?index.count:positions.count;
    let part='shaft';for(let node=mesh;node;node=node.parent)if(node===rig.head){part='head';break;}
    for(let i=0;i<count;i+=3){
      const vertices=[0,1,2].map(offset=>new THREE.Vector3().fromBufferAttribute(positions,index?index.getX(i+offset):i+offset).applyMatrix4(matrix));
      const triangle=new THREE.Triangle(...vertices);
      if(triangle.getArea()<1e-14)continue;
      const bounds=new THREE.Box3().setFromPoints(vertices);
      items.push({triangle,bounds,centre:bounds.getCenter(new THREE.Vector3()),normal:triangle.getNormal(new THREE.Vector3()),part});
    }
  });
  const tree=buildTree(items),closest=new THREE.Vector3(),difference=new THREE.Vector3();
  const radius=Math.max(...items.flatMap(item=>[item.triangle.a.length(),item.triangle.b.length(),item.triangle.c.length()]));
  const headRadius=Math.max(...items.filter(item=>item.part==='head').flatMap(item=>[item.triangle.a.length(),item.triangle.b.length(),item.triangle.c.length()]));
  return {
    radius,headRadius,
    overlap(point,ballRadius=BALL_RADIUS){
      if(tree.bounds.distanceToPoint(point)>ballRadius)return null;
      let best=Infinity,nearest=null,surface=null;
      const visit=node=>{
        if(node.bounds.distanceToPoint(point)**2>best)return;
        if(node.items){
          for(const item of node.items){
            item.triangle.closestPointToPoint(point,closest);
            const distance=point.distanceToSquared(closest);
            if(distance<best){best=distance;nearest=item;surface=closest.clone();}
          }
        }else{
          const leftDistance=node.left.bounds.distanceToPoint(point),rightDistance=node.right.bounds.distanceToPoint(point);
          if(leftDistance<rightDistance){visit(node.left);visit(node.right);}else{visit(node.right);visit(node.left);}
        }
      };
      visit(tree);
      if(!nearest)return null;
      const distance=Math.sqrt(best);
      difference.copy(point).sub(surface);
      const inside=!surfaceOnly&&difference.dot(nearest.normal)<-1e-8;
      if(!inside&&distance>ballRadius)return null;
      const normal=distance>1e-8?difference.clone().multiplyScalar((inside?-1:1)/distance):nearest.normal.clone();
      return {point:surface,normal,depth:inside?ballRadius+distance:ballRadius-distance,part:nearest.part};
    },
  };
}

export function clubBallOverlap(collider,position,rotation,ball,radius=BALL_RADIUS){
  const local=new THREE.Vector3(ball.x,ball.y,ball.z).sub(position).applyQuaternion(rotation.clone().invert());
  const overlap=collider.overlap(local,radius);
  if(!overlap)return null;
  return {...overlap,localPoint:overlap.point.clone(),localNormal:overlap.normal.clone(),
    point:overlap.point.applyQuaternion(rotation).add(position),normal:overlap.normal.applyQuaternion(rotation)};
}

// Resolve compound surfaces without allowing the turf to swallow the ball.
// Passive placement/recovery moves the kinematic club, leaving the ball alone.
export function separateClubBall({collider,position,rotation,ball,moveBall=true,terrain=null}){
  for(let i=0;i<16;i++){
    const overlap=clubBallOverlap(collider,position,rotation,ball);
    if(!overlap)return true;
    const push=overlap.normal.multiplyScalar(overlap.depth+CONTACT_SKIN);
    const ground=terrain?.height(ball.x+push.x,ball.z+push.z)??0;
    if(!moveBall||ball.y+push.y<ground+BALL_RADIUS)position.sub(push);
    else{ball.x+=push.x;ball.y+=push.y;ball.z+=push.z;}
  }
  return !clubBallOverlap(collider,position,rotation,ball);
}

// Subdivide by relative travel AND angular travel. Even a fast, rotating club
// cannot skip across a ball between physics ticks; bisection finds first touch.
export function sweepClubBall({collider,from,to,fromRotation,toRotation,ballFrom,ballTo=ballFrom,dt,radius=BALL_RADIUS}){
  const ballStart=new THREE.Vector3(ballFrom.x,ballFrom.y,ballFrom.z),ballEnd=new THREE.Vector3(ballTo.x,ballTo.y,ballTo.z);
  const relativeTravel=new THREE.Vector3().subVectors(to,from).sub(ballEnd.clone().sub(ballStart)).length();
  const travel=relativeTravel+fromRotation.angleTo(toRotation)*collider.radius;
  const steps=Math.max(1,Math.ceil(travel/(radius*.4)));
  const position=new THREE.Vector3(),rotation=new THREE.Quaternion(),ball=new THREE.Vector3();
  const at=time=>{
    position.copy(from).lerp(to,time);rotation.copy(fromRotation).slerp(toRotation,time);
    ball.copy(ballStart).lerp(ballEnd,time);
    return clubBallOverlap(collider,position,rotation,ball,radius);
  };
  let contact=at(0),time=0;
  if(!contact){
    for(let i=1;i<=steps;i++){
      contact=at(i/steps);
      if(!contact)continue;
      let low=(i-1)/steps,high=i/steps;
      for(let pass=0;pass<12;pass++){
        const middle=(low+high)/2;
        if(at(middle))high=middle;else low=middle;
      }
      time=high;contact=at(time);break;
    }
  }
  if(!contact)return null;
  const surfaceFrom=contact.localPoint.clone().applyQuaternion(fromRotation).add(from);
  const surfaceTo=contact.localPoint.clone().applyQuaternion(toRotation).add(to);
  return {...contact,time,headPosition:position.clone(),rotation:rotation.clone(),ballPosition:ball.clone(),
    velocity:surfaceTo.sub(surfaceFrom).divideScalar(dt)};
}
