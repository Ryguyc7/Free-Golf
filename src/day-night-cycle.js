import * as THREE from 'three';

export const DAY_NIGHT_SECONDS=600;
export const START_TIME_HOURS=16.7;
const wrap=value=>((value%1)+1)%1;
const smooth=THREE.MathUtils.smoothstep;
const palette={
  horizon:['#142640','#e9b691','#baddeb'],rose:['#0d1d3a','#c194a5','#83bce1'],
  zenith:['#040b20','#687bab','#487cba'],below:['#0c1a30','#b49b85','#88b6bb'],
  ambientSky:['#91afe5','#efdce0','#c0e0ff'],ambientGround:['#405c8c','#626746','#6e8056'],
  cloudTop:['#314e82','#fff8ef','#fffdf7'],cloudBase:['#101f43','#ddd8e9','#d0ddea'],
  cloudSun:['#6b95dc','#ffe8d2','#fff9e6'],sunColor:['#ffd4a0','#ffd4a0','#fff3df'],
};
for(const key of Object.keys(palette))palette[key]=palette[key].map(color=>new THREE.Color(color));
const moonColor=new THREE.Color('#a2c3ff');
const orbitAxis=new THREE.Vector2(-34,20).normalize();
// The normal of the sun's orbit is also the pole the star field turns around.
export const CELESTIAL_POLE=new THREE.Vector3(orbitAxis.y*.916515,.4,-orbitAxis.x*.916515).normalize();

export function sampleDayNight(phase,target={}){
  phase=wrap(phase);const angle=phase*Math.PI*2,sine=Math.sin(angle),cosine=Math.cos(angle);
  const direction=target.sunDirection??=new THREE.Vector3();
  // A tilted orbit keeps the noon light away from the shadow camera's pole.
  direction.set(-orbitAxis.x*cosine-orbitAxis.y*.4*sine,.916515*sine,
    -orbitAxis.y*cosine+orbitAxis.x*.4*sine).normalize();
  const height=direction.y,twilight=smooth(height,-.22,.18),day=smooth(height,.30,.68);
  for(const [key,colors] of Object.entries(palette)){
    const color=target[key]??=new THREE.Color();color.copy(colors[0]).lerp(colors[1],twilight).lerp(colors[2],day);
  }
  (target.moonDirection??=new THREE.Vector3()).copy(direction).negate();
  const sunlight=(2+day*.25)*smooth(height,0,.20),moonlight=.42*smooth(-height,0,.20);
  (target.lightDirection??=new THREE.Vector3()).copy(height>=0?direction:target.moonDirection).negate();
  (target.lightColor??=new THREE.Color()).copy(height>=0?target.sunColor:moonColor);
  target.lightIntensity=sunlight+moonlight;
  target.ambientIntensity=THREE.MathUtils.lerp(.50,1.1,twilight)+day*.12;
  target.shadowIntensity=THREE.MathUtils.lerp(.38,.88,smooth(height,-.02,.20));
  target.nightAmount=1-smooth(height,-.16,.10);
  target.starOpacity=1-smooth(height,-.20,.035);
  target.sunOpacity=smooth(height,-.035,.035);
  target.moonOpacity=smooth(-height,-.035,.10);
  target.sunGlow=smooth(height,-.08,.12);
  target.phase=phase;target.hours=wrap(phase+.25)*24;
  return target;
}

export function formatWorldTime(hours){
  const minutes=Math.floor(wrap(hours/24)*1440);
  return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
}

export class DayNightCycle {
  constructor({hours=START_TIME_HOURS,seconds=DAY_NIGHT_SECONDS}={}){
    this.seconds=seconds;this.automatic=true;this.phase=wrap((hours-6)/24);this.state={};this.step(0);
  }
  setTime(hours){this.phase=wrap((Number(hours)-6)/24);return this.step(0);}
  step(dt){
    if(this.automatic&&Number.isFinite(dt)&&dt>0)this.phase=wrap(this.phase+dt/this.seconds);
    return sampleDayNight(this.phase,this.state);
  }
}
