import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';
import {rockSurfaceAt} from './rock-surface.js';
import {ballType,equippedBallType,onBallTypeChange} from './ball-types.js';
import {ballSurfacePixels} from './ball-patterns.js';

const axis=new THREE.Vector3();
const rotation=new THREE.Quaternion();
const travel=new THREE.Vector3(),normal=new THREE.Vector3();
const up=new THREE.Vector3(0,1,0);

function supportSurface(ball,terrain,rock=ball.rockSupport){
  const ground=terrain?.sample(ball.x,ball.z)??{height:ball.groundHeight??0,nx:0,ny:1,nz:0};
  const support=rock&&rockSurfaceAt(rock,ball.x,ball.z);
  return support&&support.height>=ground.height?support:ground;
}

function onSurface(ball,radius,terrain,rock=ball.rockSupport){
  if(ball.terrainGrounded===false)return false;
  const surface=supportSurface(ball,terrain,rock);
  return ball.y<=surface.height+radius/surface.ny+.004;
}

// Visual angular momentum is independent of travel: a ball keeps spinning at
// the apex, during bounces and after leaving a slope. It never changes physics.
export class BallRotation {
  constructor(radius=BALL_RADIUS){this.radius=radius;this.angularVelocity=new THREE.Vector3();this.ball=null;this.flying=false;}
  launch(ball){
    this.ball=ball;this.flying=true;
    travel.set(ball.vx??0,0,ball.vz??0);
    const speed=travel.length();
    this.angularVelocity.crossVectors(travel,up);
    if(speed<1e-8)this.angularVelocity.set(1,0,0);
    this.angularVelocity.normalize().multiplyScalar(THREE.MathUtils.clamp(8+speed*.75+Math.abs(ball.vy??0)*.2,8,60));
    this.angularVelocity.y=THREE.MathUtils.clamp(-(ball.sideSpin??0)*Math.PI/30,-35,35);
  }
  update(mesh,from,ball,dt,terrain=null){
    if(!(dt>0))return;
    if(this.ball!==ball){this.ball=ball;this.angularVelocity.set(0,0,0);this.flying=false;}
    if(!ball.moving||ball.inCup||ball.inWater||ball.onTee){this.angularVelocity.set(0,0,0);this.flying=false;return;}
    if(onSurface(from,this.radius,terrain,from.rockSupport??ball.rockSupport)&&onSurface(ball,this.radius,terrain)){
      const angle=rollBall(mesh,from,ball,this.radius,terrain)??0;
      this.angularVelocity.copy(axis).multiplyScalar(angle/dt);
      this.flying=false;return;
    }
    if(!this.flying&&this.angularVelocity.lengthSq()<1e-10)this.launch(ball);
    this.flying=true;
    // Keep very fast rolling hops legible at normal display refresh rates.
    const speed=Math.min(this.angularVelocity.length(),80);
    if(speed<1e-9)return;
    axis.copy(this.angularVelocity).normalize();rotation.setFromAxisAngle(axis,speed*dt);
    mesh.quaternion.premultiply(rotation).normalize();
  }
}

// World-space rolling: distance = radius * angle, with the axis perpendicular
// to travel. Using actual displacement keeps slowing, reversing and turns honest.
export function rollBall(mesh,from,to,radius=BALL_RADIUS,terrain=null){
  if(to.inCup||to.inWater||to.onTee||to.terrainGrounded===false)return;
  const start=supportSurface(from,terrain,from.rockSupport??to.rockSupport);
  const end=supportSurface(to,terrain);
  if(from.y>start.height+radius/start.ny+.004||to.y>end.height+radius/end.ny+.004)return;
  normal.set(start.nx+end.nx,start.ny+end.ny,start.nz+end.nz).normalize();
  travel.set(to.x-from.x,to.y-from.y,to.z-from.z).addScaledVector(normal,-travel.dot(normal));
  const distance=travel.length();
  if(distance<1e-9)return;
  axis.crossVectors(normal,travel).normalize();
  rotation.setFromAxisAngle(axis,distance/radius);
  mesh.quaternion.premultiply(rotation).normalize();
  return distance/radius;
}

export function createBallGeometry(radius=BALL_RADIUS){
  const geometry=new THREE.SphereGeometry(radius,48,32);
  const centres=[],count=112,goldenAngle=Math.PI*(3-Math.sqrt(5));
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),angle=i*goldenAngle;
    centres.push([Math.cos(angle)*r,y,Math.sin(angle)*r]);
  }
  const positions=geometry.attributes.position;
  const rim=1-Math.cos(.13),depth=radius*.012;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i)/radius,y=positions.getY(i)/radius,z=positions.getZ(i)/radius;
    let nearest=-1;
    for(const centre of centres)nearest=Math.max(nearest,x*centre[0]+y*centre[1]+z*centre[2]);
    const bowl=Math.max(0,1-(1-nearest)/rim);
    const scale=1-depth/radius*bowl*bowl;
    positions.setXYZ(i,x*radius*scale,y*radius*scale,z*radius*scale);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.name='Simple golf ball with broad shallow dimples';
  return geometry;
}

const ballTextureData=new Map();
function ballTexture(typeId){
  if(!ballTextureData.has(typeId))ballTextureData.set(typeId,ballSurfacePixels(typeId));
  const {data,width,height}=ballTextureData.get(typeId);
  const map=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.UnsignedByteType);
  map.name=`${ballType(typeId).name} markings`;map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;
  map.anisotropy=2;map.needsUpdate=true;return map;
}

export function createBallMaterial(typeId=null){
  const type=typeId===null?equippedBallType():ballType(typeId);
  const material=new THREE.MeshStandardMaterial({color:'#ffffff',map:ballTexture(type.id),roughness:type.roughness,metalness:0,flatShading:false});
  material.name=type.title;material.userData.ballTypeId=type.id;
  // The live ball updates immediately when the keeper hands over fresh gear.
  // Texture size and shader stay identical; there is no per-frame polling.
  const unsubscribe=typeId===null?onBallTypeChange(next=>{
    const previous=material.map;material.map=ballTexture(next.id);material.roughness=next.roughness;
    material.name=next.title;material.userData.ballTypeId=next.id;previous.dispose();
  }):()=>{};
  material.addEventListener('dispose',unsubscribe);return material;
}
