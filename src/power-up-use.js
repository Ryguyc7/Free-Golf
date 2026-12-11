import * as THREE from 'three';
import {POWER_UPS} from './power-ups.js';
import {createPowerUpModel} from './power-up-stand.js';

export const POWER_UP_USE={
  beer:{duration:1.9,caption:'Taking a sip…',kind:'drink'},
  coffee:{duration:1.6,caption:'Sipping coffee…',kind:'drink'},
  cigar:{duration:2.1,caption:'Taking a puff…',kind:'smoke'},
  cigarette:{duration:1.8,caption:'Taking a puff…',kind:'smoke'},
  weed:{duration:2.2,caption:'Taking a puff…',kind:'smoke'},
  mushroom:{duration:1.65,caption:'Taking a bite…',kind:'bite'},
};
const smooth=x=>{const t=THREE.MathUtils.clamp(x,0,1);return t*t*(3-2*t);};
export const MOUTH_SMOKE_VIEW={position:[.075,-.18,-.20],rotation:[0,Math.PI/2-.55,-.10],scale:.75};
const mouthHeldPoses=Object.fromEntries(['cigar','cigarette'].map(id=>{
  const length=id==='cigar'?.215:.20,radius=id==='cigar'?.022:.0125;
  const p=new THREE.Vector3(length/2,-radius-.004,0).multiplyScalar(MOUTH_SMOKE_VIEW.scale)
    .applyEuler(new THREE.Euler(...MOUTH_SMOKE_VIEW.rotation)).add(new THREE.Vector3(...MOUTH_SMOKE_VIEW.position));
  return [id,{x:p.x,y:p.y,z:p.z,rx:MOUTH_SMOKE_VIEW.rotation[0],ry:MOUTH_SMOKE_VIEW.rotation[1],rz:MOUTH_SMOKE_VIEW.rotation[2],scale:MOUTH_SMOKE_VIEW.scale}];
}));

export function powerUpUsePose(id,elapsed,{reducedMotion=false}={}){
  if(!Object.hasOwn(POWER_UP_USE,id))return null;const use=POWER_UP_USE[id];
  const t=THREE.MathUtils.clamp(elapsed/use.duration,0,1),rise=smooth(t/.25),lower=mouthHeldPoses[id]?0:smooth((t-.70)/.30),hold=rise*(1-lower);
  const drink=use.kind==='drink',bite=use.kind==='bite';
  if(reducedMotion)return {t,visible:elapsed>=0&&t<1,x:.20,y:-.34,z:-.46,rx:0,ry:0,rz:0,scale:1.1,contact:0,opacity:smooth(t/.15)*(1-smooth((t-.8)/.2))};
  const contact=smooth((t-.27)/.15)*(1-smooth((t-.61)/.12));
  const pose={t,visible:elapsed>=0&&t<1,x:THREE.MathUtils.lerp(.28,drink?.07:.11,hold),
    y:THREE.MathUtils.lerp(-.59,drink?-.24:bite?-.19:-.12,hold),z:THREE.MathUtils.lerp(-.50,drink?-.32:-.30,hold),
    rx:drink?contact*.95:bite?contact*.32:0,ry:use.kind==='smoke'?hold*1.05:hold*-.18,
    rz:drink?-.10*hold:hold*.22,scale:1.25*(bite?1-.18*smooth((t-.48)/.1):1),contact};
  // Finish in exactly the persistent mouth pose instead of lowering the prop.
  if(mouthHeldPoses[id])for(const key of ['x','y','z','rx','ry','rz','scale'])pose[key]=THREE.MathUtils.lerp(pose[key],mouthHeldPoses[id][key],smooth((t-.70)/.30));
  return pose;
}

export function smokeTexture(){
  const size=32,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const radius=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1),alpha=Math.max(0,1-radius),i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(alpha*alpha*255);
  }
  const texture=new THREE.DataTexture(data,size,size);texture.needsUpdate=true;return texture;
}
function rolledWeed(){
  const root=new THREE.Group();root.name='Rolled weed power-up';
  const paper=new THREE.Mesh(new THREE.CylinderGeometry(.011,.007,.17,9),new THREE.MeshStandardMaterial({color:'#d7c9a6',roughness:1}));paper.rotation.z=Math.PI/2;root.add(paper);
  const tip=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.008,8),new THREE.MeshStandardMaterial({color:'#66533c',roughness:1}));tip.rotation.z=Math.PI/2;tip.position.x=.086;root.add(tip);return root;
}

export function createPowerUpUseAnimation(camera,{reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false}={}){
  const root=new THREE.Group();root.name='Power-up use animation';root.visible=false;camera.add(root);
  const itemRoot=new THREE.Group();itemRoot.name='Power-up held item';root.add(itemRoot);
  // A temporary light changes NUM_POINT_LIGHTS for the entire course and
  // recompiles its lit materials at use/finish. Existing light + emissive fill
  // keep the prop readable without changing the scene's lighting layout.
  const texture=smokeTexture(),puffs=Array.from({length:10},()=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color:'#d9d2bc',transparent:true,opacity:0,depthTest:false,depthWrite:false,toneMapped:false}));
    sprite.renderOrder=905;sprite.visible=false;root.add(sprite);return sprite;
  });
  const crumbGeometry=new THREE.IcosahedronGeometry(.006,0),crumbMaterial=new THREE.MeshBasicMaterial({color:'#e3cca1',transparent:true,depthTest:false,depthWrite:false});
  const crumbs=Array.from({length:6},()=>{const mesh=new THREE.Mesh(crumbGeometry,crumbMaterial);mesh.renderOrder=906;mesh.visible=false;root.add(mesh);return mesh;});
  // Build once during loading and retain the GPU resources between uses.
  const items=new Map(Object.keys(POWER_UP_USE).map(nextId=>{
    const model=nextId==='weed'?rolledWeed():createPowerUpModel(nextId),embers=[];
    model.traverse(part=>{if(part.isMesh){
      part.castShadow=part.receiveShadow=false;part.renderOrder=904;
      part.material.depthTest=part.material.depthWrite=false;
      part.material.emissive?.set(POWER_UPS[nextId].color);part.material.emissiveIntensity=.08;
      if(reducedMotion)part.material.transparent=true;
      if(POWER_UP_USE[nextId].kind==='smoke'&&part.geometry.parameters.height===.008){part.material.emissive.set('#d88342');embers.push(part.material);}
    }});
    return [nextId,{model,embers}];
  }));
  let id=null,elapsed=0,item=null,embers=[];
  function releaseItem(){item?.removeFromParent();item=null;embers=[];}
  const animation={root,get active(){return id!==null;},get caption(){return POWER_UP_USE[id]?.caption??'';},get progress(){return id?Math.min(1,elapsed/POWER_UP_USE[id].duration):0;},
    play(nextId){
      if(id||!items.has(nextId))return false;id=nextId;elapsed=0;releaseItem();
      ({model:item,embers}=items.get(nextId));itemRoot.add(item);
      animation.update(0);return true;
    },
    update(dt,{advance=true,visible=true}={}){
      if(!id){root.visible=false;return false;}
      if(advance&&Number.isFinite(dt)&&dt>0)elapsed+=dt;
      const use=POWER_UP_USE[id],pose=powerUpUsePose(id,elapsed,{reducedMotion});
      if(!pose.visible){animation.cancel();return true;}
      root.visible=visible;itemRoot.position.set(pose.x,pose.y,pose.z);itemRoot.rotation.set(pose.rx,pose.ry,pose.rz);itemRoot.scale.setScalar(pose.scale);
      if(reducedMotion)item.traverse(part=>{if(part.material)part.material.opacity=pose.opacity;});
      for(const material of embers)material.emissiveIntensity=.15+pose.contact*1.6;
      for(let i=0;i<puffs.length;i++){
        const puff=puffs[i],start=use.kind==='drink'?.25:.66,age=elapsed-start-i*.065;
        puff.visible=!reducedMotion&&id!=='beer'&&use.kind!=='bite'&&age>0&&age<1.0;
        if(puff.visible){
          const smoke=use.kind==='smoke';puff.position.set(.03+Math.sin(i*2.4+age*2)*.018-age*.055,-.08+age*.16,-.22-age*.09);
          puff.scale.setScalar((smoke?(id==='cigarette'?.03:.045):.023)+age*.12);puff.material.opacity=Math.sin(age*Math.PI)*(smoke?(id==='cigarette'?.17:.28):.18)*(1-smooth((pose.t-.75)/.25));
          puff.material.color.set(id==='weed'?'#b8c5a2':id==='cigarette'?'#dce4df':'#dfc9a7');
        }
      }
      const biteAge=elapsed-use.duration*.47;
      for(let i=0;i<crumbs.length;i++){
        const crumb=crumbs[i];crumb.visible=!reducedMotion&&use.kind==='bite'&&biteAge>0&&biteAge<.5;
        if(crumb.visible){crumb.position.set(.09+Math.sin(i*2.2)*biteAge*.16,-.11+.03*Math.cos(i)-biteAge*biteAge*.7,-.24-biteAge*.05);crumb.rotation.set(biteAge*3,i,biteAge*5);}
      }
      return false;
    },
    cancel(){id=null;root.visible=false;releaseItem();for(const puff of puffs)puff.visible=false;for(const crumb of crumbs)crumb.visible=false;},
    async warmup(prepareView){
      // Actual use poses upload the props, puff sprites and bite crumbs before
      // play starts, including materials absent from the world shelf.
      try{for(const nextId of items.keys()){
        animation.play(nextId);animation.update(POWER_UP_USE[nextId].duration*.6);
        await prepareView(nextId);animation.cancel();
      }}finally{animation.cancel();}
    },
    destroy(){
      animation.cancel();const resources=new Set();
      for(const {model} of items.values())model.traverse(part=>{if(part.geometry)resources.add(part.geometry);if(part.material)resources.add(part.material);});
      for(const resource of resources)resource.dispose();items.clear();
      for(const puff of puffs)puff.material.dispose();texture.dispose();crumbGeometry.dispose();crumbMaterial.dispose();root.removeFromParent();
    },
  };return animation;
}
