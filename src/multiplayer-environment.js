import {WeatherCycle,WEATHER_TYPES} from './weather.js';
import {START_TIME_HOURS,DAY_NIGHT_SECONDS} from './day-night-cycle.js';

export function createRoomEnvironment(now){
  const weather=new WeatherCycle();
  return {version:0,at:now,phase:(START_TIME_HOURS-6)/24,dayAutomatic:true,
    weather:{type:weather.type,automatic:true,index:weather.index,elapsed:0,state:{...weather.state}},
    windTime:0,windSpeed:10,windHeading:115,cartsEnabled:true};
}
// Fixed simulation intervals produce identical rain/wetness transitions even
// when browsers pause, load a hole, or run at different frame rates.
export class RoomEnvironmentTimeline{
  sample(spec,now){
    if(!this.spec||this.spec.version!==spec.version||this.spec.at!==spec.at){
      this.spec=spec;this.tick=0;this.weather=new WeatherCycle(spec.weather);
      Object.assign(this.weather,{index:spec.weather.index,elapsed:spec.weather.elapsed,state:{...spec.weather.state}});
    }
    this.spec=spec;
    const elapsed=Math.max(0,(now-spec.at)/1000),tick=Math.floor(elapsed*2);
    if(tick<this.tick){this.spec=null;return this.sample(spec,now);}
    while(this.tick<tick){this.weather.step(.5);this.tick++;}
    const remainder=elapsed-tick*.5,w=this.weather;
    const preview=this.preview??=new WeatherCycle();
    Object.assign(preview,{type:w.type,automatic:w.automatic,index:w.index,elapsed:w.elapsed});Object.assign(preview.state,w.state);preview.step(remainder);
    return {phase:((spec.phase+(spec.dayAutomatic?elapsed/DAY_NIGHT_SECONDS:0))%1+1)%1,
      weather:preview.state,type:preview.type,weatherAutomatic:w.automatic,
      weatherElapsed:preview.elapsed,weatherIndex:preview.index,windTime:spec.windTime+elapsed,
      windSpeed:spec.windSpeed,windHeading:spec.windHeading,cartsEnabled:spec.cartsEnabled};
  }
}
export function changeRoomEnvironment(spec,now,patch){
  const allowed=['hours','dayAutomatic','weatherType','weatherAutomatic','windSpeed','windHeading','cartsEnabled'];
  if(!patch||typeof patch!=='object'||Object.keys(patch).some(key=>!allowed.includes(key)))throw new Error('Invalid world settings.');
  for(const key of ['dayAutomatic','weatherAutomatic','cartsEnabled'])if(key in patch&&typeof patch[key]!=='boolean')throw new Error('Invalid world setting.');
  for(const [key,max] of [['hours',24],['windSpeed',36],['windHeading',360]])if(key in patch&&(!Number.isFinite(patch[key])||patch[key]<0||patch[key]>max))throw new Error('Invalid world setting.');
  if('weatherType' in patch&&!Object.hasOwn(WEATHER_TYPES,patch.weatherType))throw new Error('Unknown weather.');
  const current=new RoomEnvironmentTimeline().sample(spec,now);
  const next={...spec,version:spec.version+1,at:now,phase:'hours' in patch?((patch.hours-6)/24+1)%1:current.phase,
    windTime:current.windTime,weather:{type:current.type,automatic:patch.weatherAutomatic??spec.weather.automatic,
      elapsed:current.weatherElapsed,index:current.weatherIndex,state:{...current.weather}}};
  for(const key of ['dayAutomatic','windSpeed','windHeading','cartsEnabled'])if(key in patch)next[key]=patch[key];
  if('weatherType' in patch){const w=new WeatherCycle({type:patch.weatherType});next.weather.type=w.type;next.weather.index=w.index;next.weather.elapsed=0;next.weather.automatic=false;}
  return next;
}
