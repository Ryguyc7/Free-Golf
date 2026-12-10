import * as THREE from 'three';
import { BALL_RADIUS, CLUBS } from './physics.js';
import { ClubPose } from './club-pose.js';
import { clubBallOverlap } from './club-collision.js';

const GREEN=new THREE.Color('#65ef70'),RED=new THREE.Color('#ff4b42');
const LINE_RADIUS=.003,ARC_RISE=.010;

function aimLineGeometry(){
  // A latitude band around the near half of the ball. The far half is omitted
  // so it can never show through or leave a bright outline behind the ball.
  const positions=[],indices=[],segments=64;
  for(let i=0;i<=segments;i++){
    const angle=THREE.MathUtils.lerp(-Math.PI/2,Math.PI/2,i/segments);
    const x=Math.sin(angle)*BALL_RADIUS,z=Math.cos(angle)*BALL_RADIUS;
    const halfHeight=LINE_RADIUS*THREE.MathUtils.smoothstep(Math.cos(angle),0,.08);
    positions.push(x,-halfHeight,z,x,halfHeight,z);
    if(i<segments){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  return geometry;
}

export class BallAimRing extends THREE.Group {
  constructor(){
    super();this.name='Ball strike-height surface band';this.visible=false;
    const geometry=aimLineGeometry();
    this.base=geometry.attributes.position.array.slice();
    geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),BALL_RADIUS+.003);
    this.ring=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:GREEN,side:THREE.DoubleSide,
      transparent:true,opacity:.98,depthWrite:false,toneMapped:false}));
    this.ring.renderOrder=2;this.add(this.ring);
    const ink=new THREE.MeshBasicMaterial({color:'#17291e',side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
    this.bandOutline=new THREE.Mesh(geometry.clone(),ink);this.bandOutline.renderOrder=1;this.add(this.bandOutline);
    this.viewRotation=new THREE.Quaternion();
    this.previewMotion={swingAngle:0,tiltAngle:0,held:true,channels:{lift:{value:0},angle:{velocity:6}}};
    this.profile=CLUBS.driver;this.preview=new ClubPose(this.previewMotion,this.profile);
    this.point=new THREE.Vector3();
    this.viewer=new THREE.Vector3();
    this.heightError=0;this.offset=0;
    this.horizontalAligned=false;
    this.ballLocal=new THREE.Vector3();this.axis=new THREE.Vector3();this.radial=new THREE.Vector3();this.target=new THREE.Vector3();
    this.cross=new THREE.Vector3();this.reachRotation=new THREE.Quaternion();this.inverse=new THREE.Matrix4();
    this.reachState=[];this.reachable=false;
  }

  canReach({rig,terrain,ball,player,pose,motion,faceAngle}){
    const state=[ball.x,ball.y,ball.z,pose.pitch,motion.tiltAngle,motion.channels.lift.value,faceAngle,...player.matrixWorld.elements];
    if(rig===this.reachRig&&terrain===this.reachTerrain&&state.every((value,i)=>Math.abs(value-this.reachState[i])<1e-6))return this.reachable;
    this.reachRig=rig;this.reachTerrain=terrain;this.reachState=state;this.reachable=false;
    this.inverse.copy(player.matrixWorld).invert();this.ballLocal.set(ball.x,ball.y,ball.z).applyMatrix4(this.inverse);
    // At angle zero, remove face twist to recover the tilted swing-plane axis.
    this.reachRotation.copy(this.preview.faceRotation).invert().premultiply(this.preview.rotation);
    this.axis.copy(this.preview.swingAxis).applyQuaternion(this.reachRotation).normalize();
    this.radial.copy(this.preview.head).sub(this.preview.hand);
    this.target.copy(this.ballLocal).sub(this.preview.hand);
    const axial=this.radial.dot(this.axis),targetAxial=this.target.dot(this.axis);
    this.radial.addScaledVector(this.axis,-axial);this.target.addScaledVector(this.axis,-targetAxial);
    const radius=this.radial.length(),reach=BALL_RADIUS+.04+(rig.collider.headRadius??.22);
    if(Math.hypot(this.target.length()-radius,targetAxial-axial)>reach)return false;
    const angle=Math.atan2(this.axis.dot(this.cross.crossVectors(this.radial,this.target)),this.radial.dot(this.target));
    const span=Math.asin(Math.min(1,reach/Math.max(.01,radius)))+.05;
    const first=Math.max(-2.75,angle-span),last=Math.min(2.75,angle+span);
    if(first>last)return false;
    const steps=Math.max(1,Math.ceil((last-first)/.035));
    // Sample only the nearby arc section, with the same generous head-contact
    // margin as gameplay. Cached while standing still; the real swing is untouched.
    for(let i=0;i<=steps;i++){
      this.previewMotion.swingAngle=THREE.MathUtils.lerp(first,last,i/steps);
      this.preview.update(this.previewMotion,pose.pitch,0,faceAngle);
      if(terrain&&rig.grounding)rig.grounding.apply(this.preview,this.previewMotion,terrain,player.matrixWorld);
      this.point.copy(this.preview.head).applyMatrix4(player.matrixWorld);
      player.getWorldQuaternion(this.reachRotation).multiply(this.preview.rotation).multiply(rig.head.quaternion);
      const contact=clubBallOverlap(rig.collider,this.point,this.reachRotation,ball,BALL_RADIUS+.04);
      if(contact?.part==='head'){this.reachable=true;break;}
    }
    this.previewMotion.swingAngle=0;this.preview.update(this.previewMotion,pose.pitch,0,faceAngle);
    return this.reachable;
  }

  update({camera,ball,player,pose,motion,profile,rig,terrain,faceAngle=0,visible=true}){
    this.visible=visible&&!ball.moving&&!ball.inCup&&!ball.inWater&&!ball.holed
      &&Math.hypot(player.position.x-ball.x,player.position.z-ball.z)<5;
    if(!this.visible){this.horizontalAligned=false;return;}
    if(profile!==this.profile){this.profile=profile;this.preview.setProfile(profile);}
    // Sample the bottom of the swing rather than the raised backswing. Reuse
    // the actual pose math, filtered look pitch and current wrist/lift input.
    this.previewMotion.channels.lift.value=motion.channels.lift.value;
    this.previewMotion.tiltAngle=motion.tiltAngle;
    this.preview.pitch=pose.pitch;
    this.preview.update(this.previewMotion,pose.pitch,0,faceAngle);
    player.updateWorldMatrix(true,false);
    this.point.set(this.preview.head.x,this.preview.head.y,this.preview.head.z).applyMatrix4(player.matrixWorld);
    // Judge alignment at the strike position, not the raised backswing. Keep
    // vertical error available to the red/green guide, but hide it when the
    // ball is too far sideways or in front/behind the intended contact area.
    const alignmentRadius=BALL_RADIUS+profile.faceWidth+.02;
    const margin=this.horizontalAligned?.025:0;
    this.horizontalAligned=Math.hypot(this.point.x-ball.x,this.point.z-ball.z)<=alignmentRadius+margin;
    if(!this.horizontalAligned){this.visible=false;return;}
    this.heightError=this.point.y-(ball.y-BALL_RADIUS+this.preview.addressHeight);
    if(rig?.collider){
      if(!this.canReach({rig,terrain,ball,player,pose,motion,faceAngle})){this.visible=false;return;}
    }else if(Math.abs(this.heightError)>BALL_RADIUS+profile.radius+.04){this.visible=false;return;}
    const error=Math.abs(this.heightError);
    this.ring.material.color.copy(GREEN).lerp(RED,THREE.MathUtils.smoothstep(error,.025,.10));
    const maxOffset=BALL_RADIUS*.58;
    this.offset=THREE.MathUtils.clamp(this.heightError/(BALL_RADIUS*1.4),-1,1)*maxOffset;
    this.position.set(ball.x,ball.y,ball.z);camera.getWorldPosition(this.viewer);
    // Follow the visible hemisphere, including steep downward camera angles.
    // A world-horizontal band disappears below the ball at low aim heights.
    camera.getWorldQuaternion(this.viewRotation);
    this.up.set(0,1,0).applyQuaternion(this.viewRotation);this.lookAt(this.viewer);
    const positions=this.ring.geometry.attributes.position;
    const skin=(BALL_RADIUS+.0015)/BALL_RADIUS;
    const outlinePositions=this.bandOutline.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const rise=ARC_RISE*(1-this.base[i*3+2]/BALL_RADIUS);
      const y=this.base[i*3+1]+this.offset+rise;
      const radius=Math.sqrt(Math.max(0,BALL_RADIUS**2-y*y));
      positions.setXYZ(i,this.base[i*3]/BALL_RADIUS*radius*skin,y*skin,this.base[i*3+2]/BALL_RADIUS*radius*skin);
      const outlineY=this.base[i*3+1]*1.65+this.offset+rise,outlineRadius=Math.sqrt(Math.max(0,BALL_RADIUS**2-outlineY**2));
      const outlineSkin=(BALL_RADIUS+.0007)/BALL_RADIUS;
      outlinePositions.setXYZ(i,this.base[i*3]/BALL_RADIUS*outlineRadius*outlineSkin,outlineY*outlineSkin,this.base[i*3+2]/BALL_RADIUS*outlineRadius*outlineSkin);
    }
    positions.needsUpdate=true;outlinePositions.needsUpdate=true;
  }
}
