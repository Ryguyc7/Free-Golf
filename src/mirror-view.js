import * as THREE from 'three';

// Spend the reflection texture on the glass itself, rather than shrinking a
// full widescreen scene into a small portrait texture and magnifying its centre.
export function createMirrorView(reflection,{now=()=>performance.now()}={}){
  reflection.geometry.computeBoundingBox();
  const bounds=reflection.geometry.boundingBox,proxy=new THREE.PerspectiveCamera();
  const point=new THREE.Vector4(),matrix=new THREE.Matrix4(),crop=new THREE.Matrix4();
  const texture=reflection.getRenderTarget();let allocatedWidth=0,allocatedHeight=0,lastUpdate=-Infinity;
  return {invalidate(){lastUpdate=-Infinity;},prepare(view,width,height,pixelRatio=1,maxTextureSize=2048){
    const time=now();
    const interval=1000/30;
    if(time-lastUpdate<interval-.1)return null;
    if(!(width>0&&height>0))return null;
    matrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse).multiply(reflection.matrixWorld);
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,near=false;
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y]){
      point.set(x,y,0,1).applyMatrix4(matrix);
      if(point.w<=view.near){near=true;continue;}
      left=Math.min(left,point.x/point.w);right=Math.max(right,point.x/point.w);
      bottom=Math.min(bottom,point.y/point.w);top=Math.max(top,point.y/point.w);
    }
    if(near){left=bottom=-1;right=top=1;}
    left=Math.max(-1,left-8/width);right=Math.min(1,right+8/width);
    bottom=Math.max(-1,bottom-8/height);top=Math.min(1,top+8/height);
    if(right<=left||top<=bottom)return null;
    const spanX=right-left,spanY=top-bottom;
    crop.set(2/spanX,0,0,-(right+left)/spanX,0,2/spanY,0,-(top+bottom)/spanY,0,0,1,0,0,0,0,1);
    proxy.copy(view,false);proxy.projectionMatrix.multiplyMatrices(crop,view.projectionMatrix);
    proxy.projectionMatrixInverse.copy(proxy.projectionMatrix).invert();
    const ratio=Math.min(1,pixelRatio)*.65,limit=Math.min(768,maxTextureSize);
    const w=Math.min(limit,Math.max(128,Math.ceil(spanX*width*.5*ratio/64)*64));
    const h=Math.min(limit,Math.max(128,Math.ceil(spanY*height*.5*ratio/64)*64));
    // Grow in coarse steps, avoiding framebuffer reallocations as you sway.
    if(w>allocatedWidth||h>allocatedHeight){
      allocatedWidth=Math.max(w,allocatedWidth);allocatedHeight=Math.max(h,allocatedHeight);
      texture.setSize(allocatedWidth,allocatedHeight);
    }
    // Keep a steady cadence even when display frames do not divide into 30 Hz.
    lastUpdate=Number.isFinite(lastUpdate)?lastUpdate+Math.max(1,Math.floor((time-lastUpdate+.1)/interval))*interval:time;
    return proxy;
  }};
}
