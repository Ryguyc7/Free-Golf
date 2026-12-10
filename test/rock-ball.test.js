import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, BALL_RADIUS, stepBall } from '../src/physics.js';
import { createRockGeometry, rockPlanesFor, ROCK_VARIANTS } from '../src/rock-shapes.js';
import { sceneryBallContact, resolveSceneryBall, createSceneryIndex,rockSurfaceAt } from '../src/scenery-collision.js';

const rock=(extra={})=>({kind:'rock',x:0,y:0,z:0,rx:1.3,ry:.8,rz:.95,rotation:.4,...extra});
const flat={height:()=>0};
const clear=(ball,boulder,terrain=flat)=>{
  const contact=sceneryBallContact(ball,ball,boulder);
  assert.ok(!contact||contact.penetration<.0005,'the ball must clear the actual stone facets');
  assert.ok(ball.y>=terrain.height(ball.x,ball.z)+BALL_RADIUS-1e-8,'the ball stays above the ground');
};

test('all eleven imported rocks have valid texture coordinates, enclosing colliders and distinct silhouettes',()=>{
  const silhouettes=[];
  assert.equal(ROCK_VARIANTS,11);
  for(let variant=0;variant<ROCK_VARIANTS;variant++){
    const geometry=createRockGeometry({variant}),p=geometry.attributes.position;
    assert.ok(geometry.index.count/3<=1500);
    assert.equal(geometry.attributes.uv.count,p.count);
    assert.ok(geometry.attributes.uv.array.every(Number.isFinite));
    for(const plane of rockPlanesFor({variant}))for(let i=0;i<p.count;i++){
      assert.ok(p.getX(i)*plane.x+p.getY(i)*plane.y+p.getZ(i)*plane.z<=plane.constant+1e-6);
    }
    assert.ok(geometry.attributes.color.array.every(value=>Number.isFinite(value)&&value>0));
    silhouettes.push([...p.array].join(','));geometry.dispose();
  }
  assert.equal(new Set(silhouettes).size,ROCK_VARIANTS);
});

test('fast and slow ground-level balls deflect clear of every rock variant',()=>{
  for(let variant=0;variant<ROCK_VARIANTS;variant++)for(const speed of [.3,3,60]){
    const boulder=rock({variant}),from={x:-3,y:BALL_RADIUS,z:0};
    const ball=createBall(3,0);Object.assign(ball,{vx:speed,moving:true});
    const contact=sceneryBallContact(from,ball,boulder);assert.ok(contact);
    assert.equal(resolveSceneryBall(ball,from,createSceneryIndex([boulder]),flat,6/speed),true);
    assert.ok(Math.abs(ball.vx-speed)>.01,'contact changes the incoming velocity');clear(ball,boulder);
    assert.ok(Math.hypot(ball.vx,ball.vy,ball.vz)<speed+.46);
  }
});

test('stationary balls beneath a buried rock base escape sideways instead of being trapped in the floor',()=>{
  for(let variant=0;variant<ROCK_VARIANTS;variant++)for(const [x,z] of [[0,0],[.6,0],[-.6,.2],[0,.6]]){
    const boulder=rock({variant}),ball=createBall(x,z);
    if(!sceneryBallContact(ball,ball,boulder)){
      assert.equal(resolveSceneryBall(ball,{...ball},[boulder],flat,1/180),false);continue;
    }
    assert.equal(resolveSceneryBall(ball,{...ball},[boulder],flat,1/180),true);
    assert.equal(ball.moving,true);clear(ball,boulder);
    assert.ok(Math.hypot(ball.vx,ball.vz)>.1);
    const speed=Math.hypot(ball.vx,ball.vy,ball.vz),position={...ball};
    assert.equal(resolveSceneryBall(ball,position,[boulder],flat,1/180),false);
    assert.equal(Math.hypot(ball.vx,ball.vy,ball.vz),speed,'no repeated kick after clearing');
  }
});

test('overlap correction preserves an outgoing velocity and handles sloping ground',()=>{
  for(let variant=0;variant<ROCK_VARIANTS;variant++){
    const boulder=rock({variant}),terrain={height:(x,z)=>x*.08+z*.03},ball=createBall(-.6,0);
    Object.assign(ball,{y:terrain.height(ball.x,ball.z)+BALL_RADIUS,vx:-2,moving:true});
    resolveSceneryBall(ball,{...ball},[boulder],terrain,1/180);
    assert.ok(ball.vx<0);clear(ball,boulder,terrain);
    assert.ok(ball.y>=terrain.height(ball.x,ball.z)+BALL_RADIUS-1e-8);
  }
});

test('a rolling ball deflects, settles outside the rock and receives no repeated kicks',()=>{
  const boulder=rock(),ball=createBall(-1.8,0),dt=1/180;
  Object.assign(ball,{vx:3,moving:true});let deflected=false;
  for(let i=0;i<900;i++){
    const from={...ball};stepBall(ball,dt);
    if(resolveSceneryBall(ball,from,[boulder],flat,dt))deflected=true;
    clear(ball,boulder);
  }
  assert.equal(deflected,true);assert.equal(ball.moving,false);
  assert.equal(resolveSceneryBall(ball,{...ball},[boulder],flat,dt),false);
});

test('a gentle landing on broad rock tops settles instead of bouncing and creeping forever',()=>{
  const terrain={height:()=>-1,sample:()=>({height:-1,nx:0,ny:1,nz:0})},dt=1/180;
  for(const variant of [7,8]){
    const boulder=rock({variant,rx:3,ry:2,rz:3}),support=rockSurfaceAt(boulder,0,0),ball=createBall(0,0,terrain);
    Object.assign(ball,{y:support.height+BALL_RADIUS/support.ny+.1,vx:.12,vy:0,vz:.03,moving:true,terrainGrounded:false});
    const index=createSceneryIndex([boulder]);
    for(let i=0;i<1440;i++){
      const from={...ball};stepBall(ball,dt,ball.restitution,terrain);resolveSceneryBall(ball,from,index,terrain,dt);
    }
    assert.equal(ball.moving,false,`rock ${variant} must allow a resting ball`);
    assert.equal(Math.hypot(ball.vx,ball.vy,ball.vz,ball.sideSpin),0);
    const surface=rockSurfaceAt(boulder,ball.x,ball.z);
    assert.ok(surface,'the ball rests on the rock rather than being pushed off it');
    assert.ok(Math.abs(ball.y-surface.height-BALL_RADIUS/surface.ny)<.002);
    const position={x:ball.x,y:ball.y,z:ball.z};
    for(let i=0;i<180;i++){
      const from={...ball};stepBall(ball,dt,ball.restitution,terrain);resolveSceneryBall(ball,from,index,terrain,dt);
    }
    assert.deepEqual({x:ball.x,y:ball.y,z:ball.z},position,'resting contact must remain asleep');
  }
});

test('overlapping cliff stones do not keep waking a resting ball',()=>{
  const terrain={height:()=>-1,sample:()=>({height:-1,nx:0,ny:1,nz:0})},dt=1/180;
  const stones=[rock({variant:8,rx:3,ry:2,rz:3}),rock({variant:7,x:.7,y:-.1,z:-.25,rx:3,ry:2,rz:3,rotation:-.5})];
  const index=createSceneryIndex(stones);
  for(const x of [-.5,0,.5]){
    const floor=Math.max(...stones.map(stone=>{const top=rockSurfaceAt(stone,x,0);return top.height+BALL_RADIUS/top.ny;}));
    const ball=createBall(x,0,terrain);Object.assign(ball,{y:floor+.1,vx:.12,vz:.03,moving:true,terrainGrounded:false});
    for(let i=0;i<1440;i++){
      const from={...ball};stepBall(ball,dt,ball.restitution,terrain);resolveSceneryBall(ball,from,index,terrain,dt);
    }
    assert.equal(ball.moving,false);assert.equal(Math.hypot(ball.vx,ball.vy,ball.vz,ball.sideSpin),0);
    assert.ok(ball.y>3,'the ball remains supported by the visible upper stones');
  }
});

test('rock support releases when a ball rolls off an edge',()=>{
  const terrain={height:()=>-1,sample:()=>({height:-1,nx:0,ny:1,nz:0})},dt=1/180;
  const boulder=rock({variant:8,rx:3,ry:2,rz:3}),top=rockSurfaceAt(boulder,0,0),index=createSceneryIndex([boulder]);
  const ball=createBall(0,0,terrain);
  Object.assign(ball,{y:top.height+BALL_RADIUS/top.ny,rockSupport:boulder,terrainGrounded:true,vx:6,moving:true});
  let left=false,fell=false;
  for(let i=0;i<2400;i++){
    const from={...ball};stepBall(ball,dt,ball.restitution,terrain);resolveSceneryBall(ball,from,index,terrain,dt);
    left||=!ball.rockSupport;fell||=!ball.rockSupport&&ball.vy<-.1;
  }
  assert.ok(left&&fell,'leaving the model must restore gravity');
  assert.equal(ball.moving,false);assert.ok(Math.abs(ball.y-(-1+BALL_RADIUS))<1e-8);
});
