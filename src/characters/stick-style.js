import { createStickClothing } from './stick-clothing.js';
import { createStickFace } from './stick-face.js';
import { FACE_CATALOGS } from './face-expressions.js';
import { createGolferHeadAccessories } from './golfer-head-accessories.js';
import { GOLFER_HAT_STYLES, GOLFER_HAT_COLORS } from './golfer-hats.js';
import { DEFAULT_FACE_ADJUSTMENTS, cleanFaceAdjustments } from './face-adjustments.js';
import { GOLFER_EYE_COLORS } from './eye-colors.js';
import { CLOTH_PATTERNS, SHIRT_CUTS, SHORTS_CUTS, GOLFER_CLOTH_COLORS } from './cloth-material-detail.js';

export const STICK_STYLE_KEY='free-golf-stick-style-v1';
export const STICK_SKIN_COLORS={fair:'#f0cfb1',peach:'#e1ad83',tan:'#be8a60',brown:'#85583f',deepBrown:'#61412f',darkBrown:'#402c23'};
export const STICK_STYLE_OPTIONS={...Object.fromEntries(Object.entries(FACE_CATALOGS).map(([kind,catalog])=>[kind,Object.keys(catalog)])),eyeColor:Object.keys(GOLFER_EYE_COLORS),outfit:SHIRT_CUTS,shirtPattern:CLOTH_PATTERNS,pantsStyle:SHORTS_CUTS,shortsPattern:['solid','checks','dots'],skin:Object.keys(STICK_SKIN_COLORS),shirt:['black','forest','blue','red','cream',...Object.keys(GOLFER_CLOTH_COLORS)],pants:['black','forest','blue','cream',...Object.keys(GOLFER_CLOTH_COLORS)],hat:GOLFER_HAT_STYLES,hatColor:Object.keys(GOLFER_HAT_COLORS)};
export const DEFAULT_STICK_STYLE={eyes:'round',eyeColor:'dark',mouth:'smile',brows:'none',nose:'none',detail:'none',outfit:'plain',shirtPattern:'solid',pantsStyle:'classic',shortsPattern:'solid',skin:'tan',shirt:'black',pants:'black',hat:'none',hatColor:'cream',...DEFAULT_FACE_ADJUSTMENTS};
export function cleanStickStyle(value){
  const style={...DEFAULT_STICK_STYLE};
  for(const [key,options] of Object.entries(STICK_STYLE_OPTIONS))if(options.includes(value?.[key]))style[key]=value[key];
  return {...style,...cleanFaceAdjustments(value)};
}
export function readStickStyle(storage){try{return cleanStickStyle(JSON.parse(storage?.getItem(STICK_STYLE_KEY)??'{}'));}catch{return cleanStickStyle();}}
export function saveStickStyle(storage,style){try{storage?.setItem(STICK_STYLE_KEY,JSON.stringify(cleanStickStyle(style)));}catch{}}

export function createStickStyling(character){
  const {body,head}=character.parts;
  const colors={black:'#050607',forest:'#487b56',blue:'#497d9d',red:'#b94944',cream:'#d7caa5',...GOLFER_CLOTH_COLORS,...STICK_SKIN_COLORS};
  body.material=body.material.clone();
  const clothing=createStickClothing(character);
  head.material=head.material.clone();
  const accessories=createGolferHeadAccessories(head);character.headAccessories=accessories;
  const face=createStickFace(head);character.face=face;
  const move=character.updateLocomotion;
  character.updateLocomotion=(dt,movement={})=>{move(dt,movement);face.update(dt,movement);};
  let current=cleanStickStyle();
  return {get style(){return {...current};},update:face.update,apply(value){
    current=cleanStickStyle(value);head.material.color.set(colors[current.skin]);
    clothing.apply(current,colors);
    face.apply(current);
    accessories.apply(current);
    return {...current};
  }};
}
