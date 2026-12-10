import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerGait } from '../src/player-gait.js';

test('walking alternates lifted feet and follows forward, backward and sideways movement',()=>{
  for(const movement of [{z:-3},{z:3},{x:3}]){
    const gait=new PlayerGait(),peaks=[0,0];
    for(let frame=0;frame<120;frame++){
      gait.step(1/60,movement);
      const [a,b]=gait.legs;
      assert.ok(Math.abs(a.x+b.x)<1e-10&&Math.abs(a.z+b.z)<1e-10);
      assert.ok(Math.min(a.lift,b.lift)<1e-10,'one foot stays down during each step');
      for(let i=0;i<2;i++)peaks[i]=Math.max(peaks[i],gait.legs[i].lift);
    }
    assert.ok(peaks.every(height=>height>.03&&height<.055),'short shuffling steps avoid exaggerated knee lifts');
    if(movement.x)assert.equal(Math.abs(gait.legs[0].z),0);
    else assert.equal(Math.abs(gait.legs[0].x),0);
  }
});

test('each alternating step gets a small smooth hop that disappears at idle and in the air',()=>{
  const gait=new PlayerGait();let peak=0,previous=0,hops=0,rising=false;
  for(let i=0;i<180;i++){
    gait.step(1/60,{z:-3});peak=Math.max(peak,gait.bob);
    assert.ok(Math.abs(gait.bob-previous)<.012,'the body hop eases up and down');
    if(gait.bob>previous&&!rising){hops++;rising=true;}
    if(gait.bob<previous)rising=false;
    previous=gait.bob;
  }
  assert.ok(peak>.02&&peak<.024);assert.ok(hops>=7);
  for(let i=0;i<90;i++)gait.step(1/60,{z:-3,grounded:false});
  assert.ok(gait.bob<.0001,'walking hops do not continue during a real jump');
  for(let i=0;i<120;i++)gait.step(1/60,{});
  assert.equal(gait.bob,0);
});

test('running has faster steps and a longer stride, then eases into an exact idle',()=>{
  const cycle=speed=>{
    const gait=new PlayerGait();let advance=0,stride=0;
    for(let i=0;i<180;i++){
      const before=gait.phase;gait.step(1/60,{z:-speed});
      advance+=(gait.phase-before+Math.PI*2)%(Math.PI*2);
      stride=Math.max(stride,Math.abs(gait.legs[0].z));
    }
    return {gait,advance,stride};
  };
  const walk=cycle(3),run=cycle(6.3);
  assert.ok(run.advance>walk.advance*1.4);assert.ok(run.stride>walk.stride*1.25);
  const before=run.gait.legs[0].z;run.gait.step(1/60);
  assert.ok(Math.abs(run.gait.legs[0].z-before)<.12,'stopping blends instead of snapping');
  for(let i=0;i<120;i++)run.gait.step(1/60);
  assert.equal(run.gait.phase,0);assert.equal(run.gait.bob,0);
  assert.ok(run.gait.legs.every(leg=>leg.lift===0&&Math.abs(leg.z)===0));
});

test('jumping tucks both legs, suspends stepping and settles on landing',()=>{
  const gait=new PlayerGait();
  for(let i=0;i<30;i++)gait.step(1/60,{z:-3});
  const phase=gait.phase;
  for(let i=0;i<30;i++)gait.step(1/60,{z:-3,grounded:false,verticalSpeed:2});
  assert.equal(gait.phase,phase);assert.ok(gait.legs.every(leg=>leg.lift>.08&&leg.knee>.05));
  const lift=gait.legs[0].lift;gait.step(1/60);
  assert.ok(gait.legs[0].lift>0&&Math.abs(gait.legs[0].lift-lift)<.04);
  for(let i=0;i<120;i++)gait.step(1/60);
  assert.ok(gait.legs.every(leg=>leg.lift===0));
});
