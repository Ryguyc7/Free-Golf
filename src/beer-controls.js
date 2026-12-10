// Filter mouse deltas rather than delaying browser events. Simulation time
// keeps the response consistent at different frame rates, with no timers.
const wander=(time,seed)=>{
  const index=Math.floor(time),fraction=time-index,blend=fraction*fraction*(3-2*fraction);
  const sample=i=>{const n=Math.sin(i*127.1+seed*31.7+19.3)*43758.5453;return (n-Math.floor(n))*2-1;};
  return sample(index)*(1-blend)+sample(index+1)*blend;
};

export class BeerControls{
  constructor({seed=0}={}){
    this.seed=seed;
    this.pending={lookX:0,lookY:0,swingX:0,swingY:0,liftY:0};
    this.output={lookX:0,lookY:0,swingX:0,swingY:0,liftY:0,dx:0,dz:0,roll:0,veer:0};
    this.phase=0;this.amount=0;
  }
  reset(){for(const key in this.pending)this.pending[key]=0;this.phase=0;this.amount=0;}
  clearAim(){for(const key in this.pending)this.pending[key]=0;}
  queue(mode,dx,dy,sensitivity=1,lift=false){
    if(![dx,dy,sensitivity].every(Number.isFinite))return;
    if(mode==='look'){this.pending.lookX+=dx*sensitivity;this.pending.lookY+=dy*sensitivity;}
    else if(mode==='swing'){this.pending.swingX+=dx*sensitivity;this.pending[lift?'liftY':'swingY']+=dy*sensitivity;}
  }
  step(dt,{delay=0,stagger=0,weave=0,swinging=false,bodyEnabled=true}={}){
    const out=this.output;for(const key in out)out[key]=0;
    if(!(delay>0)){this.reset();return out;}
    if(!Number.isFinite(dt)||dt<=0)return out;
    const blend=1-Math.exp(-dt/delay);
    for(const key in this.pending){
      // Changing modes drops old input; it must never fire after release,
      // a camera handoff or a new swing.
      if(key.startsWith('look')===swinging){this.pending[key]=0;continue;}
      out[key]=this.pending[key]*blend;this.pending[key]-=out[key];
      if(Math.abs(this.pending[key])<1e-7){out[key]+=this.pending[key];this.pending[key]=0;}
    }
    if(!bodyEnabled){this.phase=0;this.amount=0;return out;}
    const start=this.phase;this.phase+=dt;this.amount+=(1-this.amount)*(1-Math.exp(-dt*3));
    // Integrate a small, irregular side-to-side stagger. It oscillates instead
    // of accumulating an endless random walk, and still runs during a swing.
    out.dx=stagger*this.amount*(Math.sin(this.phase*1.7)-Math.sin(start*1.7)
      +.28*(Math.sin(this.phase*2.83+.8)-Math.sin(start*2.83+.8)));
    out.dz=stagger*this.amount*.25*(Math.sin(this.phase*1.13+.4)-Math.sin(start*1.13+.4));
    out.roll=stagger*this.amount*.12*Math.sin(this.phase*1.7);
    // Unwanted steering, not just a camera wobble: even a held-forward input
    // changes direction. Smooth, irregular changes let the player countersteer.
    const drift=wander(this.phase*.65,this.seed)*.7+wander(this.phase*1.3,this.seed+13)*.3;
    out.veer=weave*this.amount*drift;
    out.roll+=out.veer*.055;
    return out;
  }
}
