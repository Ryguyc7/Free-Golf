import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerWater,FLOAT_DEPTH} from '../src/player-water.js';
import {PlayerMovement} from '../src/player-movement.js';
import {resolvePlayerScenery} from '../src/player-scenery.js';

function swimmer({position={x:0,y:-FLOAT_DEPTH,z:0},height=()=>-5,surfaceHeight=null}={}){
  const terrain={size:64,height},water=new PlayerWater(terrain,0,position,{surfaceHeight}),movement=new PlayerMovement();
  position={...position};
  return {position,water,movement,step(dt,input={}){
    const before={...position},previousHeight=movement.height,wasGrounded=movement.grounded;
    movement.step(dt,{...input,externalGround:true,swim:water.floatState(position)});
    position.x+=movement.dx;position.z+=movement.dz;position.y+=movement.height-previousHeight;
    resolvePlayerScenery(position,before,movement,[],(x,z)=>water.floorHeight(x,z),{wasGrounded,followFloor:!water.deepAt(position.x,position.z)});
    water.step(dt,position,{grounded:movement.grounded});
  }};
}

test('entering deep water dips gently then floats without snapping to the sea bed',()=>{
  const rig=swimmer({position:{x:0,y:.05,z:0}});
  rig.movement.grounded=false;rig.movement.vy=-3;
  let lowest=Infinity,largestStep=0;
  for(let i=0;i<480;i++){
    const previous=rig.position.y;rig.step(1/120);
    lowest=Math.min(lowest,rig.position.y);largestStep=Math.max(largestStep,Math.abs(previous-rig.position.y));
  }
  assert.ok(lowest< -FLOAT_DEPTH-.025&&lowest> -1.6,'briefly sink below the floating depth, then recover');
  assert.ok(largestStep<.06,'entry has no teleport to the bottom');
  assert.ok(Math.abs(rig.position.y+FLOAT_DEPTH)<.001);
  assert.equal(rig.movement.grounded,false);
  assert.ok(Math.abs(rig.movement.vy)<.001);
});

test('Space pushes a floating player out of the water, rejects air jumps and settles softly',()=>{
  const rig=swimmer();rig.step(1/120);
  assert.equal(rig.movement.jump(),true);
  assert.equal(rig.movement.jump(),false,'cannot keep gaining height by pressing Space in the air');
  let highest=-Infinity,lowest=Infinity,largestStep=0;
  for(let i=0;i<480;i++){
    const previous=rig.position.y;rig.step(1/120);
    highest=Math.max(highest,rig.position.y);
    if(i>120)lowest=Math.min(lowest,rig.position.y);
    largestStep=Math.max(largestStep,Math.abs(previous-rig.position.y));
  }
  assert.ok(highest>.5,'the feet clear the water surface');
  assert.ok(lowest< -FLOAT_DEPTH-.025&&lowest> -1.7,'landing has a small downward dip');
  assert.ok(largestStep<.06,'landing does not snap to a water platform');
  assert.ok(Math.abs(rig.position.y+FLOAT_DEPTH)<.003);
  assert.equal(rig.movement.jump(),true,'can jump again after returning to the water');
});

test('walking from shore falls smoothly into water and a water jump can reach a low bank',()=>{
  const height=x=>x<0?.25:-5;
  const entry=swimmer({position:{x:-.01,y:.25,z:0},height});
  entry.movement.vx=3;entry.step(1/60,{x:1});
  assert.ok(entry.position.x>0);assert.equal(entry.position.y,.25,'crossing the edge does not snap to the bed');
  for(let i=0;i<480;i++)entry.step(1/120);
  assert.ok(Math.abs(entry.position.y+FLOAT_DEPTH)<.002);
  const exit=swimmer({position:{x:1.1,y:-FLOAT_DEPTH,z:0},height});exit.step(1/120);
  assert.equal(exit.movement.jump(),true);
  for(let i=0;i<180;i++)exit.step(1/120,{x:-1});
  assert.ok(exit.position.x<0);assert.equal(exit.position.y,.25);assert.equal(exit.movement.grounded,true);
  assert.equal(exit.water.wet,false);
});

test('floating follows the moving surface and behaves consistently at different update rates',()=>{
  const simulate=hz=>{
    let time=0;
    const rig=swimmer({surfaceHeight:()=>.16*Math.sin(time*1.4)}),samples=[];
    for(let i=0;i<hz*6;i++){
      time=i/hz;rig.step(1/hz);
      if(i>=hz*3)samples.push(rig.position.y);
    }
    assert.ok(Math.max(...samples)-Math.min(...samples)>.15,'bob with the waves');
    return rig.position.y;
  };
  assert.ok(Math.abs(simulate(30)-simulate(180))<.015);
  const wading=swimmer({height:()=>-.3});
  assert.equal(wading.water.floatState({x:0,y:-.3,z:0}),null,'shallow water retains normal footing');
  assert.equal(wading.water.deepAt(0,0),false);
});
