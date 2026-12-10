// Offline conversion: keep the original FBX out of the public game files.
// Usage: node scripts/import-rock-pack.mjs path/to/rocks.fbx
import fs from 'node:fs';
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const manager=new THREE.LoadingManager();
manager.addHandler(/.*/,{path:'',setPath(path){this.path=path;return this;},load(){return new THREE.Texture();}});
const bytes=fs.readFileSync(process.argv[2]);
const root=new FBXLoader(manager).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
root.updateMatrixWorld(true);
// FBX UnitScaleFactor is centimetres per source unit; the game uses metres.
const metresPerUnit=(root.userData.unitScaleFactor??1)*.01;
const rocks=[];
const rounded=array=>Array.from(array,value=>Number(value.toFixed(6)));
root.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox,size=bounds.getSize(new THREE.Vector3()),centre=bounds.getCenter(new THREE.Vector3());
  // Existing instances and collisions use a buried foot at -.65 and top at 1.
  geometry.translate(-centre.x,-bounds.min.y,-centre.z);
  geometry.scale(2/size.x,1.65/size.y,2/size.z);geometry.translate(0,-.65,0);
  const merged=mergeVertices(geometry,1e-5),points=[],seen=new Set();
  const position=merged.attributes.position;
  // Round first so the collision hull encloses the actual shipped vertices.
  position.array.set(rounded(position.array));
  for(let i=0;i<position.count;i++){
    const point=new THREE.Vector3().fromBufferAttribute(position,i),key=point.toArray().join(',');
    if(!seen.has(key)){seen.add(key);points.push(point);}
  }
  const hull=new ConvexGeometry(points),p=hull.attributes.position,planes=[],planeKeys=new Set();
  for(let i=0;i<p.count;i+=3){
    const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2);
    const normal=b.sub(a).cross(c.sub(a)).normalize(),constant=normal.dot(a);
    const key=[normal.x,normal.y,normal.z,constant].map(value=>value.toFixed(5)).join(',');
    if(!planeKeys.has(key)){planeKeys.add(key);planes.push({x:normal.x,y:normal.y,z:normal.z,constant:constant+1e-6});}
  }
  rocks.push({name:mesh.name,position:rounded(position.array),normal:rounded(merged.attributes.normal.array),
    uv:rounded(merged.attributes.uv.array),index:Array.from(merged.index.array),planes,
    sourceSize:size.toArray().map(value=>value*metresPerUnit)});
  geometry.dispose();merged.dispose();hull.dispose();
});
rocks.sort((a,b)=>a.name.localeCompare(b.name));
fs.writeFileSync(new URL('../src/rock-pack-data.js',import.meta.url),
  '// PolyOne Studio rock pack: converted game geometry. See public/models/ATTRIBUTION.txt.\nexport default '+JSON.stringify(rocks)+';\n');
console.log(`Prepared ${rocks.length} rocks, ${rocks.reduce((n,rock)=>n+rock.index.length/3,0)} triangles total.`);
