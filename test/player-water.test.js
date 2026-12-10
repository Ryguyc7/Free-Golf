import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerWater, WATER_TIME } from '../src/player-water.js';
import {groundPlacementAllowed} from '../src/ground-placement.js';
import {createCourse} from '../src/course.js';
import {createCliffOutcropLayout} from '../src/cliff-outcrops.js';
import {createSceneryIndex,rockSurfaceAt} from '../src/scenery-collision.js';
import {resolvePlayerScenery} from '../src/player-scenery.js';

const terrain={height:(x)=>x<10?2:-5};
const shore={x:8,y:2,z:3},sea={x:15,y:-.9,z:3};

test('water can be entered and drains a full meter in ten seconds',()=>{
  const water=new PlayerWater(terrain,0,shore);
  assert.equal(water.floorHeight(15,3),-5,'the sea bed remains solid, without a fake floating platform');
  assert.equal(water.step(WATER_TIME/2,sea),false);
  assert.equal(water.wet,true);assert.equal(water.remaining,.5);
  assert.equal(water.step(WATER_TIME/2,sea),true);
  assert.equal(water.remaining,0);
  assert.deepEqual(water.safe,shore);
});

test('escaping refills the meter and records a new safe shore without saving wet positions',()=>{
  const water=new PlayerWater(terrain,0,shore);
  water.step(8,sea);
  const safe={x:4,y:2,z:9};
  assert.equal(water.step(2,safe),false);
  assert.equal(water.wet,false);assert.ok(Math.abs(water.remaining-.7)<1e-9);
  assert.deepEqual(water.safe,safe);
  water.step(2,safe);assert.equal(water.remaining,1);
  water.step(10,sea);water.reset(water.safe);
  assert.equal(water.remaining,1);assert.equal(water.wet,false);
});

test('standing on a dry rock over deep water refills air instead of counting as swimming',()=>{
  const water=new PlayerWater(terrain,0,shore);
  water.step(5,sea);assert.equal(water.remaining,.5);
  const rockTop={x:sea.x,y:1.5,z:sea.z};
  assert.equal(water.step(2,rockTop),false);
  assert.equal(water.wet,false);assert.equal(water.remaining,1);
  assert.deepEqual(water.safe,shore,'a rock over the pond is not a recovery shore');
  assert.equal(water.step(WATER_TIME,sea),true,'entering the water again still drains air');
});

test('jumping above water is dry and water contact follows the visible surface',()=>{
  const water=new PlayerWater(terrain,0,shore,{surfaceHeight:()=>.3});
  assert.equal(water.step(WATER_TIME,{...sea,y:2},{grounded:false}),false);
  assert.equal(water.wet,false);assert.equal(water.remaining,1);
  water.step(1,{...sea,y:.15},{grounded:false});assert.equal(water.wet,true);
  water.step(1,{...sea,y:.4});assert.equal(water.wet,false);
});

test('a covered cliff ledge above a submerged bed stays solid and does not trigger water',()=>{
  const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex:1});
  const rocks=createCliffOutcropLayout(terrain),obstacles=createSceneryIndex(rocks),tee=terrain.tees[0];
  let ledge;
  for(const rock of rocks){
    for(let u=-.8;u<=.8&&!ledge;u+=.2)for(let v=-.8;v<=.8&&!ledge;v+=.2){
      const c=Math.cos(rock.rotation),s=Math.sin(rock.rotation);
      const x=rock.x+u*rock.rx*c+v*rock.rz*s,z=rock.z-u*rock.rx*s+v*rock.rz*c;
      if(terrain.coarseHeight(x,z)>=waterLevel-.08)continue;
      const top=rocks.map(stone=>rockSurfaceAt(stone,x,z)).filter(Boolean).sort((a,b)=>b.height-a.height)[0];
      if(top&&top.height>waterLevel+.3&&top.ny>.5)ledge={x,y:Math.max(top.height,terrain.height(x,z)),z};
    }
    if(ledge)break;
  }
  assert.ok(ledge,'use a walkable rock above the wet bed');
  const water=new PlayerWater(terrain,waterLevel,{...tee,y:terrain.height(tee.x,tee.z)},{obstacles});
  const position={...ledge},movement={vy:0,height:ledge.y-terrain.height(ledge.x,ledge.z),grounded:true};
  resolvePlayerScenery(position,{...ledge},movement,obstacles,(x,z)=>water.floorHeight(x,z),{wasGrounded:true,followFloor:false});
  assert.equal(movement.grounded,true);assert.ok(position.y>waterLevel+.3);
  assert.equal(water.floatState(position),null);
  assert.equal(water.step(WATER_TIME+1,position,{grounded:movement.grounded}),false);
  assert.equal(water.wet,false);assert.equal(water.remaining,1);
});

test('camera follow does not drain water time or replace the saved shore',()=>{
  const water=new PlayerWater(terrain,0,shore);
  water.step(2,sea);const remaining=water.remaining;
  assert.equal(water.step(30,{x:2,z:99},{enabled:false}),false);
  assert.equal(water.remaining,remaining);assert.equal(water.wet,false);
  assert.deepEqual(water.safe,shore);
});

test('maps without water have no hazard and keep normal terrain movement',()=>{
  const water=new PlayerWater(terrain,null,shore);
  assert.equal(water.enabled,false);
  assert.equal(water.floorHeight(15,3),-5);
  assert.equal(water.step(100,sea),false);
  assert.equal(water.remaining,1);assert.equal(water.wet,false);
});

test('fixed-step depletion and refill are independent of simulation frequency',()=>{
  for(const hz of [30,60,180]){
    const water=new PlayerWater(terrain,0,shore);
    for(let i=0;i<hz*WATER_TIME-1;i++)assert.equal(water.step(1/hz,sea),false);
    assert.equal(water.step(1/hz,sea),true);
    water.step(4,shore);assert.equal(water.remaining,1);
  }
});

test('a dry cliff, blocked shore and airborne position cannot replace a safe land checkpoint',()=>{
  const ground={size:32,height:x=>x<12?3:-5,sample:x=>({ny:x>=8?.4:1})};
  const obstacles=[{kind:'rock',x:5,z:5,rx:1,rz:1}];
  const start={x:1,y:3,z:0},water=new PlayerWater(ground,0,start,{obstacles});
  water.step(.1,{x:10,y:3,z:0});assert.deepEqual(water.safe,start,'dry cliff is unsafe');
  water.step(.1,{x:5,y:3,z:5});assert.deepEqual(water.safe,start,'avoid rock intersections');
  water.step(.1,{x:-3,y:8,z:0},{grounded:false});assert.deepEqual(water.safe,start,'jumping does not set a checkpoint');
});

test('drowning revalidates a stale cliff checkpoint and finds clear dry land',()=>{
  const ground={size:32,height:x=>x<12?3:-5,sample:x=>({ny:x>=8?.4:1})};
  const obstacles=[{kind:'rock',x:5,z:0,rx:1,rz:1}];
  const water=new PlayerWater(ground,0,{x:0,y:3,z:0},{obstacles});
  water.safe={x:10,y:3,z:0};
  const swimming={x:15,y:-.9,z:0};assert.equal(water.step(WATER_TIME,swimming),true);
  const drop=water.recoveryPosition(swimming);assert.ok(drop);
  assert.equal(groundPlacementAllowed(ground,drop.x,drop.z,{radius:2,maxSlope:20,waterLevel:0}),true);
  assert.ok(Math.hypot(drop.x-5,drop.z)>Math.SQRT2+2);
  assert.equal(drop.y,ground.height(drop.x,drop.z));
  water.reset(drop);assert.equal(water.step(.1,drop),false);assert.equal(water.wet,false);assert.equal(water.remaining,1);
});

test('a player starting in water recovers on land instead of the default origin',()=>{
  const ground={size:64,height:x=>x>8?3:-5};
  const swimming={x:0,y:-.9,z:0},water=new PlayerWater(ground,0,swimming);
  assert.equal(water.safe,null);
  const drop=water.recoveryPosition(swimming);assert.ok(drop);assert.ok(drop.x>10);
  assert.equal(drop.y,3);
});

test('drowning on pond islands returns to walkable ground clear of the cliff rocks',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex});
    const rocks=createCliffOutcropLayout(terrain),obstacles=createSceneryIndex(rocks),tee=terrain.tees[0];
    const water=new PlayerWater(terrain,waterLevel,{...tee,y:terrain.height(tee.x,tee.z)},{obstacles});
    const pond=terrain.ponds[0];
    const swimming=Array.from({length:64},(_,i)=>({x:pond.x+Math.cos(i*Math.PI/32)*pond.rx*.7,z:pond.z+Math.sin(i*Math.PI/32)*pond.rz*.7,y:waterLevel-.9}))
      .find(point=>terrain.height(point.x,point.z)<waterLevel-.08);
    assert.ok(swimming,'use water rather than the protected island green');
    // Reproduce an old dry checkpoint on a cliff face before exhausting air.
    water.safe={x:pond.x+pond.rx*1.1,z:pond.z,y:terrain.height(pond.x+pond.rx*1.1,pond.z)};
    assert.equal(water.step(WATER_TIME,swimming),true);
    const drop=water.recoveryPosition(swimming);assert.ok(drop,`hole ${holeIndex+1}`);
    assert.equal(groundPlacementAllowed(terrain,drop.x,drop.z,{radius:2,maxSlope:20,waterLevel}),true);
    assert.ok(rocks.every(rock=>Math.hypot(drop.x-rock.x,drop.z-rock.z)>=Math.hypot(rock.rx,rock.rz)+2));
    water.reset(drop);assert.equal(water.step(.1,drop),false);assert.equal(water.wet,false);
  }
});
