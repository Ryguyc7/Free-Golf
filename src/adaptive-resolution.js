// Change canvas resolution only after sustained pressure, never for a single
// load, tab switch or shader spike. Physics and the HTML HUD keep their scale.
export class AdaptiveResolution{
  constructor(maxRatio=1.5,options={}){this.reset(maxRatio,options);}
  reset(maxRatio,{targetFps=60,minRatio=.65}={}){
    this.targetFps=targetFps;this.budget=1000/targetFps;
    this.max=Math.max(.5,Math.min(1.5,maxRatio));this.min=Math.min(this.max,Math.round(Math.max(minRatio,this.max*.6)*100)/100);
    this.ratio=this.max;this.elapsed=0;this.cooldown=2;this.samples=[];this.stable=0;
    return this.ratio;
  }
  sample(frameMs,renderMs,{active=true}={}){
    if(!active||!Number.isFinite(frameMs)||frameMs<=0||frameMs>250){this.samples=[];this.elapsed=0;this.stable=0;return null;}
    this.cooldown=Math.max(0,this.cooldown-frameMs/1000);
    this.elapsed+=frameMs/1000;this.samples.push({frameMs,renderMs});
    if(this.elapsed<1)return null;
    const frames=this.samples.map(s=>s.frameMs).sort((a,b)=>a-b),median=frames[Math.floor(frames.length/2)];
    const render=this.samples.reduce((sum,s)=>sum+s.renderMs,0)/this.samples.length;
    this.samples=[];this.elapsed=0;
    this.stable=median<this.budget*1.062&&render<this.budget*.6?this.stable+1:0;
    if(this.cooldown)return null;
    const slow=median>this.budget*1.2;
    const next=slow?Math.max(this.min,this.ratio-.1):this.stable>=8?Math.min(this.max,this.ratio+.05):this.ratio;
    if(Math.abs(next-this.ratio)<.001)return null;
    this.ratio=Math.round(next*100)/100;this.cooldown=slow?2:8;this.stable=0;
    return this.ratio;
  }
}
