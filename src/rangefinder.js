import * as THREE from 'three';
import { clampCameraPitch } from './camera-look.js';

export const DRONE_MAX_DISTANCE=450;
const DEFAULT_FOV=58,MIN_FOV=14,MAX_FOV=74,LAUNCH_TIME=.85;
const up=new THREE.Vector3(0,1,0);

function createDrone(){
  const root=new THREE.Group();root.name='Rangefinder drone';root.visible=false;
  const shell=new THREE.MeshStandardMaterial({color:'#e4dfce',roughness:.65,flatShading:true});
  const dark=new THREE.MeshStandardMaterial({color:'#293c39',roughness:.8});
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),shell);body.scale.set(.13,.055,.115);root.add(body);
  const rotors=[];
  for(const x of [-1,1])for(const z of [-1,1]){
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.24,.018,.025),dark);
    arm.position.set(x*.10,0,z*.10);arm.rotation.y=-x*z*Math.PI/4;root.add(arm);
    const rotor=new THREE.Mesh(new THREE.BoxGeometry(.17,.008,.025),dark);
    rotor.position.set(x*.19,.035,z*.19);root.add(rotor);rotors.push(rotor);
  }
  const lens=new THREE.Mesh(new THREE.SphereGeometry(.025,8,5),dark);lens.position.set(0,-.025,-.105);root.add(lens);
  root.traverse(part=>{if(part.isMesh)part.castShadow=true;});
  return {root,rotors};
}

export class DroneRangefinder {
  constructor(scene,camera,club,terrain,waterLevel=null){
    Object.assign(this,{scene,camera,club,terrain,waterLevel});
    this.phase='idle';this.origin=new THREE.Vector3();this.velocity=new THREE.Vector3();
    this.angles=new THREE.Euler(0,0,0,'YXZ');this.direction=new THREE.Vector3();
    this.startPosition=new THREE.Vector3();this.destination=new THREE.Vector3();
    this.startRotation=new THREE.Quaternion();this.destinationRotation=new THREE.Quaternion();
    this.flightPosition=new THREE.Vector3();this.cameraTarget=new THREE.Vector3();this.displacement=new THREE.Vector3();
    this.flightRotation=new THREE.Quaternion();this.viewAngles=new THREE.Euler(0,0,0,'YXZ');
    this.reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
    this.drone=createDrone();scene.add(this.drone.root);
  }
  get active(){return this.phase!=='idle';}
  get zoom(){return Math.tan(THREE.MathUtils.degToRad(DEFAULT_FOV/2))/Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2));}

  open(standing,hole){
    if(this.active)return false;
    const {camera}=this;
    this.saved={parent:camera.parent,position:camera.position.clone(),rotation:camera.quaternion.clone(),fov:camera.fov,clubVisible:this.club.visible};
    this.origin.set(standing.x,this.terrain.height(standing.x,standing.z),standing.z);
    camera.getWorldPosition(this.startPosition);camera.getWorldQuaternion(this.startRotation);
    this.scene.attach(camera);this.club.visible=false;this.velocity.set(0,0,0);
    this.direction.set(hole.x-standing.x,0,hole.z-standing.z);
    if(this.direction.lengthSq()<1e-6)this.direction.set(0,0,-1);this.direction.normalize();
    this.destination.copy(this.origin).addScaledVector(this.direction,3);this.destination.y+=18;
    this.destination.y=Math.max(this.destination.y,this.floor(this.destination.x,this.destination.z)+3);
    this.flightPosition.copy(this.destination);
    const target=new THREE.Vector3(hole.x,(hole.y??this.terrain.height(hole.x,hole.z))+.3,hole.z);
    this.destinationRotation.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.destination,target,up));
    this.angles.setFromQuaternion(this.destinationRotation,'YXZ');
    this.droneStart=this.startPosition.clone().add(new THREE.Vector3(.35,-.3,-.7).applyQuaternion(this.startRotation));
    this.drone.root.position.copy(this.droneStart);this.drone.root.visible=true;
    this.drone.root.rotation.y=this.angles.y;this.elapsed=0;this.targetFov=DEFAULT_FOV;this.phase='launch';return true;
  }

  close(){
    if(!this.active)return false;
    const {camera,saved}=this;
    if(saved.parent)saved.parent.add(camera);else camera.removeFromParent();
    camera.position.copy(saved.position);camera.quaternion.copy(saved.rotation);camera.fov=saved.fov;camera.updateProjectionMatrix();
    this.club.visible=saved.clubVisible;this.velocity.set(0,0,0);this.drone.root.visible=false;this.phase='idle';return true;
  }

  look(dx,dy,sensitivity=1){
    if(this.phase!=='flight')return;
    const zoomScale=this.camera.fov/DEFAULT_FOV;
    this.angles.y-=dx*.0018*sensitivity*zoomScale;
    this.angles.x=clampCameraPitch(this.angles.x-dy*.0018*sensitivity*zoomScale);
    // The view catches up in step(), rather than snapping on each mouse event.
  }
  zoomBy(delta){if(this.active)this.targetFov=THREE.MathUtils.clamp(this.targetFov+delta*.035,MIN_FOV,MAX_FOV);}
  floor(x,z){return Math.max(this.terrain.height(x,z),Number.isFinite(this.waterLevel)?this.waterLevel:-Infinity)+2;}

  step(dt,keys=new Set()){
    if(!this.active||dt<=0)return;
    const {camera}=this;this.elapsed+=dt;
    const fov=camera.fov+(this.targetFov-camera.fov)*(1-Math.exp(-8*dt));
    if(Math.abs(fov-camera.fov)>.0001){camera.fov=fov;camera.updateProjectionMatrix();}
    if(this.phase==='launch'){
      const t=THREE.MathUtils.smoothstep(this.elapsed,0,LAUNCH_TIME);
      this.drone.root.position.lerpVectors(this.droneStart,this.destination,t);
      this.drone.root.position.y+=Math.sin(t*Math.PI)*.7;
      for(const rotor of this.drone.rotors)rotor.rotation.y+=dt*60;
      const follow=THREE.MathUtils.smoothstep(this.elapsed,.12,LAUNCH_TIME);
      camera.position.lerpVectors(this.startPosition,this.destination,follow);
      camera.quaternion.slerpQuaternions(this.startRotation,this.destinationRotation,follow);
      this.drone.root.visible=t<.78;
      if(this.elapsed>=LAUNCH_TIME){this.phase='flight';this.drone.root.visible=false;}
      return;
    }
    const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),z=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));
    const y=Number(keys.has('KeyE')||keys.has('Space'))-Number(keys.has('KeyQ'));
    this.viewAngles.setFromQuaternion(camera.quaternion,'YXZ');
    this.direction.set(x,y,z);if(this.direction.lengthSq()>1)this.direction.normalize();
    this.direction.applyAxisAngle(up,this.viewAngles.y).multiplyScalar(keys.has('ShiftLeft')||keys.has('ShiftRight')?25:12);
    const rate=this.direction.lengthSq()>0?3.4:3,blend=1-Math.exp(-rate*dt);
    // Integrate the easing velocity so acceleration and coasting stay consistent
    // across frame rates, then let the camera gently follow the drone itself.
    this.displacement.copy(this.velocity).sub(this.direction).multiplyScalar(blend/rate).addScaledVector(this.direction,dt);
    this.velocity.lerp(this.direction,blend);this.flightPosition.add(this.displacement);
    const dx=this.flightPosition.x-this.origin.x,dz=this.flightPosition.z-this.origin.z,distance=Math.hypot(dx,dz);
    if(distance>DRONE_MAX_DISTANCE){this.flightPosition.x=this.origin.x+dx/distance*DRONE_MAX_DISTANCE;this.flightPosition.z=this.origin.z+dz/distance*DRONE_MAX_DISTANCE;}
    this.flightPosition.y=THREE.MathUtils.clamp(this.flightPosition.y,this.floor(this.flightPosition.x,this.flightPosition.z),this.origin.y+90);
    this.cameraTarget.copy(this.flightPosition);
    if(!this.reducedMotion)this.cameraTarget.y+=Math.sin(this.elapsed*1.4)*.025;
    camera.position.lerp(this.cameraTarget,1-Math.exp(-7*dt));
    camera.position.y=THREE.MathUtils.clamp(camera.position.y,this.floor(camera.position.x,camera.position.z),this.origin.y+90);
    // Bank into the actual heading change, including mouse turns while hovering.
    // Wrapped yaw keeps crossing north from producing an abrupt opposite lean.
    const turn=Math.atan2(Math.sin(this.angles.y-this.viewAngles.y),Math.cos(this.angles.y-this.viewAngles.y));
    const bank=this.reducedMotion?0:THREE.MathUtils.clamp(turn*.28-x*.018*Math.min(1,this.velocity.length()/12),-.085,.085);
    this.viewAngles.set(this.angles.x,this.angles.y,bank,'YXZ');
    this.flightRotation.setFromEuler(this.viewAngles);camera.quaternion.slerp(this.flightRotation,1-Math.exp(-6*dt));
  }
}
