const damp=(value,target,rate,dt)=>value+(target-value)*(1-Math.exp(-rate*dt));
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Visual motion only: distances are metres in the player's facing frame.
export class PlayerGait {
  constructor(){
    this.x=this.z=this.phase=this.air=this.tuck=this.bob=0;
    this.legs=[{x:0,z:0,lift:0,knee:0},{x:0,z:0,lift:0,knee:0}];
  }
  step(dt,{x=0,z=0,grounded=true,verticalSpeed=0}={}){
    if(!(dt>0))return this;
    dt=Math.min(dt,.05);
    this.x=damp(this.x,x,12,dt);this.z=damp(this.z,z,12,dt);
    this.air=damp(this.air,grounded?0:1,12,dt);
    this.tuck=damp(this.tuck,grounded?0:.045+.04*clamp(verticalSpeed/2,0,1),12,dt);
    const speed=Math.hypot(this.x,this.z),run=clamp((speed-3)/3.3,0,1);
    const amount=clamp(speed/1.8,0,1)*(1-this.air);
    if(grounded)this.phase=(this.phase+speed*dt*Math.PI*2/(1.45+.5*run))%(Math.PI*2);
    if(speed<.005&&this.air<.001){this.x=this.z=this.phase=this.air=this.tuck=0;}
    // A small hop at each passing step gives the compact golfer a playful
    // shuffle. The complete body follows this lift, rather than stretching
    // the torso upward while leaving both feet glued to the floor.
    this.bob=Math.sin(this.phase)**2*(.022+.012*run)*amount;
    const dx=speed>0?this.x/speed:0,dz=speed>0?this.z/speed:0;
    for(let i=0;i<2;i++){
      const phase=this.phase+i*Math.PI,swing=Math.pow(Math.max(0,Math.sin(phase)),1.5);
      const stride=-Math.cos(phase)*(.095+.04*run)*amount,leg=this.legs[i];
      leg.x=dx*stride*.65;leg.z=dz*stride;
      leg.lift=swing*(.035+.015*run)*amount+this.tuck;
      leg.knee=swing*.012*amount+this.air*.055;
    }
    return this;
  }
}
