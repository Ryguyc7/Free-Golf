export const GRAPHICS_KEY='free-golf-graphics-v1';
export const GRAPHICS_PRESETS={
  low:{name:'Low',resolutionScale:.75,shadowQuality:'off',grassQuality:'low',treeQuality:'low',bloom:false,weatherEffects:'low',renderDistance:350},
  balanced:{name:'Balanced',resolutionScale:1,shadowQuality:'medium',grassQuality:'medium',treeQuality:'medium',bloom:false,weatherEffects:'low',renderDistance:650},
  high:{name:'High',resolutionScale:1.25,shadowQuality:'high',grassQuality:'high',treeQuality:'high',bloom:true,weatherEffects:'high',renderDistance:900},
  ultra:{name:'Ultra',resolutionScale:1.5,shadowQuality:'high',grassQuality:'high',treeQuality:'high',bloom:true,weatherEffects:'high',renderDistance:1500},
};
const tiers=Object.keys(GRAPHICS_PRESETS),levels=['off','low','medium','high'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function recommendGraphics({cores,memory,maxTextureSize=8192,maxSamples=0,width=1280,height=720}={}){
  // These hints only choose a starting point. Actual frame times decide Auto
  // quality afterward; CPU core count cannot tell us how fast a GPU is.
  if(cores>0&&cores<=4||memory>0&&memory<=4||maxTextureSize<8192)return 'low';
  if(cores>=12&&memory>=8&&maxSamples>=4&&width*height<=3840*2160)return 'high';
  return 'balanced';
}
export function createGraphicsSettings({storage,hardware={},onChange=()=>{}}={}){
  const ceiling=recommendGraphics(hardware),recommended=ceiling==='high'?'balanced':ceiling,signature=JSON.stringify(hardware);
  let saved={};try{saved=JSON.parse(storage?.getItem(GRAPHICS_KEY)??'{}')??{};}catch{}
  let mode=['auto','custom',...tiers].includes(saved.mode)?saved.mode:'auto';
  let tier=mode==='auto'&&saved.signature===signature&&tiers.includes(saved.autoTier)?tiers[Math.min(tiers.indexOf(saved.autoTier),tiers.indexOf(ceiling))]:recommended;
  let custom=saved.custom&&typeof saved.custom==='object'?saved.custom:{};
  let frameLimit=[0,30,60,120,144].includes(saved.frameLimit)?saved.frameLimit:0;
  let dynamicResolution=saved.dynamicResolution!==false;
  let elapsed=0,samples=[],slow=0,fast=0,cooldown=8;
  function settings(){
    const profile=GRAPHICS_PRESETS[mode==='auto'?tier:tiers.includes(mode)?mode:recommended];
    const value=mode==='custom'?{...profile,...custom}:{...profile};
    value.resolutionScale=Number.isFinite(Number(value.resolutionScale))?clamp(Number(value.resolutionScale),.5,1.5):1;
    for(const key of ['shadowQuality','grassQuality','treeQuality'])if(!levels.includes(value[key]))value[key]=profile[key];
    if(!['off','low','high'].includes(value.weatherEffects))value.weatherEffects=profile.weatherEffects;
    value.renderDistance=Number.isFinite(Number(value.renderDistance))?clamp(Math.round(Number(value.renderDistance)/50)*50,100,1500):profile.renderDistance;
    value.bloom=value.bloom===true;
    return {...value,mode,tier:mode==='auto'?tier:mode,recommended,frameLimit,dynamicResolution};
  }
  function publish(){
    try{storage?.setItem(GRAPHICS_KEY,JSON.stringify({mode,custom,autoTier:tier,signature,frameLimit,dynamicResolution}));}catch{}
    onChange(settings());return settings();
  }
  const resetSamples=()=>{elapsed=slow=fast=0;samples=[];cooldown=8;};
  return {get value(){return settings();},
    preset(next){if(!['auto',...tiers].includes(next))return settings();mode=next;tier=recommended;resetSamples();return publish();},
    set(key,value){
      if(key==='frameLimit'){if([0,30,60,120,144].includes(Number(value)))frameLimit=Number(value);resetSamples();}
      else if(key==='dynamicResolution')dynamicResolution=!!value;
      else if(['resolutionScale','shadowQuality','grassQuality','treeQuality','bloom','weatherEffects','renderDistance'].includes(key)){
        custom={...settings(),[key]:value};mode='custom';resetSamples();
      }else return settings();
      return publish();
    },
    sample(frameMs,{active=true}={}){
      if(mode!=='auto')return null;
      if(!active||!Number.isFinite(frameMs)||frameMs<=0||frameMs>250){elapsed=slow=fast=0;samples=[];return null;}
      const seconds=frameMs/1000;cooldown=Math.max(0,cooldown-seconds);elapsed+=seconds;samples.push(frameMs);
      if(elapsed<2)return null;
      samples.sort((a,b)=>a-b);const median=samples[Math.floor(samples.length/2)],p90=samples[Math.floor(samples.length*.9)];
      const budget=1000/(frameLimit===30?30:60);elapsed=0;samples=[];
      slow=median>budget*1.25?slow+1:0;fast=p90<budget*1.07?fast+1:0;
      if(cooldown)return null;
      let next=tiers.indexOf(tier);
      if(slow>=3)next=Math.max(0,next-1);
      else if(fast>=15)next=Math.min(tiers.indexOf(ceiling),next+1);
      if(tiers[next]===tier)return null;
      tier=tiers[next];slow=fast=0;cooldown=20;return publish();
    },
  };
}

// Limit only presentation callbacks. Physics/network time still use the real
// elapsed interval when the next frame is drawn, including 30 FPS mode.
export class GraphicsFramePacer{
  constructor(){this.limit=0;this.next=0;}
  ready(now,limit=0){
    if(this.limit!==limit){this.limit=limit;this.next=0;}
    if(!limit){this.next=0;return true;}
    if(!this.next){this.next=now+1000/limit;return true;}
    if(now<this.next-.75)return false;
    this.next=Math.max(now,this.next+1000/limit);return true;
  }
}
