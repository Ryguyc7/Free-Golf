import {GAME_FRAME_ID,createGameHost} from './game-host.js';

if(window.frameElement?.id===GAME_FRAME_ID){
  const template=document.body.cloneNode(true);
  const [{startGame},{createWorldRuntime}]=await Promise.all([import('./main.js'),import('./world-runtime.js')]);
  const runtime=createWorldRuntime({window,template,startGame});
  window.addEventListener('pagehide',event=>{if(!event.persisted)runtime.stop();});
  if(import.meta.hot){
    import.meta.hot.on('vite:beforeFullReload',()=>{runtime.allowReload();window.golfLoading.show();});
    import.meta.hot.dispose(()=>runtime.stop());
  }
  await runtime.start();
}else createGameHost(window);
