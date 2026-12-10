// Give the browser a paint opportunity between expensive startup stages.
// A task after RAF also lets the loading screen paint before work resumes.
export function yieldLoadingWork(){
  return new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
}

export function createLoadingStages({loading=globalThis.window?.golfLoading,now=()=>performance.now(),yieldWork=yieldLoadingWork}={}){
  let stage=null,start=now();const timings=[];
  const finish=()=>{if(stage)timings.push({stage,ms:Math.round(now()-start)});};
  return {
    timings,
    async next(message){finish();stage=message;loading?.progress?.(message);await yieldWork();start=now();},
    finish(){finish();stage=null;return timings;},
  };
}

// Default Three.js loaders can finish after the scene's first draw. Wait for
// their current batch before shader warmup so models do not hitch into play.
export function trackLoadingAssets(manager){
  let pending=false,waiters=[];
  const previous={onStart:manager.onStart,onLoad:manager.onLoad};
  const start=(...args)=>{pending=true;previous.onStart?.(...args);};
  const loaded=(...args)=>{pending=false;previous.onLoad?.(...args);for(const resolve of waiters)resolve();waiters=[];};
  manager.onStart=start;manager.onLoad=loaded;
  return {
    wait:()=>pending?new Promise(resolve=>waiters.push(resolve)):Promise.resolve(),
    destroy(){if(manager.onStart===start)manager.onStart=previous.onStart;if(manager.onLoad===loaded)manager.onLoad=previous.onLoad;},
  };
}
