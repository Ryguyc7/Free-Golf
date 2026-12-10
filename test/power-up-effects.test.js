import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {POWER_UP_IDS} from '../src/power-ups.js';
import {createPowerUpFilter} from '../src/power-up-filter.js';
import {POWER_UP_USE,powerUpUsePose,createPowerUpUseAnimation} from '../src/power-up-use.js';

const weights=effect=>[...effect.pass.uniforms.weightsA.value.toArray(),...effect.pass.uniforms.weightsB.value.toArray()];
test('every item fades into its own visual profile and fades completely back to normal',()=>{
  const effect=createPowerUpFilter({reducedMotion:false});assert.equal(effect.pass.enabled,false);
  for(const [index,id] of POWER_UP_IDS.entries()){
    effect.setActive(id);effect.update(1/60);
    assert.ok(weights(effect)[index]>0&&weights(effect)[index]<.1,'first frame eases in');
    for(let i=0;i<150;i++)effect.update(1/60);
    assert.equal(effect.pass.enabled,true);
    weights(effect).forEach((value,i)=>assert.ok(Math.abs(value-(i===index?1:0))<.001));
    effect.setActive(null);effect.update(1/60);assert.ok(weights(effect)[index]>.8,'effect does not disappear instantly');
    for(let i=0;i<150;i++)effect.update(1/60);
    assert.equal(effect.pass.enabled,false);assert.ok(weights(effect).every(value=>value===0));
  }
  effect.pass.dispose();
});
test('changing effects crossfades without retaining the previous item or corrupting the frame',()=>{
  const effect=createPowerUpFilter();effect.setActive('beer');effect.update(2);effect.setActive('coffee');effect.update(.1);
  assert.ok(weights(effect)[0]>.5&&weights(effect)[5]>.2);
  effect.update(3);assert.deepEqual(weights(effect),[0,0,0,0,0,1]);
  effect.update(NaN);assert.ok(weights(effect).every(Number.isFinite));effect.pass.dispose();
});
test('reduced motion keeps a recognizable static profile for all six items',()=>{
  const effect=createPowerUpFilter({reducedMotion:true});assert.equal(effect.pass.uniforms.motion.value,0);
  for(const [index,id] of POWER_UP_IDS.entries()){effect.setActive(id);effect.update(3);assert.equal(weights(effect)[index],1);}
  effect.pass.dispose();
});
test('every use has a smooth item lift, a distinct sip/puff/bite action and a clean finish',()=>{
  for(const id of POWER_UP_IDS){
    const use=POWER_UP_USE[id],start=powerUpUsePose(id,0),mid=powerUpUsePose(id,use.duration*.5),end=powerUpUsePose(id,use.duration);
    assert.ok(use.caption&&use.duration>1&&use.duration<3);
    assert.ok(mid.y>start.y+.2);assert.equal(mid.visible,true);assert.equal(end.visible,false);
    if(use.kind==='drink')assert.ok(mid.rx>.8);
    if(use.kind==='smoke')assert.ok(mid.ry>1);
    for(let i=0;i<200;i++){
      const pose=powerUpUsePose(id,use.duration*i/200),next=powerUpUsePose(id,use.duration*(i+1)/200);
      for(const key of ['x','y','z','rx','ry','rz','scale']){assert.ok(Number.isFinite(pose[key]));assert.ok(Math.abs(next[key]-pose[key])<.08);}
    }
  }
});
test('use animations stay in front of the camera and never change look controls or add hands',()=>{
  const camera=new THREE.PerspectiveCamera(72,16/9,.025,100),animation=createPowerUpUseAnimation(camera,{reducedMotion:false});
  for(const id of POWER_UP_IDS){
    assert.equal(animation.play(id),true);assert.equal(animation.play('beer'),false);
    for(let i=0;i<30;i++){
      animation.update(POWER_UP_USE[id].duration/31);camera.updateMatrixWorld(true);
      const held=animation.root.getObjectByName('Power-up held item'),bounds=new THREE.Box3().setFromObject(held);
      assert.ok(bounds.max.z<-.025,`${id} stays clear of the near plane`);
      assert.ok(bounds.min.z>-.8);assert.deepEqual(camera.rotation.toArray(),[0,0,0,'XYZ']);
      held.traverse(part=>{assert.ok(!/\b(?:hands?|arms?)\b/i.test(part.name));if(part.isMesh){assert.equal(part.material.depthTest,false);assert.equal(part.castShadow,false);}});
    }
    animation.update(1);assert.equal(animation.active,false);assert.equal(animation.root.visible,false);
  }
  animation.destroy();assert.equal(animation.root.parent,null);
});
test('pausing freezes and hides the use animation; cancelling releases the item immediately',()=>{
  const camera=new THREE.PerspectiveCamera(),animation=createPowerUpUseAnimation(camera);
  animation.play('coffee');animation.update(.5);const progress=animation.progress;
  animation.update(5,{advance:false,visible:false});assert.equal(animation.progress,progress);assert.equal(animation.root.visible,false);
  animation.update(.1);assert.ok(animation.progress>progress);assert.equal(animation.root.visible,true);
  animation.cancel();assert.equal(animation.active,false);assert.equal(animation.root.visible,false);
  assert.equal(animation.root.getObjectByName('Power-up held item').children.length,0);animation.destroy();
});
test('smoking produces soft puffs, coffee produces steam and mushroom produces bite crumbs',()=>{
  for(const id of ['cigar','cigarette','weed','coffee','mushroom']){
    const animation=createPowerUpUseAnimation(new THREE.PerspectiveCamera(),{reducedMotion:false});animation.play(id);animation.update(1);
    const visible=animation.root.children.filter(part=>part.visible);
    if(id==='mushroom')assert.ok(visible.some(part=>part.isMesh));else assert.ok(visible.some(part=>part.isSprite&&part.material.opacity>0));
    animation.destroy();
  }
});
test('reduced-motion item use fades a stationary model without puffs or camera travel',()=>{
  const animation=createPowerUpUseAnimation(new THREE.PerspectiveCamera(),{reducedMotion:true});animation.play('cigar');animation.update(.1);
  const held=animation.root.getObjectByName('Power-up held item'),position=held.position.clone();
  let opacity;held.traverse(part=>{if(part.material)opacity=part.material.opacity;});assert.ok(opacity>0&&opacity<1);
  animation.update(.7);assert.deepEqual(held.position,position);
  assert.ok(animation.root.children.filter(part=>part.isSprite).every(sprite=>!sprite.visible));animation.destroy();
});

test('repeated power-up uses retain prepared GPU resources and never add a scene light',async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();scene.add(camera);
  const animation=createPowerUpUseAnimation(camera),prepared=new Map();let disposed=0;
  await animation.warmup(async id=>{
    const held=animation.root.getObjectByName('Power-up held item').children[0];
    prepared.set(id,held);held.traverse(part=>{
      part.geometry?.addEventListener('dispose',()=>disposed++);
      part.material?.addEventListener('dispose',()=>disposed++);
    });
    assert.equal(animation.root.visible,true);
    let lights=0;scene.traverseVisible(part=>{if(part.isLight)lights++;});assert.equal(lights,0);
  });
  assert.equal(prepared.size,POWER_UP_IDS.length);assert.equal(animation.active,false);
  for(let repeat=0;repeat<3;repeat++)for(const id of POWER_UP_IDS){
    animation.play(id);
    assert.equal(animation.root.getObjectByName('Power-up held item').children[0],prepared.get(id));
    animation.update(POWER_UP_USE[id].duration+.01);
    assert.equal(disposed,0,'finishing use must not discard warmed buffers/programs');
    assert.equal(animation.root.visible,false);
  }
  animation.destroy();assert.ok(disposed>0,'world cleanup still frees cached models');
});

test('failed power-up preparation leaves no active item or particles',async()=>{
  const animation=createPowerUpUseAnimation(new THREE.PerspectiveCamera());
  await assert.rejects(animation.warmup(async()=>{throw new Error('Interrupted');}),/Interrupted/);
  assert.equal(animation.active,false);assert.equal(animation.root.visible,false);
  assert.equal(animation.root.getObjectByName('Power-up held item').children.length,0);
  animation.destroy();
});
