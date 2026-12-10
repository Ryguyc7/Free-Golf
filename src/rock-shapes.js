import * as THREE from 'three';
import rockPack from './rock-pack-data.js';
import {rockColorTexture} from './rock-texture.js';

export const ROCK_VARIANTS=rockPack.length;
const cached=rockPack.map((rock,variant)=>{
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(rock.position,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(rock.normal,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(rock.uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array(rock.position.length).fill(1),3));
  geometry.setIndex(rock.index);geometry.userData.rockVariant=variant;geometry.name=rock.name;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const tops=[],bottoms=[];
  for(let i=0;i<rock.index.length;i+=3){
    const [a,b,c]=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,rock.index[i+j]));
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if(normal.y>1e-6)tops.push({a,b,c,normal,denom:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)});
    else if(normal.y< -1e-6)bottoms.push({a,b,c,normal,denom:(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)});
  }
  return {geometry,tops,bottoms};
});
const variantFor=object=>((object.variant??0)%ROCK_VARIANTS+ROCK_VARIANTS)%ROCK_VARIANTS;
export function createRockGeometry({variant=0}={}){return cached[variantFor({variant})].geometry.clone();}
export function rockPlanesFor(object){return object.importedRock?.planes??rockPack[variantFor(object)].planes;}
export const ROCK_PLANES=rockPack[0].planes;
export function rockSizeFor(variant){return [...rockPack[variantFor({variant})].sourceSize];}

// Walking lands on the original bevels, including places slightly inside the
// conservative convex envelope used for fast ball impacts.
export function rockTopAt(object,x,z){
  return rockHeightAt(object.importedRock?.tops??cached[variantFor(object)].tops,x,z,false);
}
export function rockBottomAt(object,x,z){
  return rockHeightAt(cached[variantFor(object)].bottoms,x,z,true);
}
function rockHeightAt(triangles,x,z,lowest){
  let top=null;
  for(const {a,b,c,normal,denom} of triangles){
    const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/denom;
    const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/denom,w=1-u-v;
    if(u< -1e-7||v< -1e-7||w< -1e-7)continue;
    const height=u*a.y+v*b.y+w*c.y;
    if(!top||(lowest?height<top.height:height>top.height))top={height,normal};
  }
  return top;
}

export function createRockMaterial(){
  const colorMap=rockColorTexture();
  const material=new THREE.MeshStandardMaterial({color:'#ffffff',map:colorMap??null,roughness:.94,vertexColors:true});
  material.name='PolyOne stylized stone';return material;
}
