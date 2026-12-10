import {WaterRecovery} from './water-recovery.js';

// The final 4.5 seconds of breath gradually darken the view. Refilling air
// reverses the same curve, so reaching shore restores vision smoothly.
export function drowningBlackout(remaining){
  const progress=Math.max(0,Math.min(1,(.45-remaining)/.45));
  return .9*progress*progress*(3-2*progress);
}

export class DrowningFade extends WaterRecovery {
  constructor(onRecover){
    super(onRecover,{watch:0,'fade-out':.65,'fade-hold':.25,'fade-in':1.1});
  }
}
