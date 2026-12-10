const durations={watch:.72,'fade-out':.28,'fade-hold':.12,'fade-in':.40};
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// One transition owns the splash pause, hidden reset and reveal. The ball and
// golfer are relocated together only while a completely opaque frame covers it.
export class WaterRecovery {
  constructor(onRecover,timing={}){this.onRecover=onRecover;this.durations={...durations,...timing};this.reset();}
  get active(){return this.phase!=='idle';}
  reset(){this.phase='idle';this.elapsed=0;this.opacity=0;this.recovered=false;this.initialOpacity=0;}
  start(opacity=0){
    if(this.active)return false;
    this.initialOpacity=Math.max(0,Math.min(1,opacity));this.opacity=this.initialOpacity;
    this.phase=this.opacity>0?'fade-out':'watch';this.elapsed=0;this.recovered=false;return true;
  }
  skip(){if(this.phase==='watch'){this.phase='fade-out';this.elapsed=0;}}
  update(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    let remaining=dt;
    while(this.active&&remaining>0){
      const duration=this.durations[this.phase],step=Math.min(remaining,duration-this.elapsed);
      this.elapsed+=step;remaining-=step;
      if(this.phase==='fade-out')this.opacity=this.initialOpacity+(1-this.initialOpacity)*ease(this.elapsed/duration);
      if(this.phase==='fade-in')this.opacity=1-ease(this.elapsed/duration);
      if(this.elapsed<duration-1e-9)break;
      const previous=this.phase;this.elapsed=0;
      if(previous==='watch')this.phase='fade-out';
      else if(previous==='fade-out'){
        this.phase='fade-hold';this.opacity=1;
        this.recovered=this.onRecover?.()!==false;
      }else if(previous==='fade-hold'){
        // If no legal drop exists, reveal the original view and retry later;
        // never leave the user trapped behind a black screen.
        this.phase='fade-in';
      }else{this.phase='idle';this.opacity=0;}
    }
  }
}
