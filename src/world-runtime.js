import {yieldLoadingWork} from './loading-work.js';
import {GAME_FRAME_ID,hostedGameUrl} from './game-host.js';

// Keep one document, renderer and asset cache throughout a play session.
// Replacing an iframe on every hole discarded all warmed shaders and atlases.
export function createWorldRuntime({window:win,template,startGame,yieldWork=yieldLoadingWork}){
  let current=null,renderer=null,busy=null,stopped=false;
  const doc=win.document,canvas=doc.getElementById('game');
  const host=()=>{
    try{return win.frameElement?.id===GAME_FRAME_ID?win.parent:null;}catch{return null;}
  };
  const loading={progress(message){win.golfLoading?.progress(message);host()?.golfLoading?.progress(message);}};
  function resetPage(){
    const fresh=template.cloneNode(true);
    for(const name of doc.body.getAttributeNames())doc.body.removeAttribute(name);
    for(const name of fresh.getAttributeNames())doc.body.setAttribute(name,fresh.getAttribute(name));
    // Never detach the pointer-lock target, even for a moment. Removing and
    // reinserting the same canvas makes the browser release mouse capture.
    fresh.querySelector('#game')?.remove();
    for(const node of [...doc.body.childNodes])if(node!==canvas)node.remove();
    doc.body.append(...fresh.childNodes);
  }
  function syncUrl(href){
    const url=new URL(href,win.location.href);
    if(!hostedGameUrl(win.location.href,url.href))throw new Error('World URL must stay in the game');
    if(url.href!==win.location.href)win.history.replaceState(win.history.state,'',url.href);
    const parent=host();
    if(parent){const next=hostedGameUrl(parent.location.href,url.href);if(next)parent.history.replaceState(parent.history.state,'',next);}
  }
  const runtime={
    get renderer(){return renderer;},
    get loading(){return !!busy;},
    allowReload(){current?.allowReload();},
    start(href=win.location.href){
      if(busy||stopped)return busy;
      busy=(async()=>{
        const previous=current;current=null;
        // A menu click still has user activation here; use it before awaiting
        // loading work if mouse capture needs to be reacquired.
        const capture=previous?.prepareTransition?.();previous?.pause();
        win.golfLoading?.show();host()?.golfLoading?.show();
        // Paint the transition before releasing or creating a world's data.
        await yieldWork();
        const old=previous?.stop();
        if(stopped){old?.dispose();return;}
        resetPage();win.golfLoading?.show();syncUrl(href);
        const listeners=trackWorldListeners([win,doc]);
        try{
          const next=await startGame({renderer,loading,navigate:runtime.start,
            trackCanvas:()=>listeners.track(canvas),
            onReady:()=>host()?.golfLoading?.ready()});
          if(stopped){listeners.destroy();next.pause();next.stop()?.dispose();old?.dispose();next.renderer.dispose();next.renderer.forceContextLoss();return;}
          renderer=next.renderer;current={...next,stop(){listeners.destroy();return next.stop();}};
          await old?.dispose(next.resources);
          // Rewarm after old GPU resources are released. Shared draw buffers
          // can otherwise need their first upload when the player clicks.
          await next.warmup?.();
          await capture;
          canvas.dataset.worldLoads=String(Number(canvas.dataset.worldLoads??0)+1);
          if(previous){win.focus?.();canvas.focus?.({preventScroll:true});}
          next.activate?.();
        }catch(error){
          listeners.destroy();old?.dispose();win.golfLoading?.fail?.();host()?.golfLoading?.fail?.();throw error;
        }
      })().finally(()=>{busy=null;});
      return busy;
    },
    stop(){
      stopped=true;const old=current?.stop();current=null;old?.dispose(undefined,{immediate:true});
      for(const asset of renderer?.worldAssets?.values()??[]){asset.color?.dispose();asset.normal?.dispose();}
      renderer?.worldAssets?.clear();renderer?.dispose();renderer?.forceContextLoss();
    },
  };
  return runtime;
}

// The document survives world changes; remove old input handlers explicitly.
// Track only game targets, leaving the renderer's own canvas handlers intact.
export function trackWorldListeners(targets=[]){
  const tracked=new Map(),listeners=[];
  const api={
    track(target){
      if(tracked.has(target))return;
      const own=Object.getOwnPropertyDescriptor(target,'addEventListener'),add=target.addEventListener;
      tracked.set(target,{own,add});
      target.addEventListener=function(type,listener,options){
        listeners.push({target,type,listener,capture:typeof options==='boolean'?options:!!options?.capture});
        return add.call(this,type,listener,options);
      };
    },
    destroy(){
      for(const {target,type,listener,capture} of listeners)target.removeEventListener(type,listener,capture);
      for(const [target,{own}] of tracked){if(own)Object.defineProperty(target,'addEventListener',own);else delete target.addEventListener;}
      listeners.length=0;tracked.clear();
    },
  };
  targets.forEach(api.track);return api;
}

export function collectWorldResources(scene){
  const resources={instances:new Set(),skeletons:new Set(),geometries:new Set(),materials:new Set(),textures:new Set(),shadows:new Set()};
  scene.traverse(node=>{
    // Instance matrices/colors and bone textures are separate allocations;
    // disposing their geometry alone does not release these GPU buffers.
    if(node.isInstancedMesh)resources.instances.add(node);
    if(node.skeleton)resources.skeletons.add(node.skeleton);
    if(node.geometry)resources.geometries.add(node.geometry);
    if(node.shadow)resources.shadows.add(node.shadow);
    for(const material of Array.isArray(node.material)?node.material:[node.material])if(material&&!resources.materials.has(material)){
      resources.materials.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.textures.add(value);
      for(const uniform of Object.values(material.uniforms??{}))if(uniform?.value?.isTexture)resources.textures.add(uniform.value);
    }
  });
  return resources;
}

export function disposeWorldResources(resources,keep={}){
  for(const [type,values] of Object.entries(resources))for(const value of values)if(!keep[type]?.has(value))value.dispose?.();
}

export async function disposeWorldResourcesAsync(resources,keep={}, {yieldWork=yieldLoadingWork,now=()=>performance.now(),budgetMs=3}={}){
  let start=now(),count=0;
  for(const [type,values] of Object.entries(resources))for(const value of values){
    if(keep[type]?.has(value))continue;
    value.dispose?.();count++;
    if(count%16===0&&now()-start>=budgetMs){await yieldWork();start=now();}
  }
}
