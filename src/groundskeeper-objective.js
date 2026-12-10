import * as THREE from 'three';
import {ballMarkerPosition} from './ball-marker.js';

const view=new THREE.Vector3();
export function groundskeeperMarkerPosition(camera,target,width,height){
  const position=ballMarkerPosition(camera,target,width,height);
  if(position&&position.x>140&&position.x<width-140&&position.y<height-100)return {...position,rotation:0};
  if(width<100||height<100)return null;
  camera.updateWorldMatrix(true,false);view.copy(target).applyMatrix4(camera.matrixWorldInverse);
  const depth=Math.max(.01,Math.abs(view.z));
  let dx=view.x*camera.projectionMatrix.elements[0]/depth*width/2;
  let dy=-view.y*camera.projectionMatrix.elements[5]/depth*height/2;
  if(view.z>=-camera.near){dx=(view.x<0?-1:1)*width;dy=0;}
  if(Math.abs(dx)+Math.abs(dy)<.001)dy=-height;
  const horizontal=Math.max(20,width/2-Math.min(145,width/2-18)),vertical=Math.max(20,height/2-110);
  const scale=Math.min(horizontal/Math.max(.001,Math.abs(dx)),vertical/Math.max(.001,Math.abs(dy)));
  return {x:width/2+dx*scale,y:height/2+dy*scale,rotation:Math.atan2(dy,dx)-Math.PI/2};
}

export function createGroundskeeperObjective(parent){
  const element=document.createElement('div');element.className='ball-marker keeper-objective';element.hidden=true;
  const label=document.createElement('span');label.className='ball-marker-distance';label.textContent='Go to the groundskeeper';
  const pointer=document.createElement('i');pointer.className='ball-marker-pointer';pointer.setAttribute('aria-hidden','true');
  element.append(label,pointer);parent.append(element);
  return {element,update({camera,target,visible,width,height}){
    const point=visible?groundskeeperMarkerPosition(camera,target,width,height):null;
    element.hidden=!point;if(!point)return;
    element.style.transform=`translate3d(${point.x}px,${point.y}px,0) translate(-50%,-100%)`;
    pointer.style.transform=`rotate(${point.rotation}rad)`;
  },destroy(){element.remove();}};
}
