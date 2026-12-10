import * as THREE from 'three';
import { FACE_LAYOUTS } from './face-expressions.js';

export const ADJUSTABLE_FACE_FEATURES=['eyes','nose','mouth'];
export const FACE_ADJUSTMENT_LIMITS={Size:{min:.65,max:1.45,step:.05,default:1},X:{min:-.04,max:.04,step:.002,default:0},Y:{min:-.04,max:.04,step:.002,default:0}};
export const DEFAULT_FACE_ADJUSTMENTS=Object.fromEntries(ADJUSTABLE_FACE_FEATURES.flatMap(kind=>Object.entries(FACE_ADJUSTMENT_LIMITS).map(([axis,limit])=>[kind+axis,limit.default])));
export function cleanFaceAdjustments(style={}){
  return Object.fromEntries(ADJUSTABLE_FACE_FEATURES.flatMap(kind=>Object.entries(FACE_ADJUSTMENT_LIMITS).map(([axis,limit])=>{
    const value=style[kind+axis];
    return [kind+axis,typeof value==='number'&&Number.isFinite(value)?THREE.MathUtils.clamp(value,limit.min,limit.max):limit.default];
  })));
}

// Adjust in the head's tangent plane, then project back onto the skin. Scaling
// a decal mesh itself would lift it away from the sphere or bury it in the head.
export function createFaceAdjustment(kind,radius){
  const adjustable=ADJUSTABLE_FACE_FEATURES.includes(kind),centre=FACE_LAYOUTS[kind].y;
  const uniforms={faceFeatureSize:{value:1},faceFeatureOffset:{value:new THREE.Vector2()}};
  return {uniforms,
    declarations:'uniform float faceFeatureSize;uniform vec2 faceFeatureOffset;\n',
    glsl:`facePoint=(facePoint-vec2(0.0,${centre}))*faceFeatureSize+vec2(0.0,${centre})+faceFeatureOffset;
      float faceDistance=length(facePoint);if(faceDistance>${radius*.93})facePoint*=${radius*.93}/faceDistance;`,
    apply(style){
      if(!adjustable)return;
      const values=cleanFaceAdjustments(style);
      uniforms.faceFeatureSize.value=values[kind+'Size'];uniforms.faceFeatureOffset.value.set(values[kind+'X'],values[kind+'Y']);
    }};
}
