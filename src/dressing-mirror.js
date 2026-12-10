import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EYE_HEIGHT } from './club-pose.js';
import { DEFAULT_STICK_STYLE, STICK_STYLE_OPTIONS, saveStickStyle } from './characters/stick-style.js';
import { mirrorPlacement, nearDressingMirror } from './mirror-placement.js';
import { createMirrorView } from './mirror-view.js';
import { createMirrorScenery } from './mirror-scenery.js';
import './dressing-mirror.css';
function roundedRectangle(width,height,radius){
  const x=-width/2,y=-height/2,w=width,h=height,r=radius,s=new THREE.Shape();
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;
}
export function createDressingMirror({scene,sign,terrain,player,camera,avatar,storage,onOpen,onClose}){
  const root=new THREE.Group();root.name='Customization mirror';
  const placement=mirrorPlacement(sign,terrain);root.position.copy(placement.position);root.quaternion.copy(placement.quaternion);scene.add(root);
  const wood=new THREE.MeshStandardMaterial({color:'#9e754b',roughness:.9});
  const outline=roundedRectangle(1.48,2.5,.17),opening=roundedRectangle(1.23,2.24,.12);
  outline.holes.push(new THREE.Path(opening.getPoints(10).reverse()));
  const frame=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.13,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,curveSegments:8}),wood);
  frame.position.set(0,1.3,-.06);frame.castShadow=frame.receiveShadow=true;root.add(frame);
  for(const x of [-.52,.52]){
    const foot=new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,.32,8),wood);foot.position.set(x,.16,-.03);foot.castShadow=true;root.add(foot);
    for(const y of [.16,2.44]){
      const screw=new THREE.Mesh(new THREE.SphereGeometry(.018,8,6),new THREE.MeshStandardMaterial({color:'#d5bd8a',metalness:.5,roughness:.6}));screw.position.set(x,y,.095);root.add(screw);
    }
  }
  const glassGeometry=new THREE.ShapeGeometry(opening,16);
  const glass=new THREE.Mesh(glassGeometry,new THREE.MeshBasicMaterial({color:'#789a98'}));glass.position.set(0,1.3,.015);root.add(glass);
  const reflection=new Reflector(glassGeometry,{color:new THREE.Color(.5,.5,.5),textureWidth:128,textureHeight:128,multisample:0,clipBias:.004});
  reflection.position.copy(glass.position);root.add(reflection);
  const mirrorView=createMirrorView(reflection),mirrorScenery=createMirrorScenery(scene),renderSize=new THREE.Vector2();
  const reflect=reflection.onBeforeRender;
  reflection.onBeforeRender=function(renderer,world,view,...args){
    renderer.getSize(renderSize);
    const reflectedView=mirrorView.prepare(view,renderSize.x,renderSize.y,renderer.getPixelRatio(),renderer.capabilities.maxTextureSize);
    if(!reflectedView)return;
    // The local body is hidden from the player's eyes, but belongs in a mirror.
    const changed=[],seen=new Set();
    for(const object of [avatar.body,avatar.bag?.root])object?.traverse(node=>{
      if(!node.isMesh)return;
      for(const material of Array.isArray(node.material)?node.material:[node.material]){
        if(seen.has(material))continue;seen.add(material);
        changed.push([material,material.colorWrite,material.depthWrite]);material.colorWrite=material.depthWrite=true;
      }
    });
    glass.visible=false;
    try{mirrorScenery.render(()=>reflect.call(this,renderer,world,reflectedView,...args));}finally{
      glass.visible=!reflection.visible;
      for(const [material,color,depth] of changed){material.colorWrite=color;material.depthWrite=depth;}
    }
  };
  const fill=new THREE.PointLight('#fff2d9',5,5,2);fill.position.set(0,2.25,1.4);fill.visible=false;root.add(fill);
  const prompt=document.createElement('button');prompt.id='mirror-prompt';prompt.type='button';prompt.textContent='E · Customize';prompt.hidden=true;document.body.append(prompt);
  const panel=document.createElement('section');panel.id='mirror-editor';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Customize your golfer');
  panel.innerHTML='<h2>Your golfer</h2><div class="mirror-tabs"><button type="button" data-tab="face" aria-pressed="true">Face</button><button type="button" data-tab="outfit" aria-pressed="false">Outfit</button></div><div data-section="face"></div><div data-section="outfit" hidden></div><button type="button" class="mirror-done">Done</button><button type="button" class="mirror-reset">Reset look</button>';
  document.body.append(panel);
  const labels={eyes:'Eyes',mouth:'Mouth',skin:'Head color',outfit:'Shirt',shirt:'Shirt color',pants:'Leg color',hat:'Hat'};
  const names={none:'None',round:'Round',happy:'Happy',sleepy:'Sleepy',smile:'Smile',grin:'Grin',oh:'Surprised',plain:'Plain',polo:'Polo',striped:'Striped',black:'Black',forest:'Forest',blue:'Blue',red:'Red',cream:'Cream',fair:'Fair',peach:'Peach',tan:'Tan',brown:'Brown',deepBrown:'Deep brown',darkBrown:'Dark brown',cap:'Golf cap'};
  const controls=new Map();
  for(const key of ['eyes','mouth','skin','outfit','shirt','pants','hat']){
    const label=document.createElement('label');label.append(labels[key]);const select=document.createElement('select');select.setAttribute('aria-label',labels[key]);
    for(const value of STICK_STYLE_OPTIONS[key])select.add(new Option(names[value],value));
    select.value=avatar.styling.style[key];controls.set(key,select);label.append(select);
    panel.querySelector(`[data-section="${['eyes','mouth','skin'].includes(key)?'face':'outfit'}"]`).append(label);
    select.addEventListener('change',()=>{avatar.styling.apply({...avatar.styling.style,[key]:select.value});saveStickStyle(storage,avatar.styling.style);mirrorView.invalidate();});
  }
  for(const button of panel.querySelectorAll('[data-tab]'))button.addEventListener('click',()=>{
    for(const tab of panel.querySelectorAll('[data-tab]'))tab.setAttribute('aria-pressed',String(tab===button));
    for(const section of panel.querySelectorAll('[data-section]'))section.hidden=section.dataset.section!==button.dataset.tab;
  });
  panel.querySelector('.mirror-reset').addEventListener('click',()=>{
    avatar.styling.apply(DEFAULT_STICK_STYLE);saveStickStyle(storage,avatar.styling.style);
    mirrorView.invalidate();
    for(const [key,select] of controls)select.value=avatar.styling.style[key];
  });
  let opened=false,eligible=false,saved=null,elapsed=0;
  const targetPosition=new THREE.Vector3(),targetRotation=new THREE.Quaternion(),targetCamera=new THREE.Quaternion();
  const target=new THREE.Vector3(),worldPosition=new THREE.Vector3(),localPosition=new THREE.Vector3(),standingEye=new THREE.Vector3(0,EYE_HEIGHT,0);
  function open(){
    if(opened||!eligible)return false;
    opened=true;mirrorView.invalidate();onOpen();
    saved={position:player.position.clone(),rotation:player.quaternion.clone(),eye:camera.position.clone(),view:camera.quaternion.clone()};
    root.updateWorldMatrix(true,false);targetPosition.copy(root.localToWorld(new THREE.Vector3(0,0,1.75)));targetPosition.y=terrain.height(targetPosition.x,targetPosition.z);
    targetRotation.copy(root.quaternion);
    target.copy(root.localToWorld(new THREE.Vector3(.48,1.28,0)));
    const eye=targetPosition.clone().add(new THREE.Vector3(0,EYE_HEIGHT,0));
    targetCamera.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye,target,new THREE.Vector3(0,1,0))).premultiply(targetRotation.clone().invert());
    elapsed=0;panel.hidden=false;prompt.hidden=true;fill.visible=true;document.body.classList.add('customizing');
    controls.get('eyes').focus({preventScroll:true});return true;
  }
  function close(){
    if(!opened)return;
    opened=false;panel.hidden=true;fill.visible=false;document.body.classList.remove('customizing');
    player.position.copy(saved.position);player.quaternion.copy(saved.rotation);camera.position.copy(saved.eye);camera.quaternion.copy(saved.view);onClose();
  }
  prompt.addEventListener('click',open);panel.querySelector('.mirror-done').addEventListener('click',close);
  document.addEventListener('keydown',event=>{
    if(!opened)return;
    if(event.code==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();}
    if(event.code==='Tab'){
      const items=[...panel.querySelectorAll('button,select')].filter(element=>!element.closest('[hidden]'));
      const index=items.indexOf(document.activeElement),next=event.shiftKey?(index+items.length-1)%items.length:(index+1)%items.length;
      event.preventDefault();items[next].focus();
    }
  });
  return {root,reflection,panel,prompt,get isOpen(){return opened;},open,close,update(dt,enabled){
    player.getWorldPosition(worldPosition);eligible=enabled&&nearDressingMirror(root,worldPosition);
    prompt.hidden=opened||!eligible;
    localPosition.copy(worldPosition);root.worldToLocal(localPosition);
    const visible=(opened||localPosition.length()<4.5)&&localPosition.z>0;
    if(visible&&!reflection.visible)mirrorView.invalidate();
    reflection.visible=visible;glass.visible=!reflection.visible;
    if(opened){
      elapsed+=dt;const t=THREE.MathUtils.smoothstep(elapsed,0,.35);
      player.position.lerpVectors(saved.position,targetPosition,t);player.quaternion.slerpQuaternions(saved.rotation,targetRotation,t);
      camera.position.lerpVectors(saved.eye,standingEye,t);camera.quaternion.slerpQuaternions(saved.view,targetCamera,t);
      avatar.character.updateLocomotion(dt,{});player.updateMatrixWorld(true);
    }
  }};
}
