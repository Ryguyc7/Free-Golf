import { STICK_STYLE_OPTIONS, STICK_SKIN_COLORS, DEFAULT_STICK_STYLE, saveStickStyle } from './characters/stick-style.js';
import { GolferCustomizationView } from './golfer-customization-view.js';
import { FACE_CATALOGS, shuffledFaceStyle, expressionSvg } from './characters/face-expressions.js';
import { GOLFER_HAT_COLORS, hatSvg } from './characters/golfer-hats.js';
import { createFaceAdjustmentControls } from './face-adjustment-controls.js';
import { GOLFER_EYE_COLORS } from './characters/eye-colors.js';
import { GOLFER_CLOTH_COLORS } from './characters/cloth-material-detail.js';
import { CLOTHING_ITEMS, clothingItemId, selectClothingItem, clothingItemSvg } from './characters/clothing-items.js';
import './golfer-customization.css';

export function createGolferCustomization({scene,player,camera,avatar,storage,onOpen,onClose,onChange=()=>{},getPreviewPose=()=>null}){
  const view=new GolferCustomizationView({scene,player,camera,subjects:[avatar.body,avatar.bag.root]});
  const panel=document.createElement('section');panel.id='golfer-customization';panel.hidden=true;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Customize your golfer');
  panel.innerHTML=`<div class="golfer-editor"><header><small>MAKE IT YOURS</small><h1>Your golfer</h1></header>
    <div class="golfer-tabs" role="group" aria-label="Appearance categories"><button type="button" data-tab="face" aria-pressed="true">Face</button><button type="button" data-tab="outfit" aria-pressed="false">Outfit</button></div>
    <div class="golfer-options" data-section="face"></div><div class="golfer-options" data-section="outfit" hidden></div>
    <footer><button class="golfer-done" type="button">Done</button><button class="golfer-reset" type="button">Reset look</button><small>Changes saved automatically</small></footer></div>
    <div class="golfer-turn-area" role="region" aria-label="Drag to rotate golfer"></div>`;
  document.body.append(panel);
  const labels={eyes:'Eyes',eyeColor:'Eye color',mouth:'Mouth',brows:'Brows',nose:'Nose',detail:'Details',skin:'Skin color',outfit:'Shirt style',shirtPattern:'Shirt fabric',pantsStyle:'Shorts style',shortsPattern:'Shorts fabric',shirt:'Shirt color',pants:'Shorts color',hat:'Hats',hatColor:'Hat color'};
  const names={none:'None',round:'Round',happy:'Happy',sleepy:'Sleepy',smile:'Smile',grin:'Grin',oh:'Surprised',plain:'Plain',polo:'Polo',striped:'Striped',black:'Black',forest:'Forest',blue:'Blue',red:'Red',cream:'Cream',fair:'Fair',peach:'Peach',tan:'Tan',brown:'Brown',deepBrown:'Deep brown',darkBrown:'Dark brown',cap:'Golf cap'};
  Object.assign(names,{cuffed:'Cuffed crew',camp:'Pocket polo',classic:'Classic fly',rolled:'Rolled cuffs',chino:'Pocket chinos',solid:'Solid',stripes:'Soft stripes',checks:'Soft checks',argyle:'Argyle',leaves:'Leaf print',dots:'Dotted weave',sage:'Sage',ochre:'Ochre',clay:'Clay'});
  labels.shirtItem='Shirts';labels.shortsItem='Shorts';
  labels.hat='Hats';labels.hatColor='Hat color';
  Object.assign(names,{bucket:'Bucket hat',beanie:'Knit beanie',visor:'Sun visor',charcoal:'Charcoal'});
  const colors={black:'#161c1a',forest:'#487b56',blue:'#497d9d',red:'#b94944',cream:'#d7caa5',...GOLFER_CLOTH_COLORS,...STICK_SKIN_COLORS};
  const controls=[];
  const faceSection=panel.querySelector('[data-section="face"]'),faceTabs=document.createElement('div');
  faceTabs.className='golfer-face-tabs';faceTabs.setAttribute('role','group');faceTabs.setAttribute('aria-label','Face features');
  for(const [id,label] of [['eyes','Eyes'],['mouth','Mouth'],['brows','Brows'],['nose','Nose'],['detail','Details'],['skin','Skin']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.feature=id;button.setAttribute('aria-pressed',String(id==='eyes'));faceTabs.append(button);
    button.addEventListener('click',()=>{
      for(const tab of faceTabs.querySelectorAll('button'))tab.setAttribute('aria-pressed',String(tab===button));
      for(const field of faceSection.querySelectorAll('fieldset'))field.hidden=field.dataset.feature!==id;
      faceSection.scrollTop=0;
    });
  }
  faceSection.append(faceTabs);
  let previewSkin,previewEyeColor,adjustments;
  function refresh(){
    const style=avatar.styling.style,previewChanged=previewSkin!==style.skin||previewEyeColor!==style.eyeColor;
    for(const {key,value,button} of controls){
      const kind=key==='shirtItem'?'shirt':key==='shortsItem'?'shorts':null;
      if(kind){
        const equipped=clothingItemId(kind,style),current=value==='current';
        button.hidden=current&&equipped!==null;
        button.setAttribute('aria-pressed',String(current?equipped===null:equipped===value));
        const item=current?style:CLOTHING_ITEMS[kind][value],label=current?`Current ${kind==='shirt'?'shirt':'shorts'}`:item.label;
        button.innerHTML=clothingItemSvg(kind,value,item,colors[style[kind==='shirt'?'shirt':'pants']])+`<span>${label}</span>`;
        continue;
      }
      const pressed=String(style[key]===value);if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
      if(key==='hat')button.innerHTML=hatSvg(value,GOLFER_HAT_COLORS[style.hatColor])+`<span>${value==='none'?'No hat':names[value]}</span>`;
      if(previewChanged&&FACE_CATALOGS[key])button.querySelector('svg').outerHTML=expressionSvg(key,value,{skin:STICK_SKIN_COLORS[style.skin],eyeColor:style.eyeColor,lightInk:['deepBrown','darkBrown'].includes(style.skin)});
    }
    previewSkin=style.skin;previewEyeColor=style.eyeColor;
    adjustments?.refresh(style);
  }
  function apply(style){avatar.styling.apply(style);saveStickStyle(storage,avatar.styling.style);onChange(avatar.styling.style);refresh();}
  const shuffle=document.createElement('button');shuffle.type='button';shuffle.className='golfer-face-shuffle';
  shuffle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="8" cy="8" r="1.5"/><circle cx="16" cy="8" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="8" cy="16" r="1.5"/><circle cx="16" cy="16" r="1.5"/></g></svg>Shuffle face';
  shuffle.addEventListener('click',()=>apply(shuffledFaceStyle(avatar.styling.style)));faceSection.append(shuffle);
  const clothingKeys=new Set(['outfit','shirtPattern','pantsStyle','shortsPattern','shirt','pants']);
  const isFaceKey=key=>key in FACE_CATALOGS||key==='skin'||key==='eyeColor';
  const otherOptions=Object.entries(STICK_STYLE_OPTIONS).filter(([key])=>!clothingKeys.has(key));
  const options=[...otherOptions.filter(([key])=>isFaceKey(key)),
    ['shirtItem',['current',...Object.keys(CLOTHING_ITEMS.shirt)]],['shirt',STICK_STYLE_OPTIONS.shirt],
    ['shortsItem',['current',...Object.keys(CLOTHING_ITEMS.shorts)]],['pants',STICK_STYLE_OPTIONS.pants],
    ...otherOptions.filter(([key])=>!isFaceKey(key))];
  for(const [key,values] of options){
    const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=labels[key];group.append(legend);group.dataset.feature=key==='eyeColor'?'eyes':key;
    const isFace=key in FACE_CATALOGS||key==='skin'||key==='eyeColor';
    if(isFace&&key!=='eyes'&&key!=='eyeColor')group.hidden=true;
    const catalog=FACE_CATALOGS[key];
    const itemKind=key==='shirtItem'?'shirt':key==='shortsItem'?'shorts':null;
    if(itemKind||key==='hat')group.classList.add('golfer-clothing-grid');
    if(catalog){group.classList.add('golfer-expression-grid');legend.textContent=`${labels[key]} · ${values.length-1} styles`;}
    for(const value of values){
      const button=document.createElement('button');button.type='button';const item=itemKind?CLOTHING_ITEMS[itemKind][value]:null;
      const label=itemKind?(item?.label??`Current ${itemKind==='shirt'?'shirt':'shorts'}`):key==='hat'&&value==='none'?'No hat':catalog?.[value]?.label??names[value]??value[0].toUpperCase()+value.slice(1);button.textContent=label;button.setAttribute('aria-label',`${labels[key]}: ${label}`);
      if(itemKind||key==='hat')button.classList.add('golfer-clothing-item');
      if(catalog){button.innerHTML=expressionSvg(key,value)+`<span>${label}</span>`;button.classList.add('golfer-expression');}
      if(['skin','shirt','pants','hatColor','eyeColor'].includes(key)){button.classList.add('golfer-swatch');button.style.setProperty('--swatch',key==='eyeColor'?GOLFER_EYE_COLORS[value]:key==='hatColor'?GOLFER_HAT_COLORS[value]:colors[value]);}
      button.addEventListener('click',()=>apply(itemKind?selectClothingItem(itemKind,value,avatar.styling.style):{...avatar.styling.style,[key]:value}));group.append(button);controls.push({key,value,button});
    }
    if(key==='eyeColor'){group.classList.add('golfer-eye-colors');faceSection.insertBefore(group,faceSection.querySelector('fieldset[data-feature="eyes"]'));}
    else panel.querySelector(`[data-section="${isFace?'face':'outfit'}"]`).append(group);
  }
  adjustments=createFaceAdjustmentControls(faceSection,{getStyle:()=>avatar.styling.style,onChange:apply});
  for(const tab of panel.querySelectorAll('[data-tab]'))tab.addEventListener('click',()=>{
    for(const button of panel.querySelectorAll('[data-tab]'))button.setAttribute('aria-pressed',String(button===tab));
    for(const section of panel.querySelectorAll('[data-section]'))section.hidden=section.dataset.section!==tab.dataset.tab;
  });
  panel.querySelector('.golfer-reset').addEventListener('click',()=>apply(DEFAULT_STICK_STYLE));
  const done=panel.querySelector('.golfer-done');done.addEventListener('click',()=>view.close());
  const area=panel.querySelector('.golfer-turn-area');let pointer=null,lastX=0;
  area.addEventListener('pointerdown',event=>{if(event.button!==0)return;pointer=event.pointerId;lastX=event.clientX;area.setPointerCapture(pointer);area.classList.add('dragging');});
  area.addEventListener('pointermove',event=>{if(event.pointerId!==pointer)return;view.rotate((event.clientX-lastX)*.012);lastX=event.clientX;});
  const release=()=>{pointer=null;area.classList.remove('dragging');};area.addEventListener('lostpointercapture',release);area.addEventListener('pointerup',release);area.addEventListener('pointercancel',release);
  function keydown(event){
    if(!view.active)return;
    if(event.code==='Escape'){event.preventDefault();event.stopImmediatePropagation();view.close();}
    if((event.code==='ArrowLeft'||event.code==='ArrowRight')&&!event.target.matches('input[type="range"]')){event.preventDefault();view.rotate(event.code==='ArrowLeft'?-.2:.2);}
    if(event.code==='Tab'){
      const focusable=[...panel.querySelectorAll('button,input:not(:disabled)')].filter(button=>button.getClientRects().length);
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  }
  document.addEventListener('keydown',keydown,true);
  return {get active(){return view.active;},open({atGearRack=false}={}){
    if(view.active)return;
    onOpen();view.open(getPreviewPose({atGearRack})??{});panel.hidden=false;document.body.classList.add('customizing-golfer');refresh();done.focus({preventScroll:true});
  },update(dt){
    if(!view.active)return;
    if(view.update(dt)){panel.hidden=true;document.body.classList.remove('customizing-golfer');onClose();return;}
  },destroy(){view.destroy();panel.remove();document.body.classList.remove('customizing-golfer');document.removeEventListener('keydown',keydown,true);}};
}
