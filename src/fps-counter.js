// Measure actual rendered frame intervals, independently of clamped physics dt.
export class FpsCounter {
  constructor(interval=500){this.interval=interval;this.reset();}
  reset(){this.start=null;this.previous=null;this.frames=0;}
  tick(now){
    if(!Number.isFinite(now))return null;
    if(this.previous!==null&&(now<=this.previous||now-this.previous>1000))this.start=null;
    this.previous=now;
    if(this.start===null){this.start=now;this.frames=0;return null;}
    this.frames++;
    const elapsed=now-this.start;if(elapsed<this.interval)return null;
    const fps=Math.round(this.frames*1000/elapsed);
    this.start=now;this.frames=0;return fps;
  }
}
