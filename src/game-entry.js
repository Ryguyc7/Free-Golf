import {createGameHost} from './game-host.js';
import {shouldShowTitle} from './title-layout.js';

if(!shouldShowTitle(window.frameElement?.id)){
  const template=document.body.cloneNode(true);
  const [{startGame},{createWorldRuntime}]=await Promise.all([import('./main.js'),import('./world-runtime.js')]);
  const runtime=createWorldRuntime({window,template,startGame});
  window.addEventListener('pagehide',event=>{if(!event.persisted)runtime.stop();});
  if(import.meta.hot){
    import.meta.hot.on('vite:beforeFullReload',()=>{runtime.allowReload();window.golfLoading.show();});
    import.meta.hot.dispose(()=>runtime.stop());
  }
  await runtime.start();
}else{
  const {showTitleScreen}=await import('./title-screen.js');
  const title=await showTitleScreen({onStart:()=>createGameHost(window)});
  window.addEventListener('pagehide',()=>title.destroy(),{once:true});
  if(import.meta.hot)import.meta.hot.dispose(()=>title.destroy());
}
