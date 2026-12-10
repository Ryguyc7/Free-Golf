import { BALL_RADIUS, BALL_OFFSET_Z, CLUBS } from './physics.js';
import * as THREE from 'three';
import { clubGripOffset, clubShaftDirection } from './club-rig.js';
import { PLAYER_EYE_HEIGHT } from './player-proportions.js';

export const EYE_HEIGHT = PLAYER_EYE_HEIGHT;
export const STANCE_PITCH = -Math.atan2(EYE_HEIGHT - BALL_RADIUS, -BALL_OFFSET_Z);

const pitchAxis=new THREE.Vector3(1,0,0);

// Close to the ball, aim controls strike height. Looking farther up carries
// the whole held club with the head; wrist tilt remains relative to the grip.
export class ClubPose {
  constructor(motion, profile = CLUBS.driver) {
    this.head = { x: 0, y: 0, z: 0 };
    this.hand = { x: 0, y: 0, z: 0 };
    this.rotation=new THREE.Quaternion();
    this.baseRotation=new THREE.Quaternion();
    this.pitchRotation=new THREE.Quaternion();
    this.faceRotation=new THREE.Quaternion();
    this.offset=new THREE.Vector3();
    this.setProfile(profile);
    this.reset(motion);
  }

  setProfile(profile) {
    this.gripOffset=clubGripOffset(profile);
    this.shaftAxis=clubShaftDirection(profile);
    this.swingAxis=new THREE.Vector3(0,-this.shaftAxis.z,this.shaftAxis.y);
    const loft = profile.loft * Math.PI / 180;
    const faceX = profile.head === 'hockey' ? -.016 : profile.head === 'driver' ? -.1015 : profile.head === 'putter' ? -.048 : profile.head === 'wedge' ? -.0365 : -.030;
    const faceY = profile.head === 'hockey' ? .001 : profile.head === 'driver' ? -.002 : profile.head === 'putter' ? 0 : -.001;
    // Calibrate the centre of the lofted face to a grounded ball at the bottom
    // of the arc, instead of holding every club centre 85 mm above the grass.
    this.addressHeight = Math.max(.006, BALL_RADIUS - (BALL_RADIUS - faceX) * Math.sin(loft) - faceY * Math.cos(loft));
    this.heightOffset = this.addressHeight - .085;
    this.gripX=0;
    this.gripY=this.addressHeight+this.gripOffset.y;
    this.gripZ=-.12;
    // Match the ball to the bottom of the real arc. Using the raised resting
    // pose here puts the ball too close to a short club's striking face.
    this.addressDistance=this.gripOffset.z-this.gripZ;
    this.stancePitch=-Math.atan2(EYE_HEIGHT-BALL_RADIUS,this.addressDistance);
  }

  reset(motion, pitch = this.stancePitch) {
    this.pitch = pitch;
    this.update(motion, pitch, 0);
  }

  update(motion, pitch, dt, faceAngle=0,groundOffset=0) {
    this.pitch += (pitch - this.pitch) * (1 - Math.exp(-12 * dt));
    const aim = this.pitch - this.stancePitch;
    const fineAim=Math.min(aim,.45);
    // Fine look aim changes height, without pushing the head away from you.
    // Mouse movement while holding the club still controls wrist tilt.
    const tilt = 0;
    this.tilt = tilt;
    this.lookHeight = Math.max(-.20, Math.min(.25, fineAim * .58));
    this.faceRotation.setFromAxisAngle(this.shaftAxis,-faceAngle);
    this.baseRotation.setFromAxisAngle(this.swingAxis,motion.swingAngle);
    this.pitchRotation.setFromAxisAngle(pitchAxis,tilt);
    this.baseRotation.premultiply(this.pitchRotation);
    // Anchor the real grip beside the body. Club length and lie determine the
    // address distance, rather than placing short clubs at a long-club reach.
    this.hand.x=this.gripX;
    this.hand.y=this.gripY+motion.channels.lift.value+this.lookHeight;
    this.hand.z=this.gripZ;
    // Twist in the club's local shaft frame, around the fixed grip. Swing,
    // wrist tilt and looking then carry that same shaft axis into the world.
    this.rotation.copy(this.baseRotation).multiply(this.faceRotation)
      .premultiply(this.pitchRotation.setFromAxisAngle(pitchAxis,motion.tiltAngle));
    this.offset.copy(this.gripOffset).applyQuaternion(this.rotation);
    this.head.x=this.hand.x-this.offset.x;
    this.head.y=this.hand.y-this.offset.y;
    this.head.z=this.hand.z-this.offset.z;
    this.lookCarry=Math.max(0,aim-.45);
    if(this.lookCarry>0){
      this.pitchRotation.setFromAxisAngle(pitchAxis,this.lookCarry);
      this.rotation.premultiply(this.pitchRotation);
      for(const point of [this.head,this.hand]){
        this.offset.set(point.x,point.y-EYE_HEIGHT,point.z).applyQuaternion(this.pitchRotation);
        point.x=this.offset.x;point.y=this.offset.y+EYE_HEIGHT;point.z=this.offset.z;
      }
    }
    this.groundDepth=Math.max(0,groundOffset+.005-this.head.y);
    // Depth is a strike-quality/effects sample, never a rigid ground response.
    // Keep the same smooth circle and grip even when swinging through turf.
  }
}
