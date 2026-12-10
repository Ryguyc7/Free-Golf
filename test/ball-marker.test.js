import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ballMarkerPosition, createBallMarker,ballMarkerVisible } from '../src/ball-marker.js';
import {waterShotReplay} from '../src/water-shot-replay.js';
import {createBall} from '../src/physics.js';
import {createTeeBall} from '../src/ball-tee.js';

function view(){
  const camera=new THREE.PerspectiveCamera(60,16/9,.025,650);
  camera.position.set(0,1.65,4);camera.lookAt(0,.065,0);return camera;
}

test('a water replay outside the tee box keeps its marker without a last-shot reference',()=>{
  const terrain={height:()=>0,sample:()=>({height:0,ny:1})},tee={x:20,z:30},cups=[{tee,route:[tee,{x:100,z:30}]}];
  const saved={ball:createBall(40,30,terrain),position:[40,0,31],yaw:0,rotation:[0,0,0,1]};
  const replay=waterShotReplay(saved,terrain,tee);
  assert.equal(ballMarkerVisible(replay.ball,cups),true);
  assert.equal(ballMarkerVisible({...replay.ball,moving:true},cups),true);
  for(const flag of ['inWater','inCup','holed'])assert.equal(ballMarkerVisible({...replay.ball,[flag]:true},cups),false);
  const opening={...saved,ball:createTeeBall(terrain,tee)};
  assert.equal(ballMarkerVisible(waterShotReplay(opening,terrain,tee).ball,cups),false);
  assert.equal(ballMarkerVisible(waterShotReplay(null,terrain,tee).ball,cups),false);
  assert.equal(ballMarkerVisible({...opening.ball,onTee:false,x:tee.x+2},cups),false,'the tee box stays unmarked even with the tee disabled');
  assert.equal(ballMarkerVisible({x:0,y:.1,z:-1.25},[]),false,'the playground tee uses the same rule');
  assert.equal(ballMarkerVisible({x:-20,y:.1,z:5},[]),true);
});

test('the triangle sits above the projected ball and follows its screen position',()=>{
  const camera=view(),ball={x:0,y:.065,z:0};
  const middle=ballMarkerPosition(camera,ball,1280,720);
  assert.ok(middle&&Math.abs(middle.x-640)<1e-6&&middle.y<350);
  const right=ballMarkerPosition(camera,{...ball,x:.5},1280,720);
  assert.ok(right.x>middle.x);
  const raised=ballMarkerPosition(camera,{...ball,y:.4},1280,720);
  assert.ok(raised.y<middle.y);
});

test('projection follows a parented first-person camera and a detached follow camera equally',()=>{
  const camera=view(),player=new THREE.Group();player.position.set(15,2,-10);player.rotation.y=.8;
  player.add(camera);player.updateMatrixWorld(true);
  const ball=new THREE.Vector3(0,.065,0).applyMatrix4(player.matrixWorld);
  const parented=ballMarkerPosition(camera,ball,1280,720);
  const scene=new THREE.Scene();scene.attach(camera);
  const detached=ballMarkerPosition(camera,ball,1280,720);
  assert.ok(parented&&detached);
  assert.ok(Math.hypot(parented.x-detached.x,parented.y-detached.y)<1e-6);
});

test('balls behind the camera, off-screen or beyond the far plane do not get misleading markers',()=>{
  const camera=view();
  for(const ball of [{x:0,y:1,z:8},{x:100,y:0,z:0},{x:0,y:0,z:-1000},{x:NaN,y:0,z:0}]){
    assert.equal(ballMarkerPosition(camera,ball,1280,720),null);
  }
  assert.equal(ballMarkerPosition(camera,{x:0,y:0,z:0},0,0),null);
});

test('the marker starts after a hit, keeps the shot distance after landing, and hides for a reset or holed ball',()=>{
  const previousDocument=globalThis.document;
  const node=()=>({children:[],style:{},setAttribute(){},append(...children){this.children.push(...children);}});
  globalThis.document={createElement:node};
  try{
    const parent=node(),marker=createBallMarker(parent),camera=view(),ball={x:0,y:.065,z:0,moving:true};
    const update=extra=>marker.update({camera,ball,distance:123.45,visible:true,width:1280,height:720,...extra});
    update({visible:false});assert.equal(marker.element.hidden,true);
    update();assert.equal(marker.element.hidden,false);
    assert.equal(marker.element.children[0].textContent,'123.5 m');
    ball.moving=false;update();assert.equal(marker.element.hidden,false);
    ball.inCup=true;update();assert.equal(marker.element.hidden,true);
    ball.inCup=false;ball.inWater=true;update();assert.equal(marker.element.hidden,true);
    ball.inWater=false;update({visible:false});assert.equal(marker.element.hidden,true);
  }finally{
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
