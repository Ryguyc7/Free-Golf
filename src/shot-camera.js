import * as THREE from 'three';
import { clampCameraPitch } from './camera-look.js';
import { BALL_OFFSET_Z } from './physics.js';
import { EYE_HEIGHT, STANCE_PITCH } from './club-pose.js';

const FOLLOW_DELAY=.25,ENTRY_DURATION=.55,HANDOFF_DURATION=.55;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(t*6-15)+10);};

export class ShotCamera {
  constructor(scene, player, camera, club,terrain=null) {
    this.scene = scene;
    this.player = player;
    this.camera = camera;
    this.club = club;
    this.terrain=terrain;
    this.phase = 'idle';
    this.elapsed = 0;
    this.settledTime = 0;
    this.direction = new THREE.Vector3();
    this.destination = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.orientation = new THREE.Quaternion();
    this.lookMatrix = new THREE.Matrix4();
    this.lookAngles = new THREE.Euler(0, 0, 0, 'YXZ');
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.trackingPitch = 0;
    this.manualLook = false;
    this.fadeOpacity=0;this.transitionElapsed=0;
    this.originPlayerPosition=new THREE.Vector3();this.originPlayerRotation=new THREE.Euler();
    this.originCameraPosition=new THREE.Vector3();this.originCameraRotation=new THREE.Euler();
    this.returnPosition=new THREE.Vector3();this.returnOrientation=new THREE.Quaternion();
    this.trackingPosition=new THREE.Vector3();this.trackingOrientation=new THREE.Quaternion();
    this.handoffStartPosition=new THREE.Vector3();this.handoffEndPosition=new THREE.Vector3();
    this.handoffStartOrientation=new THREE.Quaternion();this.handoffEndOrientation=new THREE.Quaternion();
    this.returnToShot=true;
    this.stanceDistance=-BALL_OFFSET_Z;
    this.stancePitch=STANCE_PITCH;
    this.stanceOrientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(STANCE_PITCH, 0, 0));
  }

  get active() { return this.phase !== 'idle'; }
  get returning(){return this.phase==='handoff'||this.phase.startsWith('fade-');}

  beginReturn(){
    if(!this.active||this.returning)return false;
    if(!this.returnToShot){
      // Keep the detached view exactly where it is, then ease down to the
      // same grounded eye position that release() will attach to the player.
      this.camera.getWorldPosition(this.handoffStartPosition);
      this.camera.getWorldQuaternion(this.handoffStartOrientation);
      const ground=this.terrain?.height(this.handoffStartPosition.x,this.handoffStartPosition.z)??0;
      this.handoffEndPosition.copy(this.handoffStartPosition);
      this.handoffEndPosition.y=(Number.isFinite(ground)?ground:this.originPlayerPosition.y)+EYE_HEIGHT;
      this.lookAngles.setFromQuaternion(this.handoffStartOrientation,'YXZ');
      this.handoffEndOrientation.setFromEuler(new THREE.Euler(clampCameraPitch(this.lookAngles.x),this.lookAngles.y,0,'YXZ'));
      this.phase='handoff';this.transitionElapsed=0;this.fadeOpacity=0;this.club.visible=false;
      return true;
    }
    this.phase='fade-out';this.transitionElapsed=0;this.fadeOpacity=0;this.club.visible=false;
    return true;
  }

  setReturnToShot(enabled){
    this.returnToShot=!!enabled;
    // Changing the cart option during a handoff must not turn its final
    // reparent into a visible jump back to the original shot position.
    if(this.phase==='handoff'&&this.returnToShot){
      this.phase='fade-out';this.transitionElapsed=0;this.fadeOpacity=0;
    }
  }

  setStance(distance,pitch){
    this.stanceDistance=distance;this.stancePitch=pitch;
    this.stanceOrientation.setFromEuler(new THREE.Euler(pitch,0,0));
  }

  start(ball) {
    this.fadeOpacity=0;this.transitionElapsed=0;
    this.originPlayerPosition.copy(this.player.position);this.originPlayerRotation.copy(this.player.rotation);
    this.originCameraPosition.copy(this.camera.position);this.originCameraRotation.copy(this.camera.rotation);
    this.camera.getWorldPosition(this.returnPosition);this.camera.getWorldQuaternion(this.returnOrientation);
    this.trackingPosition.copy(this.returnPosition);this.trackingOrientation.copy(this.returnOrientation);
    this.scene.attach(this.camera); // Preserve the exact view at impact.
    this.direction.set(ball.vx, 0, ball.vz).normalize();
    this.elapsed = 0;
    this.settledTime = 0;
    this.lookYaw = this.lookPitch = 0;
    this.camera.getWorldQuaternion(this.orientation);this.lookAngles.setFromQuaternion(this.orientation,'YXZ');
    this.trackingPitch=this.lookAngles.x;
    this.manualLook = false;
    this.phase = 'delay';
  }

  reset() {
    this.fadeOpacity=0;this.transitionElapsed=0;
    this.player.add(this.camera);
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.set(this.stancePitch, 0, 0);
    this.club.visible = true;
    this.phase = 'idle';
  }

  look(yaw, pitch) {
    if (!this.active || this.returning || (!yaw && !pitch)) return;
    this.lookYaw += yaw;
    this.lookPitch = clampCameraPitch(this.trackingPitch+this.lookPitch+pitch)-this.trackingPitch;
    this.manualLook = true;
  }

  release() {
    if (!this.active) return;
    this.fadeOpacity=0;this.transitionElapsed=0;
    if(!this.returnToShot){
      // Playing without a cart resumes below the detached follow camera,
      // with feet on the terrain rather than suspended at flight height.
      this.camera.getWorldPosition(this.destination);this.camera.getWorldQuaternion(this.orientation);
      this.lookAngles.setFromQuaternion(this.orientation,'YXZ');
      const ground=this.terrain?.height(this.destination.x,this.destination.z)??0;
      this.player.position.set(this.destination.x,Number.isFinite(ground)?ground:this.originPlayerPosition.y,this.destination.z);
      this.player.rotation.set(0,this.lookAngles.y,0);
      this.player.add(this.camera);this.camera.position.set(0,EYE_HEIGHT,0);
      this.camera.rotation.set(clampCameraPitch(this.lookAngles.x),0,0);
      this.club.visible=true;this.phase='idle';this.onRelocate?.();return;
    }
    // Following is a detached camera view, never a player teleport. Restore
    // exact local Euler angles as mouse look edits yaw and pitch directly.
    this.player.position.copy(this.originPlayerPosition);this.player.rotation.copy(this.originPlayerRotation);
    this.player.add(this.camera);this.camera.position.copy(this.originCameraPosition);this.camera.rotation.copy(this.originCameraRotation);
    this.club.visible = true;
    this.phase = 'idle';
  }

  update(ball, dt) {
    if (!this.active||!Number.isFinite(dt)||dt<=0) return;
    if(this.phase==='handoff'){
      this.transitionElapsed+=dt;
      const blend=smooth(this.transitionElapsed/HANDOFF_DURATION);
      this.camera.position.lerpVectors(this.handoffStartPosition,this.handoffEndPosition,blend);
      this.camera.quaternion.slerpQuaternions(this.handoffStartOrientation,this.handoffEndOrientation,blend);
      if(this.transitionElapsed>=HANDOFF_DURATION)this.release();
      return;
    }
    if(this.returning){
      // Freeze the view until it is completely covered. Only then reparent
      // the camera, so no long trip through the course is ever visible.
      this.transitionElapsed+=Math.max(0,dt);
      const ease=t=>{t=Math.min(1,t);return t*t*(3-2*t);};
      if(this.phase==='fade-out'){
        this.fadeOpacity=ease(this.transitionElapsed/.20);
        if(this.transitionElapsed>=.20){
          this.release();this.phase='fade-hold';this.fadeOpacity=1;this.transitionElapsed=0;
        }
      }else if(this.phase==='fade-hold'){
        if(this.transitionElapsed>=.06){this.phase='fade-in';this.transitionElapsed=0;}
      }else{
        this.fadeOpacity=1-ease(this.transitionElapsed/.26);
        if(this.transitionElapsed>=.26){this.fadeOpacity=0;this.phase='idle';}
      }
      return;
    }
    this.elapsed += dt;
    if (this.phase === 'delay') {
      // Let the strike read before easing away from the golfer.
      if (this.elapsed < FOLLOW_DELAY) return;
      this.phase = 'follow';
      this.club.visible = false;
    }

    if (this.phase === 'follow') {
      // Follow the changing flight tangent gently as spin curves the ball.
      const horizontalSpeed=Math.hypot(ball.vx,ball.vz);
      if(horizontalSpeed>.3){
        this.lookTarget.set(ball.vx/horizontalSpeed,0,ball.vz/horizontalSpeed);
        this.direction.lerp(this.lookTarget,1-Math.exp(-2.5*dt)).normalize();
      }
      this.destination.set(ball.x, ball.y, ball.z).addScaledVector(this.direction, -3.6);
      this.destination.y += 1.8;
      this.destination.y=Math.max(this.destination.y,(this.terrain?.height(this.destination.x,this.destination.z)??0)+1.2);
      const entering=this.elapsed<FOLLOW_DELAY+ENTRY_DURATION;
      const entryBlend=smooth((this.elapsed-FOLLOW_DELAY)/ENTRY_DURATION);
      this.trackingPosition.lerp(this.destination,1-Math.exp(-4.5*dt));
      if(entering)this.camera.position.lerpVectors(this.returnPosition,this.trackingPosition,entryBlend);
      else this.camera.position.copy(this.trackingPosition);
      this.camera.position.y=Math.max(this.camera.position.y,(this.terrain?.height(this.camera.position.x,this.camera.position.z)??0)+.25);
      this.lookTarget.set(ball.x, ball.y, ball.z);
      this.lookMatrix.lookAt(this.camera.position, this.lookTarget, this.camera.up);
      this.orientation.setFromRotationMatrix(this.lookMatrix);
      this.lookAngles.setFromQuaternion(this.orientation, 'YXZ');
      this.lookAngles.y += this.lookYaw;
      this.trackingPitch=this.lookAngles.x;
      this.lookAngles.x = clampCameraPitch(this.trackingPitch + this.lookPitch);
      this.lookPitch=this.lookAngles.x-this.trackingPitch;
      this.orientation.setFromEuler(this.lookAngles);
      this.trackingOrientation.slerp(this.orientation,1-Math.exp(-(this.manualLook?16:8)*dt));
      if(entering)this.camera.quaternion.slerpQuaternions(this.returnOrientation,this.trackingOrientation,entryBlend);
      else this.camera.quaternion.copy(this.trackingOrientation);

      this.settledTime = ball.moving ? 0 : this.settledTime + dt;
      if (this.settledTime >= 0.7) {
        this.beginReturn();
      }
    }
  }
}
