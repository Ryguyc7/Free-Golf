import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrain } from '../src/terrain.js';
import { createCourse } from '../src/course.js';
import { BALL_RADIUS, FIXED_STEP, createBall, stepBall } from '../src/physics.js';
import { interactWithCup, stepCupBall, flagstickContact } from '../src/cup.js';
import { applyWindToBall } from '../src/wind.js';
import { TurfDivots } from '../src/turf-divots.js';
import { createClubRig } from '../src/club-rig.js';
import { createClubCollider, separateClubBall } from '../src/club-collision.js';
import { CLUBS } from '../src/physics.js';

const course=createCourse(74231),terrain=course.terrain;
const plane=(gx=0,gz=0,base=0)=>({height:(x,z)=>base+gx*x+gz*z,sample(x,z){const inverse=1/Math.hypot(gx,1,gz);return {height:this.height(x,z),slopeX:gx,slopeZ:gz,nx:-gx*inverse,ny:inverse,nz:-gz*inverse};}});

test('random terrain is repeatable for a seed, varies across seeds, and has rolling relief',()=>{
  const same=createTerrain(74231,course.holes),other=createTerrain(241,course.holes);
  const heights=[];
  let differs=false;
  for(let x=-200;x<=100;x+=10)for(let z=-80;z<=80;z+=10){
    const height=terrain.height(x,z);heights.push(height);
    assert.ok(Math.abs(height-same.height(x,z))<1e-6);
    differs ||= Math.abs(height-other.height(x,z))>.2;
    const sample=terrain.sample(x,z);assert.ok(Math.abs(Math.hypot(sample.nx,sample.ny,sample.nz)-1)<1e-10);
  }
  assert.equal(differs,true);assert.ok(Math.max(...heights)-Math.min(...heights)>3);
  assert.equal(terrain.sample(0,-1.25).ny,1);
});

test('height and normals use the rendered triangle planes rather than a different smooth surface',()=>{
  const col=230,row=247,stride=terrain.segments+1;
  const x=col*terrain.step-terrain.size/2,z=row*terrain.step-terrain.size/2,index=row*stride+col;
  const h=terrain.heights,s=terrain.step;
  for(const [u,v] of [[.2,.3],[.8,.6]]){
    const actual=terrain.sample(x+u*s,z+v*s);
    const expected=u+v<=1?h[index]+(h[index+1]-h[index])*u+(h[index+stride]-h[index])*v
      :h[index+stride+1]+(h[index+stride]-h[index+stride+1])*(1-u)+(h[index+1]-h[index+stride+1])*(1-v);
    assert.ok(Math.abs(actual.height-expected)<1e-10);
    const dx=(terrain.height(x+u*s+.0001,z+v*s)-actual.height)/.0001;
    assert.ok(Math.abs(dx-actual.slopeX)<1e-7);
  }
});

test('the six real holes sit flush on gently sloped greens and capture at their own elevations',()=>{
  assert.equal(course.holes.length,6);
  for(const cup of course.holes){
    assert.equal(cup.y,terrain.height(cup.x,cup.z));
    const surface=terrain.sample(cup.x,cup.z),grade=Math.hypot(surface.slopeX,surface.slopeZ);
    assert.ok(grade>.017&&grade<.035);
    const ball=createBall(cup.x+.09,cup.z,terrain);ball.moving=true;ball.vx=-.4;
    const previous={...ball,x:ball.x+.02};
    assert.equal(interactWithCup(ball,previous,cup),'captured');
    assert.equal(ball.cupId,cup.id);
    for(let i=0;i<180;i++)stepCupBall(ball,FIXED_STEP,cup);
    assert.equal(ball.holed,true);
    assert.ok(Math.abs(ball.y-(cup.y-cup.depth+BALL_RADIUS))<1e-10);
    assert.ok(flagstickContact({x:cup.x-1,y:cup.y+1,z:cup.z},{x:cup.x+1,y:cup.y+1,z:cup.z},cup));
    assert.equal(flagstickContact({x:cup.x-1,y:cup.y-1,z:cup.z},{x:cup.x+1,y:cup.y-1,z:cup.z},cup),null);
  }
});

test('gentle green slopes vary between holes, break cross-slope putts and leave the tee level',()=>{
  const directions=new Set();
  for(const cup of course.holes){
    const surface=terrain.sample(cup.x,cup.z),grade=Math.hypot(surface.slopeX,surface.slopeZ);
    directions.add(Math.round(Math.atan2(surface.slopeZ,surface.slopeX)*10));
    const ball=createBall(cup.x,cup.z,terrain);
    ball.vx=-surface.slopeZ/grade*2;ball.vz=surface.slopeX/grade*2;
    ball.vy=surface.slopeX*ball.vx+surface.slopeZ*ball.vz;ball.moving=true;
    for(let i=0;i<180*3&&ball.moving;i++)stepBall(ball,FIXED_STEP,0,terrain);
    const downhillTravel=-((ball.x-cup.x)*surface.slopeX+(ball.z-cup.z)*surface.slopeZ)/grade;
    assert.ok(downhillTravel>.01,'cross-slope putts break downhill');
  }
  assert.ok(directions.size>=4);
  for(const [x,z] of [[0,-1.25],[1,-1.25],[-1,-1.25],[0,0]]){
    const tee=terrain.sample(x,z);assert.equal(tee.height,terrain.height(0,-1.25));assert.equal(tee.ny,1);
  }
});

test('island greens retain gentle slopes even when their original terrain is near sea level',()=>{
  for(const seed of [1,73,74231]){
    const {terrain,holes,waterLevel}=createCourse(seed,'island');
    for(const cup of holes){
      const surface=terrain.sample(cup.x,cup.z),grade=Math.hypot(surface.slopeX,surface.slopeZ);
      assert.ok(grade>.017&&grade<.035);
      assert.ok(cup.y>waterLevel+3.5);
    }
  }
});

test('putts slow sooner uphill, run farther downhill, and break sideways on a cross slope',()=>{
  const roll=(surface)=>{
    const ball=createBall(0,0,surface);ball.vx=3;ball.vy=surface.sample(0,0).slopeX*3;ball.moving=true;
    for(let i=0;i<180*10&&ball.moving;i++){
      stepBall(ball,FIXED_STEP,0,surface);
      const point=surface.sample(ball.x,ball.z);
      assert.ok(ball.y>=point.height+BALL_RADIUS/point.ny-1e-8);
    }
    return ball;
  };
  const uphill=roll(plane(.10)),flat=roll(plane()),downhill=roll(plane(-.10)),cross=roll(plane(0,.12));
  assert.ok(uphill.x<flat.x*.8);
  assert.ok(downhill.x>flat.x*1.3);
  assert.ok(cross.z<-.1);
  assert.equal(downhill.moving,false);
});

test('airborne balls bounce from sloped ground normals and rolling balls ignore airborne wind',()=>{
  const surface=plane(.16,0,3),ball=createBall(0,0,surface);
  ball.y+=.7;ball.vy=-3;ball.moving=true;ball.terrainGrounded=false;
  let bounced=false;
  for(let i=0;i<180;i++){
    stepBall(ball,FIXED_STEP,.4,surface);
    assert.ok(ball.y>=surface.height(ball.x,ball.z)+BALL_RADIUS-1e-8);
    if(ball.vy>0){bounced=true;break;}
  }
  assert.equal(bounced,true);assert.ok(ball.vx<0);
  const rolling=createBall(0,0,surface);rolling.vx=4;rolling.vy=.64;rolling.moving=true;
  const before={vx:rolling.vx,vy:rolling.vy,vz:rolling.vz};applyWindToBall(rolling,{x:20,z:20},1);
  assert.deepEqual({vx:rolling.vx,vy:rolling.vy,vz:rolling.vz},before);
});

test('club separation and persistent divot geometry respect raised sloping ground',()=>{
  const surface=plane(.1,.05,3),material=new THREE.MeshStandardMaterial(),rig=createClubRig(CLUBS.iron7,{metal:material,dark:material,shaft:material,rubber:material});
  const collider=createClubCollider(rig),ball=createBall(0,0,surface),position=new THREE.Vector3(0,3.13,0);
  assert.equal(separateClubBall({collider,position,rotation:new THREE.Quaternion(),ball,terrain:surface}),true);
  assert.ok(ball.y>=surface.height(ball.x,ball.z)+BALL_RADIUS);
  const turf=new TurfDivots(surface);
  const cut=turf.cut({from:{x:.1,y:3.01,z:0},to:{x:.05,y:3.005,z:0},groundHeight:3.005,depth:.03,canStrike:true,profile:CLUBS.iron7,dt:FIXED_STEP});
  assert.ok(cut);
  for(const root of turf.tileMeshes.values()){
    const vertices=root.children[1].geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const ground=surface.height(vertices.getX(i)+root.position.x,vertices.getZ(i)+root.position.z);
      assert.ok(vertices.getY(i)<ground);
      assert.ok(vertices.getY(i)>=ground-cut.depth-.0011);
    }
  }
  for(let i=0;i<180*5;i++)turf.step(FIXED_STEP,{x:0,z:0});
  for(const {state} of turf.particles)assert.ok(state.y>surface.height(state.x,state.z));
});
