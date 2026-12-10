import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {cloudCoverageOpacity} from '../src/cloud-coverage.js';
import {CloudMotion} from '../src/cloud-motion.js';
import {WEATHER_TYPES,WeatherCycle,applyWeatherLighting} from '../src/weather.js';
import {sampleDayNight} from '../src/day-night-cycle.js';

test('dry cloud presets give distinct cloud amounts while light cover retains sunlight',()=>{
  let previous=0;
  for(const type of ['lightlyCloudy','partlyCloudy','cloudy','overcast']){
    const preset=WEATHER_TYPES[type];assert.ok(preset.cloud>previous);previous=preset.cloud;
    assert.equal(preset.rain,0);assert.equal(preset.wet,0);
    assert.equal(new WeatherCycle({type,automatic:false}).type,type);
  }
  const base=sampleDayNight(.25),light=applyWeatherLighting(sampleDayNight(.25),WEATHER_TYPES.lightlyCloudy);
  assert.ok(light.lightIntensity>base.lightIntensity*.75);assert.equal(light.weatherCloud,0);
  assert.equal(applyWeatherLighting(sampleDayNight(.25),WEATHER_TYPES.partlyCloudy).weatherCloud,0);
  assert.equal(applyWeatherLighting(sampleDayNight(.25),WEATHER_TYPES.overcast).weatherCloud,1);
});

test('weather fades a stable scattered population without popping or changing placement',()=>{
  const items=Array.from({length:88},()=>({position:new THREE.Vector3(0,200,0),userData:{origin:new THREE.Vector3(0,200,0)}}));
  const motion=new CloudMotion(items);
  const amount=cover=>{
    motion.update(1/60,{}, {cloud:cover});
    return items.reduce((sum,item)=>sum+item.userData.weatherFade,0);
  };
  assert.equal(amount(0),0);
  const light=amount(.22),partial=amount(.46),cloudy=amount(.78);
  assert.ok(light>5&&light<25);assert.ok(partial>light*2&&partial<50);
  assert.ok(cloudy>partial&&cloudy<88);assert.equal(amount(1),88);
  for(let i=0;i<88;i++)assert.ok(Math.abs(cloudCoverageOpacity(i,.461)-cloudCoverageOpacity(i,.46))<.008);
  for(let family=0;family<4;family++)assert.ok(items.some((_,i)=>i%4===family&&cloudCoverageOpacity(i,.22)>.5));
});
