const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};

export function createInfiniteTerrain(seed){
  const size=2048,step=8,segments=size/step;
  let state=seed>>>0;
  const phases=Array.from({length:5},()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296*Math.PI*2;
  });
  const waves=(x,z)=>4.2*Math.sin(x*.016+phases[0])*Math.cos(z*.013+phases[1])
    +2.6*Math.sin(x*.031+z*.018+phases[2])+1.1*Math.cos(x*.052-z*.035+phases[3])
    +.35*Math.sin(x*.081+z*.067+phases[4]);
  const origin=waves(0,-1.25);
  const vertexHeight=(x,z)=>Math.fround((waves(x,z)-origin)*smooth(12,26,Math.hypot(x,z+1.25)));
  // Sample the same world-anchored triangles used by the moving render mesh.
  // Coordinates stay unbounded; recentering never repeats or shifts the hills.
  const sample=(x,z,out={})=>{
    const col=Math.floor(x/step),row=Math.floor(z/step),u=x/step-col,v=z/step-row;
    const gx=col*step,gz=row*step;
    const a=vertexHeight(gx,gz),b=vertexHeight(gx+step,gz),c=vertexHeight(gx,gz+step),d=vertexHeight(gx+step,gz+step);
    let slopeX,slopeZ,height;
    if(u+v<=1){slopeX=(b-a)/step;slopeZ=(c-a)/step;height=a+(b-a)*u+(c-a)*v;}
    else{slopeX=(d-c)/step;slopeZ=(d-b)/step;height=d+(c-d)*(1-u)+(b-d)*(1-v);}
    const inverse=1/Math.hypot(slopeX,1,slopeZ);
    return Object.assign(out,{height,slopeX,slopeZ,nx:-slopeX*inverse,ny:inverse,nz:-slopeZ*inverse});
  };
  const scratch={};
  return {seed,size,step,segments,fairwayOnly:true,infinite:true,waterLevel:null,sample,
    height:(x,z)=>x%step===0&&z%step===0?vertexHeight(x,z):sample(x,z,scratch).height};
}
