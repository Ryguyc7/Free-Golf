import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorldRuntime,trackWorldListeners,collectWorldResources,disposeWorldResources,disposeWorldResourcesAsync} from '../src/world-runtime.js';

function page(){
  const win=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();canvas.dataset={};
  canvas.id='game';canvas.removals=0;
  canvas.remove=()=>{canvas.removals++;doc.pointerLockElement=null;};
  const attributes=new Map();
  const body={getAttributeNames:()=>[...attributes.keys()],removeAttribute:k=>attributes.delete(k),
    setAttribute:(k,v)=>attributes.set(k,v),childNodes:[canvas],append(...nodes){this.childNodes.push(...nodes);}};
  doc.body=body;doc.getElementById=()=>body.childNodes.find(n=>n.id==='game');win.document=doc;
  win.location={href:'http://localhost:5173/?map=course18&hole=1'};
  win.history={replaceState(_state,_title,href){win.location.href=href;}};
  win.golfLoading={show(){},progress(){},fail(){assert.fail('unexpected loading failure');}};
  const template={cloneNode:()=>({getAttributeNames:()=>[],childNodes:[],querySelector:()=>null})};
  return {win,doc,canvas,template};
}

test('changing worlds retains the renderer and canvas, paints before cleanup, and leaves only new input handlers',async()=>{
  const {win,doc,canvas,template}=page(),events=[],received=[];
  const renderer={dispose(){events.push('renderer-dispose');},forceContextLoss(){events.push('context-loss');}};
  let built=0;
  const runtime=createWorldRuntime({window:win,template,yieldWork:async()=>events.push('paint'),startGame:async options=>{
    const id=++built;received.push(options.renderer);options.trackCanvas();
    const handler=()=>events.push(`input-${id}`);win.addEventListener('keydown',handler);doc.addEventListener('keydown',handler);canvas.addEventListener('click',handler);
    events.push(`build-${id}`);
    return {renderer,resources:{},warmup(){events.push(`warm-${id}`);},activate(){events.push(`activate-${id}`);},pause(){events.push(`pause-${id}`);},stop(){events.push(`stop-${id}`);return {dispose(){events.push(`dispose-${id}`);}};}};
  }});
  await runtime.start();
  doc.pointerLockElement=canvas;
  const changing=runtime.start('http://localhost:5173/?map=island');
  assert.equal(runtime.start('http://localhost:5173/?map=course18&hole=2'),changing,'double clicks cannot start two render loops');
  await changing;
  assert.deepEqual(received,[null,renderer]);assert.equal(canvas.dataset.worldLoads,'2');assert.equal(doc.getElementById('game'),canvas);
  assert.equal(doc.pointerLockElement,canvas);assert.equal(canvas.removals,0,'the locked canvas is never removed from the document');
  assert.ok(events.indexOf('pause-1')<events.lastIndexOf('paint'));
  assert.ok(events.lastIndexOf('paint')<events.indexOf('stop-1'));
  assert.ok(events.indexOf('build-2')<events.indexOf('dispose-1'),'retain shader references until the next world is prepared');
  assert.ok(events.indexOf('dispose-1')<events.indexOf('warm-2'));
  assert.ok(events.indexOf('warm-2')<events.indexOf('activate-2'),'cleanup and the complete first-frame warmup precede gameplay');
  assert.ok(!events.includes('context-loss'));
  events.length=0;win.dispatchEvent(new Event('keydown'));doc.dispatchEvent(new Event('keydown'));canvas.dispatchEvent(new Event('click'));
  assert.deepEqual(events,['input-2','input-2','input-2']);
  runtime.stop();events.length=0;win.dispatchEvent(new Event('keydown'));assert.deepEqual(events,[]);
});

test('world disposal yields within its budget and preserves resources reused by the next map',async()=>{
  let time=0,yields=0,disposed=0;
  const shared={dispose(){assert.fail('shared resource was disposed');}};
  const resources={geometries:new Set([shared,...Array.from({length:80},()=>({dispose(){time+=.3;disposed++;}}))])};
  await disposeWorldResourcesAsync(resources,{geometries:new Set([shared])},{now:()=>time,budgetMs:3,yieldWork:async()=>{yields++;}});
  assert.equal(disposed,80);assert.ok(yields>=4,'bulk GPU releases do not occupy one long frame');
});

test('a stopped runtime cannot finish a pending transition and start another world',async()=>{
  const {win,template}=page();let release,built=0;
  const runtime=createWorldRuntime({window:win,template,yieldWork:()=>new Promise(resolve=>{release=resolve;}),startGame:()=>{built++;}});
  const pending=runtime.start();runtime.stop();release();await pending;assert.equal(built,0);
});

test('input cleanup preserves handlers registered before a world was built',()=>{
  const target=new EventTarget();let permanent=0,world=0;
  target.addEventListener('test',()=>permanent++);
  const tracking=trackWorldListeners([target]),original=Object.getPrototypeOf(target).addEventListener;
  target.addEventListener('test',()=>world++);target.dispatchEvent(new Event('test'));tracking.destroy();
  target.dispatchEvent(new Event('test'));assert.equal(permanent,2);assert.equal(world,1);
  assert.equal(target.addEventListener,original);
});

test('old world disposal keeps geometry and textures still used by the next world',()=>{
  const geometry=new THREE.BoxGeometry(),texture=new THREE.Texture(),material=new THREE.MeshStandardMaterial({map:texture});
  const scene=new THREE.Scene();scene.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,material));
  const old=collectWorldResources(scene);assert.equal(old.geometries.size,1);assert.equal(old.materials.size,1);assert.equal(old.textures.size,1);
  let deletedGeometry=0,deletedTexture=0,deletedMaterial=0;
  geometry.addEventListener('dispose',()=>deletedGeometry++);texture.addEventListener('dispose',()=>deletedTexture++);material.addEventListener('dispose',()=>deletedMaterial++);
  disposeWorldResources(old,{geometries:new Set([geometry]),textures:new Set([texture])});
  assert.equal(deletedMaterial,1);assert.equal(deletedGeometry,0);assert.equal(deletedTexture,0);
  geometry.dispose();texture.dispose();
});

test('grass and forest instance buffers and avatar bone textures are explicitly released',()=>{
  const geometry=new THREE.BoxGeometry(),material=new THREE.MeshStandardMaterial(),scene=new THREE.Scene();
  const instances=new THREE.InstancedMesh(geometry,material,12),retained=new THREE.InstancedMesh(geometry,material,3);
  const avatar=new THREE.SkinnedMesh(geometry,material);avatar.skeleton=new THREE.Skeleton([]);
  scene.add(instances,retained,avatar);
  const resources=collectWorldResources(scene);let freedInstances=0,freedSkeleton=0;
  instances.addEventListener('dispose',()=>freedInstances++);
  retained.addEventListener('dispose',()=>assert.fail('instance buffer in the new world was released'));
  avatar.skeleton.dispose=()=>freedSkeleton++;
  disposeWorldResources(resources,{instances:new Set([retained]),geometries:new Set([geometry]),materials:new Set([material])});
  assert.equal(freedInstances,1);assert.equal(freedSkeleton,1);
  geometry.dispose();material.dispose();
});
