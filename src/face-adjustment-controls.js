import { ADJUSTABLE_FACE_FEATURES, FACE_ADJUSTMENT_LIMITS } from './characters/face-adjustments.js';

export function createFaceAdjustmentControls(section,{getStyle,onChange}){
  const controls=[],labels={eyes:'Eyes',nose:'Nose',mouth:'Mouth'},names={Size:'Size',X:'Left / right',Y:'Up / down'};
  for(const kind of ADJUSTABLE_FACE_FEATURES){
    const field=document.createElement('fieldset');field.className='golfer-face-adjustments';field.dataset.feature=kind;field.hidden=kind!=='eyes';
    const legend=document.createElement('legend');legend.textContent=`Adjust ${labels[kind].toLowerCase()}`;field.append(legend);
    for(const [axis,limit] of Object.entries(FACE_ADJUSTMENT_LIMITS)){
      const key=kind+axis,label=document.createElement('label'),name=document.createElement('span'),output=document.createElement('output'),input=document.createElement('input');
      name.textContent=names[axis];input.type='range';input.min=limit.min;input.max=limit.max;input.step=limit.step;
      input.setAttribute('aria-label',`${labels[kind]} ${names[axis].toLowerCase()}`);input.id=`golfer-${key}`;label.htmlFor=input.id;
      input.addEventListener('input',()=>onChange({...getStyle(),[key]:Number(input.value)}));
      label.append(name,input,output);field.append(label);controls.push({key,input,output,axis,limit});
    }
    const reset=document.createElement('button');reset.type='button';reset.textContent=`Reset ${labels[kind].toLowerCase()} size & position`;
    reset.addEventListener('click',()=>onChange({...getStyle(),...Object.fromEntries(Object.entries(FACE_ADJUSTMENT_LIMITS).map(([axis,limit])=>[kind+axis,limit.default]))}));
    field.append(reset);section.querySelector(`fieldset[data-feature="${kind}"]`).before(field);
  }
  return {refresh(style){
    for(const {key,input,output,axis,limit} of controls){
      const value=style[key]??limit.default;input.value=value;input.disabled=style[key.replace(/Size$|X$|Y$/,'')]==='none';
      output.value=axis==='Size'?`${Math.round(value*100)}%`:value===0?'Center':`${value>0?'+':''}${Math.round(value/limit.max*100)}`;
      input.setAttribute('aria-valuetext',output.value);
    }
  }};
}
