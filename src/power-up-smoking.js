import * as THREE from 'three';
import {createPowerUpModel} from './power-up-models.js';
import {smokeTexture,MOUTH_SMOKE_VIEW} from './power-up-use.js';

const IDS=['cigar','cigarette'];

// Follow the painted mouth, including the player's size/position adjustments.
export function smokingMouthAnchor(character,out=new THREE.Vector3()){
  const head=character.parts.head,radius=head.geometry.parameters.radius;
  const face=character.face,material=face?.materials.mouth;
  const mesh=face?.groups.mouth[face.style.mouth]?.children[0],bounds=mesh?.geometry.boundingBox;
  let x=bounds?(bounds.min.x+bounds.max.x)*.5+(bounds.max.x-bounds.min.x)*.23:.025;
  let y=bounds?(bounds.min.y+bounds.max.y)*.5:-.09;
  y=-.09+(y+.09)*(face?.uniforms.faceMouth.value??1);
  const offset=material?.userData.faceOffset?.value,adjustment=material?.userData.faceAdjustment?.uniforms;
  const size=adjustment?.faceFeatureSize.value??1,shift=adjustment?.faceFeatureOffset.value;
  x=(x+(offset?.x??0))*size+(shift?.x??0);
  y=(y+(offset?.y??0)+.09)*size-.09+(shift?.y??0);
  const distance=Math.hypot(x,y),limit=radius*.93;
  if(distance>limit){x*=limit/distance;y*=limit/distance;}
  return out.set(x,y,-Math.sqrt(radius*radius-x*x-y*y)-.0015);
}

export function createMouthSmoking({camera,character,reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false}){
  const texture=smokeTexture(),resources=new Set([texture]);
  const createView=firstPerson=>{
    const root=new THREE.Group();root.name=firstPerson?'First-person mouth smoke':'Golfer mouth smoke';root.visible=false;
    const models=new Map(IDS.map(id=>{
      const length=id==='cigar'?.215:.20,radius=id==='cigar'?.022:.0125;
      const mount=new THREE.Group(),model=createPowerUpModel(id),embers=[];
      mount.name=`Mouth-held ${id}`;mount.rotation.set(...(firstPerson?MOUTH_SMOKE_VIEW.rotation:[0,Math.PI/2-.20,-.10]));mount.scale.setScalar(firstPerson?MOUTH_SMOKE_VIEW.scale:.80);
      // The unlit mouth end is the mount's origin; the rest extends outward.
      model.position.set(length/2,-radius-.004,0);mount.add(model);root.add(mount);mount.visible=false;
      model.traverse(part=>{if(part.isMesh){
        part.castShadow=part.receiveShadow=false;
        part.material.depthTest=!firstPerson;part.material.depthWrite=!firstPerson;
        part.renderOrder=firstPerson?904:0;
        if(part.name==='Unlit soft ash tip'){part.material.emissive.set('#d88342');embers.push(part.material);}
        resources.add(part.geometry);resources.add(part.material);
      }});
      const tip=new THREE.Vector3(length,0,0).multiplyScalar(mount.scale.x).applyEuler(mount.rotation);
      return [id,{mount,tip,embers}];
    }));
    const puffs=Array.from({length:6},()=>{
      const material=new THREE.SpriteMaterial({map:texture,color:'#d7cdb7',transparent:true,opacity:0,depthTest:!firstPerson,depthWrite:false,toneMapped:false});
      const puff=new THREE.Sprite(material);puff.name='Mouth smoke wisp';puff.renderOrder=firstPerson?905:3;root.add(puff);resources.add(material);return puff;
    });
    if(firstPerson){root.position.set(...MOUTH_SMOKE_VIEW.position);camera.add(root);}else character.parts.head.add(root);
    return {root,models,puffs};
  };
  const view=createView(true),world=createView(false);
  const smoking={viewRoot:view.root,worldRoot:world.root,
    update({id=null,elapsed=0,firstPerson=true,character:target=character}={}){
      const valid=IDS.includes(id);
      if(world.root.parent!==target.parts.head)target.parts.head.add(world.root);
      smokingMouthAnchor(target,world.root.position);
      view.root.visible=valid&&firstPerson;world.root.visible=valid&&!firstPerson;
      for(const entry of [view,world]){
        for(const [key,{mount}] of entry.models)mount.visible=key===id;
        const selected=entry.models.get(id);
        for(let i=0;i<entry.puffs.length;i++){
          const puff=entry.puffs[i];puff.visible=valid&&!reducedMotion;
          if(!puff.visible)continue;
          const life=1.5,age=((elapsed+i*life/entry.puffs.length)%life+life)%life,t=age/life;
          const first=entry===view;
          puff.position.copy(selected.tip);puff.position.x+=age*(first?.035:.025)+Math.sin(i*2.1+age*2)*age*.012;
          puff.position.y+=age*(first?.065:.12);puff.position.z-=age*.025;
          puff.scale.setScalar((id==='cigar'?.025:.016)+age*(first?.038:.06));
          puff.material.opacity=Math.sin(t*Math.PI)**2*(id==='cigar'?.20:.13);
          puff.material.color.set(id==='cigar'?'#d7c3a3':'#dce4df');
        }
        if(selected)for(const material of selected.embers)material.emissiveIntensity=reducedMotion?.35:.35+1.2*Math.max(0,Math.sin(elapsed*1.6))**8;
      }
    },
    async warmup(prepareView){
      try{for(const id of IDS){
        smoking.update({id,elapsed:.8});world.root.visible=true;
        await prepareView(id);
      }}finally{smoking.update();}
    },
    destroy(){view.root.removeFromParent();world.root.removeFromParent();for(const resource of resources)resource.dispose();},
  };
  return smoking;
}
