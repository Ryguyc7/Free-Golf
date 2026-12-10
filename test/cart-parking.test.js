import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCartParkingLayout,cartParkingWeight,nearCartParking,cartParkingGLSL} from '../src/cart-parking.js';
import {createSceneryLayout} from '../src/scenery.js';

test('two cart spaces sit to the right of the sign, pointing outward with room to walk between',()=>{
  const sign=new THREE.Group();sign.position.set(8.5,2,-1.25);sign.rotation.y=-Math.PI/2;sign.scale.setScalar(.7);
  const spaces=createCartParkingLayout({sign});assert.equal(spaces.length,2);
  for(const spot of spaces){
    assert.ok(spot.x<8.5&&spot.z>-1.25+3);assert.ok(Math.abs(spot.yaw+Math.PI/2)<1e-10);
    assert.ok(spot.rx*2>1.5&&spot.rz*2>3.5);
  }
  assert.ok(Math.hypot(spaces[1].x-spaces[0].x,spaces[1].z-spaces[0].z)>2.3);
  assert.deepEqual(createCartParkingLayout({sign}),spaces);
});

test('turned tee parking keeps the same centre and separates the pads across their short axis',()=>{
  for(const yaw of [0,.7,-1.4,2.5]){
    const tee={x:40,z:-20,yaw},spots=createCartParkingLayout({tee});
    const front=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(-front.z,0,front.x);
    const expectedCentre=new THREE.Vector3(tee.x,0,tee.z).addScaledVector(right,4.625).add(front);
    const centre=new THREE.Vector3((spots[0].x+spots[1].x)/2,0,(spots[0].z+spots[1].z)/2);
    assert.ok(centre.distanceTo(expectedCentre)<1e-8);
    const parkedFront=new THREE.Vector3(Math.sin(spots[0].yaw),0,Math.cos(spots[0].yaw));
    assert.ok(Math.abs(parkedFront.dot(front))<1e-8,'the long axis turns ninety degrees');
    const separation=new THREE.Vector3(spots[1].x-spots[0].x,0,spots[1].z-spots[0].z);
    assert.ok(Math.abs(separation.dot(parkedFront))<1e-8,'the slots remain beside each other');
    assert.ok(cartParkingWeight(centre.x,centre.z,spots)<.05,'the dirt pads stay separate');
  }
});

test('worn pads have full dirt cores, soft irregular edges and clean grass between parking spaces',()=>{
  const spots=createCartParkingLayout(),spot=spots[0],c=Math.cos(spot.yaw),s=Math.sin(spot.yaw);
  const sample=(x,z)=>cartParkingWeight(spot.x+c*x+s*z,spot.z-s*x+c*z,spots);
  assert.equal(sample(0,0),1);assert.equal(sample(4,0),0);
  let transitions=0,min=1,max=0;
  for(let i=0;i<40;i++){
    const angle=i/40*Math.PI*2,w=sample(Math.cos(angle)*spot.rx,Math.sin(angle)*spot.rz);
    if(w>0&&w<1)transitions++;min=Math.min(min,w);max=Math.max(max,w);
  }
  assert.ok(transitions>20&&max-min>.15,'the edge is feathered and uneven');
  const midpoint={x:(spots[0].x+spots[1].x)/2,z:(spots[0].z+spots[1].z)/2};
  assert.ok(cartParkingWeight(midpoint.x,midpoint.z,spots)<.05,'grass remains in the gap');
  assert.equal(cartParkingWeight(10000,10000,spots),0);
  assert.ok(cartParkingGLSL(spots).includes('tireWear'));
});

test('parking clearances remove obstructing rocks and trunks without moving the rest of the forest',()=>{
  const terrain={height:()=>0,seed:17},cups=[{x:-80,z:-1.25,radius:.16}];
  const before=createSceneryLayout(terrain,cups),tree=before.trees.find(t=>t.x>0);
  terrain.cartParking=[{x:tree.x,z:tree.z,yaw:.3,rx:.94,rz:1.98,seed:5}];
  const after=createSceneryLayout(terrain,cups);
  assert.ok(after.trees.length<before.trees.length);
  for(const kind of ['trees','rocks']){
    assert.deepEqual(after[kind],before[kind].filter(o=>!nearCartParking(o.x,o.z,terrain.cartParking,1.2)));
  }
});
