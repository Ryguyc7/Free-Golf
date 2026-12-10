import * as THREE from 'three';
import {sampleWind} from './wind.js';

export const WEATHER_TYPES={
  clear:{name:'Clear',rain:0,cloud:0,storm:0,windBoost:0,wet:0},
  lightlyCloudy:{name:'Lightly cloudy',rain:0,cloud:.22,storm:0,windBoost:.5,wet:0},
  partlyCloudy:{name:'Partly cloudy',rain:0,cloud:.46,storm:0,windBoost:1,wet:0},
  cloudy:{name:'Cloudy',rain:0,cloud:.78,storm:0,windBoost:2,wet:0},
  overcast:{name:'Overcast',rain:0,cloud:1,storm:0,windBoost:3,wet:0},
  drizzle:{name:'Light rain',rain:.23,cloud:.86,storm:.1,windBoost:5,wet:.48},
  rain:{name:'Steady rain',rain:.62,cloud:.96,storm:.4,windBoost:13,wet:.85},
  storm:{name:'Storm',rain:1,cloud:1,storm:1,windBoost:24,wet:1},
};
const sequence=['clear','lightlyCloudy','partlyCloudy','cloudy','overcast','drizzle','rain','storm','rain','cloudy','partlyCloudy','lightlyCloudy'];
export class WeatherCycle{
  constructor({type='clear',automatic=true,seconds=120}={}){
    this.type=Object.hasOwn(WEATHER_TYPES,type)?type:'clear';this.automatic=automatic;this.seconds=seconds;this.elapsed=0;
    this.state={...WEATHER_TYPES[this.type],wetness:WEATHER_TYPES[this.type].wet*.75};
    this.index=Math.max(0,sequence.indexOf(this.type));
  }
  setType(type){if(!Object.hasOwn(WEATHER_TYPES,type))return this.type;this.type=type;this.elapsed=0;this.index=sequence.indexOf(type);return type;}
  step(dt,{advance=true}={}){
    if(!(dt>0)||!Number.isFinite(dt))return this.state;
    if(this.automatic&&advance){this.elapsed+=dt;if(this.elapsed>=this.seconds){
      const count=Math.floor(this.elapsed/this.seconds);this.elapsed%=this.seconds;this.index=(this.index+count)%sequence.length;this.type=sequence[this.index];
    }}
    const target=WEATHER_TYPES[this.type],s=this.state;
    for(const key of ['rain','cloud','storm','windBoost'])s[key]=THREE.MathUtils.damp(s[key],target[key],key==='cloud'?.55:.8,dt);
    s.wetness=THREE.MathUtils.damp(s.wetness,target.wet,target.wet>s.wetness?.035+.16*s.rain:.012,dt);
    s.name=target.name;return s;
  }
}

export function sampleWeatherWind(time,speed,heading,state){
  const storm=state.storm??0;
  const swing=storm*(34*Math.sin(time*.19)+16*Math.sin(time*.67));
  const wind=sampleWind(time*(1+storm*.45),Math.min(36,Math.max(0,speed)+(state.windBoost??0)),heading+swing);
  const gust=1+storm*(.18+.55*Math.max(0,Math.sin(time*.83+.4))**3);
  wind.x*=gust;wind.z*=gust;wind.speed*=gust;return wind;
}

const grey={horizon:new THREE.Color('#9caab0'),rose:new THREE.Color('#87989e'),zenith:new THREE.Color('#647880'),below:new THREE.Color('#72887e'),
  cloudTop:new THREE.Color('#b7c1c1'),cloudBase:new THREE.Color('#697c83'),cloudSun:new THREE.Color('#b7c5ca'),ambientSky:new THREE.Color('#bfced5'),ambientGround:new THREE.Color('#566b58')};
const weatherTint=new THREE.Color(),overcastLight=new THREE.Color('#c7d9e1');
export function applyWeatherLighting(environment,state){
  const cover=state.cloud??0,storm=state.storm??0,night=environment.nightAmount??0;
  for(const [key,color] of Object.entries(grey)){
    const nightFade=key.startsWith('ambient')?.35:.79;
    if(environment[key])environment[key].lerp(weatherTint.copy(color).multiplyScalar(1-night*nightFade).multiplyScalar(1-storm*.16),cover);
  }
  // Thick clouds leave mostly diffuse sky light, not a bright directional
  // sun that can make wet turf read as a spotlight or a mirror.
  environment.lightIntensity*=1-cover*.94;environment.shadowIntensity*=1-cover*.90;
  environment.ambientIntensity*=1-cover*.12;
  environment.lightColor?.lerp(overcastLight,cover*.75);
  environment.sunOpacity*=1-cover;environment.sunGlow*=1-cover;
  environment.moonOpacity*=1-cover*.92;environment.starOpacity*=(1-cover)**3;
  // Scattered clouds leave open sky; only heavy cover forms a continuous bank.
  environment.weatherCloud=THREE.MathUtils.smoothstep(cover,.5,1);return environment;
}

export function weatherFog(distance,baseNear,state){
  const fog=(state.rain??0)*.72+(state.storm??0)*.18;
  const far=THREE.MathUtils.lerp(distance,Math.min(distance,175),fog);
  return {near:THREE.MathUtils.lerp(baseNear,Math.min(baseNear,35),fog),far};
}
