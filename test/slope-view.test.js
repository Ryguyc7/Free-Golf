import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SlopeView, groundAlongLook, localElevationScale, elevationFraction, SLOPE_RADIUS } from '../src/slope-view.js';
import { sampleSlope, downhillArrow, createFlowTrack, flowPoint } from '../src/slope-flow.js';
import { formatSlopeReading } from '../src/slope-meter.js';
import { createTerrain } from '../src/terrain.js';

const plane={height:(x,z)=>.15*x+.08*z};

test('local colors depend on nearby relief and ignore absolute course height or remote mountains',()=>{
  const local=localElevationScale(plane,0,0);
  const raised=localElevationScale({height:(x,z)=>1000+plane.height(x,z),heights:new Float32Array([-10000,10000])},0,0);
  assert.ok(Math.abs(elevationFraction(.1,local)-elevationFraction(1000.1,raised))<1e-9);
  assert.equal(elevationFraction(0,local),.5);
  const flat=localElevationScale({height:()=>3},12,50);
  assert.equal(elevationFraction(3,flat),.5);assert.ok(flat.high>flat.low);
});

test('the reference stays stable within a patch and uses the ball ground level when nearby',()=>{
  const view=new SlopeView(plane);view.focus.set(0,0);view.setReference({x:0,z:0,y:100});
  assert.equal(view.elevationScale.reference,0,'ball height in the air does not define ground colors');
  const original=view.elevationScale;
  view.focus.set(.5,.2);view.setReference({x:0,z:0});assert.equal(view.elevationScale,original);
  view.focus.set(30,0);view.setReference({x:0,z:0});
  assert.equal(view.reference.mode,'patch');assert.equal(view.elevationScale.reference,plane.height(30,0));
  const patch=view.elevationScale;view.focus.x+=.3;view.setReference();assert.equal(view.elevationScale,patch);
});

test('downhill arrows are relative to the viewing direction and the reading is simple',()=>{
  const slope=sampleSlope({height:x=>x*.02},0,0);
  assert.ok(Math.abs(slope.slope-2)<1e-9);
  assert.equal(downhillArrow(slope,{x:0,z:-1}),'←');
  assert.equal(downhillArrow(slope,{x:1,z:0}),'↓');
  assert.equal(downhillArrow(slope,{x:0,z:1}),'→');
  assert.equal(formatSlopeReading({slope:2.43,arrow:'↘'}),'2.4% downhill ↘');
  assert.equal(formatSlopeReading({slope:.05,arrow:''}),'Flat');
});

test('flowing dots move downhill, speed up on steeper slopes, and stay stationary on flat ground',()=>{
  const gentle={height:x=>x*.02},track=createFlowTrack(gentle,0,0);track.offset=.25;
  const first=flowPoint(track,0),later=flowPoint(track,.5);
  assert.ok(later.x<first.x&&gentle.height(later.x)<gentle.height(first.x));
  assert.ok(sampleSlope({height:x=>x*.10},0,0).speed>sampleSlope(gentle,0,0).speed);
  assert.ok(sampleSlope({height:x=>x*10},0,0).speed<=.85);
  const flat=createFlowTrack({height:()=>0},4,5);
  assert.equal(flat.speed,0);assert.deepEqual(flowPoint(flat,0),flowPoint(flat,100));
});

test('dot paths follow terrain downhill across triangles and stop at local minima',()=>{
  const terrain=createTerrain(17);
  for(const [x,z] of [[-22,15],[-70,20],[25,-10]]){
    const track=createFlowTrack(terrain,x,z);
    for(let i=1;i<track.points.length;i++)assert.ok(track.points[i][1]<=track.points[i-1][1]+1e-8);
  }
  const bowl={height:(x,z)=>x*x+z*z},track=createFlowTrack(bowl,.4,.1);
  for(let i=1;i<track.points.length;i++)assert.ok(track.points[i][1]<=track.points[i-1][1]+1e-8);
  assert.ok(track.points.at(-1)[1]<track.points[0][1]);
});

test('the slope view finds the looked-at ground on slopes and ignores open sky',()=>{
  const origin=new THREE.Vector3(2,3,4),direction=new THREE.Vector3(.2,-1,-.4).normalize();
  const hit=groundAlongLook(plane,origin,direction);
  const time=(plane.height(origin.x,origin.z)-origin.y)/(direction.y-.15*direction.x-.08*direction.z);
  assert.ok(Math.abs(hit.x-(origin.x+direction.x*time))<1e-5);
  assert.ok(Math.abs(hit.z-(origin.z+direction.z*time))<1e-5);
  assert.equal(hit.y,plane.height(hit.x,hit.z));
  assert.equal(groundAlongLook(plane,origin,new THREE.Vector3(0,1,0)),null);
  assert.equal(groundAlongLook(plane,new THREE.Vector3(0,-1,0),direction),null);
});

test('the meter reads gradient at the aim point, while dots remain on the same ground',()=>{
  const view=new SlopeView(plane),camera=new THREE.PerspectiveCamera(72,1,.025,650);
  camera.position.set(4,4,0);camera.rotation.x=-.8;view.toggle();view.update(camera,1/60);
  assert.ok(Math.abs(view.reading.slope-17)<1e-6);
  const positions=view.dots.geometry.attributes.position;
  assert.ok(positions.count<200&&SLOPE_RADIUS<6);
  for(let i=0;i<positions.count;i++)assert.ok(Math.abs(positions.getY(i)-plane.height(positions.getX(i),positions.getZ(i))-.018)<1e-6);
  assert.equal(view.mesh.material.uniforms.opacity,view.dots.material.uniforms.opacity);
});

test('grid triangles conform to the heightfield and geometry remains bounded during travel',()=>{
  const terrain=createTerrain(17),view=new SlopeView(terrain),geometry=view.mesh.geometry;
  view.focus.set(-22.2,15.3);view.rebuild();
  const positions=geometry.attributes.position,index=geometry.index;
  for(let i=0;i<index.count;i+=27){
    const a=new THREE.Vector3().fromBufferAttribute(positions,index.getX(i));
    const b=new THREE.Vector3().fromBufferAttribute(positions,index.getX(i+1));
    const c=new THREE.Vector3().fromBufferAttribute(positions,index.getX(i+2));
    const middle=a.add(b).add(c).divideScalar(3);
    assert.ok(Math.abs(middle.y-terrain.height(middle.x,middle.z)-.003)<1e-6);
  }
  const array=positions.array,version=positions.version;
  view.focus.addScalar(.01);view.rebuild();assert.equal(positions.version,version);
  view.focus.set(100,-140);view.rebuild();
  assert.equal(view.mesh.geometry,geometry);assert.equal(positions.array,array);
  assert.ok(positions.count<2000);assert.equal(view.mesh.material.depthWrite,false);
});

test('the overlay toggles smoothly, follows a parented camera and hides in menus or sky',()=>{
  const terrain={height:()=>0},view=new SlopeView(terrain);
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,1,.025,650);
  player.position.set(30,0,-20);player.add(camera);camera.position.y=1.65;camera.rotation.x=-.8;
  view.update(camera,1/60);assert.equal(view.mesh.visible,false);
  assert.equal(view.toggle(),true);view.update(camera,1/60);
  assert.equal(view.mesh.visible,true);assert.ok(view.opacity>0&&view.opacity<1);
  assert.ok(Math.abs(view.focus.x-30)<1e-6&&view.focus.y<-20);
  const focus=view.focus.clone();player.position.x+=4;
  view.update(camera,1/60);assert.ok(view.focus.x>focus.x&&view.focus.x<34);
  for(let i=0;i<60;i++)view.update(camera,1/60,{visible:false});assert.equal(view.mesh.visible,false);
  camera.rotation.x=.4;
  for(let i=0;i<60;i++)view.update(camera,1/60);assert.equal(view.mesh.visible,false);
  assert.equal(view.toggle(),false);
});
