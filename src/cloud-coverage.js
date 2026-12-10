import {MathUtils} from 'three';

export function cloudCoverageOpacity(index,cover=1){
  // Interleave families and positions so scattered cover fills the whole sky.
  // Fixed ranks let the same clouds fade smoothly as the weather changes.
  const rank=.1+.8*(((index+.5)*.61803398875)%1);
  return MathUtils.smoothstep(cover,rank-.1,rank+.1);
}
