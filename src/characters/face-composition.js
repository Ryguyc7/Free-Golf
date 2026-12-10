// Fit selected features together without changing the player's saved choices.
// Bounds are measured from the actual artwork, in head-local metres.
export function composeFace(style,bounds){
  const offsets=Object.fromEntries(['eyes','brows','nose','mouth','detail'].map(kind=>[kind,{x:0,y:0}]));
  const present=kind=>style[kind]!=='none'&&bounds[kind];
  const bottom=kind=>bounds[kind].minY+offsets[kind].y;
  const top=kind=>bounds[kind].maxY+offsets[kind].y;
  // Reserve room for mouth animation as well as the resting drawing.
  const mouthTop=()=>-.09+(bounds.mouth.maxY+.09)*1.18+offsets.mouth.y;
  const mouthBottom=()=>-.09+(bounds.mouth.minY+.09)*1.18+offsets.mouth.y;
  if(present('eyes')&&present('brows'))offsets.brows.y=Math.max(0,top('eyes')+.014-bottom('brows'));
  if(present('eyes')&&present('nose'))offsets.nose.y=Math.min(0,bottom('eyes')-.010-top('nose'));
  if(present('nose')&&present('mouth'))offsets.mouth.y=Math.min(0,bottom('nose')-.014-mouthTop());
  if(present('detail')){
    if(style.detail==='moustache'){
      if(present('nose'))offsets.detail.y=Math.min(0,bottom('nose')-.010-top('detail'));
      if(present('mouth'))offsets.mouth.y+=Math.min(0,bottom('detail')-.008-mouthTop());
    }else if(style.detail==='stubble'&&present('mouth')){
      offsets.detail.y=Math.min(0,mouthBottom()-.008-top('detail'));
    }else if(style.detail==='tear'&&present('eyes')){
      offsets.detail.y=bottom('eyes')-.006-top('detail');
    }
  }
  return offsets;
}
