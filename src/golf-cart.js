import * as THREE from 'three';
import { loadGolfCartModel } from './golf-cart-model.js';
import { GolfCartPhysics, findCartParkingSpot, golfCartInput, golfCartPushInput } from './golf-cart-physics.js';
import { GolfCartEffects } from './golf-cart-effects.js';
import { createGolfCartDriver } from './golf-cart-driver.js';
import { createGolfCartBagStowage } from './golf-cart-bag.js';
import { EYE_HEIGHT } from './club-pose.js';
import { createRigidBallCollider } from './dynamic-ball-collision.js';
import { GolfCartWaterRecovery } from './golf-cart-water.js';

export class GolfCart{
  constructor({scene,terrain,waterLevel,obstacles,player,camera,avatar,parkingSpot=null,onEnter=()=>{},onExit=()=>{},toast=()=>{}}){
    Object.assign(this,{scene,terrain,waterLevel,obstacles,player,camera,avatar,onEnter,onExit,toast});
    this.parkingSpot=parkingSpot;
    this.waterRecovery=new GolfCartWaterRecovery();this.waterRespawnVersion=0;
    this.driving=false;this.eligible=false;this.pushing=false;this.exitRequested=false;this.lookYaw=0;this.elevation=.36;
    this.destination=new THREE.Vector3();this.target=new THREE.Vector3();this.orientation=new THREE.Quaternion();this.matrix=new THREE.Matrix4();
    this.effects=new GolfCartEffects(terrain);scene.add(this.effects);
    this.prompt=document.createElement('button');this.prompt.className='game-interact cart-interact';this.prompt.textContent='C · Drive cart · Hold Z to push';this.prompt.hidden=true;
    this.prompt.addEventListener('click',()=>this.interact());document.getElementById('hud').append(this.prompt);
    this.hud=document.createElement('div');this.hud.className='cart-driving-hud';this.hud.hidden=true;
    this.hud.innerHTML='<strong data-cart-speed>0 km/h</strong><span>W/S Drive · A/D Steer · SPACE Handbrake · H Honk · C Exit</span>';document.getElementById('hud').append(this.hud);
    this.speedLabel=this.hud.querySelector('[data-cart-speed]');
    this.controlsLabel=this.hud.querySelector('span');
    this.ready=loadGolfCartModel().then(model=>{
      this.model=model;scene.add(model.root);
      this.ballColliders=[model.chassis,...model.wheels.map(w=>w.spin)].map(createRigidBallCollider);
      this.physics=new GolfCartPhysics({terrain,wheels:model.wheels,wheelbase:model.wheelbase,waterLevel,obstacles,waterDamage:true});
      this.bagStowage=createGolfCartBagStowage(avatar.bag,model.chassis);
      const {character,styling,seat,fit}=createGolfCartDriver(avatar.styling.style,model.chassis);
      this.driver=character;this.driverStyle=styling;this.fitDriver=fit;this.driverSeat=seat;seat.visible=false;
      const passenger=createGolfCartDriver(avatar.styling.style,model.chassis,{passenger:true});
      this.passengerStyle=passenger.styling;this.passengerSeat=passenger.seat;this.fitPassenger=passenger.fit;passenger.seat.visible=false;
      this.spawnNear(player.position,player.rotation.y);this.syncModel();
    }).catch(error=>{console.error('Golf cart could not load',error);toast('Golf cart could not load');});
  }
  spawnNear(origin,yaw){
    if(!this.physics)return;
    this.park=this.parkingSpot??findCartParkingSpot(origin,yaw,this.terrain,this.obstacles,this.waterLevel);
    this.physics.reset(this.park.x,this.park.z,this.park.yaw);this.effects.breakTracks();this.syncModel();
  }
  interact(){
    if(!this.physics)return false;
    if(this.waterRecovery.broken){this.toast('Cart flooded · Returning to spawn');return true;}
    if(this.driving){if(this.passenger)return this.exit();this.exitRequested=true;return true;}
    if(this.network&&!this.network.entering)return this.network.enter();
    if(!this.eligible)return false;
    this.onEnter();this.saved={position:this.camera.position.clone(),rotation:this.camera.quaternion.clone(),fov:this.camera.fov};
    this.scene.attach(this.camera);this.driving=true;this.exitRequested=false;this.lookYaw=0;this.elevation=.36;
    this.passenger=this.network?.localSeat==='passenger';
    const styling=this.passenger?this.passengerStyle:this.driverStyle,seat=this.passenger?this.passengerSeat:this.driverSeat;
    styling.apply(this.avatar.styling.style);(this.passenger?this.fitPassenger:this.fitDriver)();seat.visible=true;this.prompt.hidden=true;this.hud.hidden=false;
    this.controlsLabel.textContent=this.passenger?'Passenger · Move mouse to look · C Exit':'W/S Drive · A/D Steer · SPACE Handbrake · H Honk · C Exit';
    this.bagStowage.setPassenger(this.passenger);
    this.bagStowage.stow();
    document.body.classList.add('cart-driving');this.updateCamera(1);return true;
  }
  look(dx,dy,sensitivity=1){
    this.lookYaw=THREE.MathUtils.clamp(this.lookYaw-dx*.003*sensitivity,-2.4,2.4);
    this.elevation=THREE.MathUtils.clamp(this.elevation+dy*.0025*sensitivity,.16,.9);
  }
  step(dt,keys){
    if(!this.physics)return;
    if(this.network&&!this.network.canSimulate())return;
    if(this.waterRecovery.broken)return;
    this.syncModel();for(const collider of this.ballColliders)collider.capture();
    const input=golfCartInput(keys);
    const push=!this.driving&&this.eligible?golfCartPushInput(keys,this.player.position,this.physics.position):{pushX:0,pushZ:0};
    Object.assign(input,push);this.pushing=!!(push.pushX||push.pushZ);
    if(!this.driving||this.exitRequested)input.throttle=0;
    if(this.exitRequested)input.brake=true;
    this.physics.step(dt,input,this.driving);
    if(this.driving){
      const p=this.physics.position;this.player.position.set(p.x,p.y+.15,p.z);this.player.rotation.y=this.physics.yaw+Math.PI;
      if(this.exitRequested&&this.physics.speed<.35)this.exit();
    }
  }
  exit({force=false}={}){
    if(!this.driving)return true;
    const spot=this.exitSpot()??(force?new THREE.Vector3(this.park.x,this.terrain.height(this.park.x,this.park.z),this.park.z):null);
    if(!spot){this.exitRequested=false;this.toast('Move the cart somewhere with room to get out');return false;}
    const passenger=this.passenger;this.driving=false;this.passenger=false;this.exitRequested=false;
    if(!passenger){this.physics.vx=this.physics.vz=0;this.effects.breakTracks();}
    this.player.position.copy(spot);this.player.add(this.camera);this.camera.position.set(0,EYE_HEIGHT,0);
    this.camera.quaternion.copy(this.saved.rotation);this.camera.rotation.z=0;this.camera.fov=this.saved.fov;this.camera.updateProjectionMatrix();
    (passenger?this.passengerSeat:this.driverSeat).visible=false;this.bagStowage.restore();this.hud.hidden=true;document.body.classList.remove('cart-driving');this.onExit();this.network?.exited();return true;
  }
  exitSpot(){
    const p=this.physics.position,yaw=this.physics.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    for(const distance of [1.45,1.85,2.3])for(const [x,z] of [[-distance,0],[distance,0],[-distance,-.8],[distance,-.8]]){
      const wx=p.x+c*x+s*z,wz=p.z-s*x+c*z,y=this.terrain.height(wx,wz);
      if(Number.isFinite(this.waterLevel)&&y<this.waterLevel+.3||Math.abs(y-p.y)>.7)continue;
      let blocked=false;
      for(const o of this.obstacles.queryBounds?.({x:wx,z:wz},{x:wx,z:wz},.8)??this.obstacles){
        if(Math.hypot(wx-o.x,wz-o.z)<.4+(o.kind==='tree'?o.radius:Math.max(o.rx??0,o.rz??0))){blocked=true;break;}
      }
      if(!blocked)return new THREE.Vector3(wx,y,wz);
    }
    return null;
  }
  syncModel(){
    if(!this.model)return;const {root,chassis,wheels}=this.model,p=this.physics;
    root.position.copy(p.position);root.rotation.y=p.yaw;chassis.rotation.set(p.pitch,0,p.roll,'YXZ');
    wheels.forEach((w,i)=>{const state=p.wheels[i];w.pivot.position.y=state.y;w.pivot.rotation.y=w.front?p.steer:0;w.spin.rotation.x=state.spin;});
  }
  syncRider(){
    if(!this.driving)return;
    const p=this.physics.position;this.player.position.set(p.x,p.y+.15,p.z);this.player.rotation.y=this.physics.yaw+Math.PI;
  }
  recoverFromWater(){
    this.physics.reset(this.park.x,this.park.z,this.park.yaw);
    this.waterRespawnVersion++;this.finishWaterRecovery();
  }
  finishWaterRecovery(){
    this.waterRecovery.reset();this.exitRequested=false;this.effects.breakTracks();
    this.physics.yawRate=this.physics.rollVelocity=this.physics.pitchVelocity=0;
    for(const wheel of this.physics.wheels)wheel.lastGround=wheel.ground;
    this.syncModel();this.syncRider();if(this.driving)this.updateCamera(1);
  }
  updateWater(dt){
    const event=this.waterRecovery.step(dt,this.physics,this.terrain,this.waterLevel,{
      enabled:!this.network||this.network.canSimulate(),driving:this.driving&&!this.passenger,
    });
    if(event==='broken'){this.exitRequested=false;this.effects.breakTracks();this.toast('Cart flooded · Returning to spawn');}
    if(event==='respawn'){
      if(this.network)this.network.respawnFromWater();else this.recoverFromWater();
    }
  }
  update(dt,{active,canEnter=true,height=720}={}){
    if(!this.physics)return;
    this.updateWater(dt);
    this.syncModel();
    this.syncRider();
    this.model.headlights.setNightAmount(!this.waterRecovery.broken&&(this.driving||this.network?.remoteDriver)?(this.scene.userData.nightAmount??0):0);
    this.model.headlights.updateShadows(this.camera);
    this.eligible=active&&canEnter&&!this.waterRecovery.broken&&!this.driving&&!this.network?.blocked&&Math.hypot(this.player.position.x-this.physics.position.x,this.player.position.z-this.physics.position.z)<2.7
      &&Math.abs(this.player.position.y-this.physics.position.y)<1;
    this.prompt.hidden=!this.eligible;this.hud.hidden=!active||!this.driving;
    const promptText=this.network?.canRide?'C · Ride with golfer':this.pushing?'Pushing · Walk to keep pushing':'C · Drive cart · Hold Z to push';
    if(this.prompt.textContent!==promptText)this.prompt.textContent=promptText;
    this.effects.update(this.network?dt:active?dt:0,this.physics,{enabled:!this.waterRecovery.broken&&(this.driving||this.network?.remoteDriver||this.pushing||this.physics.pushTime>0),height});
    if(this.driving){
      this.avatar.body.visible=this.avatar.worldClubs.visible=false;this.avatar.bag.root.visible=this.avatar.equipmentAvailable!==false;
      (this.passenger?this.passengerStyle:this.driverStyle).update(active?dt:0);
      this.speedLabel.textContent=this.waterRecovery.broken?'Engine flooded · Respawning…':`${Math.round(this.physics.speed*3.6)} km/h${this.exitRequested?' · Stopping':''}`;
      if(active)this.updateCamera(dt);
    }
  }
  updateCamera(dt){
    const p=this.physics.position,yaw=this.physics.yaw+this.lookYaw,distance=4.5;
    this.target.set(p.x,p.y+.95,p.z);
    this.destination.set(p.x-Math.sin(yaw)*Math.cos(this.elevation)*distance,p.y+.95+Math.sin(this.elevation)*distance,p.z-Math.cos(yaw)*Math.cos(this.elevation)*distance);
    this.destination.y=Math.max(this.destination.y,this.terrain.height(this.destination.x,this.destination.z)+.45);
    this.matrix.lookAt(this.destination,this.target,THREE.Object3D.DEFAULT_UP);this.orientation.setFromRotationMatrix(this.matrix);
    const blend=1-Math.exp(-8*dt);this.camera.position.lerp(this.destination,blend);this.camera.quaternion.slerp(this.orientation,blend);
  }
  separatePlayer(position){
    if(!this.physics||this.driving)return;
    const p=this.physics.position;if(position.y>p.y+1.85||position.y<p.y-.5)return;
    const c=Math.cos(this.physics.yaw),s=Math.sin(this.physics.yaw),dx=position.x-p.x,dz=position.z-p.z;
    let x=dx*c-dz*s,z=dx*s+dz*c;
    const halfX=.78,halfZ=1.55;if(Math.abs(x)>=halfX||Math.abs(z)>=halfZ)return;
    if(halfX-Math.abs(x)<halfZ-Math.abs(z))x=Math.sign(x||1)*halfX;else z=Math.sign(z||1)*halfZ;
    position.x=p.x+c*x+s*z;position.z=p.z-s*x+c*z;
  }
}
