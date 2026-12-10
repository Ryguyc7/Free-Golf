// Each entry is a reusable grading template. Original keeps the pre-preset look.
export const VISUAL_PRESETS={
  original:{name:'Original',bloom:.22,radius:.55,threshold:1.05,saturation:1.035,
    tint:[1.035,1,.965],lift:[.007,.003,.009],vignette:.13,softness:0,chromatic:0,contrast:1,gain:1},
  woodland:{name:'Woodland',bloom:.34,radius:.7,threshold:.94,saturation:.9,
    tint:[1.045,1,.95],lift:[.016,.012,.018],vignette:.26,softness:.28,chromatic:.0015,contrast:.97,gain:1.025,
    fog:{near:210,far:650,color:'#d5b8a1'}},
};
export function visualPresetId(id){return Object.hasOwn(VISUAL_PRESETS,id)?id:'original';}
