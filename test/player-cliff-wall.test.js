import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerMovement} from '../src/player-movement.js';
import {resolvePlayerScenery} from '../src/player-scenery.js';
import {createCourse} from '../src/course.js';

const cliff=x=>x>=0?4:-6;
const motion=()=>Object.assign(new PlayerMovement(),{grounded:false,vy:-1});

test('approaching a cliff from below blocks horizontal movement without lifting the player',()=>{
  for(const wasGrounded of [false,true]){
    const previous={x:-.03,y:-1,z:0},position={x:.03,y:-1.01,z:.02},movement=motion();
    resolvePlayerScenery(position,previous,movement,[],cliff,{wasGrounded});
    assert.ok(position.x<0,'the cliff wall blocks the attempted crossing');
    assert.equal(position.y,-1.01,'a wall is never treated as a landing surface from below');
    assert.equal(movement.grounded,false);
    assert.equal(movement.vy,-1);
    assert.ok(position.z>.019,'the player can slide along the cliff');
  }
});

test('walking off a high edge falls, and pushing back into it cannot climb onto the grass',()=>{
  const floor=x=>x<0?4:-6,movement=new PlayerMovement();
  let previous={x:-.02,y:4,z:0},position={x:.02,y:4,z:0};
  resolvePlayerScenery(position,previous,movement,[],floor,{wasGrounded:true});
  assert.equal(position.y,4,'walking off the edge does not teleport down either');
  assert.equal(movement.grounded,false);
  previous={x:.02,y:1,z:0};position={x:-.02,y:.98,z:0};movement.vy=-3;
  resolvePlayerScenery(position,previous,movement,[],floor);
  assert.ok(position.x>=0);assert.equal(position.y,.98);assert.equal(movement.grounded,false);
});

test('a real landing from above still catches the cliff top',()=>{
  const movement=motion(),previous={x:-.02,y:4.2,z:0},position={x:.03,y:3.9,z:0};
  movement.vy=-5;
  resolvePlayerScenery(position,previous,movement,[],cliff);
  assert.equal(position.x,.03);assert.equal(position.y,4);
  assert.equal(movement.grounded,true);assert.equal(movement.vy,0);
});

test('ordinary steps and gentle terrain slopes remain walkable',()=>{
  for(const floor of [x=>x>=0?.12:0,x=>x*.4]){
    const previous={x:-.02,y:floor(-.02),z:0},position={x:.02,y:previous.y,z:0},movement=new PlayerMovement();
    resolvePlayerScenery(position,previous,movement,[],floor,{wasGrounded:true});
    assert.equal(position.x,.02);assert.equal(position.y,floor(.02));assert.equal(movement.grounded,true);
  }
});

test('a falling player already below the overhang is not snapped up while standing still',()=>{
  const previous={x:.2,y:0,z:0},position={x:.2,y:-.02,z:0},movement=motion();
  resolvePlayerScenery(position,previous,movement,[],cliff);
  assert.equal(position.y,-.02);assert.equal(movement.grounded,false);
});

test('approaching the actual pond cliff roofs from below never pulls the player onto the turf',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex});
    for(const field of terrain.cliffOverhangs)for(let i=0;i<field.lips.length;i+=8){
      const [x,,z]=field.top.slice(i*3,i*3+3),dx=x-field.pond.x,dz=z-field.pond.z,length=Math.hypot(dx,dz);
      const previous={x:x-dx/length*.75,y:waterLevel+.2,z:z-dz/length*.75};
      const position={x:x+dx/length*.35,y:previous.y-.01,z:z+dz/length*.35},movement=motion();
      resolvePlayerScenery(position,previous,movement,[],(x,z)=>terrain.height(x,z));
      assert.equal(position.y,previous.y-.01,`hole ${holeIndex+1}, rim sector ${i}`);
      assert.equal(movement.grounded,false);
    }
  }
});
