// Adjacent layers share the same blend interval. Their coverage adds to one,
// avoiding the thin, darker ring caused by shrinking both layers independently.
export const GRASS_RENDER_RADIUS=200;
export const GRASS_DISTANCE_LAYERS=[
  {detail:'near',side:64,perCell:32,cellSize:1,widthScale:2.3,fadeStart:16,fadeEnd:28},
  {detail:'middle',side:76,perCell:24,cellSize:2,widthScale:3.8,appearStart:16,appearEnd:28,fadeStart:44,fadeEnd:68},
  {detail:'far',side:56,perCell:24,cellSize:8,widthScale:5.8,appearStart:44,appearEnd:68,fadeStart:100,fadeEnd:GRASS_RENDER_RADIUS},
];

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function grassLayerCoverage(distance,layer){
  const appear=layer.appearEnd?smooth(layer.appearStart,layer.appearEnd,distance):1;
  return appear*(1-smooth(layer.fadeStart,layer.fadeEnd,distance));
}
