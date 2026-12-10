import * as THREE from 'three';
import {yieldLoadingWork} from './loading-work.js';

// Shader variants include the output color space and tone mapping of their
// target. Warming the browser canvas does not prepare the HDR scene pass.
export async function compileForRenderTarget(renderer,scene,camera,target){
  const previous=renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try{await renderer.compileAsync(scene,camera);}
  finally{renderer.setRenderTarget(previous);}
}

export async function waitForGpu(renderer,yieldWork=yieldLoadingWork){
  const gl=renderer.getContext();
  if(!gl.fenceSync)return;
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return;
  gl.flush();
  try{
    for(;;){
      const status=gl.clientWaitSync(fence,0,0);
      if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return;
      if(status===gl.WAIT_FAILED||gl.isContextLost())throw new Error('Graphics preparation was interrupted.');
      // Poll the GPU without a synchronous finish() stall on the main thread.
      await yieldWork();
    }
  }finally{gl.deleteSync(fence);}
}

export async function warmSpawnViews({renderer,camera,renderView,restoreView,yieldWork=yieldLoadingWork,waitGpu=()=>waitForGpu(renderer,yieldWork)}){
  const view=camera.clone(false),position=new THREE.Vector3(),angles=new THREE.Euler(0,0,0,'YXZ');
  camera.getWorldPosition(position);view.position.copy(position);
  const samples=[];
  try{
    // Overlapping views cover the horizon, sky and ground in every direction.
    // These real draws also upload culled geometry and build shadow programs,
    // which compileAsync alone cannot prepare for the first mouse turn.
    for(const pitch of [0,-Math.PI/3,Math.PI/3])for(let i=0;i<6;i++){
      view.quaternion.setFromEuler(angles.set(pitch,i*Math.PI/3,0,'YXZ'));view.updateMatrixWorld(true);
      const before=renderer.info.programs?.length??0,start=performance.now();
      renderView(view);
      samples.push({ms:Math.round((performance.now()-start)*100)/100,newPrograms:(renderer.info.programs?.length??0)-before});
      await waitGpu();await yieldWork();
    }
  }finally{
    // The real player camera never moves during this sweep.
    restoreView();
  }
  await waitGpu();
  return {views:samples.length,maxCpuMs:Math.max(...samples.map(s=>s.ms)),newPrograms:samples.reduce((sum,s)=>sum+s.newPrograms,0)};
}
