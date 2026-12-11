const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt));
export const CART_MAX_SPEED=12;

// The model faces +Z: its driver's right is -X, so right steering is a
// negative yaw. Keep keyboard conventions here instead of in model rotations.
export function golfCartInput(keys){
  return {throttle:Number(keys.has('KeyW'))-Number(keys.has('KeyS')),
    steering:Number(keys.has('KeyA'))-Number(keys.has('KeyD')),brake:keys.has('Space')};
}

// Stand on the side you want to push from. This never steers or starts the motor.
export function golfCartPushInput(keys,player,cart){
  const dx=cart.x-player.x,dz=cart.z-player.z,distance=Math.hypot(dx,dz);
  if(!keys.has('KeyZ')||distance<.45||distance>2.7||Math.abs(player.y-cart.y)>1)return {pushX:0,pushZ:0};
  return {pushX:dx/distance,pushZ:dz/distance};
}

export class GolfCartPhysics{
  constructor({terrain,wheels,wheelbase=1.8,waterLevel=null,obstacles=[],waterDamage=false}){
    Object.assign(this,{terrain,wheelbase,waterLevel,obstacles,waterDamage});
    this.wheels=wheels.map(w=>({...w,contact:true,ground:0,lastGround:null,compression:0,spin:0,spinSpeed:0}));
    this.position={x:0,y:0,z:0};this.reset(0,0,0);
  }
  reset(x,z,yaw=0){
    Object.assign(this.position,{x,y:this.terrain.height(x,z),z});
    this.yaw=yaw;this.vx=this.vz=this.vy=this.yawRate=this.roll=this.pitch=this.rollVelocity=this.pitchVelocity=this.steer=this.speed=this.slip=0;
    this.acceleration=0;this.distance=0;this.pushTime=0;
    for(const w of this.wheels){w.lastGround=null;w.spin=w.spinSpeed=0;}
    // Settle on the actual four contact patches before displaying a parked cart.
    for(let i=0;i<90;i++)this.step(1/180,{},false);
  }
  step(dt,{throttle=0,steering=0,brake=false,pushX=0,pushZ=0}={},driving=true){
    if(!(dt>0))return;
    if(dt>1/120){const count=Math.ceil(dt/(1/180));for(let i=0;i<count;i++)this.step(dt/count,{throttle,steering,brake,pushX,pushZ},driving);return;}
    const p=this.position,s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    const forwardX=s,forwardZ=c,rightX=c,rightZ=-s;
    let longitudinal=this.vx*s+this.vz*c,lateral=this.vx*c-this.vz*s;
    const sand=this.terrain.sandWeight?.(p.x,p.z)??0;
    const sample=this.terrain.sample?.(p.x,p.z)??{slopeX:0,slopeZ:0};
    const pushLength=Math.hypot(pushX,pushZ),pushing=!driving&&pushLength>0&&this.wheels.some(w=>w.contact);
    this.pushTime=pushing?.25:Math.max(0,this.pushTime-dt);
    const manuallyMoving=!driving&&this.pushTime>0;
    this.steer=ease(this.steer,(driving?clamp(steering,-1,1):0)*.60/(1+Math.abs(longitudinal)*.035),8,dt);
    const wasLongitudinal=longitudinal;
    if(driving){
      const reversing=throttle*longitudinal<-.25;
      longitudinal+=clamp(throttle,-1,1)*(reversing?7:throttle>0?5.3:4.6)*(1-sand*.45)*dt;
      const resistance=.30+.032*longitudinal*longitudinal+sand*2+(brake?5.2:0);
      longitudinal=Math.sign(longitudinal)*Math.max(0,Math.abs(longitudinal)-resistance*dt);
      longitudinal=clamp(longitudinal,-3.8,CART_MAX_SPEED);
      longitudinal-=9.81*((sample.slopeX??0)*s+(sample.slopeZ??0)*c)*dt;
      const grip=(brake?1.5:5.2-Math.min(1.6,Math.abs(longitudinal)*Math.abs(this.steer)*.5))*(1-sand*.3);
      lateral*=Math.exp(-grip*dt);
      this.vx=forwardX*longitudinal+rightX*lateral;this.vz=forwardZ*longitudinal+rightZ*lateral;
      this.yawRate=ease(this.yawRate,longitudinal/this.wheelbase*Math.tan(this.steer),7,dt);
      this.yaw+=this.yawRate*dt;
    }else if(manuallyMoving){
      // An assisted walking-speed push gets weight over a bunker lip without
      // relying on tire traction. The four springs still follow the real ground.
      const speed=pushing?1.15:0;
      this.vx=ease(this.vx,pushing?pushX/pushLength*speed:0,9,dt);
      this.vz=ease(this.vz,pushing?pushZ/pushLength*speed:0,9,dt);
      this.yawRate=ease(this.yawRate,0,12,dt);
      longitudinal=this.vx*s+this.vz*c;lateral=this.vx*c-this.vz*s;
    }
    if(driving||manuallyMoving){
      const oldX=p.x,oldZ=p.z;p.x+=this.vx*dt;p.z+=this.vz*dt;
      if((!driving||!this.waterDamage)&&Number.isFinite(this.waterLevel)&&this.wheels.some(w=>this.terrain.height(p.x+c*w.x+s*w.z,p.z-s*w.x+c*w.z)<this.waterLevel+.20)){
        p.x=oldX;p.z=oldZ;this.vx*=.1;this.vz*=.1;
      }
      this.resolveObstacles();
      this.distance+=Math.hypot(p.x-oldX,p.z-oldZ);
    }else{this.vx=this.vz=this.yawRate=0;longitudinal=lateral=0;}
    this.speed=Math.hypot(this.vx,this.vz);this.slip=Math.abs(lateral);
    this.acceleration=clamp((longitudinal-wasLongitudinal)/dt,-9,9);
    // Four damped springs carry the body; lateral/longitudinal inertia transfer
    // weight to the outside and braking wheels instead of faking a fixed lean.
    let lift=0,rollTorque=driving?longitudinal*this.yawRate*300*.36:0,pitchTorque=driving||manuallyMoving?-this.acceleration*300*.33:0;
    const sinRoll=Math.sin(this.roll),sinPitch=Math.sin(this.pitch);
    const sn=Math.sin(this.yaw),cs=Math.cos(this.yaw);
    for(const w of this.wheels){
      w.worldX=p.x+cs*w.x+sn*w.z;w.worldZ=p.z-sn*w.x+cs*w.z;
      const ground=this.terrain.height(w.worldX,w.worldZ),roadSpeed=w.lastGround===null?0:clamp((ground-w.lastGround)/dt,-5,5);
      w.ground=ground;w.lastGround=ground;
      const mount=p.y+.49+sinRoll*w.x-sinPitch*w.z,length=mount-ground-w.radius;
      w.compression=.322-length;w.contact=length<.402;
      const velocity=this.vy+this.rollVelocity*w.x-this.pitchVelocity*w.z-roadSpeed;
      const force=w.contact?clamp(11000*w.compression-1700*velocity,0,6000):0;
      lift+=force;rollTorque+=force*w.x;pitchTorque-=force*w.z;
      w.y=w.contact?ground+w.radius-p.y:.49+sinRoll*w.x-sinPitch*w.z-.322;
      const wheelSlip=driving&&!w.front?Math.abs(throttle)*(brake?5:sand*1.8+Math.max(0,3-Math.abs(longitudinal))*.4):0;
      w.spinSpeed=(longitudinal+(w.front?0:Math.sign(throttle)*wheelSlip))/w.radius;
      w.spin+=w.spinSpeed*dt;w.dirt=w.contact?Math.min(1,(this.slip*.22+wheelSlip*.20+(brake?this.speed*.07:0))):0;
    }
    this.vy+=(lift/300-9.81)*dt;this.vy*=Math.exp(-.3*dt);p.y+=this.vy*dt;
    this.rollVelocity+=(rollTorque/70-this.rollVelocity*2)*dt;
    this.pitchVelocity+=(pitchTorque/180-this.pitchVelocity*2)*dt;
    this.roll=clamp(this.roll+this.rollVelocity*dt,-.36,.36);
    this.pitch=clamp(this.pitch+this.pitchVelocity*dt,-.50,.50);
  }
  resolveObstacles(){
    const p=this.position,s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    for(const object of this.obstacles.queryBounds?.(p,p,1.9)??this.obstacles){
      const radius=(object.kind==='tree'?object.radius:Math.max(object.rx??0,object.rz??0)*.9)+.52;
      if(!(radius>.52))continue;
      for(const z of [-.85,0,.85]){
        const dx=p.x+s*z-object.x,dz=p.z+c*z-object.z,distance=Math.hypot(dx,dz);
        if(distance>=radius)continue;
        const nx=distance>1e-6?dx/distance:c,nz=distance>1e-6?dz/distance:-s,push=radius-distance+.005;
        p.x+=nx*push;p.z+=nz*push;
        const closing=this.vx*nx+this.vz*nz;if(closing<0){this.vx-=nx*closing;this.vz-=nz*closing;this.vx*=.55;this.vz*=.55;}
      }
    }
  }
}

export function findCartParkingSpot(origin,yaw,terrain,obstacles=[],waterLevel=null){
  const safe=(x,z)=>{
    const y=terrain.height(x,z);if(Number.isFinite(waterLevel)&&y<waterLevel+1)return false;
    const h=[[-.6,-1.3],[.6,-1.3],[-.6,1.3],[.6,1.3]].map(([dx,dz])=>terrain.height(x+dx,z+dz));
    if(Math.max(...h)-Math.min(...h)>.6)return false;
    for(const o of obstacles.queryBounds?.({x,z},{x,z},2.2)??obstacles){
      if(Math.hypot(x-o.x,z-o.z)<2+(o.kind==='tree'?o.radius:Math.max(o.rx??0,o.rz??0)))return false;
    }
    return true;
  };
  for(const distance of [5,7,10,14])for(const offset of [.5,-.5,1,-1,1.7,-1.7,Math.PI]){
    const x=origin.x-Math.sin(yaw+offset)*distance,z=origin.z-Math.cos(yaw+offset)*distance;
    if(safe(x,z))return {x,z,yaw:yaw+Math.PI};
  }
  return {x:origin.x+3,z:origin.z+3,yaw:yaw+Math.PI};
}
