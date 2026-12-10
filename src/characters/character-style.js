import * as THREE from 'three';
import { gentlemanFaceZ as faceZ } from './gentleman-golfer.js';

export const CHARACTER_STYLE_KEY='free-golf-character-v1';
export const STYLE_OPTIONS={
  eyes:['smile','round','sleepy'],mouth:['moustache','smile','grin','oh'],
  outfit:['cream','forest','red','blue'],skin:['peach','tan','brown'],hair:['ivory','brown','black'],
};
export const DEFAULT_CHARACTER_STYLE={eyes:'smile',mouth:'moustache',outfit:'cream',skin:'peach',hair:'ivory',hat:false};
export function cleanCharacterStyle(value={}){
  const style={...DEFAULT_CHARACTER_STYLE};
  for(const [key,options] of Object.entries(STYLE_OPTIONS))if(options.includes(value?.[key]))style[key]=value[key];
  style.hat=value?.hat===true;return style;
}
export function readCharacterStyle(storage){try{return cleanCharacterStyle(JSON.parse(storage?.getItem(CHARACTER_STYLE_KEY)??'{}'));}catch{return {...DEFAULT_CHARACTER_STYLE};}}
export function saveCharacterStyle(storage,style){try{storage?.setItem(CHARACTER_STYLE_KEY,JSON.stringify(cleanCharacterStyle(style)));return !!storage;}catch{return false;}}

function sphere(parent,name,material,position,scale){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),material);mesh.name=name;mesh.position.fromArray(position);mesh.scale.fromArray(scale);
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function line(parent,name,points,material,radius=.017){
  const geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,radius,6,false),mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.castShadow=true;parent.add(mesh);return mesh;
}
export function createCharacterStyling(character){
  const {root,parts,materials}=character;
  const white=new THREE.MeshStandardMaterial({color:'#fff9ed',roughness:.7});
  const eyeVariants={smile:[],round:[],sleepy:[]};
  for(const side of [-1,1]){
    const label=side<0?'Left':'Right',eye=parts[`${label} eye`],x=side*.285,y=1.75,z=faceZ(x,y)+.034;
    eyeVariants.smile.push(eye.children[0]);
    const round=new THREE.Group();round.name=`${label} round eye`;eye.add(round);eyeVariants.round.push(round);
    sphere(round,'Eye white',white,[x,y,z],[.105,.115,.057]);
    sphere(round,'Pupil',materials.eyes,[x-side*.012,y-.006,z+.051],[.047,.056,.024]);
    sphere(round,'Eye highlight',white,[x-side*.012-.012,y+.014,z+.074],[.012,.014,.006]);
    const sleepy=new THREE.Group();sleepy.name=`${label} sleepy eye`;eye.add(sleepy);eyeVariants.sleepy.push(sleepy);
    line(sleepy,'Relaxed eyelid',[-1,0,1].map(t=>new THREE.Vector3(x+t*.087,y-.008-Math.abs(t)*.007,z+.008)),materials.eyes);
  }
  const mouth=new THREE.Group();mouth.name='Custom mouth';root.add(mouth);parts['Custom mouth']=mouth;
  const mouthVariants={};
  for(const name of ['smile','grin','oh']){const group=new THREE.Group();group.name=`${name} mouth`;mouth.add(group);mouthVariants[name]=group;}
  const smilePoints=Array.from({length:13},(_,i)=>{const t=i/12,x=(t-.5)*.30,y=1.50-.065*Math.sin(t*Math.PI);return new THREE.Vector3(x,y,faceZ(x,y)+.019);});
  line(mouthVariants.smile,'Curved smile',smilePoints,materials.eyes,.015);
  sphere(mouthVariants.grin,'Grinning mouth',materials.eyes,[0,1.48,faceZ(0,1.48)+.019],[.18,.075,.023]);
  sphere(mouthVariants.grin,'Grin teeth',white,[0,1.495,faceZ(0,1.495)+.040],[.148,.035,.011]);
  sphere(mouthVariants.oh,'Round mouth',materials.eyes,[0,1.48,faceZ(0,1.48)+.019],[.063,.079,.019]);
  const outfits={cream:['#ffffff','#ad2d21'],forest:['#4f8058','#d9b66b'],red:['#bd6658','#eee0b6'],blue:['#6795b4','#a72e39']};
  const skins={peach:'#efb285',tan:'#c99162',brown:'#8d5c40'},hairs={ivory:'#f2e9e5',brown:'#60422d',black:'#33312b'};
  return {apply(value){
    const style=cleanCharacterStyle(value);
    for(const [name,objects] of Object.entries(eyeVariants))for(const object of objects)object.visible=name===style.eyes;
    for(const side of ['Left','Right'])parts[`${side} moustache`].visible=style.mouth==='moustache';
    for(const [name,group] of Object.entries(mouthVariants))group.visible=name===style.mouth;
    materials.knit.color.set(outfits[style.outfit][0]);materials.red.color.set(outfits[style.outfit][1]);
    materials.skin.color.set(skins[style.skin]);materials.nose.color.copy(materials.skin.color).multiplyScalar(1.035);
    materials.hair.color.set(hairs[style.hair]);parts.Hat.visible=style.hat;
    root.userData.characterStyle={...style};return style;
  }};
}
