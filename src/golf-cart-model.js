import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCartMaterials, cartMaterialFor, addCartDetails } from './golf-cart-details.js';
import { createGolfCartHeadlights } from './golf-cart-headlights.js';

export const CART_WHEEL_RADIUS=.235;

function subset(geometry,triangles){
  const result=new THREE.BufferGeometry(),indices=[],vertices=[],remap=new Map();
  for(const index of triangles){
    if(!remap.has(index)){remap.set(index,vertices.length);vertices.push(index);}
    indices.push(remap.get(index));
  }
  for(const [name,attribute] of Object.entries(geometry.attributes)){
    const array=new attribute.array.constructor(vertices.length*attribute.itemSize);
    vertices.forEach((source,i)=>{for(let j=0;j<attribute.itemSize;j++)array[i*attribute.itemSize+j]=attribute.array[source*attribute.itemSize+j];});
    result.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize,attribute.normalized));
  }
  result.setIndex(indices);return result;
}

// Bake the supplied model's export transforms once, and split its combined
// wheel mesh into four real wheels with independent steering/spin pivots.
export function prepareGolfCartModel(source){
  source.updateMatrixWorld(true);
  const body=[],wheelParts=[],wheelBounds=new THREE.Box3(),materials=createCartMaterials();
  source.traverse(part=>{
    if(!part.isMesh)return;
    const geometry=part.geometry.clone().applyMatrix4(part.matrixWorld);
    const material=cartMaterialFor(part.name,materials);
    const record={geometry,material,name:part.name};
    if(part.name.startsWith('Roda')){wheelParts.push(record);geometry.computeBoundingBox();wheelBounds.union(geometry.boundingBox);}
    else body.push(record);
  });
  if(wheelParts.length===0)throw new Error('The golf cart model has no wheels');
  const centre=wheelBounds.getCenter(new THREE.Vector3()),scale=CART_WHEEL_RADIUS/((wheelBounds.max.y-wheelBounds.min.y)/2);
  const normalize=new THREE.Matrix4().makeScale(scale,scale,scale);
  normalize.setPosition(-centre.x*scale,-wheelBounds.min.y*scale,-centre.z*scale);
  const root=new THREE.Group();root.name='Golf cart';
  const chassis=new THREE.Group();chassis.name='Sprung cart body';chassis.position.y=.55;root.add(chassis);
  const make=(geometry,material,name,parent)=>{const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;};
  for(const part of body){
    // Replace only the old angular canopy and cushions; keep the supplied
    // frame, body panels, steering column and wheel geometry.
    if(part.name.includes('Pele')){part.geometry.dispose();continue;}
    part.geometry.applyMatrix4(normalize).translate(0,-.55,0);make(part.geometry,part.material,part.name,chassis);
  }
  const buckets=Array.from({length:4},()=>[]),bounds=Array.from({length:4},()=>new THREE.Box3()),point=new THREE.Vector3();
  for(const part of wheelParts){
    const geometry=part.geometry.applyMatrix4(normalize),position=geometry.attributes.position,index=geometry.index;
    const groups=Array.from({length:4},()=>[]);
    for(let i=0;i<(index?.count??position.count);i+=3){
      const triangle=[0,1,2].map(j=>index?index.getX(i+j):i+j);
      point.set(0,0,0);for(const v of triangle)point.add(new THREE.Vector3().fromBufferAttribute(position,v));point.divideScalar(3);
      groups[(point.x>0?1:0)+(point.z>0?2:0)].push(...triangle);
    }
    groups.forEach((triangles,i)=>{
      if(!triangles.length)return;const geometry=subset(part.geometry,triangles);geometry.computeBoundingBox();bounds[i].union(geometry.boundingBox);buckets[i].push({geometry,material:part.material});
    });
    geometry.dispose();
  }
  const wheels=buckets.map((parts,i)=>{
    const position=bounds[i].getCenter(new THREE.Vector3()),pivot=new THREE.Group(),spin=new THREE.Group();
    pivot.name=`${position.z>0?'Front':'Rear'} ${position.x<0?'left':'right'} wheel`;
    pivot.position.copy(position);root.add(pivot);pivot.add(spin);
    for(const part of parts){part.geometry.translate(-position.x,-position.y,-position.z);make(part.geometry,part.material,'Tire and hub',spin);}
    return {pivot,spin,x:position.x,z:position.z,restY:position.y,front:position.z>0,radius:CART_WHEEL_RADIUS};
  });
  const wheelbase=Math.abs(wheels[2].z-wheels[0].z),track=Math.abs(wheels[1].x-wheels[0].x);
  addCartDetails(chassis,wheels,materials);
  const headlights=createGolfCartHeadlights(chassis,materials);
  return {root,chassis,wheels,wheelbase,track,radius:CART_WHEEL_RADIUS,headlights};
}

const sources=new Map();
export async function loadGolfCartModel(url=publicAsset('models/golf-cart.glb')){
  if(!sources.has(url))sources.set(url,new GLTFLoader().loadAsync(url).catch(error=>{sources.delete(url);throw error;}));
  return prepareGolfCartModel((await sources.get(url)).scene);
}
