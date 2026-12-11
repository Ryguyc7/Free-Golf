import {GAME_FRAME_ID} from './game-host.js';

// Keep the entire wooden sign in frame, including on a portrait display.
export function titleCameraLayout(width,height){
  const aspect=Math.max(1,width)/Math.max(1,height),fov=42;
  const tangent=Math.tan(fov*Math.PI/360);
  const distance=Math.max(3.05/(2*tangent*.68),4.05/(2*tangent*aspect*.82));
  return {aspect,fov,distance,target:{x:0,y:1.60,z:-3},position:{x:0,y:1.82,z:-3+distance}};
}

export function shouldShowTitle(frameId){
  // Every page entry gets the menu, including saved map and room links. Only
  // the actual game iframe skips it after Start, preventing a nested menu.
  return frameId!==GAME_FRAME_ID;
}

export function createTitleStartTransition({fadeOut,showLoading,disposeTitle,launchGame}){
  let started=null;
  return ()=>started??=(async()=>{
    await fadeOut();showLoading();disposeTitle();return launchGame();
  })();
}
