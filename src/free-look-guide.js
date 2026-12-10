import * as THREE from 'three';
import {ClubPose} from './club-pose.js';
import {CLUBS} from './physics.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';

const AIM_LENGTH=.9,DASH_LENGTH=.10,DASH_GAP=.07;
const DASH_COUNT=Math.ceil(AIM_LENGTH/(DASH_LENGTH+DASH_GAP));
const FADE_IN=.14,FADE_OUT=.38;

// Sample the club address independently; the short direction marker must
// never alter aim, swing input, or the ball while turning the head.
export class FreeLookGuide extends THREE.Group{
  constructor(){
    super();this.name='Free-look short aiming guide';this.visible=false;this.opacity=0;
    this.fadeTarget=0;this.fadeFrom=0;this.fadeElapsed=FADE_OUT;
    // Separate solid strokes use the line renderer's round end caps. Its
    // shader-based dash pattern clips every end square instead.
    const material=new LineMaterial({color:'#fff3d2',linewidth:4.5,
      transparent:true,opacity:.80,depthWrite:false,toneMapped:false,alphaToCoverage:false});
    this.aim=new LineSegments2(new LineSegmentsGeometry(),material);this.aim.frustumCulled=false;
    this.aim.name='Short dashed shot direction';this.add(this.aim);
    this.aimPositions=new Float32Array(DASH_COUNT*6);
    this.motion={swingAngle:0,tiltAngle:0,held:true,channels:{lift:{value:0},angle:{velocity:0}}};
    this.profile=CLUBS.driver;this.pose=new ClubPose(this.motion,this.profile);
    this.contact=new THREE.Vector3();this.point=new THREE.Vector3();this.direction=new THREE.Vector3();
    this.playerRotation=new THREE.Quaternion();
    this.state=[];
  }
  update(dt,{visible,player,pose,motion,profile,faceAngle=0,terrain,rig}){
    const target=visible?1:0,duration=visible?FADE_IN:FADE_OUT;
    if(target!==this.fadeTarget){this.fadeFrom=this.opacity;this.fadeTarget=target;this.fadeElapsed=0;}
    this.fadeElapsed=Math.min(duration,this.fadeElapsed+Math.max(0,dt));
    const t=this.fadeElapsed/duration,ease=t*t*t*(t*(t*6-15)+10);
    this.opacity=THREE.MathUtils.lerp(this.fadeFrom,target,ease);
    // Finish at zero rather than cutting off an exponential tail. Ordinary
    // alpha blending keeps the fade continuous instead of MSAA coverage steps.
    this.visible=visible||this.opacity>0;if(!this.visible)return;
    this.aim.material.opacity=this.opacity*.80;
    if(!visible)return;
    player.updateWorldMatrix(true,false);
    const state=[pose.pitch,motion.tiltAngle,motion.channels.lift.value,motion.channels.angle?.velocity??0,faceAngle,...player.matrixWorld.elements];
    if(this.profile===profile&&this.rig===rig&&this.terrain===terrain&&state.every((value,i)=>Math.abs(value-this.state[i])<1e-6))return;
    this.rig=rig;this.terrain=terrain;this.state=state;
    if(profile!==this.profile){this.profile=profile;this.pose.setProfile(profile);}
    this.pose.pitch=pose.pitch;this.motion.tiltAngle=motion.tiltAngle;
    this.motion.channels.lift.value=motion.channels.lift.value;
    this.motion.channels.angle.velocity=motion.channels.angle?.velocity??0;
    this.motion.swingAngle=0;this.pose.update(this.motion,pose.pitch,0,faceAngle);
    if(rig?.grounding&&terrain)rig.grounding.apply(this.pose,this.motion,terrain,player.matrixWorld);
    this.contact.copy(this.pose.head).applyMatrix4(player.matrixWorld);
    player.getWorldQuaternion(this.playerRotation);
    this.direction.set(-Math.cos(faceAngle),0,-Math.sin(faceAngle)).applyQuaternion(this.playerRotation);
    this.direction.y=0;this.direction.normalize();
    for(let i=0;i<DASH_COUNT;i++)for(let end=0;end<2;end++){
      const distance=Math.min(AIM_LENGTH,i*(DASH_LENGTH+DASH_GAP)+end*DASH_LENGTH);
      this.point.copy(this.contact).addScaledVector(this.direction,distance);
      this.point.y=Math.max(this.contact.y,terrain?.height(this.point.x,this.point.z)??this.contact.y)+.016;
      this.point.toArray(this.aimPositions,i*6+end*3);
    }
    this.aim.geometry.setPositions(this.aimPositions);
  }
  dispose(){this.aim.geometry.dispose();this.aim.material.dispose();}
}
