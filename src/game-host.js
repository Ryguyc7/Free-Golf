export const GAME_FRAME_ID='free-golf-game-frame';

export function fullscreenDocument(doc){
  try{
    const frame=doc.defaultView?.frameElement;
    if(frame?.id===GAME_FRAME_ID)return frame.ownerDocument;
  }catch{/* External embeds keep their own fullscreen target. */}
  return doc;
}

export function hostedGameUrl(hostHref,gameHref){
  const host=new URL(hostHref),game=new URL(gameHref);
  if(host.origin!==game.origin||host.pathname!==game.pathname)return null;
  host.search=game.search;host.hash=game.hash;return host.href;
}

// A persistent outer document owns fullscreen. The child keeps the game
// canvas and swaps world content without unloading either document on N.
export function createGameHost(win=window){
  const doc=win.document,frame=doc.createElement('iframe');
  frame.id=GAME_FRAME_ID;frame.title='Free Golf';frame.allowFullscreen=true;
  frame.setAttribute('allow','fullscreen; autoplay; microphone');
  frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#000;';
  const loading=doc.getElementById('loading-screen');
  doc.body.replaceChildren(...(loading?[loading]:[]),frame);
  doc.body.style.cssText='margin:0;overflow:hidden;background:#000;';
  frame.addEventListener('load',()=>{
    try{
      const href=hostedGameUrl(win.location.href,frame.contentWindow.location.href);
      if(href&&href!==win.location.href)win.history.replaceState(win.history.state,'',href);
      frame.focus();
    }catch{/* The initial loading screen remains usable if navigation fails. */}
    // iframe load only means its document arrived. The world's onReady signal
    // reveals the host after models, shaders and the starting pose are ready.
  });
  frame.src=win.location.href;return frame;
}
