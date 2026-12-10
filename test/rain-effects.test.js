import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRainEffects,RAIN_DROP_COUNT} from '../src/rain-effects.js';

function setup(){
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();camera.position.set(0,1.2,0);camera.updateMatrixWorld(true);
  const terrain={height:(x,z)=>x*.04+z*.02,sample(x,z){return {height:this.height(x,z),nx:-.04/Math.hypot(1,.04,.02),ny:1/Math.hypot(1,.04,.02),nz:-.02/Math.hypot(1,.04,.02)};}};
  const effects=createRainEffects(scene,terrain,null),state={rain:1,storm:1},wind={x:4,z:2};return {scene,camera,terrain,effects,state,wind};
}

test('rain reuses bounded geometry and emits splashes at actual ground contact points',()=>{
  const {camera,terrain,effects,state,wind}=setup();
  const rain=effects.root.getObjectByName('Wind driven rain streaks'),rings=effects.root.getObjectByName('Rain impact ripples'),spray=effects.root.getObjectByName('Bouncing blue rain splash droplets');
  const geometry=rain.geometry;assert.equal(rain.geometry.instanceCount,RAIN_DROP_COUNT);assert.ok(RAIN_DROP_COUNT>=10000);assert.equal(spray.count,rings.count*3);
  for(let i=0;i<90;i++)effects.update(1/60,camera,state,wind);
  assert.equal(rain.geometry,geometry);assert.equal(effects.root.children.length,3);
  const ages=rings.geometry.attributes.splashAge.array,matrix=new THREE.Matrix4(),point=new THREE.Vector3();let contacts=0;
  for(let i=0;i<ages.length;i++){
    if(ages[i]>=1)continue;contacts++;rings.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);
    assert.ok(Math.abs(point.y-terrain.height(point.x,point.z)-.014)<1e-6,'splash contacts follow sloped ground');
    const dropMatrix=new THREE.Matrix4();spray.getMatrixAt(i*3,dropMatrix);assert.deepEqual(dropMatrix.elements,matrix.elements);
  }
  assert.ok(contacts>30,'falling drops produce plenty of visible nearby impacts');effects.destroy();assert.equal(effects.root.parent,null);
});

test('changing storm wind changes drop drift smoothly and clear weather hides all rain',()=>{
  const {camera,effects,state,wind}=setup(),rain=effects.root.getObjectByName('Wind driven rain streaks'),u=rain.material.uniforms;
  effects.update(400,camera,state,wind);const before=u.rainDrift.value.clone();
  effects.update(1/60,camera,state,{x:-4,z:2});
  assert.ok(u.rainDrift.value.distanceTo(before)<.1,'a new gust does not multiply its direction change by elapsed time');
  effects.update(1/60,camera,{rain:0,storm:0},wind);assert.equal(effects.root.visible,false);
  effects.destroy();
});

test('rain impacts do not spawn under a golf cart roof',()=>{
  const {camera,effects,state,wind}=setup(),rings=effects.root.getObjectByName('Rain impact ripples');
  const carts=[{physics:{position:{x:0,y:0,z:0},yaw:0}}];
  for(let i=0;i<120;i++)effects.update(1/60,camera,state,wind,{carts});
  const ages=rings.geometry.attributes.splashAge.array,matrix=new THREE.Matrix4(),point=new THREE.Vector3();
  for(let i=0;i<ages.length;i++)if(ages[i]<1){rings.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);assert.ok(Math.abs(point.x)>=.87||Math.abs(point.z)>=1.42);}
  effects.destroy();
});
