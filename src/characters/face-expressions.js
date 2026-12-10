// Shared painted artwork for the curved face decals and portrait thumbnails.
// Coordinates are a 128 × 64 drawing; the features remain flush with the head.
import { eyeColor as irisColor } from './eye-colors.js';
const ellipse=(x,y,rx,ry,fill='ink',stroke=null,width=3,pupil=false)=>({type:'ellipse',x,y,rx,ry,fill,stroke,width,pupil});
const path=(d,fill='none',stroke='ink',width=4,pupil=false)=>({type:'path',d,fill,stroke,width,pupil});
const eye=(x,rx=13,ry=17,dx=0,dy=0)=>{
  const clip=[x,32,rx*.94,ry*.94];
  return [
  // A softly leaning, fuller lower contour feels painted rather than stamped.
  path(`M${x-rx} 32 C${x-rx} ${32-ry*.64} ${x-rx*.46} ${32-ry*1.03} ${x+rx*.08} ${32-ry} C${x+rx*.72} ${32-ry*.98} ${x+rx*1.02} ${32-ry*.4} ${x+rx} ${32+ry*.08} C${x+rx*.97} ${32+ry*.72} ${x+rx*.42} ${32+ry*1.04} ${x-rx*.10} ${32+ry} C${x-rx*.76} ${32+ry*.95} ${x-rx*1.02} ${32+ry*.43} ${x-rx} 32 Z`,'white','none'),
  {...ellipse(x+dx,32+dy,Math.min(rx*.60,9.5),Math.min(ry*.65,12),'dark',null,0,true),clip},
  {...ellipse(x+dx,32+dy,Math.min(rx*.31,5),Math.min(ry*.44,8),'pupil',null,0,true),clip},
  {...ellipse(x+dx-2.2,28+dy,1.7,2.2,'white',null,0,true),clip},
];};
const pair=(left,right)=>[...left,...(right??[])];
const closed=x=>path(`M${x-13} 33 Q${x} 17 ${x+13} 33`,'none','ink',4);
const star=(x,y,r=13,fill='ink')=>{
  const points=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,s=i%2?r*.48:r;return [x+Math.cos(a)*s,y+Math.sin(a)*s];});
  const edge=(a,b)=>a.map((v,i)=>v*.82+b[i]*.18).join(' ');
  return path(`M${edge(points[0],points[9])} ${points.map((p,i)=>`Q${p.join(' ')} ${edge(p,points[(i+1)%10])} L${edge(points[(i+1)%10],p)}`).join(' ')} Z`,fill,'none');
};
const heart=x=>path(`M${x} 46 C${x-32} 23 ${x-8} 7 ${x} 23 C${x+8} 7 ${x+32} 23 ${x} 46 Z`,'ink','none');
const brow=(x,y,bend=0)=>path(`M${x-14} ${y-bend} Q${x} ${y-4} ${x+14} ${y+bend}`,'none','ink',3);
const builtInBrows=(...art)=>art.map(primitive=>({...primitive,brow:true}));
const liddedEye=(x,{rx=18,y=27,bend=-4,tilt=0,bottom=48,pupilY=35,pupilRX=10,pupilRY=9,bloodshot=false}={})=>{
  // The white starts on the very same curve as the lid. A full oval behind
  // a thin stroke leaves an unwanted white cap above half-closed eyes.
  const lid=`M${x-rx} ${y-tilt} Q${x} ${y+bend} ${x+rx} ${y+tilt}`;
  return [
    path(`${lid} C${x+rx} ${bottom-3} ${x+rx*.6} ${bottom} ${x} ${bottom} C${x-rx*.6} ${bottom} ${x-rx} ${bottom-3} ${x-rx} ${y-tilt} Z`,bloodshot?'bloodWhite':'white','none'),
    ...(bloodshot?[-1,1].map(side=>path(`M${x+side*14} 34 L${x+side*11} 37 L${x+side*14} 40 M${x+side*11} 37 L${x+side*8} 36 M${x+side*12} 44 L${x+side*9} 42`,'none','vein',1.25)):[]),
    ellipse(x,pupilY,pupilRX,pupilRY,'dark'),
    ellipse(x,pupilY,pupilRX*.52,pupilRY*.68,'pupil'),
    ellipse(x-2,pupilY-3,1.5,1.8,'white'),
    path(lid,'none','ink',4),
  ];
};
const E=(label,art)=>({label,art});
export const EYE_EXPRESSIONS={
  none:E('None',[]),
  round:E('Classic',pair(eye(35),eye(93))),
  dots:E('Dot eyes',[ellipse(36,32,5.5,9,'dark'),ellipse(92,32,5.5,9,'dark')]),
  oval:E('Soft oval',pair(eye(35,10,17),eye(93,10,17))),
  wide:E('Wide awake',pair(eye(34,18,21),eye(94,18,21))),
  happy:E('Happy',[closed(35),closed(93)]),
  sleepy:E('Sleepy',[path('M22 31 Q35 40 48 31'),path('M80 31 Q93 40 106 31')]),
  wink:E('Wink',pair([closed(35)],eye(93))),
  squint:E('Squint',[path('M23 24 Q29 26 37 32 Q29 37 23 40'),path('M105 24 Q99 26 91 32 Q99 37 105 40')]),
  worried:E('Worried',[...eye(35,11,15),...eye(93,11,15),...builtInBrows(brow(35,9,-5),brow(93,9,5))]),
  angry:E('Grumpy',[...eye(35,12,12),...eye(93,12,12),...builtInBrows(path('M19 10 L50 21'),path('M78 21 L109 10'))]),
  sad:E('Sad',[...eye(35,11,14,0,3),...eye(93,11,14,0,3),...builtInBrows(brow(35,10,-6),brow(93,10,6))]),
  curious:E('Curious',[...eye(35,12,15),...eye(93,13,18),...builtInBrows(brow(35,9),brow(93,3,-3))]),
  sideeye:E('Side eye',pair(eye(35,15,14,6),eye(93,15,14,6))),
  focused:E('Focused',[...liddedEye(35,{rx:15,y:22,bend:0,tilt:2,bottom:42,pupilY:32,pupilRX:8.4,pupilRY:6.5}),...liddedEye(93,{rx:15,y:22,bend:0,tilt:-2,bottom:42,pupilY:32,pupilRX:8.4,pupilRY:6.5})]),
  sparkle:E('Sparkle',[star(35,32),star(93,32),ellipse(17,14,2.5,2.5),ellipse(111,12,2.5,2.5)]),
  hearts:E('Heart eyes',[heart(35),heart(93)]),
  stars:E('Starstruck',[star(35,32,18),star(93,32,18)]),
  lashes:E('Lashes',[...eye(35,13,15),...eye(93,13,15),path('M23 18 L19 11 M34 16 L34 8 M46 18 L51 11','none','ink',3),path('M81 18 L77 11 M92 16 L92 8 M104 18 L109 11','none','ink',3)]),
  glasses:E('Round glasses',[...eye(35,10,14),...eye(93,10,14),ellipse(35,32,23,24,'none','frame',3),ellipse(93,32,23,24,'none','frame',3),path('M58 29 Q64 24 70 29 M8 28 L12 29 M116 29 L120 28','none','frame',3)]),
  shades:E('Shades',[path('M12 21 L57 21 L52 42 Q34 51 18 40 Z','ink','none'),path('M71 21 L116 21 L110 40 Q94 51 76 42 Z','ink','none'),path('M57 25 Q64 21 71 25'),path('M25 25 L35 25 M84 25 L94 25','none','white',3)]),
  dizzy:E('Dizzy',[path('M29 32 C29 18 48 22 45 36 C41 53 17 44 19 27 C21 9 52 9 54 31','none','ink',3),path('M87 32 C87 18 106 22 103 36 C99 53 75 44 77 27 C79 9 110 9 112 31','none','ink',3)]),
  cross:E('Cross eyes',[path('M23 20 L47 44 M47 20 L23 44'),path('M81 20 L105 44 M105 20 L81 44')]),
  tired:E('Half asleep',[...liddedEye(35,{rx:14,y:24,bend:0,bottom:45,pupilRX:8.4,pupilRY:8.45}),...liddedEye(93,{rx:14,y:24,bend:0,bottom:45,pupilRX:8.4,pupilRY:8.45})]),
  shy:E('Shy',[...eye(35,10,14,0,4),...eye(93,10,14,0,4),path('M16 48 L13 54 M23 49 L20 55 M105 49 L108 55 M112 48 L115 54','none','blush',3)]),
  uneven:E('Goofy',pair(eye(35,10,12),eye(93,17,20))),
  buttons:E('Button bright',[...eye(35,17,18),...eye(93,17,18)]),
  mellow:E('Mellow',[...liddedEye(35),...liddedEye(93)]),
  daydream:E('Daydream',[ellipse(35,32,20,22,'white'),ellipse(93,32,20,22,'white'),star(35,32,11,'dark'),star(93,32,11,'dark'),ellipse(25,19,3,3,'white'),ellipse(83,19,3,3,'white')]),
  petals:E('Petal pupils',[ellipse(35,32,18,20,'white'),ellipse(93,32,18,20,'white'),... [35,93].map(x=>path(`M${x} 20 Q${x+7} 18 ${x+6} 26 Q${x+19} 25 ${x+10} 34 Q${x+16} 46 ${x+4} 40 Q${x-4} 52 ${x-6} 40 Q${x-19} 41 ${x-10} 32 Q${x-17} 22 ${x-6} 26 Q${x-7} 17 ${x} 20 Z`,'dark','none'))]),
  droop:E('Droopy',[...liddedEye(35,{rx:17,y:27,bend:0,pupilY:36,pupilRX:9,pupilRY:8}),...liddedEye(93,{rx:17,y:27,bend:0,pupilY:36,pupilRX:9,pupilRY:8})]),
  bloodshot:E('Bloodshot',[...liddedEye(35,{y:30,bend:-2,pupilY:39,pupilRX:8.8,pupilRY:7.5,bloodshot:true}),...liddedEye(93,{y:30,bend:-2,pupilY:39,pupilRX:8.8,pupilRY:7.5,bloodshot:true})]),
  snuggle:E('Snuggle',[path('M18 36 Q35 22 52 36 M76 36 Q93 22 110 36','none','ink',5),path('M23 44 L20 49 M104 44 L107 49','none','blush',3)]),
  wonky:E('Wonky',[...eye(35,19,23,1,2),...eye(93,12,15,-1,-1)]),
  beans:E('Bean eyes',[path('M31 18 C47 15 51 43 37 47 C21 48 18 24 31 18 Z','dark','none'),path('M91 18 C75 15 71 43 85 47 C101 48 104 24 91 18 Z','dark','none'),ellipse(31,24,3,4,'white'),ellipse(89,24,3,4,'white')]),
};

export const MOUTH_EXPRESSIONS={
  none:E('None',[]),
  smile:E('Smile',[path('M24 23 Q64 61 104 23','none','ink',5)]),
  grin:E('Toothy grin',[path('M19 18 Q64 28 109 18 Q99 55 64 55 Q29 55 19 18 Z','ink','none'),path('M29 24 Q64 31 99 24 L93 35 Q64 42 35 35 Z','white','none')]),
  oh:E('Little O',[ellipse(64,34,12,18,'ink')]),
  tiny:E('Tiny smile',[path('M47 29 Q64 43 81 29','none','ink',4)]),
  wide:E('Big smile',[path('M14 19 Q64 65 114 19','none','ink',5),path('M13 15 L14 24 M114 15 L114 24','none','ink',3)]),
  laugh:E('Laugh',[path('M25 15 Q64 29 103 15 Q99 57 64 59 Q29 57 25 15 Z','ink','none'),path('M35 22 Q64 29 93 22 L90 31 Q64 36 38 31 Z','white','none'),ellipse(64,52,17,6,'tongue')]),
  smirk:E('Smirk',[path('M33 37 Q68 48 99 18','none','ink',5)]),
  leftsmirk:E('Other smirk',[path('M29 18 Q60 48 95 37','none','ink',5)]),
  straight:E('Neutral',[path('M33 33 L95 33','none','ink',5)]),
  frown:E('Frown',[path('M30 44 Q64 13 98 44','none','ink',5)]),
  pout:E('Pout',[path('M45 35 Q64 24 83 35 M51 43 Q64 49 77 43','none','ink',4)]),
  wavy:E('Wobbly',[path('M22 33 Q32 16 43 33 Q53 50 64 33 Q75 16 85 33 Q96 50 106 33','none','ink',4)]),
  gasp:E('Gasp',[ellipse(64,33,24,26,'ink'),ellipse(64,49,12,6,'tongue')]),
  teeth:E('Grit teeth',[path('M28 18 Q64 11 100 18 L100 45 Q64 52 28 45 Z','white','ink',4),path('M30 32 L98 32 M49 17 L49 47 M78 17 L78 47','none','dark',2)]),
  tooth:E('One tooth',[path('M27 19 Q64 65 101 19 Z','ink','none'),path('M58 24 L72 24 L72 38 L58 38 Z','white','none')]),
  gap:E('Gap grin',[path('M23 17 Q64 22 105 17 Q99 56 64 56 Q29 56 23 17 Z','ink','none'),path('M32 23 L60 24 L60 35 L37 33 Z','white','none'),path('M68 24 L96 23 L91 33 L68 35 Z','white','none')]),
  buckteeth:E('Buck teeth',[path('M29 29 Q64 52 99 29'),path('M50 32 L63 34 L63 51 L50 49 Z','white','ink',2),path('M65 34 L78 32 L78 49 L65 51 Z','white','ink',2)]),
  tongue:E('Tongue out',[path('M28 19 Q64 54 100 19','none','ink',5),path('M54 32 L80 32 L80 48 Q67 64 54 48 Z','tongue','ink',3),path('M67 36 L67 49','none','ink',2)]),
  blep:E('Blep',[path('M37 30 Q64 42 91 30','none','ink',4),path('M58 35 L74 35 L74 44 Q66 53 58 44 Z','tongue','none')]),
  kiss:E('Kiss',[path('M51 20 L73 28 L58 34 L74 42 L52 47','none','ink',5)]),
  cat:E('Cat smile',[path('M33 25 Q37 48 49 41 Q61 36 64 27 Q67 36 79 41 Q91 48 95 25','none','ink',4)]),
  whistle:E('Whistle',[ellipse(64,33,9,11,'none','ink',4),path('M85 26 Q99 19 103 12 M88 41 L108 41','none','ink',3)]),
  nervous:E('Nervous',[path('M27 38 Q62 16 101 29','none','ink',4),path('M91 23 L98 36','none','ink',3)]),
  openSmile:E('Open smile',[path('M33 24 Q64 45 95 24 Q87 56 64 55 Q41 56 33 24 Z','ink','none'),ellipse(64,49,14,5,'tongue')]),
  cheeky:E('Cheeky',[path('M27 25 Q62 61 104 20','none','ink',5),ellipse(27,23,4,4),path('M86 34 L99 33 L97 43 L86 44 Z','white','none')]),
  sideways:E('Side grin',[path('M31 33 Q65 35 101 17 Q98 55 65 54 Q45 53 31 33 Z','ink','none'),path('M54 33 L68 29 L69 40 L58 43 Z','white','none')]),
  double:E('Double smile',[path('M33 27 Q36 45 50 40 Q61 38 64 27 Q67 38 78 40 Q92 45 95 27','none','ink',4)]),
  zip:E('Zip it',[path('M30 32 L98 32','none','ink',4),path('M40 26 L40 38 M52 26 L52 38 M64 26 L64 38 M76 26 L76 38 M88 26 L88 38','none','ink',2.5)]),
  littleFang:E('Little fangs',[path('M28 24 Q64 42 100 24 Q91 56 64 55 Q37 56 28 24 Z','ink','none'),path('M38 28 L49 31 L43 43 Z M79 31 L90 28 L85 43 Z','white','none')]),
  crooked:E('Crooked grin',[path('M21 22 Q64 36 107 17 Q102 56 64 55 Q28 56 21 22 Z','ink','none'),path('M34 29 L48 32 L47 41 L36 38 Z M53 33 L65 33 L65 45 L53 43 Z M70 32 L83 29 L84 40 L71 43 Z M88 27 L98 23 L96 34 L89 38 Z','white','none')]),
  squeak:E('Squeak',[ellipse(64,34,24,11,'ink'),path('M59 24 L70 24 L70 34 L59 34 Z','white','none')]),
  oops:E('Oops',[path('M51 24 Q64 18 77 24 L69 43 Q64 49 59 43 Z','ink','none')]),
  corner:E('Corner smile',[path('M35 36 Q61 42 84 33 Q92 28 93 20','none','ink',4),path('M87 20 Q93 16 99 20','none','ink',3)]),
};

export const BROW_EXPRESSIONS={
  none:E('None',[]),
  soft:E('Soft arcs',[brow(35,35),brow(93,35)]),
  straight:E('Straight',[path('M21 33 L49 33 M79 33 L107 33','none','ink',4)]),
  bold:E('Bold',[path('M20 34 Q35 27 50 34 M78 34 Q93 27 108 34','none','ink',7)]),
  high:E('High arches',[path('M19 39 Q34 15 51 34 M77 34 Q94 15 109 39','none','ink',4)]),
  oneUp:E('One up',[path('M20 37 Q35 32 50 37 M78 29 Q93 16 108 26','none','ink',4)]),
  determined:E('Determined',[path('M20 26 L50 38 M78 38 L108 26','none','ink',5)]),
  concerned:E('Concerned',[path('M20 39 L50 27 M78 27 L108 39','none','ink',4)]),
  bushy:E('Bushy',[path('M18 36 L23 28 L29 31 L36 25 L43 30 L50 28 L52 36 Z M76 36 L78 28 L85 30 L92 25 L99 31 L105 28 L110 36 Z','ink','none')]),
  split:E('Notched',[path('M21 34 L35 30 M42 29 L50 28 M78 28 L87 29 M94 30 L107 34','none','ink',5)]),
  tiny:E('Tiny',[path('M28 32 L42 30 M86 30 L100 32','none','ink',4)]),
  swoop:E('Swoop',[path('M19 38 Q31 21 51 31 M77 31 Q97 21 109 38','none','ink',5)]),
};

export const NOSE_EXPRESSIONS={
  none:E('None',[]),
  button:E('Button',[ellipse(64,34,7,5,'ink')]),
  bean:E('Little bean',[path('M59 23 Q48 38 59 42 Q73 47 77 36','none','ink',4)]),
  bridge:E('Soft bridge',[path('M65 18 Q63 30 56 38 Q65 44 75 38','none','ink',3.5)]),
  triangle:E('Triangle',[path('M64 22 L75 39 Q64 44 53 39 Z','none','ink',3.5)]),
  dots:E('Nostrils',[ellipse(57,37,3,2.5),ellipse(71,37,3,2.5)]),
  rosy:E('Rosy nose',[ellipse(64,33,10,8,'blush'),ellipse(61,30,3,2,'patch')]),
  curl:E('Curly',[path('M60 24 C46 22 49 43 61 40 Q67 39 65 33 Q62 41 72 41 C85 42 84 22 72 24','none','ink',3)]),
};

export const FACE_DETAILS={
  none:E('None',[]),
  freckles:E('Freckles',[...[[19,30],[27,27],[32,35],[22,38],[96,35],[101,27],[109,30],[106,38]].map(([x,y])=>ellipse(x,y,1.7,1.7,'freckle'))]),
  blush:E('Blush',[ellipse(23,34,10,5,'blush'),ellipse(105,34,10,5,'blush')]),
  cheekLines:E('Rosy lines',[path('M16 29 L13 38 M24 28 L21 38 M32 29 L29 38 M96 29 L99 38 M104 28 L107 38 M112 29 L115 38','none','blush',2.5)]),
  dimples:E('Dimples',[path('M23 33 Q18 39 24 43 M105 33 Q110 39 104 43','none','ink',2.5)]),
  scar:E('Small scar',[path('M94 26 L109 40 M96 32 L102 26 M101 37 L107 31','none','freckle',2.5)]),
  bandage:E('Bandage',[path('M13 33 L34 25 Q38 25 39 29 L41 35 Q42 39 38 41 L18 48 Q14 49 13 45 L10 39 Q9 35 13 33 Z','patch','none'),path('M24 31 L30 29 L35 40 L28 43 Z','freckle','none'),ellipse(15,38,1,1,'freckle'),ellipse(36,34,1,1,'freckle')]),
  cheekStar:E('Cheek star',[star(106,33,7)]),
  tear:E('Little tear',[path('M103 15 Q91 31 96 37 Q103 44 110 36 Q114 29 103 15 Z','blue','none'),ellipse(101,30,2,4,'white')]),
  sweat:E('Sweat drop',[path('M17 4 Q6 19 11 26 Q18 32 23 25 Q27 19 17 4 Z','blue','none'),ellipse(15,19,1.5,3,'white')]),
  beautySpot:E('Beauty spot',[ellipse(102,36,2.3,2.3,'dark')]),
  stubble:E('Stubble',[...[[22,46],[29,51],[38,54],[46,57],[54,59],[74,59],[82,57],[90,54],[99,51],[106,46]].map(([x,y])=>path(`M${x} ${y} L${x-1} ${y+3}`,'none','freckle',1.5))]),
  moustache:E('Curl moustache',[path('M64 31 C57 20 47 30 43 29 Q44 42 54 39 Q61 39 64 34 Q67 39 74 39 Q84 42 85 29 C81 30 71 20 64 31 Z','ink','none')]),
  eyePatch:E('Eye patch',[path('M10 8 Q35 2 59 8 L57 40 Q52 59 35 59 Q17 59 12 40 Z','dark','none'),path('M3 2 L63 16','none','ink',2.5)]),
};

export const FACE_CATALOGS={eyes:EYE_EXPRESSIONS,mouth:MOUTH_EXPRESSIONS,brows:BROW_EXPRESSIONS,nose:NOSE_EXPRESSIONS,detail:FACE_DETAILS};
export const FACE_LAYOUTS={eyes:{scale:.00255,y:.042},mouth:{scale:.00155,y:-.09},brows:{scale:.00255,y:.137},nose:{scale:.0012,y:-.017},detail:{scale:.00255,y:-.025}};
export function faceFeatureLayout(kind,id){
  if(kind==='detail'&&['eyePatch','sweat'].includes(id))return FACE_LAYOUTS.eyes;
  if(kind==='detail'&&id==='moustache')return {...FACE_LAYOUTS.detail,y:-.052};
  return FACE_LAYOUTS[kind];
}
export const FACE_PALETTE={ink:'#27352f',dark:'#14202d',pupil:'#14202d',iris:'#14202d',white:'#fff9ea',bloodWhite:'#f0d6c4',vein:'#b85e56',frame:'#705437',tongue:'#dd7e7c',blush:'#ce7d70',freckle:'#955e44',patch:'#e4c18d',blue:'#7cbdca'};
export const FACE_PAINT_SHADOWS={white:'#d3d2bf',bloodWhite:'#d2ad9c',iris:'#14202d',dark:'#34413c',ink:'#182820',frame:'#41372c'};
const blendHex=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
export function expressionSvg(kind,id,{skin='#be8a60',lightInk=false,eyeColor='dark'}={}){
  const iris=irisColor(eyeColor);
  const previewColors={...FACE_PALETTE,iris,none:'none',...(lightInk?{ink:'#fff4dc',frame:'#dabd84'}:{})};
  const shadows={...FACE_PAINT_SHADOWS,iris:blendHex(iris,'#14202d',.35),...(lightInk?{ink:'#d5c6a5',frame:'#a38655'}:{})};
  const expression=FACE_CATALOGS[kind]?.[id];
  const art=expression?.art??[];
  const definitions=[];
  const content=art.map((p,index)=>{
    const fill=kind==='mouth'&&p.fill==='ink'?'dark':kind==='eyes'&&p.fill==='dark'?'iris':p.fill;
    let paintedFill=previewColors[fill];
    let clipping='';
    if(p.clip){
      const clipId=`face-clip-${kind}-${id}-${index}`;
      definitions.push(`<clipPath id="${clipId}"><ellipse cx="${p.clip[0]}" cy="${p.clip[1]}" rx="${p.clip[2]}" ry="${p.clip[3]}"/></clipPath>`);
      clipping=` clip-path="url(#${clipId})"`;
    }
    if(kind==='eyes'&&FACE_PAINT_SHADOWS[fill]&&(p.type!=='ellipse'||p.ry>5)){
      const gradient=`face-${kind}-${id}-${index}`;
      definitions.push(`<linearGradient id="${gradient}" x2="0" y2="1"><stop stop-color="${paintedFill}"/><stop offset="1" stop-color="${shadows[fill]}"/></linearGradient>`);
      paintedFill=`url(#${gradient})`;
    }
    const style=`fill="${paintedFill}" stroke="${previewColors[p.stroke??'none']}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"${clipping}`;
    return p.type==='ellipse'?`<ellipse cx="${p.x}" cy="${p.y}" rx="${p.rx}" ry="${p.ry}" ${style}/>`:`<path d="${p.d}" ${style}/>`;
  }).join('');
  const portrait=`portrait-${kind}-${id}`;
  const feature=faceFeatureLayout(kind,id),s=feature.scale*190,cy=62-feature.y*190-32*s;
  const context=(kind!=='mouth'?`<path d="M56 80 Q64 86 72 80" fill="none" stroke="${previewColors.ink}" stroke-width="2.2" stroke-linecap="round"/>`:'')+(kind!=='eyes'?`<g fill="${previewColors.ink}"><ellipse cx="51" cy="42" rx="3.2" ry="5"/><ellipse cx="77" cy="42" rx="3.2" ry="5"/></g>`:'');
  const highlight=blendHex(skin,'#fff0cb',.43),shade=blendHex(skin,'#3e3627',.38);
  return `<svg viewBox="0 0 128 116" aria-hidden="true" focusable="false"><defs><radialGradient id="${portrait}" cx="35%" cy="24%" r="80%"><stop stop-color="${highlight}"/><stop offset=".65" stop-color="${skin}"/><stop offset="1" stop-color="${shade}"/></radialGradient>${definitions.join('')}</defs><ellipse cx="65" cy="108" rx="29" ry="4" fill="#263d2c" opacity=".12"/><circle cx="64" cy="60" r="49" fill="url(#${portrait})"/>${context}<g transform="translate(${64-64*s} ${cy}) scale(${s})">${content}</g>${!content?'<path d="M59 55L69 65M69 55L59 65" stroke="#806e52" stroke-width="2" stroke-linecap="round"/>':''}</svg>`;
}

export const FACE_PRESETS=[
  {eyes:'buttons',mouth:'tiny',brows:'soft',nose:'button',detail:'freckles'},
  {eyes:'droop',mouth:'corner',brows:'oneUp',nose:'bridge',detail:'beautySpot'},
  {eyes:'daydream',mouth:'openSmile',brows:'high',nose:'none',detail:'blush'},
  {eyes:'beans',mouth:'crooked',brows:'bold',nose:'bean',detail:'scar'},
  {eyes:'snuggle',mouth:'double',brows:'soft',nose:'rosy',detail:'none'},
  {eyes:'wonky',mouth:'oops',brows:'oneUp',nose:'triangle',detail:'bandage'},
  {eyes:'mellow',mouth:'sideways',brows:'tiny',nose:'dots',detail:'stubble'},
  {eyes:'petals',mouth:'littleFang',brows:'swoop',nose:'button',detail:'cheekStar'},
];
export function shuffledFaceStyle(style,random=Math.random){return {...style,...FACE_PRESETS[Math.min(FACE_PRESETS.length-1,Math.max(0,Math.floor(random()*FACE_PRESETS.length)))]};}
