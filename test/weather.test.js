import test from 'node:test';
import assert from 'node:assert/strict';
import {WeatherCycle,sampleWeatherWind,applyWeatherLighting,weatherFog,WEATHER_TYPES} from '../src/weather.js';
import {sampleWind} from '../src/wind.js';
import {sampleDayNight} from '../src/day-night-cycle.js';
import {createBall,stepBall,FIXED_STEP,BALL_RADIUS} from '../src/physics.js';

test('weather blends smoothly, stays bounded, and the ground dries slowly after rain',()=>{
  const weather=new WeatherCycle({automatic:false});weather.setType('storm');
  weather.step(1/60);assert.ok(weather.state.rain>0&&weather.state.rain<.1);
  for(let i=0;i<3600;i++)weather.step(1/60);
  assert.ok(weather.state.wetness>.98);assert.ok(weather.state.rain>.99);
  weather.setType('clear');weather.step(1);
  assert.ok(weather.state.wetness>.9,'water remains after the rain stops');
  weather.step(600);assert.ok(weather.state.wetness<.01);
  assert.equal(weather.setType('bad'),'clear');
});

test('automatic weather progresses only during play, with distinct rain strengths',()=>{
  const weather=new WeatherCycle({seconds:10});weather.step(30,{advance:false});assert.equal(weather.type,'clear');
  for(const type of ['lightlyCloudy','partlyCloudy','cloudy','overcast','drizzle']){weather.step(10);assert.equal(weather.type,type);}
  assert.ok(WEATHER_TYPES.drizzle.rain<WEATHER_TYPES.rain.rain&&WEATHER_TYPES.rain.rain<WEATHER_TYPES.storm.rain);
});

test('clear weather preserves ordinary wind while storms add stronger shifting gusts',()=>{
  assert.deepEqual(sampleWeatherWind(12,10,115,WEATHER_TYPES.clear),sampleWind(12,10,115));
  const speeds=[],headings=[];
  for(let t=0;t<30;t+=.1){const wind=sampleWeatherWind(t,10,115,WEATHER_TYPES.storm);speeds.push(wind.speed);headings.push(wind.heading);assert.ok(Math.abs(Math.hypot(wind.x,wind.z)-wind.speed)<1e-9);}
  assert.ok(Math.max(...speeds)>12);assert.ok(Math.max(...headings)-Math.min(...headings)>65);
});

test('overcast blocks stars and direct sunlight and fog respects the chosen draw distance',()=>{
  const base=sampleDayNight(.25),cloudy=applyWeatherLighting(sampleDayNight(.25),WEATHER_TYPES.storm);
  assert.ok(cloudy.lightIntensity<base.lightIntensity*.12);assert.equal(cloudy.sunOpacity,0);
  const rain=applyWeatherLighting(sampleDayNight(.25),WEATHER_TYPES.rain);
  assert.ok(rain.lightIntensity<base.lightIntensity*.12,'rain clouds block the strong direct light responsible for wet-ground glare');
  const night=applyWeatherLighting(sampleDayNight(.75),WEATHER_TYPES.storm);assert.equal(night.starOpacity,0);
  for(const distance of [100,750,1500]){const fog=weatherFog(distance,distance*.35,WEATHER_TYPES.storm);assert.ok(fog.near<fog.far&&fog.far<=distance);}
});

const flat=wetness=>({weatherWetness:wetness,height:()=>0,sandWeight:()=>0,sample:()=>({height:0,nx:0,ny:1,nz:0})});
test('wet turf produces shorter rolls and lower bounces without moving a resting ball',()=>{
  const distances=[0,1].map(wet=>{
    const terrain=flat(wet),ball=createBall(0,0,terrain);ball.vx=8;ball.moving=true;
    for(let i=0;i<3000&&ball.moving;i++)stepBall(ball,FIXED_STEP,ball.restitution,terrain);
    assert.equal(ball.moving,false);return ball.x;
  });
  assert.ok(distances[1]<distances[0]*.75);
  const bounces=[0,1].map(wet=>{
    const terrain=flat(wet),ball=createBall(0,0,terrain);Object.assign(ball,{y:BALL_RADIUS+.002,vy:-5,moving:true,terrainGrounded:false});
    stepBall(ball,FIXED_STEP,ball.restitution,terrain);return ball.vy;
  });
  assert.ok(bounces[1]<bounces[0]*.6);
  const terrain=flat(1),rest=createBall(0,0,terrain);stepBall(rest,FIXED_STEP,rest.restitution,terrain);assert.equal(rest.moving,false);
});
