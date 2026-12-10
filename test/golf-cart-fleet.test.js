import test from 'node:test';
import assert from 'node:assert/strict';
import {GolfCartFleet} from '../src/golf-cart-fleet.js';

function setup(){
  const carts=Array.from({length:2},(_,index)=>({
    physics:{position:{x:index*4,y:0,z:0}},eligible:true,pushing:true,driving:false,
    model:{root:{visible:true},headlights:{amount:1,setNightAmount(value){this.amount=value;}}},
    effects:{visible:true,breaks:0,breakTracks(){this.breaks++;}},prompt:{hidden:false},hud:{hidden:false},
    steps:0,updates:0,separations:0,exits:0,
    step(){this.steps++;},update(){this.updates++;},separatePlayer(){this.separations++;},
    interact(){return true;},exit(){this.driving=false;this.exits++;return true;},
  }));
  const fleet=Object.assign(Object.create(GolfCartFleet.prototype),{carts,enabled:true,selected:carts[0],options:{player:{position:{x:0,y:0,z:0}}}});
  return {fleet,carts};
}

test('without carts hides models, lights, prompts and effects and removes movement and collision',()=>{
  const {fleet,carts}=setup();carts[0].driving=true;
  fleet.setEnabled(false);assert.equal(carts[0].exits,1);assert.equal(fleet.driving,false);
  for(const cart of carts){
    assert.equal(cart.model.root.visible,false);assert.equal(cart.model.headlights.amount,0);
    assert.equal(cart.effects.visible,false);assert.equal(cart.prompt.hidden,true);assert.equal(cart.hud.hidden,true);
    assert.equal(cart.eligible,false);assert.equal(cart.pushing,false);
  }
  assert.equal(fleet.interact(),false);assert.equal(fleet.nearest(),undefined);
  fleet.step(1/60,new Set());fleet.update(1/60,{active:true,canEnter:true});fleet.separatePlayer({x:0,y:0,z:0});
  assert.equal(fleet.resolveBall({}, {}, {},1/60),false);
  for(const cart of carts)assert.deepEqual([cart.steps,cart.updates,cart.separations],[0,0,0]);
});

test('re-enabling carts restores their models and normal interaction without duplicating or repositioning them',()=>{
  const {fleet,carts}=setup(),positions=carts.map(cart=>({...cart.physics.position}));
  fleet.setEnabled(false);fleet.setEnabled(true);
  assert.equal(fleet.carts.length,2);assert.equal(fleet.interact(),true);
  fleet.step(1/60,new Set());fleet.update(1/60,{active:true,canEnter:true});fleet.separatePlayer({x:0,y:0,z:0});
  carts.forEach((cart,index)=>{
    assert.equal(cart.model.root.visible,true);assert.equal(cart.effects.visible,true);
    assert.deepEqual(cart.physics.position,positions[index]);assert.deepEqual([cart.steps,cart.updates,cart.separations],[1,1,1]);
  });
});

test('a cart that finishes loading while disabled stays hidden',()=>{
  const {fleet,carts}=setup();fleet.setEnabled(false);
  const loaded=carts[0];loaded.model.root.visible=true;loaded.model.headlights.amount=1;
  fleet.setCartVisible(loaded,fleet.enabled);
  assert.equal(loaded.model.root.visible,false);assert.equal(loaded.model.headlights.amount,0);
});
