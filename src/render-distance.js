export const MIN_RENDER_DISTANCE=100;
export const MAX_RENDER_DISTANCE=1500;
export const DEFAULT_RENDER_DISTANCE=750;
const STORAGE_KEY='free-golf-render-distance';

export function renderDistanceValue(value){
  if(value===null||value===undefined||String(value).trim()==='')return DEFAULT_RENDER_DISTANCE;
  const number=Number(value);
  if(!Number.isFinite(number))return DEFAULT_RENDER_DISTANCE;
  return Math.max(MIN_RENDER_DISTANCE,Math.min(MAX_RENDER_DISTANCE,Math.round(number/50)*50));
}

export function createRenderDistance({scene,camera,sky,storage}){
  let saved;try{saved=storage?.getItem(STORAGE_KEY);}catch{}
  let value=renderDistanceValue(saved),fogRatio=.35;
  const apply=()=>{
    camera.far=value;camera.updateProjectionMatrix();
    // The sky follows the camera. Shrinking its whole backdrop preserves the
    // apparent sky/cloud sizes while keeping them inside short draw distances.
    sky?.scale.setScalar(Math.min(1,(value-2)/520));
    if(scene.fog){scene.fog.near=value*fogRatio;scene.fog.far=value;}
  };
  const refreshFog=()=>{
    if(scene.fog)fogRatio=Math.max(.05,Math.min(.9,scene.fog.near/scene.fog.far));
    apply();
  };
  refreshFog();
  return {
    get value(){return value;},
    get fogNear(){return value*fogRatio;},
    set(next){
      value=renderDistanceValue(next);apply();
      try{storage?.setItem(STORAGE_KEY,String(value));}catch{}
      return value;
    },
    refreshFog,
  };
}
