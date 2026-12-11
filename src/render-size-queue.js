// Resizing a WebGL canvas clears its drawing buffer. A request made after a
// completed frame must wait until the next draw, or the browser can present
// that cleared canvas as a white/transparent full-screen flash.
export function createRenderSizeQueue(renderer,resizeTargets){
  let pending=null;
  return {
    request(pixelRatio,width,height){
      if(!Number.isFinite(pixelRatio)||pixelRatio<=0||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return false;
      pending={pixelRatio,width,height};return true;
    },
    flush(){
      if(!pending)return false;
      const {pixelRatio,width,height}=pending;pending=null;
      if(renderer.getPixelRatio()!==pixelRatio)renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width,height);
      resizeTargets(width,height);return true;
    },
  };
}
