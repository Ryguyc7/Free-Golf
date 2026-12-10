import {pondCliffRadius,pondCliffRadiusGLSL} from './cliff-rock.js';
import {CLIFF_LIP_RADIUS,CLIFF_CAP_OUTER_RADIUS} from './cliff-overhang.js';

export const CLIFF_TURF_NORMAL_Y=.98;
const BANK_RADIUS=1.14;
// The middle of a pond may contain an authored green island. Its bank is
// real ground, unlike the outer backing hidden behind the cliff rocks.
const INNER_BANK_RADIUS=.65;
const SHOULDER_DEPTH=1;

// Remove the steep backing bank itself. An angular lookup of individual rock
// edges leaves narrow radial wedges between differently shaped slabs. Stop
// inside the rock layer so the outer turf shoulder cannot open onto empty air.
export function createCliffRimField(terrain){
  const ponds=terrain.ponds??[];
  return {
    fields:ponds.map(pond=>({pond})),uniforms:{},
    openingAt(x,z,normalY,depth){
      if(depth===undefined&&terrain.sample?.(x,z).cliffCap)return false;
      depth??=terrain.landHeight?terrain.landHeight(x,z)-terrain.height(x,z):Infinity;
      return depth>SHOULDER_DEPTH&&normalY<CLIFF_TURF_NORMAL_Y&&ponds.some(pond=>{
        const radius=pondCliffRadius(x,z,pond);return radius>INNER_BANK_RADIUS&&radius<BANK_RADIUS;
      });
    },
    glsl:`
      float pondOverhangCover(vec2 world){
        ${(terrain.cliffOverhangs??[]).map(({pond})=>`{float radius=${pondCliffRadiusGLSL('world',pond)};if(radius>${(CLIFF_LIP_RADIUS+.005).toFixed(3)}&&radius<${(CLIFF_CAP_OUTER_RADIUS-.02).toFixed(3)})return 1.0;}`).join('\n')}
        return 0.0;
      }
      float pondRockOpening(vec2 world,float normalY,float depth){
        if(depth<=${SHOULDER_DEPTH.toFixed(1)}||normalY>=${CLIFF_TURF_NORMAL_Y})return 0.0;
        ${ponds.map(pond=>`{float radius=${pondCliffRadiusGLSL('world',pond)};if(radius>${INNER_BANK_RADIUS}&&radius<${BANK_RADIUS})return 1.0;}`).join('\n')}
        return 0.0;
      }
      float pondCliffRegion(vec2 world){
        ${ponds.map(pond=>`if(${pondCliffRadiusGLSL('world',pond)}<1.55)return 1.0;`).join('\n')}
        return 0.0;
      }
      float pondIslandRegion(vec2 world){
        ${ponds.map(pond=>`if(${pondCliffRadiusGLSL('world',pond)}<${INNER_BANK_RADIUS})return 1.0;`).join('\n')}
        return 0.0;
      }`,
    dispose(){}
  };
}
