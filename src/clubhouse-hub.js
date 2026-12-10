import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loadTreePack } from './tree-pack.js';
import { createSceneryFromLayout } from './scenery.js';
import { readCharacterStyle, saveCharacterStyle } from './characters/character-style.js';
import { moveInClubhouse } from './clubhouse-movement.js';
import { createClubhouseAvatar } from './clubhouse-avatar.js';

const eyeIcon=kind=>kind==='round'?'<circle cx="22" cy="23" r="9" fill="ivory"/><circle cx="58" cy="23" r="9" fill="ivory"/><circle cx="23" cy="23" r="4"/><circle cx="57" cy="23" r="4"/>':`<path d="M13 25 Q22 ${kind==='smile'?7:21} 31 25 M49 25 Q58 ${kind==='smile'?7:21} 67 25" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`;
const mouthIcon=kind=>kind==='moustache'?'<path d="M40 22 C30 8 10 12 11 27 Q27 38 40 26 Q53 38 69 27 C70 12 50 8 40 22" fill="#eee3cf"/>':kind==='oh'?'<ellipse cx="40" cy="24" rx="7" ry="11"/>':kind==='grin'?'<path d="M21 17 Q40 27 59 17 Q56 40 40 38 Q24 40 21 17"/><path d="M25 20 Q40 27 55 20 L52 27 H28Z" fill="ivory"/>':'<path d="M21 18 Q40 44 59 18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>';
const svg=content=>`<svg viewBox="0 0 80 48" aria-hidden="true">${content}</svg>`;
const label=name=>name[0].toUpperCase()+name.slice(1);

function textTexture(text){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;
  const context=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const paint=()=>{context.clearRect(0,0,768,192);context.font='600 72px DynaPuff, sans-serif';context.textAlign='center';context.textBaseline='middle';context.fillStyle='#fff5d7';context.fillText(text,384,97,710);texture.needsUpdate=true;};
  paint();document.fonts?.ready.then(paint);return texture;
}
function labelPlane(parent,text,width,y,z=.12){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,width/4),new THREE.MeshBasicMaterial({map:textTexture(text),transparent:true,toneMapped:false,depthWrite:false}));
  mesh.position.set(0,y,z);parent.add(mesh);return mesh;
}

export function createClubhouseHub({scene,camera,canvas,person,sign,onPlay,onOptions,reducedMotion=false}){
  let storage;try{storage=localStorage;}catch{}
  let style=readCharacterStyle(storage),visible=false,wardrobe=false,category='eyes',transition=null,looking=false;
  const keys=new Set(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),targets=[];
  raycaster.far=3.25;
  const frame=new THREE.PerspectiveCamera(),savedPosition=new THREE.Vector3(),savedRotation=new THREE.Quaternion();
  let yaw=0,pitch=-.03,forest=null,focused=null;
  camera.position.set(0,1.65,7.5);camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);
  person.styling.apply(style);
  const avatar=createClubhouseAvatar(person.character,{reducedMotion});avatar.apply(style);scene.add(avatar.root);
  sign.position.set(-3.7,0,-3.5);
  const logoTexture=new THREE.TextureLoader().load(publicAsset('images/free-golf-logo.png'));logoTexture.colorSpace=THREE.SRGBColorSpace;
  const logoGeometry=new THREE.PlaneGeometry(4.55,4.55*760/1140),uv=logoGeometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(45+uv.getX(i)*1140)/1254,(1254-1045+uv.getY(i)*760)/1254);
  const logo=new THREE.Mesh(logoGeometry,new THREE.MeshBasicMaterial({map:logoTexture,transparent:true,depthWrite:false,toneMapped:false}));logo.name='Free Golf title on wooden board';logo.position.set(0,2.32,.15);sign.add(logo);
  const wood=new THREE.MeshStandardMaterial({color:'#765337',roughness:.95}),stone=new THREE.MeshStandardMaterial({color:'#d2c9a7',roughness:1});
  const platform=new THREE.Mesh(new THREE.CylinderGeometry(2.05,2.16,.16,32),stone);platform.position.set(3,.065,-1.5);platform.receiveShadow=true;scene.add(platform);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.02,.045,6,48),new THREE.MeshStandardMaterial({color:'#66856c',roughness:1}));ring.rotation.x=Math.PI/2;ring.position.set(3,.16,-1.5);scene.add(ring);
  const addTarget=(object,action)=>{object.userData.hubAction=action;targets.push(object);};
  function placard(text,x,z,action){
    const root=new THREE.Group();root.position.set(x,0,z);scene.add(root);
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.065,.085,1.25,8),wood);post.position.y=.6;post.castShadow=true;root.add(post);
    const board=new THREE.Mesh(new RoundedBoxGeometry(2.25,.64,.18,2,.055),wood);board.position.y=1.15;board.castShadow=true;root.add(board);
    labelPlane(root,text,2.08,1.15);addTarget(board,action);return root;
  }
  placard('PLAY GOLF',-3.7,-1.9,'play');placard('OPTIONS',-7.3,2.4,'options');
  placard('YOUR GOLFER',3,1.25,'customize');
  const categorySpots=[['eyes','EYES',1.1,-.2],['mouth','MOUTH',3,-3.35],['outfit','CLOTHES',4.9,-.2]];
  for(const [key,text,x,z] of categorySpots){
    const stand=new THREE.Group();stand.position.set(x,.20,z);scene.add(stand);
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(.36,.42,.35,16),wood);stand.add(drum);
    const badge=new THREE.Mesh(new THREE.SphereGeometry(.29,20,12),new THREE.MeshStandardMaterial({color:'#e7d5aa',roughness:.8}));badge.scale.set(1,.8,.3);badge.position.set(0,.36,.06);stand.add(badge);addTarget(badge,key);
    labelPlane(stand,text,.82,.0,.43);
    const icon=key==='eyes'?eyeIcon('round'):key==='mouth'?mouthIcon('smile'):'<path d="M27 11 17 17 23 30 29 26V42H51V26L57 30 63 17 53 11 46 16H34Z" fill="#64876b"/>';
    const image=new Image();image.onload=()=>{const texture=new THREE.Texture(image);texture.needsUpdate=true;texture.colorSpace=THREE.SRGBColorSpace;const plane=new THREE.Mesh(new THREE.PlaneGeometry(.52,.32),new THREE.MeshBasicMaterial({map:texture,transparent:true,toneMapped:false}));plane.position.set(0,.36,.16);stand.add(plane);};
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 48" style="color:#253c2b">${icon}</svg>`);
  }
  person.root.traverse(node=>{if(node.isMesh)addTarget(node,'customize');});
  for(const [category,names] of Object.entries({eyes:['Left eye','Right eye'],mouth:['Custom mouth','Left moustache','Right moustache'],outfit:['Knitted vest','Shirt collar','Bow tie','Brown base'],details:['Hat','Left eyebrow','Right eyebrow']})){
    for(const name of names)person.parts[name]?.traverse(node=>{if(node.isMesh)node.userData.hubAction=category;});
  }
  // Reuse the supplied low-poly trees economically around a circular clearing.
  loadTreePack().then(pack=>{
    let seed=6193;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};const trees=[];
    for(const [radius,count] of [[15.5,26],[22,34],[29,36]])for(let i=0;i<count;i++){
      const angle=i/count*Math.PI*2+random()*.09,scale=.77+random()*.55;
      trees.push({x:Math.sin(angle)*(radius+random()),z:Math.cos(angle)*(radius+random()),y:0,scale,
        species:i%3===0?'oak':i%3===1?'pine':'birch',seed:random(),rotation:random()*Math.PI*2,kind:'tree',radius:.2*scale,trunkHeight:6*scale});
    }
    forest=createSceneryFromLayout({trees,rocks:[]},pack);forest.name='Woods surrounding the clubhouse circle';scene.add(forest);
  }).catch(error=>console.warn('Clubhouse trees unavailable',error));

  const ui=document.createElement('div');ui.id='clubhouse-hud';ui.hidden=true;
  ui.innerHTML=`<div class="hub-shortcuts"><button data-hub="play">Play golf</button><button data-hub="customize">Your golfer</button><button data-hub="options" aria-label="Clubhouse options">⚙</button></div>
    <span class="hub-reticle" aria-hidden="true"></span><p class="hub-interact" role="status" hidden></p>
    <p class="hub-walk-hint">Click to enter · WASD walk · E interact</p>
    <section class="wardrobe-panel" aria-label="Character customization" hidden><header><h2>Your golfer</h2><button data-hub="close" aria-label="Close customization">×</button></header>
    <nav aria-label="Customization categories"><button data-category="eyes">Eyes</button><button data-category="mouth">Mouth</button><button data-category="outfit">Clothes</button><button data-category="details">Details</button></nav>
    <div class="wardrobe-choices"></div><footer><button data-hub="rotate-left" aria-label="Rotate golfer left">↶</button><span class="wardrobe-save" role="status">Saved automatically</span><button data-hub="rotate-right" aria-label="Rotate golfer right">↷</button></footer><button class="wardrobe-done" data-hub="close">Done</button></section>`;
  document.body.append(ui);const panel=ui.querySelector('.wardrobe-panel'),choices=ui.querySelector('.wardrobe-choices');
  const prompt=ui.querySelector('.hub-interact'),hint=ui.querySelector('.hub-walk-hint');
  const enabled=()=>visible&&!document.querySelector('dialog[open]');
  const captured=()=>document.pointerLockElement===canvas;
  const releaseMouse=()=>{looking=false;keys.clear();if(captured())document.exitPointerLock();};
  const fallbackLook=()=>{if(visible)hint.textContent='WASD walk · Hold RMB to look · E interact';};
  const captureMouse=()=>{
    if(!enabled()||wardrobe||transition||captured())return;
    // Right-button look remains available if this browser denies capture.
    if(typeof canvas.requestPointerLock!=='function'){fallbackLook();return;}
    try{canvas.requestPointerLock()?.catch(fallbackLook);}catch{fallbackLook();}
  };
  function updateFocus(){
    focused=null;
    if(enabled()&&!wardrobe&&!transition){
      camera.updateMatrixWorld();scene.updateMatrixWorld();pointer.set(0,0);raycaster.setFromCamera(pointer,camera);
      const hit=raycaster.intersectObjects(targets,false)[0];
      if(hit&&hit.distance<=3.25)focused=hit.object.userData.hubAction;
    }
    prompt.hidden=!focused;ui.classList.toggle('has-target',!!focused);
    const names={play:'Play golf',options:'Options',customize:'Your golfer',eyes:'Change eyes',mouth:'Change mouth',outfit:'Change clothes'};
    const text=focused?`E · ${names[focused]}`:'';
    if(prompt.textContent!==text)prompt.textContent=text;
  }
  const render=()=>{
    ui.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.category===category)));
    const option=(key,value,content)=>`<button class="style-option" data-style="${key}" data-value="${value}" aria-label="${label(value)} ${key}" aria-pressed="${style[key]===value}">${content}<span>${label(value)}</span></button>`;
    if(category==='eyes')choices.innerHTML=['smile','round','sleepy'].map(v=>option('eyes',v,svg(eyeIcon(v)))).join('');
    if(category==='mouth')choices.innerHTML=['moustache','smile','grin','oh'].map(v=>option('mouth',v,svg(mouthIcon(v)))).join('');
    if(category==='outfit')choices.innerHTML=Object.entries({cream:'#e8cca1',forest:'#4f8058',red:'#bd6658',blue:'#6795b4'}).map(([v,c])=>option('outfit',v,svg(`<path d="M27 6 15 15 23 29 29 25V44H51V25L57 29 65 15 53 6 45 12H35Z" fill="${c}"/><path d="m29 8 11 14 11-14" fill="none" stroke="#f9efd8" stroke-width="3"/>`))).join('');
    if(category==='details')choices.innerHTML=`<p class="choice-label">Skin</p>${Object.entries({peach:'#efb285',tan:'#c99162',brown:'#8d5c40'}).map(([v,c])=>option('skin',v,`<i style="--swatch:${c}"></i>`)).join('')}<p class="choice-label">Hair</p>${Object.entries({ivory:'#f2e9e5',brown:'#60422d',black:'#33312b'}).map(([v,c])=>option('hair',v,`<i style="--swatch:${c}"></i>`)).join('')}<button class="cap-option" data-hub="hat" aria-pressed="${style.hat}">Flat cap ${style.hat?'on':'off'}</button>`;
  };
  function tweenTo(position,quaternion){transition={from:camera.position.clone(),rotation:camera.quaternion.clone(),to:position.clone(),target:quaternion.clone(),time:0};keys.clear();}
  function customize(tab='eyes'){
    releaseMouse();
    category=['eyes','mouth','outfit','details'].includes(tab)?tab:'eyes';
    if(!wardrobe){savedPosition.copy(camera.position);savedRotation.copy(camera.quaternion);wardrobe=true;frame.position.set(3,1.35,3.25);frame.lookAt(3.68,1.35,-1.5);tweenTo(frame.position,frame.quaternion);}
    panel.hidden=false;ui.classList.add('customizing');render();
  }
  function close(){if(!wardrobe)return;wardrobe=false;panel.hidden=true;ui.classList.remove('customizing');tweenTo(savedPosition,savedRotation);yaw=new THREE.Euler().setFromQuaternion(savedRotation,'YXZ').y;pitch=new THREE.Euler().setFromQuaternion(savedRotation,'YXZ').x;}
  function action(name){
    if(name==='play')onPlay();else if(name==='options'){releaseMouse();onOptions();}else if(name==='close')close();
    else if(name==='rotate-left')person.root.rotation.y-=.4;else if(name==='rotate-right')person.root.rotation.y+=.4;
    else if(name==='hat'){style.hat=!style.hat;change();}else customize(name);
  }
  function change(){person.styling.apply(style);avatar.apply(style);const saved=saveCharacterStyle(storage,style);ui.querySelector('.wardrobe-save').textContent=saved?'Saved automatically':'Preview';render();}
  ui.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.hub)action(button.dataset.hub);
    else if(button.dataset.category){category=button.dataset.category;render();}
    else if(button.dataset.style){style[button.dataset.style]=button.dataset.value;change();}
  });
  canvas.addEventListener('click',()=>{
    if(!enabled()||wardrobe||transition)return;
    if(!captured()){captureMouse();return;}
    updateFocus();if(focused)action(focused);
  });
  canvas.addEventListener('mousedown',event=>{if(enabled()&&event.button===2)looking=true;});
  document.addEventListener('mouseup',()=>{looking=false;});
  document.addEventListener('mousemove',event=>{
    if(!enabled()||(!looking&&!captured())||transition)return;
    if(wardrobe){person.root.rotation.y+=event.movementX*.008;return;}
    yaw-=event.movementX*.0024;pitch=THREE.MathUtils.clamp(pitch-event.movementY*.0024,-1.4,1.15);camera.rotation.set(pitch,yaw,0);
  });
  document.addEventListener('keydown',event=>{
    if(!enabled())return;
    if(event.code==='Escape'&&wardrobe){event.preventDefault();close();return;}
    if(event.code==='KeyE'&&!wardrobe&&!transition&&!event.repeat){event.preventDefault();event.stopImmediatePropagation();updateFocus();if(focused)action(focused);return;}
    if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(event.code)){event.preventDefault();keys.add(event.code);}
  });
  document.addEventListener('keyup',event=>keys.delete(event.code));window.addEventListener('blur',()=>{keys.clear();looking=false;});
  document.addEventListener('pointerlockchange',()=>{
    keys.clear();ui.classList.toggle('mouse-captured',visible&&captured());
    hint.textContent=captured()?'WASD walk · E interact · Esc cursor':'Click to enter · WASD walk · E interact';
  });
  document.addEventListener('pointerlockerror',fallbackLook);
  return {setVisible(value){
    visible=value;ui.hidden=!value;keys.clear();looking=false;
    if(!value){
      if(wardrobe)close();
      if(transition){camera.position.copy(transition.to);camera.quaternion.copy(transition.target);transition=null;}
    }
  },resize(){},update(dt){
    let moving=false;
    if(enabled()){
      if(transition){transition.time+=dt;const t=Math.min(1,transition.time/.55),ease=t*t*(3-2*t);camera.position.lerpVectors(transition.from,transition.to,ease);camera.quaternion.slerpQuaternions(transition.rotation,transition.target,ease);if(t===1)transition=null;}
      else if(!wardrobe)moving=moveInClubhouse(camera.position,yaw,keys,dt);
    }
    avatar.update(camera.position,yaw,dt,moving,visible&&!wardrobe&&!transition);
    updateFocus();
    forest?.userData.updateFoliage(camera,dt);
  }};
}
