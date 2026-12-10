import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GolfCartPhysics,CART_MAX_SPEED,findCartParkingSpot,golfCartInput,golfCartPushInput} from '../src/golf-cart-physics.js';
import {prepareGolfCartModel} from '../src/golf-cart-model.js';
import {GolfCartEffects} from '../src/golf-cart-effects.js';

const wheels=[[-.443,-.9],[.443,-.9],[-.443,.9],[.443,.9]].map(([x,z])=>({x,z,radius:.235,front:z>0}));
const flat={height:()=>0,sample:()=>({slopeX:0,slopeZ:0})};
const make=(terrain=flat,options={})=>new GolfCartPhysics({terrain,wheels,...options});
const run=(cart,seconds,input={},fps=180)=>{for(let i=0;i<seconds*fps;i++)cart.step(1/fps,input);return cart;};

test('a nearby golfer can push a cart out of sand and over a bunker lip, then it settles to a stop',()=>{
  const height=(x,z)=>{
    const t=Math.max(0,Math.min(1,(Math.hypot(x,z)-2.5)/1.1));return -.65+.65*t*t*(3-2*t);
  };
  const terrain={height,sandWeight:(x,z)=>Math.hypot(x,z)<3?1:0,sample:(x,z)=>({
    slopeX:(height(x+.01,z)-height(x-.01,z))/.02,slopeZ:(height(x,z+.01)-height(x,z-.01))/.02,
  })};
  const cart=make(terrain),keys=new Set(['KeyZ']);
  for(let i=0;i<7*180;i++){
    const player={x:cart.position.x,y:height(cart.position.x,cart.position.z-1.8),z:cart.position.z-1.8};
    cart.step(1/180,golfCartPushInput(keys,player,cart.position),false);
    assert.ok(cart.speed<=1.151,'pushing stays at a controlled walking speed');
    assert.ok(Number.isFinite(cart.position.y+cart.roll+cart.pitch));
  }
  assert.ok(cart.position.z>6,'the push clears the whole bunker and lip');
  assert.ok(cart.position.y>-.04,'the suspension carries the body back onto grass');
  assert.ok(cart.wheels.every(w=>w.spin>0),'the wheels roll while pushing');
  const before=cart.position.z;for(let i=0;i<180;i++)cart.step(1/180,{},false);
  assert.equal(cart.speed,0);assert.ok(cart.position.z-before<.2,'releasing the push does not leave the cart rolling away');
});

test('push direction follows where the golfer stands, works only nearby, and cannot bypass solid obstacles or water',()=>{
  const keys=new Set(['KeyZ']),cart={x:0,y:0,z:0};
  assert.deepEqual(golfCartPushInput(keys,{x:0,y:0,z:-2},cart),{pushX:0,pushZ:1});
  assert.deepEqual(golfCartPushInput(keys,{x:0,y:0,z:2},cart),{pushX:0,pushZ:-1});
  assert.deepEqual(golfCartPushInput(keys,{x:-2,y:0,z:0},cart),{pushX:1,pushZ:0});
  for(const player of [{x:0,y:0,z:-4},{x:0,y:2,z:-2}])assert.deepEqual(golfCartPushInput(keys,player,cart),{pushX:0,pushZ:0});
  assert.deepEqual(golfCartPushInput(new Set(),{x:0,y:0,z:-2},cart),{pushX:0,pushZ:0});
  const blocked=make(flat,{obstacles:[{kind:'tree',x:0,z:4,radius:.25}]});
  const shore={height:(x,z)=>z<4?0:-4,sample:flat.sample},dry=make(shore,{waterLevel:-1});
  for(let i=0;i<5*180;i++){blocked.step(1/180,{pushZ:1},false);dry.step(1/180,{pushZ:1},false);}
  assert.ok(blocked.position.z<3);assert.ok(dry.position.z<3.2);
});

test('A steers left and D steers right from the driver seat, including correct reverse steering',()=>{
  const right=run(make(),2,golfCartInput(new Set(['KeyW','KeyD'])));
  const left=run(make(),2,golfCartInput(new Set(['KeyW','KeyA'])));
  assert.ok(right.yaw<0&&right.position.x<0,'D turns toward driver right (-X when facing +Z)');
  assert.ok(left.yaw>0&&left.position.x>0,'A turns toward driver left');
  const reverse=run(make(),2,golfCartInput(new Set(['KeyS','KeyD'])));
  assert.ok(reverse.yaw>0&&reverse.position.z<0,'reversing turns the heading the opposite way');
});

test('the supplied cart has four separated, centred wheels, an upright body and compact scale',async()=>{
  const bytes=await fs.readFile(new URL('../public/models/golf-cart.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const model=prepareGolfCartModel(gltf.scene);model.root.updateMatrixWorld(true);
  assert.equal(model.wheels.length,4);assert.equal(model.wheels.filter(w=>w.front).length,2);
  assert.ok(model.wheelbase>1.7&&model.wheelbase<1.9);assert.ok(model.track>.8&&model.track<1);
  const bounds=new THREE.Box3().setFromObject(model.root);assert.ok(Math.abs(bounds.min.y)<.001);
  assert.ok(bounds.max.y>1.7&&bounds.max.y<2);
  for(const wheel of model.wheels){
    assert.ok(wheel.spin.children.length>=2);const before=wheel.pivot.position.clone();wheel.spin.rotation.x=1;wheel.pivot.rotation.y=.3;
    assert.ok(wheel.pivot.position.equals(before));
  }
});

test('driving accelerates, reverses, brakes and obeys a sensible speed limit',()=>{
  const c=run(make(),8,{throttle:1});assert.ok(c.speed>11.5&&c.speed<=CART_MAX_SPEED+.01,'the faster cart reaches its new cruising speed');
  const distance=c.position.z;run(c,3,{brake:true});assert.ok(c.speed<.1);assert.ok(c.position.z>distance);
  run(c,3,{throttle:-1});assert.ok(c.vz< -3&&c.vz>=-3.81);
});

test('four springs settle on slopes and react independently to a raised wheel',()=>{
  const slope={height:(x,z)=>.15*x+.08*z,sample:()=>({slopeX:.15,slopeZ:.08})};
  const c=make(slope);for(let i=0;i<360;i++)c.step(1/180,{},false);
  assert.ok(c.roll>.12&&c.roll<.19);assert.ok(c.pitch<-.06&&c.pitch>-.10);
  assert.ok(Math.abs(c.vy)<.005);const rest=c.position.y;
  slope.height=(x,z)=>.15*x+.08*z+(x>0&&z>0?.10:0);
  for(let i=0;i<60;i++)c.step(1/180,{},false);
  assert.ok(c.position.y>rest+.005);assert.ok(c.wheels[3].ground>c.wheels[0].ground+.2);
  assert.ok(Math.max(...c.wheels.map(w=>w.compression))-Math.min(...c.wheels.map(w=>w.compression))>.01);
});

test('steering loads the outside suspension, and a handbrake turn retains controlled sideways slip',()=>{
  const normal=make(),drift=make();normal.vz=drift.vz=8;
  run(normal,.5,{steering:1});run(drift,.5,{steering:1,brake:true});
  assert.ok(normal.yaw>.2);assert.ok(normal.roll>.02);assert.ok(drift.slip/drift.speed>normal.slip/normal.speed);
  assert.ok(normal.wheels[0].compression>normal.wheels[1].compression);
  const slip=normal.slip;run(normal,2,{});assert.ok(normal.slip<slip*.3);
});

test('wheelspin throws pooled dirt and moving tires leave fading tracks without bridges across a teleport',()=>{
  const c=make(),effects=new GolfCartEffects(flat,{trackCount:32,dustCount:16});
  for(let i=0;i<90;i++){c.step(1/60,{throttle:1,brake:true});effects.update(1/60,c);}
  assert.ok(c.wheels[0].spin>1&&c.speed<.05);assert.ok(effects.nextDust>0);assert.equal(effects.nextTrack,0);
  for(let i=0;i<90;i++){c.step(1/60,{throttle:1});effects.update(1/60,c);}
  assert.ok(effects.nextTrack>0);assert.ok(effects.trackGeometry.attributes.trackAlpha.array.some(a=>a>0));
  const before=effects.nextTrack;c.position.x+=30;c.step(1/60,{},false);effects.update(1/60,c);assert.equal(effects.nextTrack,before);
  for(let i=0;i<24*30;i++)effects.update(1/30,c,{enabled:false});
  assert.ok(effects.trackGeometry.attributes.trackAlpha.array.every(a=>a===0));
  assert.equal(effects.particles.length,16);assert.ok(effects.nextDust>effects.particles.length);
});

test('cart driving is consistent across frame rates and cannot pass through a tree or enter the sea',()=>{
  const a=run(make(),4,{throttle:1,steering:.2},30),b=run(make(),4,{throttle:1,steering:.2},60);
  assert.ok(Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)<.001);
  const blocked=run(make(flat,{obstacles:[{kind:'tree',x:0,z:4,radius:.25}]}),3,{throttle:1});assert.ok(blocked.position.z<3);
  const shore={height:(x,z)=>z<4?0:-4,sample:flat.sample};const dry=run(make(shore,{waterLevel:-1}),4,{throttle:1});assert.ok(dry.position.z<3.2);
  const park=findCartParkingSpot({x:0,z:0},0,shore,[], -1);assert.ok(shore.height(park.x,park.z)>-1);
});
