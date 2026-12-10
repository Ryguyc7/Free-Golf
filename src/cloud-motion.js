import * as THREE from 'three';
import { cloudCoverageOpacity } from './cloud-coverage.js';
import { CLOUD_SKY_RADIUS } from './cloud-layout.js';

// A shared rotation preserves visible gaps. Translating a flat field does not.
export class CloudMotion{
  constructor(clouds){
    this.clouds=clouds;this.drift=new THREE.Vector2();this.velocity=new THREE.Vector2(.65,.2);
    this.rotation=new THREE.Quaternion();this.step=new THREE.Quaternion();this.axis=new THREE.Vector3();
  }
  update(dt,wind={x:0,z:0},weather={storm:0}){
    if(!(dt>0))return;
    const storm=weather.storm??0,gain=.5+storm*.25;
    this.velocity.x=THREE.MathUtils.damp(this.velocity.x,.65+(wind.x??0)*gain,.7,dt);
    this.velocity.y=THREE.MathUtils.damp(this.velocity.y,.2+(wind.z??0)*gain,.7,dt);
    this.drift.addScaledVector(this.velocity,dt);
    this.axis.set(this.velocity.y,0,-this.velocity.x);
    const speed=this.axis.length();
    if(speed>0){
      this.step.setFromAxisAngle(this.axis.multiplyScalar(1/speed),speed*dt/CLOUD_SKY_RADIUS);
      this.rotation.premultiply(this.step).normalize();
    }
    for(const [index,cloud] of this.clouds.entries()){
      cloud.position.copy(cloud.userData.origin).applyQuaternion(this.rotation);
      cloud.userData.weatherFade=THREE.MathUtils.smoothstep(cloud.position.y,-30,35)*cloudCoverageOpacity(index,weather.cloud);
    }
  }
}
