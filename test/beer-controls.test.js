import test from 'node:test';
import assert from 'node:assert/strict';
import {BeerControls} from '../src/beer-controls.js';
import {PowerUpSlot,POWER_UPS} from '../src/power-ups.js';
import {ClubMotion} from '../src/club-motion.js';

const drunk={delay:.11,stagger:.08};
test('beer delays both look and held-swing input while preserving the total mouse movement',()=>{
  for(const mode of ['look','swing']){
    const controls=new BeerControls(),x=mode==='look'?'lookX':'swingX',y=mode==='look'?'lookY':'swingY';
    controls.queue(mode,40,-20,1.5);let totalX=0,totalY=0;
    for(let i=0;i<360;i++){
      const value=controls.step(1/180,{...drunk,swinging:mode==='swing'});
      if(!i){assert.ok(value[x]>0&&value[x]<6,'first tick only receives a small part of the input');}
      totalX+=value[x];totalY+=value[y];
    }
    assert.ok(Math.abs(totalX-60)<1e-6);assert.ok(Math.abs(totalY+30)<1e-6);
  }
});

test('the delayed club responds behind a normal club and catches up without moving the camera',()=>{
  const controls=new BeerControls(),normal=new ClubMotion(),beer=new ClubMotion();normal.grab();beer.grab();
  normal.move(30,0);controls.queue('swing',30,0);
  const tick=controls.step(1/180,{...drunk,swinging:true});beer.move(tick.swingX,tick.swingY);
  assert.ok(beer.channels.angle.target<normal.channels.angle.target);
  for(let i=0;i<360;i++){
    const tick=controls.step(1/180,{...drunk,swinging:true});beer.move(tick.swingX,tick.swingY);
    normal.step(1/180);beer.step(1/180);
  }
  assert.ok(Math.abs(beer.channels.angle.target-normal.channels.angle.target)<1e-6);
});

test('release, pause and effect expiry cannot replay delayed input in a new swing',()=>{
  const controls=new BeerControls();
  for(const reset of [()=>controls.clearAim(),()=>controls.step(1/180,{...drunk,swinging:false}),()=>controls.step(1/180,{delay:0})]){
    controls.queue('swing',100,30);reset();
    const output=controls.step(1/180,{...drunk,swinging:true});
    assert.equal(output.swingX,0);assert.equal(output.swingY,0);
  }
  controls.queue('look',100,30);controls.clearAim();
  assert.equal(controls.step(1/180,drunk).lookX,0);
});

test('stagger continues with the club held, stays small and uses simulation time',()=>{
  const sample=rate=>{
    const controls=new BeerControls();let x=0,z=0,max=0;
    for(let i=0;i<rate*60;i++){
      const step=controls.step(1/rate,{...drunk,swinging:true});x+=step.dx;z+=step.dz;max=Math.max(max,Math.hypot(x,z));
    }
    assert.ok(max>.05&&max<.18,'gentle stagger does not become an endless random walk');
    return {x,z};
  };
  const a=sample(60),b=sample(180);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.002);
  const controls=new BeerControls();
  controls.step(1,drunk);
  for(const options of [{...drunk,bodyEnabled:false},{delay:0}]){
    const output=controls.step(1/180,options);assert.equal(output.dx,0);assert.equal(output.dz,0);assert.equal(output.roll,0);
  }
});

test('only active beer changes control response and alternate lift remains separate',()=>{
  const slot=new PowerUpSlot();
  for(const id of ['beer','coffee','weed','cigar','cigarette','mushroom']){
    slot.clear();slot.pick(id);assert.equal(slot.modifiers.aimDelay,0);slot.activate();
    assert.equal(slot.modifiers.aimDelay>0,id==='beer');assert.equal(slot.modifiers.bodyStagger>0,id==='beer');
    slot.step(100);assert.equal(slot.modifiers.aimDelay,0);
  }
  const controls=new BeerControls();controls.queue('swing',0,20,2,true);
  const value=controls.step(1/60,{...drunk,swinging:true});assert.ok(value.liftY>0);assert.equal(value.swingY,0);
});

test('holding forward produces substantial, changing sideways steering rather than a straight walk',()=>{
  const config={delay:POWER_UPS.beer.aimDelay,stagger:POWER_UPS.beer.bodyStagger,weave:POWER_UPS.beer.walkWeave};
  const sample=rate=>{
    const controls=new BeerControls({seed:4});let x=0,z=0,minVeer=0,maxVeer=0,maxSideways=0;
    for(let i=0;i<rate*20;i++){
      const output=controls.step(1/rate,{...config,swinging:true});
      // Project a constant 3 m/s forward walk through the unwanted steering.
      x+=Math.sin(output.veer)*3/rate+output.dx;z-=Math.cos(output.veer)*3/rate;
      minVeer=Math.min(minVeer,output.veer);maxVeer=Math.max(maxVeer,output.veer);maxSideways=Math.max(maxSideways,Math.abs(x));
    }
    assert.ok(minVeer<-.15&&maxVeer>.15,'the player has to correct in both directions');
    assert.ok(maxSideways>1,'a held-forward walk visibly wanders off line');
    assert.ok(z< -50,'forward input still lets the player make progress');
    return {x,z};
  };
  const a=sample(60),b=sample(180);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.03);
});

test('drunken steering is smooth, varies between sessions and stops for cameras, carts or expiry',()=>{
  const first=new BeerControls({seed:1}),second=new BeerControls({seed:7});
  const config={delay:.11,stagger:.28,weave:.65};let previous=0,different=false;
  for(let i=0;i<180*12;i++){
    const a=first.step(1/180,config),b=second.step(1/180,config);
    assert.ok(Math.abs(a.veer-previous)<.01,'no sudden direction flips');previous=a.veer;
    if(Math.abs(a.veer-b.veer)>.1)different=true;
  }
  assert.equal(different,true);
  for(const options of [{...config,bodyEnabled:false},{delay:0}]){
    const output=first.step(1/180,options);
    assert.equal(output.veer,0);assert.equal(output.dx,0);assert.equal(output.roll,0);
  }
});
