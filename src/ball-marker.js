import * as THREE from 'three';
import { BALL_RADIUS } from './physics.js';
import {teeBoxWeight} from './grass-surface.js';

const viewPoint=new THREE.Vector3(),screenPoint=new THREE.Vector3();

// A water penalty clears shot-distance tracking, but the restored ball still
// needs its location marker. Only the teeing area and unavailable balls hide it.
export function ballMarkerVisible(ball,cups){
  return !ball.inCup&&!ball.inWater&&!ball.holed&&teeBoxWeight(ball.x,ball.z,cups)<.5;
}

export function ballMarkerPosition(camera,ball,width,height){
  if(width<=0||height<=0||![ball.x,ball.y,ball.z].every(Number.isFinite))return null;
  camera.updateWorldMatrix(true,false);
  viewPoint.set(ball.x,ball.y,ball.z).applyMatrix4(camera.matrixWorldInverse);
  if(viewPoint.z>=-camera.near)return null;
  screenPoint.copy(viewPoint).applyMatrix4(camera.projectionMatrix);
  if(screenPoint.z>1||Math.abs(screenPoint.x)>1||Math.abs(screenPoint.y)>1)return null;
  const x=(screenPoint.x*.5+.5)*width,y=(.5-screenPoint.y*.5)*height;
  const radius=BALL_RADIUS*camera.projectionMatrix.elements[5]*height*.5/(camera.isPerspectiveCamera?-viewPoint.z:1);
  const tipY=y-radius-8;
  // Keep the label readable while leaving the ball itself unobstructed.
  if(x<45||x>width-45||tipY<38)return null;
  return {x,y:tipY};
}

export function createBallMarker(parent){
  const element=document.createElement('div');element.className='ball-marker';element.hidden=true;
  element.setAttribute('aria-label','Ball distance from standing position');
  const label=document.createElement('span');label.className='ball-marker-distance';
  const pointer=document.createElement('i');pointer.className='ball-marker-pointer';pointer.setAttribute('aria-hidden','true');
  element.append(label,pointer);parent.append(element);
  let previousText='';
  return {element,update({camera,ball,distance,visible,width,height}){
    const position=visible&&!ball.inCup&&!ball.inWater&&Number.isFinite(distance)
      ?ballMarkerPosition(camera,ball,width,height):null;
    element.hidden=!position;if(!position)return;
    const text=`${Math.max(0,distance).toFixed(1)} m`;
    if(text!==previousText){label.textContent=text;previousText=text;}
    element.style.transform=`translate3d(${position.x}px,${position.y}px,0) translate(-50%,-100%)`;
  }};
}
