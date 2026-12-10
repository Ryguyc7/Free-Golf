import * as THREE from 'three';
import { createGolferPortraitLighting } from './golfer-portrait-lighting.js';

// One camera and one render pass. Opening the editor never relights the forest.
export class GolferCustomizationView {
  constructor({scene,player,camera,subjects=[]}){
    Object.assign(this,{scene,player,camera});this.active=false;this.closing=false;
    this.lighting=createGolferPortraitLighting(subjects);
    this.destination=new THREE.Vector3();this.orientation=new THREE.Quaternion();
    this.startPosition=new THREE.Vector3();this.startRotation=new THREE.Quaternion();
    this.returnPosition=new THREE.Vector3();this.returnRotation=new THREE.Quaternion();
    this.anchor=new THREE.Vector3();this.facing=new THREE.Quaternion();
    this.right=new THREE.Vector3();this.target=new THREE.Vector3();this.lookMatrix=new THREE.Matrix4();
    this.closePlayer=new THREE.Quaternion();this.portraitAspect=NaN;
    this.displayPosition=new THREE.Vector3();this.closePosition=new THREE.Vector3();
  }
  framePortrait(){
    const {camera}=this;
    this.destination.set(0,1.05,-3.05).applyQuaternion(this.facing).add(this.anchor);
    this.right.set(-1,0,0).applyQuaternion(this.facing);
    this.target.copy(this.anchor);this.target.y+=.78;
    const horizontalOffset=camera.aspect>1.3?.32:.48;
    this.target.addScaledVector(this.right,-horizontalOffset*3.05*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect);
    this.orientation.setFromRotationMatrix(this.lookMatrix.lookAt(this.destination,this.target,camera.up));
    this.portraitAspect=camera.aspect;
  }
  open({facing=null,position=null}={}){
    if(this.active)return false;
    const {camera,player,scene}=this;
    this.saved={parent:camera.parent,position:camera.position.clone(),rotation:camera.rotation.clone(),
      fov:camera.fov,playerPosition:player.position.clone(),playerRotation:player.quaternion.clone(),playerEuler:player.rotation.clone()};
    camera.getWorldPosition(this.returnPosition);camera.getWorldQuaternion(this.returnRotation);
    this.startPosition.copy(this.returnPosition);this.startRotation.copy(this.returnRotation);
    player.getWorldPosition(this.anchor);player.getWorldQuaternion(this.facing);
    if(position)this.anchor.copy(position);
    this.displayPosition.copy(this.anchor);
    if(player.parent)player.parent.worldToLocal(this.displayPosition);
    this.baseYaw=player.rotation.y;
    if(facing){
      this.facing.copy(facing);
      this.baseYaw=new THREE.Euler().setFromQuaternion(this.facing,'YXZ').y;
    }
    this.angle=0;this.targetAngle=0;this.elapsed=0;
    scene.attach(camera);this.active=true;this.closing=false;this.lighting.setAmount(0);this.framePortrait();
    return true;
  }
  rotate(angle){if(this.active&&!this.closing)this.targetAngle+=angle;}
  resetRotation(){this.targetAngle=0;}
  close(){
    if(!this.active||this.closing)return false;
    this.closing=true;this.elapsed=0;
    this.startPosition.copy(this.camera.position);this.startRotation.copy(this.camera.quaternion);
    this.closeFov=this.camera.fov;this.closePlayer.copy(this.player.quaternion);this.closeLight=this.lighting.amount;
    this.closePosition.copy(this.player.position);
    return true;
  }
  update(dt){
    if(!this.active)return false;
    const {camera,player,saved}=this;this.elapsed+=dt;
    const t=Math.min(1,this.elapsed/(this.closing ? .4 : .65)),ease=t*t*(3-2*t);
    const previousFov=camera.fov;
    if(this.closing){
      camera.position.lerpVectors(this.startPosition,this.returnPosition,ease);
      camera.quaternion.slerpQuaternions(this.startRotation,this.returnRotation,ease);
      camera.fov=THREE.MathUtils.lerp(this.closeFov,saved.fov,ease);
      player.quaternion.slerpQuaternions(this.closePlayer,saved.playerRotation,ease);
      player.position.lerpVectors(this.closePosition,saved.playerPosition,ease);
      this.lighting.setAmount(this.closeLight*(1-ease));
      if(t===1){
        saved.parent.add(camera);camera.position.copy(saved.position);
        // Quaternion interpolation can represent a pure yaw as 180-degree
        // pitch/roll plus the opposite yaw. Restore the original Euler angles
        // because mouse look edits yaw and pitch directly after this transition.
        camera.rotation.copy(saved.rotation);player.rotation.copy(saved.playerEuler);player.position.copy(saved.playerPosition);
        this.active=false;this.closing=false;
      }
    }else{
      this.angle=THREE.MathUtils.damp(this.angle,this.targetAngle,12,dt);
      player.rotation.y=this.baseYaw+this.angle;
      player.position.lerpVectors(saved.playerPosition,this.displayPosition,ease);
      if(this.portraitAspect!==camera.aspect)this.framePortrait();
      camera.position.lerpVectors(this.startPosition,this.destination,ease);
      camera.quaternion.slerpQuaternions(this.startRotation,this.orientation,ease);
      camera.fov=THREE.MathUtils.lerp(saved.fov,38,ease);
      this.lighting.setAmount(ease);
    }
    if(camera.fov!==previousFov)camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);this.lighting.setCamera(camera,this.facing);
    return !this.active;
  }
  destroy(){if(this.active){this.close();this.update(1);}this.lighting.destroy();}
}
