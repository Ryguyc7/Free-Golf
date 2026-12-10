const WIDTH=2.8,CONTRAST=.105,EDGE=.11;
const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};

// Mower passes run along the hole. World coordinates keep the cut fixed when
// the infinite ground recentres or the grass instances recycle around you.
export function createFairwayMowing(cups=[]){
  const hole=cups.find(cup=>cup.route?.length>1),route=hole?.route;
  const dx=route?route.at(-1).x-route[0].x:1,dz=route?route.at(-1).z-route[0].z:0;
  const length=Math.hypot(dx,dz)||1,acrossX=-dz/length,acrossZ=dx/length;
  return {
    shade(x,z,fairway){
      const wave=Math.sin((x*acrossX+z*acrossZ)*Math.PI/WIDTH);
      return 1+(smooth(-EDGE,EDGE,wave)*2-1)*CONTRAST*fairway;
    },
    glsl:`float fairwayMowing(vec2 p,float fairway){
      float pass=dot(p,vec2(${acrossX.toFixed(8)},${acrossZ.toFixed(8)}))/${WIDTH.toFixed(4)};
      float footprint=fwidth(pass);
      float edge=max(${EDGE.toFixed(4)},footprint*3.14159265*1.5);
      float band=smoothstep(-edge,edge,sin(pass*3.14159265))*2.0-1.0;
      float distantFade=1.0-smoothstep(.4,1.4,footprint);
      return 1.0+band*${CONTRAST.toFixed(4)}*fairway*distantFade;
    }`
  };
}
