import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as THREE from 'three';
import {createGentlemanGolfer} from '../src/characters/gentleman-golfer.js';

const directory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../public/models/gentleman-golfer');
const textureRoles=['tweed','knit','tweedNormal','knitNormal'];
const filenames=['tweed.png','knit.png','tweed-normal.png','knit-normal.png'];
const textures=Object.fromEntries(textureRoles.map(role=>{const texture=new THREE.Texture();texture.userData.role=role;return [role,texture];}));
const character=createGentlemanGolfer({textures});character.root.updateMatrixWorld(true);
const gltf={asset:{version:'2.0',generator:'Free Golf modular character exporter',copyright:'Character built for the user from their supplied reference'},
  scene:0,scenes:[{name:'Gentleman Golfer',nodes:[0]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[],images:[],textures:[],
  samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]};
const chunks=[];let byteLength=0;
function bufferView(data,target){
  const bytes=Buffer.from(data.buffer??data,data.byteOffset??0,data.byteLength??data.length);
  const padding=(4-byteLength%4)%4;if(padding){chunks.push(Buffer.alloc(padding));byteLength+=padding;}
  const view={buffer:0,byteOffset:byteLength,byteLength:bytes.length};if(target)view.target=target;
  chunks.push(bytes);byteLength+=bytes.length;return gltf.bufferViews.push(view)-1;
}
for(let i=0;i<textureRoles.length;i++){
  const bytes=await fs.readFile(path.join(directory,filenames[i]));
  gltf.images.push({name:textureRoles[i],bufferView:bufferView(bytes),mimeType:'image/png'});
  gltf.textures.push({source:i,sampler:0});
}
function accessor(attribute,type,target){
  const array=attribute.array;
  const componentType=array instanceof Float32Array?5126:array instanceof Uint32Array?5125:5123;
  const value={bufferView:bufferView(array,target),componentType,count:attribute.count,type};
  if(type==='VEC3'&&target===34962){
    value.min=[0,1,2].map(c=>{let n=Infinity;for(let i=c;i<array.length;i+=3)n=Math.min(n,array[i]);return n;});
    value.max=[0,1,2].map(c=>{let n=-Infinity;for(let i=c;i<array.length;i+=3)n=Math.max(n,array[i]);return n;});
  }
  return gltf.accessors.push(value)-1;
}
const materialCache=new Map();
function materialIndex(material){
  if(materialCache.has(material))return materialCache.get(material);
  const value={name:material.name,pbrMetallicRoughness:{baseColorFactor:[...material.color.toArray(),1],metallicFactor:0,roughnessFactor:material.roughness}};
  if(material.map)value.pbrMetallicRoughness.baseColorTexture={index:textureRoles.indexOf(material.map.userData.role)};
  if(material.normalMap)value.normalTexture={index:textureRoles.indexOf(material.normalMap.userData.role),scale:material.normalScale.x};
  const index=gltf.materials.push(value)-1;materialCache.set(material,index);return index;
}
function node(object){
  const index=gltf.nodes.length,value={name:object.name};gltf.nodes.push(value);
  value.translation=object.position.toArray();value.rotation=object.quaternion.toArray();value.scale=object.scale.toArray();
  if(object.children.length)value.children=object.children.map(node);
  if(object.isMesh){
    const geometry=object.geometry,attributes={};
    for(const [name,semantic,type] of [['position','POSITION','VEC3'],['normal','NORMAL','VEC3'],['uv','TEXCOORD_0','VEC2']]){
      if(geometry.attributes[name])attributes[semantic]=accessor(geometry.attributes[name],type,34962);
    }
    const primitive={attributes,material:materialIndex(object.material)};
    if(geometry.index)primitive.indices=accessor(geometry.index,'SCALAR',34963);
    value.mesh=gltf.meshes.push({name:object.name,primitives:[primitive]})-1;
  }
  if(Object.keys(object.userData).length)value.extras=object.userData;
  return index;
}
node(character.root);
const binPadding=(4-byteLength%4)%4;if(binPadding){chunks.push(Buffer.alloc(binPadding));byteLength+=binPadding;}
gltf.buffers.push({byteLength});const json=Buffer.from(JSON.stringify(gltf));
const jsonPadding=(4-json.length%4)%4,jsonChunk=Buffer.concat([json,Buffer.alloc(jsonPadding,32)]),binary=Buffer.concat(chunks);
const header=Buffer.alloc(12);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+jsonChunk.length+8+binary.length,8);
const chunkHeader=(length,type)=>{const b=Buffer.alloc(8);b.writeUInt32LE(length);b.writeUInt32LE(type,4);return b;};
const output=Buffer.concat([header,chunkHeader(jsonChunk.length,0x4e4f534a),jsonChunk,chunkHeader(binary.length,0x004e4942),binary]);
await fs.writeFile(path.join(directory,'gentleman-golfer.glb'),output);
console.log(`Exported ${Object.keys(character.parts).length} independently named groups, ${gltf.meshes.length} meshes, ${(output.length/1024/1024).toFixed(2)} MB`);
