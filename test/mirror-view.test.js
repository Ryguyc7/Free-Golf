import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createMirrorView } from '../src/mirror-view.js';

function setup(x=0){
  const mirror=new Reflector(new THREE.PlaneGeometry(1.23,2.24),{textureWidth:128,textureHeight:128,multisample:2});
  mirror.position.y=1.3;mirror.updateMatrixWorld();
  const camera=new THREE.PerspectiveCamera(72,1920/1080,.025,750);camera.position.set(x,1.65,2.5);camera.lookAt(0,1.3,0);camera.updateMatrixWorld();
  let time=0;
  const crop=createMirrorView(mirror,{now:()=>time}),proxy=crop.prepare(camera,1920,1080,1,2048);
  const renderer={xr:{enabled:false},shadowMap:{autoUpdate:true},state:{buffers:{depth:{setMask(){}}}},
    getRenderTarget(){return null;},setRenderTarget(){},render(){},autoClear:true};
  mirror.onBeforeRender(renderer,new THREE.Scene(),proxy);
  return {mirror,camera,crop,proxy,advance:ms=>time+=ms,reflected:mirror.getReflectionCamera(proxy)};
}

test('reflection renders a tight glass-sized frustum with a bounded texture',()=>{
  const {mirror,camera,proxy,reflected}=setup();
  assert.ok(proxy.projectionMatrix.elements[0]>camera.projectionMatrix.elements[0]*3);
  const target=mirror.getRenderTarget();assert.ok(target.width>=192&&target.width<=448);assert.ok(target.height>=384&&target.height<=768);
  const full=reflected.clone();full.projectionMatrix.copy(camera.projectionMatrix);
  const outsideGlass=new THREE.Vector3(10,1.3,20);
  const frustum=c=>new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  assert.equal(frustum(full).containsPoint(outsideGlass),true);
  assert.equal(frustum(reflected).containsPoint(outsideGlass),false,'off-mirror scenery is culled from the extra render');
});

test('flat mirror projection stays accurate head-on and at oblique viewing angles',()=>{
  for(const x of [0,-1.2,1.2]){
    const {mirror,camera,reflected}=setup(x),textureMatrix=mirror.material.uniforms.textureMatrix.value;
    for(const object of [new THREE.Vector3(0,1.3,1),new THREE.Vector3(.15,1.65,1.2),new THREE.Vector3(-.2,.7,1.5)]){
      const virtual=object.clone();virtual.z=-virtual.z;
      const ray=virtual.clone().sub(camera.position),t=-camera.position.z/ray.z;
      const hit=camera.position.clone().addScaledVector(ray,t);hit.y-=mirror.position.y;
      const uv=new THREE.Vector4(hit.x,hit.y,0,1).applyMatrix4(textureMatrix);uv.divideScalar(uv.w);
      const projected=object.clone().project(reflected);
      assert.ok(Math.abs(uv.x-(projected.x*.5+.5))<1e-9);
      assert.ok(Math.abs(uv.y-(projected.y*.5+.5))<1e-9,'reflection uses perspective-correct coordinates without a screen-space stretch');
    }
  }
});

test('subpixel camera sway reuses the reflection framebuffer and never modifies the main camera',()=>{
  const {mirror,camera,crop,advance}=setup(),before=camera.projectionMatrix.clone();
  const target=mirror.getRenderTarget();let resized=0;const setSize=target.setSize.bind(target);target.setSize=(...args)=>{resized++;setSize(...args);};
  for(let i=0;i<120;i++){
    advance(34);
    camera.position.x=Math.sin(i*.05)*.002;camera.lookAt(0,1.3,0);camera.updateMatrixWorld();
    crop.prepare(camera,1920,1080,1,2048);
  }
  assert.ok(resized<=1);assert.deepEqual(camera.projectionMatrix.elements,before.elements);
});

test('the reflection reuses its last image between 30 Hz updates and refreshes edited looks immediately',()=>{
  const {mirror,camera,crop,advance}=setup();
  for(let i=0;i<3;i++){advance(8);assert.equal(crop.prepare(camera,1920,1080,1,2048),null);}
  advance(10);assert.ok(crop.prepare(camera,1920,1080,1,2048));
  advance(1);crop.invalidate();assert.ok(crop.prepare(camera,7680,4320,2,4096));
  assert.ok(mirror.getRenderTarget().width<=768&&mirror.getRenderTarget().height<=768);
});

test('high refresh displays stay near 30 mirror renders per second without extra scenery renders',()=>{
  const {camera,crop,advance}=setup();let renders=0;
  for(let i=0;i<144;i++){
    advance(1000/144);
    if(crop.prepare(camera,1920,1080,1,2048))renders++;
  }
  assert.ok(renders>=29&&renders<=30,`${renders} extra renders in one second`);
});
