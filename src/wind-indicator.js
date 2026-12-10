import { windDirection } from './wind.js';

// Project a small solid arrow onto the same tilted plane as the green tile.
// Rotating before projection keeps the arrow seated on the tile in every view.
const outline = [[-9,23],[9,23],[9,-1],[23,-1],[0,-26],[-23,-1],[-9,-1]];
const project = ([x,z], height) => [68+x-.18*z, 48+.08*x+.55*z-height];
const polygon = points => `M${points.map(point=>point.map(n=>n.toFixed(2)).join(',')).join('L')}Z`;

const strengthColors=[
  {mph:0,top:'#78c5ff',stroke:'#c7ebff',dark:'#2973bd',light:'#438fd5'},
  {mph:8,top:'#ffe16b',stroke:'#fff0a9',dark:'#c38d25',light:'#eab53d'},
  {mph:14,top:'#ff9b48',stroke:'#ffc278',dark:'#c35a23',light:'#e47c2c'},
  {mph:22,top:'#f05246',stroke:'#ffaaa0',dark:'#a42c33',light:'#cf383a'},
];

export function windArrowColors(mph) {
  const speed=Math.max(0,Math.min(22,mph));
  const upper=strengthColors.findIndex(stop=>speed<=stop.mph);
  const to=strengthColors[Math.max(0,upper)],from=strengthColors[Math.max(0,upper-1)];
  const t=to.mph===from.mph?0:(speed-from.mph)/(to.mph-from.mph);
  return Object.fromEntries(['top','stroke','dark','light'].map(key=>{
    const a=parseInt(from[key].slice(1),16),b=parseInt(to[key].slice(1),16);
    const rgb=[16,8,0].map(shift=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t));
    return [key,`#${rgb.map(channel=>channel.toString(16).padStart(2,'0')).join('')}`];
  }));
}

export function createWindIndicator(element) {
  const speed = element.querySelector('#wind-value');
  const arrow = element.querySelector('#wind-arrow');
  const top = element.querySelector('#wind-arrow-top');
  const shadow = element.querySelector('#wind-arrow-shadow');
  const sides = element.querySelector('#wind-arrow-sides');
  const faces = outline.map(()=>{
    const face=document.createElementNS('http://www.w3.org/2000/svg','path');
    sides.append(face);
    return face;
  });
  let previousAngle=NaN,previousSpeed='',previousLabel='',previousColor='';
  const sideIsLight=[];
  return (wind,viewHeading) => {
    const calm=wind.speed<.1;
    const value=String(calm?0:Math.round(wind.speed*2.236936));
    if(value!==previousSpeed){speed.textContent=value;previousSpeed=value;}
    const label=`Wind: ${value} miles per hour${calm?', calm':`, blowing toward ${windDirection(wind.heading)}`}`;
    if(label!==previousLabel){element.setAttribute('aria-label',label);previousLabel=label;}
    arrow.style.opacity=calm?'.45':'1';
    const colors=windArrowColors(wind.speed*2.236936);
    const angle=wind.heading-viewHeading;
    const angleChanged=!Number.isFinite(previousAngle)||Math.abs(angle-previousAngle)>=.05;
    const colorChanged=colors.top!==previousColor;
    if(colorChanged){top.setAttribute('fill',colors.top);top.setAttribute('stroke',colors.stroke);previousColor=colors.top;}
    if(!angleChanged){
      if(colorChanged)faces.forEach((face,index)=>face.setAttribute('fill',sideIsLight[index]?colors.light:colors.dark));
      return;
    }
    previousAngle=angle;
    const radians=angle*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
    const points=outline.map(([x,z])=>[x*cos-z*sin,x*sin+z*cos]);
    const upper=points.map(point=>project(point,10));
    const lower=points.map(point=>project(point,3));
    top.setAttribute('d',polygon(upper));
    shadow.setAttribute('d',polygon(points.map(point=>{
      const [x,y]=project(point,0);return [x+3,y+4];
    })));
    const edges=points.map((point,index)=>{
      const next=(index+1)%points.length;
      return {index,next,depth:(point[1]+points[next][1])/2};
    }).sort((a,b)=>a.depth-b.depth);
    edges.forEach(({index,next},order)=>{
      faces[order].setAttribute('d',polygon([upper[index],upper[next],lower[next],lower[index]]));
      const dx=points[next][0]-points[index][0];
      sideIsLight[order]=dx<=0;
      faces[order].setAttribute('fill',sideIsLight[order]?colors.light:colors.dark);
    });
  };
}
