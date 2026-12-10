import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {POWER_UP_IDS} from './power-ups.js';
import {createPowerUpModel} from './power-up-models.js';
export {createPowerUpModel} from './power-up-models.js';

export function createPowerUpStand({scene,terrain,shack=null,tee={x:0,z:-1.25}}){
  const shelf=!!shack,root=new THREE.Group();root.name=shelf?'Power-up shelf behind the groundskeeper':'Groundskeeper power-up table';
  if(shack){shack.updateWorldMatrix(true,false);root.position.copy(shack.localToWorld(new THREE.Vector3(.70,1.69,-1.01)));root.quaternion.copy(shack.getWorldQuaternion(new THREE.Quaternion()));}
  else{root.position.set(tee.x+2.5,0,tee.z+4);root.rotation.y=tee.yaw??0;}
  const ground=(x,z)=>{const p=new THREE.Vector3(x,0,z).applyQuaternion(root.quaternion).add(root.position);return terrain.height(p.x,p.z);};
  if(!shelf)root.position.y=Math.max(...[-.93,.93].flatMap(x=>[-.31,.31].map(z=>ground(x,z))));
  const wood=new THREE.MeshStandardMaterial({color:'#97714c',roughness:.97}),trim=new THREE.MeshStandardMaterial({color:'#6b5138',roughness:1});
  const box=(name,size,position,mat)=>{const part=new THREE.Mesh(new RoundedBoxGeometry(...size,2,.012),mat);part.name=name;part.position.set(...position);part.castShadow=part.receiveShadow=true;root.add(part);return part;};
  const top=box(shelf?'Rounded wall-mounted power-up shelf':'Power-up table top',[1.92,.075,shelf?.38:.66],[0,shelf?.04:.64,0],wood);
  if(shelf){
    for(const x of [-.68,.68]){
      box('Shelf wall mounting block',[.075,.30,.05],[x,-.10,-.16],trim);
      box('Angled wooden shelf bracket',[.06,.29,.06],[x,-.10,-.005],trim).rotation.x=Math.PI/4;
    }
    box('Shelf rear rim',[1.92,.075,.035],[0,.11,-.17],trim);
  }else{
    for(const x of [-.83,.83])for(const z of [-.23,.23]){
      const bottom=ground(x,z)-root.position.y-.02;
      box('Power-up table leg',[.065,.62-bottom,.065],[x,(.62+bottom)/2,z],trim);
    }
  }
  for(const x of [-.95,.95])box(shelf?'Shelf side rim':'Table lip',[.04,.08,shelf?.38:.66],[x,shelf?.10:.70,0],trim);
  const pickups=POWER_UP_IDS.map((id,i)=>{
    const model=createPowerUpModel(id,{display:true});model.position.set((i-2.5)*.30,shelf?.08:.69,0);root.add(model);
    return {id,model,remaining:0,position:new THREE.Vector3()};
  });
  scene.add(root);root.updateMatrixWorld(true);for(const item of pickups)item.model.getWorldPosition(item.position);
  const centre=top.getWorldPosition(new THREE.Vector3()),yaw=root.rotation.y;
  const planes=[{x:1,y:0,z:0,constant:1},{x:-1,y:0,z:0,constant:1},{x:0,y:1,z:0,constant:1},{x:0,y:-1,z:0,constant:1},{x:0,y:0,z:1,constant:1},{x:0,y:0,z:-1,constant:1}];
  const cameraPosition=new THREE.Vector3(),direction=new THREE.Vector3(),offset=new THREE.Vector3();
  const stand={root,pickups,clearing:{x:root.position.x,z:root.position.z,radius:1.35},
    obstacles:[{kind:'rock',name:top.name,x:centre.x,z:centre.z,y:centre.y-.075*.31,rx:.96,ry:.0375,rz:shelf?.19:.33,rotation:yaw,importedRock:{planes,tops:[]}}],
    nearest(camera,player,enabled=true){
      if(!enabled)return null;
      if(shack){const local=shack.worldToLocal(new THREE.Vector3(player.x,player.y??0,player.z));if(Math.abs(local.x)>1.91||local.z< -1.18)return null;}
      camera.getWorldPosition(cameraPosition);camera.getWorldDirection(direction);
      let best=null,score=Infinity;
      for(const item of pickups){
        if(item.remaining>0||Math.hypot(item.position.x-player.x,item.position.z-player.z)>1.9)continue;
        offset.copy(item.position).sub(cameraPosition);offset.y+=.07;
        const length=offset.length(),alignment=offset.dot(direction)/length;
        if(alignment<.88)continue;
        const next=(1-alignment)*15+length*.04;if(next<score){best=item;score=next;}
      }
      return best;
    },
    take(item){if(!item||item.remaining>0)return false;item.remaining=45;item.model.visible=false;return true;},
    update(dt){for(const item of pickups){item.remaining=Math.max(0,item.remaining-dt);item.model.visible=item.remaining<=0;}},
    destroy(){const geometries=new Set(),materials=new Set();root.traverse(part=>{if(part.geometry)geometries.add(part.geometry);if(part.material)materials.add(part.material);});for(const item of [...geometries,...materials])item.dispose();root.removeFromParent();},
  };return stand;
}
