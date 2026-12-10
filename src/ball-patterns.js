import {ballType} from './ball-types.js';

const TAU=Math.PI*2;
const rgb=hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16));
const wrap=value=>value-Math.floor(value);
const bolt=[[-.08,-.42],[.22,-.42],[.03,-.08],[.23,-.08],[-.2,.43],[-.04,.08],[-.23,.08]];
function inside(x,y,polygon){
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)result=!result;
  }
  return result;
}
function stamp(pattern,x,y){
  if(pattern==='bolt')return inside(x,y,bolt);
  if(pattern==='dots')return x*x+y*y<.25**2;
  if(pattern==='leaves'){
    const u=(x+y)*Math.SQRT1_2,v=(y-x)*Math.SQRT1_2;
    return (u/.19)**2+(v/.38)**2<1&&Math.abs(u)>.015;
  }
  if(pattern==='stars'){
    const angle=Math.atan2(x,-y),radius=Math.hypot(x,y);
    const edge=.25+.105*Math.cos(angle*5);
    return radius<edge;
  }
  return false;
}

// Bake a small static sRGB texture once per ball type. No shader branches,
// particles, extra geometry or per-frame texture work are needed in play.
export function ballSurfacePixels(typeId,width=256,height=128){
  const type=ballType(typeId),base=rgb(type.color),ink=rgb(type.ink),accent=rgb(type.accent);
  const data=new Uint8Array(width*height*4),length=Math.hypot(.52,.62,.59);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const v=(y+.5)/height,theta=(x+.5)/width*TAU,phi=(1-v)*Math.PI;
    const nx=-Math.cos(theta)*Math.sin(phi),ny=Math.cos(phi),nz=Math.sin(theta)*Math.sin(phi);
    const band=(nx*.52+ny*.62+nz*.59)/length;
    let color=base;
    if(type.pattern==='stripe'){
      if(Math.abs(band)<.045)color=ink;
      else if(nx*.25+ny*.65+nz*.72>.992)color=accent;
    }else{
      if(Math.abs(band)<.028)color=accent;
      if(type.pattern==='waves'){
        const wave=ny+.12*Math.sin(theta*4);
        if(Math.abs(wave-.27)<.055||Math.abs(wave+.27)<.055)color=ink;
      }else{
        const row=v>.5?1:0,localX=wrap(theta/TAU*6+row*.5)-.5,localY=(v-(row?.66:.34))*3;
        if(Math.abs(localY)<.5&&stamp(type.pattern,localX,localY))color=ink;
      }
    }
    const offset=(y*width+x)*4;data[offset]=color[0];data[offset+1]=color[1];data[offset+2]=color[2];data[offset+3]=255;
  }
  return {data,width,height};
}

export function ballTypeSvg(typeId){
  const type=ballType(typeId),clip='ball-clip',dimples=[];
  for(let row=-3;row<=3;row++)for(let col=-3;col<=3;col++){
    const x=80+col*15+(row%2?7:0),y=80+row*15;
    if(Math.hypot(x-80,y-80)<57)dimples.push(`<circle cx="${x}" cy="${y}" r="2.3" fill="#27352d" opacity=".10"/><circle cx="${x-.5}" cy="${y-.8}" r="1.8" fill="#fff" opacity=".15"/>`);
  }
  const motif={
    stripe:`<path d="M30 117Q70 90 123 35" stroke="${type.ink}" stroke-width="7" fill="none"/><circle cx="102" cy="91" r="4" fill="${type.accent}"/>`,
    bolt:`<path d="M78 42H99L86 69H103L66 117L77 83H61Z" fill="${type.ink}"/>`,
    dots:`<g fill="${type.ink}"><circle cx="66" cy="64" r="10"/><circle cx="103" cy="86" r="10"/><circle cx="63" cy="108" r="10"/></g>`,
    leaves:`<g fill="${type.ink}"><path d="M59 98Q42 53 84 51Q93 79 59 98Z"/><path d="M87 113Q72 81 107 72Q125 99 87 113Z"/></g><path d="M59 98L78 59M87 113L106 80" stroke="${type.color}" stroke-width="2"/>`,
    stars:`<g fill="${type.ink}"><path d="M80 49L88 69L110 71L94 86L99 109L80 97L61 109L66 86L50 71L72 69Z"/></g>`,
    waves:`<path d="M19 66Q36 50 55 66T93 66T135 66M19 95Q36 79 55 95T93 95T135 95" fill="none" stroke="${type.ink}" stroke-width="8" stroke-linecap="round"/>`,
  }[type.pattern];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><clipPath id="${clip}"><circle cx="80" cy="80" r="65"/></clipPath><radialGradient id="ball-light" cx="31%" cy="25%" r="79%"><stop stop-color="#fff" stop-opacity=".37"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#14221e" stop-opacity=".43"/></radialGradient></defs><ellipse cx="82" cy="146" rx="49" ry="7" fill="#000" opacity=".14"/><circle cx="80" cy="80" r="65" fill="${type.color}"/><g clip-path="url(#${clip})">${dimples.join('')}${motif}</g><circle cx="80" cy="80" r="65" fill="url(#ball-light)"/></svg>`;
}
