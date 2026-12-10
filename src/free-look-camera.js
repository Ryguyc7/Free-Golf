import * as THREE from 'three';
import {clampCameraPitch} from './camera-look.js';

export const HEAD_TURN_LIMIT=115*Math.PI/180;

// Temporary head rotation stays at the player's eyes. Body heading, club pose,
// and the original aiming pitch remain fixed until the view settles back.
export class FreeLookCamera {
  constructor(scene,player,camera,club,terrain){
    Object.assign(this,{scene,player,camera,club,terrain});this.phase='idle';
    this.angles=new THREE.Euler(0,0,0,'YXZ');this.orientation=new THREE.Quaternion();
  }
  get active(){return this.phase!=='idle';}
  get held(){return this.phase==='look';}
  get aimPitch(){return this.active?this.saved.aimPitch:this.camera.rotation.x;}
  open(){
    if(this.held)return;
    this.angles.setFromQuaternion(this.camera.quaternion,'YXZ');
    if(!this.active){
      this.saved={position:this.camera.position.clone(),rotation:this.camera.quaternion.clone(),
        fov:this.camera.fov,yaw:this.angles.y,roll:this.angles.z,aimPitch:this.camera.rotation.x};
    }
    // Re-holding midway through the return starts from the current head pose.
    this.yaw=this.angles.y;this.pitch=this.angles.x;this.roll=this.angles.z;this.phase='look';
  }
  look(dx,dy,sensitivity=1){
    if(!this.held)return;
    this.yaw=THREE.MathUtils.clamp(this.yaw-dx*.0018*sensitivity,this.saved.yaw-HEAD_TURN_LIMIT,this.saved.yaw+HEAD_TURN_LIMIT);
    this.pitch=clampCameraPitch(this.pitch-dy*.0018*sensitivity);
  }
  release(){if(this.held)this.phase='return';}
  reset(){
    if(!this.active)return;
    this.camera.position.copy(this.saved.position);this.camera.quaternion.copy(this.saved.rotation);
    this.camera.fov=this.saved.fov;this.camera.updateProjectionMatrix();this.phase='idle';
  }
  update(dt){
    if(!this.active||dt<=0)return;
    if(this.held)this.orientation.setFromEuler(this.angles.set(this.pitch,this.yaw,this.roll,'YXZ'));
    else this.orientation.copy(this.saved.rotation);
    this.camera.quaternion.slerp(this.orientation,1-Math.exp(-(this.held?24:12)*dt));
    if(!this.held&&this.camera.quaternion.angleTo(this.orientation)<.002)this.reset();
  }
}
