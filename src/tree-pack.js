import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

export const TREE_PACK_SCALE=3;
let pending;
export function loadTreePack(){
  return pending??=new GLTFLoader().loadAsync(publicAsset('models/low_poly_trees.glb')).then(asset=>prepareTreePack(asset.scene));
}

function textureReader(material){
  const image=material.map?.image;
  if(!image||typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
  const data=context.getImageData(0,0,canvas.width,canvas.height).data;
  return (u,v)=>{
    const x=Math.min(canvas.width-1,Math.max(0,Math.floor(u*canvas.width)));
    const y=Math.min(canvas.height-1,Math.max(0,Math.floor(v*canvas.height))),i=(y*canvas.width+x)*4;
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
    return g>r*1.035&&g>b*1.12;
  };
}

export function hullPlanes(points){
  if(points.length<4)return [];
  const hull=new ConvexHull().setFromPoints(points),unique=new Map();
  for(const face of hull.faces){
    const n=face.normal,key=[n.x,n.y,n.z,face.constant].map(v=>v.toFixed(5)).join(',');
    unique.set(key,{x:n.x,y:n.y,z:n.z,constant:face.constant});
  }
  return [...unique.values()];
}

function components(geometry,indices){
  const vertices=geometry.attributes.position,parents=new Map(),points=new Map();
  const key=i=>[vertices.getX(i),vertices.getY(i),vertices.getZ(i)].map(v=>v.toFixed(5)).join(',');
  const find=k=>{let root=k;while(parents.get(root)!==root)root=parents.get(root);while(k!==root){const next=parents.get(k);parents.set(k,root);k=next;}return root;};
  for(let i=0;i<indices.length;i+=3){
    const keys=indices.slice(i,i+3).map(index=>{
      const k=key(index);if(!parents.has(k)){parents.set(k,k);points.set(k,new THREE.Vector3().fromBufferAttribute(vertices,index));}return k;
    });
    const root=find(keys[0]);for(const k of keys.slice(1))parents.set(find(k),root);
  }
  const groups=new Map();
  for(const [key,point] of points){const root=find(key);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(point);}
  return [...groups.values()].filter(group=>group.length>=4).map(group=>{
    const box=new THREE.Box3().setFromPoints(group),centre=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).multiplyScalar(.5);
    r.x=Math.max(.025,r.x);r.y=Math.max(.025,r.y);r.z=Math.max(.025,r.z);
    return {x:centre.x,y:centre.y,z:centre.z,rx:r.x,ry:r.y,rz:r.z,
      planes:hullPlanes(group.map(p=>p.clone().sub(centre).divide(r)))};
  });
}

function outcropShape(model){
  const size=model.bounds.getSize(new THREE.Vector3()),centre=model.bounds.getCenter(new THREE.Vector3());
  const geometry=model.geometry.clone();
  geometry.translate(-centre.x,0,-centre.z);geometry.scale(2/size.x,1.65/size.y,2/size.z);geometry.translate(0,-.62,0);
  const p=geometry.attributes.position,index=geometry.index,points=[],tops=[];
  for(let i=0;i<p.count;i++)points.push(new THREE.Vector3().fromBufferAttribute(p,i));
  for(let i=0;i<index.count;i+=3){
    const [a,b,c]=[0,1,2].map(j=>points[index.getX(i+j)]),normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if(normal.y>1e-6)tops.push({a,b,c,normal,denom:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)});
  }
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return {geometry,material:model.material,sourceSize:size.toArray(),planes:hullPlanes(points),tops};
}

export function prepareTreePack(scene,{classifyLeaf=null}={}){
  scene.updateMatrixWorld(true);const models=[];
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const id=Number(mesh.name.match(/_(\d+)_tree/)?.[1]??13);
    const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);geometry.computeBoundingBox();
    const box=geometry.boundingBox.clone(),size=box.getSize(new THREE.Vector3()),p=geometry.attributes.position;
    const base=new THREE.Vector3();let count=0;
    for(let i=0;i<p.count;i++)if(p.getY(i)<box.min.y+size.y*.025){base.add(new THREE.Vector3().fromBufferAttribute(p,i));count++;}
    base.divideScalar(count||1);base.y=box.min.y;
    geometry.translate(-base.x,-base.y,-base.z);geometry.scale(TREE_PACK_SCALE,TREE_PACK_SCALE,TREE_PACK_SCALE);
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const bounds=geometry.boundingBox.clone(),height=bounds.max.y;
    const index=geometry.index,uv=geometry.attributes.uv,wood=[],leaves=[];
    const read=textureReader(mesh.material);
    for(let i=0;i<(index?.count??p.count);i+=3){
      const face=[0,1,2].map(j=>index?index.getX(i+j):i+j);
      const y=face.reduce((sum,k)=>sum+p.getY(k),0)/3;
      const u=face.reduce((sum,k)=>sum+uv.getX(k),0)/3,v=face.reduce((sum,k)=>sum+uv.getY(k),0)/3;
      const leaf=id!==11&&id!==12&&id!==13&&(classifyLeaf?classifyLeaf({id,y,height,u,v}):read?read(u,v):y>height*.35);
      (leaf?leaves:wood).push(...face);
    }
    const part=indices=>{if(!indices.length)return null;const part=geometry.clone();part.setIndex(indices);part.computeBoundingBox();part.computeBoundingSphere();return part;};
    let radius=.06;
    for(const i of wood)if(p.getY(i)>height*.04&&p.getY(i)<height*.16)radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));
    const material=mesh.material.clone();material.roughness=1;material.metalness=0;material.name=`Imported tree pack ${id}`;
    material.map&&(material.map.anisotropy=4);
    models.push({id,name:mesh.name,geometry,wood:part(wood),leaves:part(leaves),material,bounds,height,
      radius:id===12?Math.max(size.x,size.z)*TREE_PACK_SCALE*.4:Math.min(radius,height*.075),trunkHeight:leaves.length?height*.68:height,
      clumps:components(geometry,leaves),triangles:(index?.count??p.count)/3});
  });
  const byId=new Map(models.map(model=>[model.id,model]));
  return {models,byId,outcrop:outcropShape(byId.get(13))};
}

export function importedClumps(tree){
  const c=Math.cos(tree.rotation??0),s=Math.sin(tree.rotation??0),scale=tree.scale??1;
  return tree.importedModel.clumps.map((clump,index)=>({...clump,index,kind:'leaves',shape:'imported',
    x:tree.x+(clump.x*c+clump.z*s)*scale,y:tree.y+clump.y*scale,z:tree.z+(-clump.x*s+clump.z*c)*scale,
    rx:clump.rx*scale,ry:clump.ry*scale,rz:clump.rz*scale,rotation:tree.rotation??0}));
}

export function importedLayout(layout,pack){
  const choices={pine:[1,2,8,9],oak:[3,4,6,7],birch:[5,10]};
  return {...layout,rocks:layout.rocks.map((rock,index)=>{
    if(index%17!==8)return rock;
    const [width,height,depth]=pack.outcrop.sourceSize,scale=.48+(index%5)*.025;
    return {...rock,importedRock:pack.outcrop,rx:width/2*scale,ry:height/1.65*scale,rz:depth/2*scale};
  }),trees:layout.trees.map((tree,index)=>{
    const ids=choices[tree.species]??choices.oak;
    const id=index%41===19?12:index%29===17?11:ids[Math.min(ids.length-1,Math.floor((tree.seed??.5)*ids.length))];
    const model=pack.byId.get(id),scale=tree.scale??1;
    return {...tree,importedModel:model,radius:model.radius*scale,trunkHeight:model.trunkHeight*scale};
  })};
}
