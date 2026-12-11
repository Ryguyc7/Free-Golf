import {CatmullRomCurve3,Vector3} from 'three';
import {titleCameraLayout} from './title-layout.js';
import {TITLE_TEE} from './title-landscape.js';

export const TITLE_FLIGHT_SECONDS=12;
export const TITLE_HOLE=Object.freeze({id:1,showBadge:false,x:0,z:72,radius:.16,depth:.38,poleRadius:.018,poleHeight:2.8,
  tee:TITLE_TEE,route:Object.freeze([TITLE_TEE,Object.freeze({x:0,z:72})]),width:5.5,greenScale:1,
  bounds:Object.freeze({minX:-20,maxX:20,minZ:-10,maxZ:84})});

// One continuous shot: lift away from the cup, follow the mown fairway,
// then ease into the same responsive sign framing as the resting menu.
export function createTitleFlight(width,height,{reducedMotion=false}={}){
  const end=titleCameraLayout(width,height);
  const curve=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p)),false,'centripetal');
  const positions=curve([[1.1,1.65,79],[.5,3.5,62],[-1.5,4.4,40],[.7,3.4,19],
    [end.position.x,end.position.y,end.position.z]]);
  const targets=curve([[0,1.1,72],[0,1,49],[-.5,1.1,26],[0,1.45,4],
    [end.target.x,end.target.y,end.target.z]]);
  return {sample(seconds){
    const progress=reducedMotion?1:Math.max(0,Math.min(1,seconds/TITLE_FLIGHT_SECONDS));
    const t=progress*progress*(3-2*progress);
    return {...end,position:positions.getPoint(t),target:targets.getPoint(t),complete:progress===1};
  }};
}
