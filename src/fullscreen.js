import {fullscreenDocument} from './game-host.js';

export function bindFullscreenToggle(button,{document:doc=globalThis.document,onError=()=>{}}={}){
  const target=fullscreenDocument(doc);
  // Use the top-level host's API: keyboard lock is unavailable to the game
  // iframe itself, and this keeps Escape captured while islands reload.
  const keyboard=target.defaultView?.navigator?.keyboard;
  let pending=false,fullscreenState=null,destroyed=false;
  const sync=()=>{
    const active=!!target.fullscreenElement;
    button.textContent=active?'Exit fullscreen':'Fullscreen';
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
    button.title=active?'Exit fullscreen':'Enter fullscreen';
    if(active===fullscreenState)return;
    const previous=fullscreenState;fullscreenState=active;
    if(!keyboard?.lock)return;
    if(active){
      try{
        Promise.resolve(keyboard.lock(['Escape'])).catch(()=>{
          if(!destroyed&&target.fullscreenElement)onError('Allow keyboard access to keep Esc inside fullscreen.');
        });
      }catch{
        onError('Allow keyboard access to keep Esc inside fullscreen.');
      }
    }else if(previous===true)keyboard.unlock?.();
  };
  const toggle=async()=>{
    if(pending)return;
    pending=true;button.disabled=true;
    try{
      if(target.fullscreenElement)await target.exitFullscreen();
      else if(target.documentElement.requestFullscreen)await target.documentElement.requestFullscreen({navigationUI:'hide'});
      else throw new Error('Fullscreen unavailable');
    }catch{
      onError('Fullscreen isn’t available in this window.');
    }finally{
      pending=false;button.disabled=false;button.blur();sync();
    }
  };
  const destroy=()=>{destroyed=true;button.removeEventListener('click',toggle);target.removeEventListener('fullscreenchange',sync);doc.defaultView?.removeEventListener('pagehide',destroy);};
  button.addEventListener('click',toggle);target.addEventListener('fullscreenchange',sync);
  doc.defaultView?.addEventListener('pagehide',destroy,{once:true});sync();
  return {toggle,destroy};
}
