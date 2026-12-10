import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PlayerMovement } from '../src/player-movement.js';
import { createRockGeometry } from '../src/scenery-shapes.js';
import { createSceneryIndex, rockSurfaceAt } from '../src/scenery-collision.js';
import { resolvePlayerScenery } from '../src/player-scenery.js';
import { ROCK_VARIANTS } from '../src/rock-shapes.js';
import {createCourse} from '../src/course.js';
import {createCliffOutcropLayout} from '../src/cliff-outcrops.js';
import {pondCliffRadius} from '../src/cliff-rock.js';

const dt=1/180;
const rock=(extra={})=>({kind:'rock',x:0,y:0,z:0,rx:1.4,ry:.38,rz:1,rotation:0,...extra});
function player(objects,floor=()=>0){
  const position=new THREE.Vector3(-1.9,floor(-1.9,0),0),motion=new PlayerMovement(),index=createSceneryIndex(objects);
  const step=(input={})=>{
    const previous=position.clone(),height=motion.height,wasGrounded=motion.grounded;
    motion.step(dt,{...input,externalGround:true});
    position.x+=motion.dx;position.z+=motion.dz;position.y=previous.y+motion.height-height;
    resolvePlayerScenery(position,previous,motion,index,floor,{wasGrounded});
  };
  const advance=(seconds,input={})=>{for(let i=0;i<Math.round(seconds/dt);i++)step(input);};
  return {position,motion,step,advance};
}

test('rock landing height follows the visible rotated and scaled top facets',()=>{
  for(let variant=0;variant<ROCK_VARIANTS;variant++)for(const rotation of [0,.6,1.8]){
    const boulder=rock({x:2,y:3,z:-4,rx:1.1,ry:.6,rz:.85,rotation,variant});
    const mesh=new THREE.Mesh(createRockGeometry({variant}),new THREE.MeshBasicMaterial());
    mesh.position.set(boulder.x,boulder.y+boulder.ry*.62,boulder.z);mesh.rotation.y=rotation;mesh.scale.set(boulder.rx,boulder.ry,boulder.rz);mesh.updateMatrixWorld();
    for(const [dx,dz] of [[0,0],[.25,.1],[-.2,-.2]]){
      const x=boulder.x+dx,z=boulder.z+dz,top=rockSurfaceAt(boulder,x,z);
      const ray=new THREE.Raycaster(new THREE.Vector3(x,10,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(mesh)[0];assert.ok(top&&hit);
      assert.ok(Math.abs(top.height-hit.point.y)<1e-6);
    }
    assert.equal(rockSurfaceAt(boulder,20,20),null);mesh.geometry.dispose();mesh.material.dispose();
  }
});

test('jumping onto a rock lands on top and allows another jump from that height',()=>{
  const boulder=rock(),p=player([boulder]);
  p.advance(.1,{x:1});assert.equal(p.motion.jump(),true);p.advance(.55,{x:1});p.advance(.6);
  const top=rockSurfaceAt(boulder,p.position.x,p.position.z);
  assert.ok(top&&p.position.y>.3);assert.ok(Math.abs(p.position.y-top.height)<1e-7);
  assert.equal(p.motion.grounded,true);
  const standing=p.position.y;assert.equal(p.motion.jump(),true);p.advance(.15);
  assert.ok(p.position.y>standing+.4);assert.equal(p.motion.jump(),false);
  p.advance(1);assert.equal(p.motion.grounded,true);
  assert.ok(Math.abs(p.position.y-rockSurfaceAt(boulder,p.position.x,p.position.z).height)<1e-7);
});

test('walking off a rock follows gentle facets or falls without hovering or snapping down',()=>{
  const boulder=rock(),p=player([boulder]);
  p.position.set(0,rockSurfaceAt(boulder,0,0).height,0);p.motion.height=p.position.y;
  let maxDrop=0;
  for(let i=0;i<360;i++){
    const previous=p.position.y;p.step({x:1});maxDrop=Math.max(maxDrop,previous-p.position.y);
  }
  assert.ok(maxDrop<.2);
  assert.ok(p.position.x>2);assert.equal(p.position.y,0);assert.equal(p.motion.grounded,true);
});

test('rock sides and trunks still block walking, while a fast descent catches the rock top',()=>{
  const tall=rock({rx:.8,ry:1.4,rz:.8}),p=player([tall]);p.advance(2,{x:1});
  assert.ok(Math.hypot(p.position.x/tall.rx,p.position.z/tall.rz)>1&&p.position.y<.2);
  const tree={kind:'tree',x:0,y:0,z:0,radius:.3,trunkHeight:5},walker=player([tree]);walker.advance(2,{x:1});
  assert.ok(walker.position.x<-.5);
  const boulder=rock(),motion=new PlayerMovement(),previous={x:0,y:2,z:0},position={x:0,y:-.5,z:0};
  motion.grounded=false;motion.vy=-8;
  resolvePlayerScenery(position,previous,motion,[boulder],()=>0);
  assert.equal(motion.grounded,true);assert.equal(motion.vy,0);
  assert.ok(Math.abs(position.y-rockSurfaceAt(boulder,0,0).height)<1e-7);
});

test('standing on a rock above sloped terrain remains stable without vertical drift',()=>{
  const boulder=rock({rotation:.6}),floor=(x,z)=>x*.05+z*.03,p=player([boulder],floor);
  p.position.set(.1,rockSurfaceAt(boulder,.1,0).height,0);p.motion.height=p.position.y-floor(.1,0);
  const height=p.position.y;p.advance(3);
  assert.ok(Math.abs(p.position.y-height)<1e-9);assert.equal(p.motion.grounded,true);
});

test('approaching and backing away from cliff rocks cannot drop the player into a rim trench',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex});
    const index=createSceneryIndex(createCliffOutcropLayout(terrain));
    for(const pond of terrain.ponds)for(let i=0;i<64;i++){
      const angle=i/64*Math.PI*2,dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
      const field=terrain.cliffOverhangs.find(f=>f.pond===pond),sector=field.angles.findLastIndex(a=>a<=angle);
      const edge=Math.max(...[-1,0,1].map(shift=>field.lips[(Math.floor(sector)+shift+field.lips.length)%field.lips.length].radius))+.015;
      const motion={vy:0,height:0,grounded:true};let position,start;
      for(let step=0;step<=256;step++){
        const target=1.5-(1.5-edge)*(step<=128?step:256-step)/128;
        let low=0,high=2;
        for(let j=0;j<30;j++){const middle=(low+high)/2;if(pondCliffRadius(pond.x+dx*middle,pond.z+dz*middle,pond)<target)low=middle;else high=middle;}
        const radius=(low+high)/2;
        const x=pond.x+dx*radius,z=pond.z+dz*radius;
        if(!position){position={x,y:terrain.height(x,z),z};start={...position};continue;}
        const previous={...position};position.x=x;position.z=z;
        resolvePlayerScenery(position,previous,motion,index,(x,z)=>terrain.height(x,z),{wasGrounded:motion.grounded});
        assert.equal(motion.grounded,true,'the outside grass shoulder stays solid');
        assert.ok(previous.y-position.y<.18,`no trench: hole ${holeIndex+1}, angle ${i}, step ${step}`);
      }
      assert.ok(Math.hypot(position.x-start.x,position.z-start.z)<.01,'the player can retreat to the original grass');
    }
  }
});
