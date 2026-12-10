import { EYE_HEIGHT } from './club-pose.js';

export const WALK_SPEED=3;
export const RUN_SPEED=6.3;
export const BASE_FOV=72;
const GRAVITY=14;
const JUMP_SPEED=4.8;
const WATER_JUMP_SPEED=6.2;
const FLOAT_STIFFNESS=18,FLOAT_DAMPING=5.8;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const ease=(value,target,rate,dt)=>value+(target-value)*(1-Math.exp(-rate*dt));

export class PlayerMovement {
  constructor(){this.reset();}

  reset(){
    this.vx=this.vz=this.vy=this.height=0;
    this.dx=this.dz=this.speed=this.phase=this.amount=this.running=this.landing=0;
    this.grounded=true;
    this.swimming=false;this.waterJumping=false;this.floatOffset=-Infinity;
    this.view={x:0,y:0,z:0,roll:0,fov:BASE_FOV};
  }

  stop(){this.vx=this.vz=this.dx=this.dz=this.speed=0;}

  jump(){
    const waterJump=this.swimming&&!this.waterJumping&&this.floatOffset>=-.2;
    if(!this.grounded&&!waterJump)return false;
    this.grounded=false;
    this.waterJumping=waterJump;
    this.vy=waterJump?WATER_JUMP_SPEED:JUMP_SPEED;
    return true;
  }

  step(dt,{x=0,z=0,run=false,externalGround=false,swim=null}={}){
    if(dt<=0)return;
    this.swimming=!!swim;this.floatOffset=swim?.offset??-Infinity;
    if(this.swimming&&this.vy<=0||!this.swimming&&this.grounded)this.waterJumping=false;
    const length=Math.hypot(x,z),moving=length>0;
    const speed=this.swimming?WALK_SPEED*.75:run?RUN_SPEED:WALK_SPEED;
    const targetX=moving?x/length*speed:0,targetZ=moving?z/length*speed:0;
    const rate=this.swimming?(moving?6:4):this.grounded?(moving?12:16):(moving?3.5:.8);
    const decay=Math.exp(-rate*dt);
    // Integrate acceleration exactly so distance does not depend on render FPS.
    this.dx=targetX*dt+(this.vx-targetX)*(1-decay)/rate;
    this.dz=targetZ*dt+(this.vz-targetZ)*(1-decay)/rate;
    this.vx=targetX+(this.vx-targetX)*decay;
    this.vz=targetZ+(this.vz-targetZ)*decay;
    this.speed=Math.hypot(this.vx,this.vz);

    this.landing*=Math.exp(-12*dt);
    if(this.swimming&&!this.waterJumping){
      // Exact damped-spring integration gives a soft dip and recovery without
      // snapping the feet to the surface or changing the feel with frame rate.
      const halfDamping=FLOAT_DAMPING/2,frequency=Math.sqrt(FLOAT_STIFFNESS-halfDamping**2);
      const error=-this.floatOffset,decay=Math.exp(-halfDamping*dt),cos=Math.cos(frequency*dt),sin=Math.sin(frequency*dt);
      const nextError=decay*(error*cos+(this.vy+halfDamping*error)*sin/frequency);
      this.height+=nextError-error;
      this.vy=decay*(this.vy*cos-(halfDamping*this.vy+FLOAT_STIFFNESS*error)*sin/frequency);
      this.grounded=false;
    }else if(!this.grounded){
      this.height+=this.vy*dt-GRAVITY*dt*dt/2;
      this.vy-=GRAVITY*dt;
      if(!externalGround&&this.height<=0&&this.vy<0){
        this.height=0;
        this.landing=-Math.min(.07,-this.vy*.012);
        this.vy=0;this.grounded=true;
      }
    }

    const weight=this.grounded?clamp(this.speed/WALK_SPEED,0,1):0;
    this.amount=ease(this.amount,weight,10,dt);
    this.running=ease(this.running,run&&moving&&!this.swimming?1:0,7,dt);
    if(this.grounded)this.phase+=this.speed*dt*Math.PI*2/(1.65+.55*this.running);
    const amplitude=(.025+.027*this.running)*this.amount;
    const sway=Math.sin(this.phase/2);
    this.view.x=sway*amplitude*.65;
    this.view.y=Math.sin(this.phase)*amplitude+this.landing;
    this.view.z=Math.cos(this.phase)*amplitude*.28;
    this.view.roll=sway*.008*this.amount-this.vx/RUN_SPEED*.014;
    this.view.fov=BASE_FOV+4*this.running*clamp(this.speed/RUN_SPEED,0,1);
  }

  applyCamera(camera,dt){
    camera.position.x=ease(camera.position.x,this.view.x,14,dt);
    camera.position.y=ease(camera.position.y,EYE_HEIGHT+this.view.y,14,dt);
    camera.position.z=ease(camera.position.z,this.view.z,14,dt);
    camera.rotation.z=ease(camera.rotation.z,this.view.roll,12,dt);
    const fov=ease(camera.fov,this.view.fov,6,dt);
    if(Math.abs(fov-camera.fov)>.0001){camera.fov=fov;camera.updateProjectionMatrix();}
  }
}
