import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createCartMaterials(){
  return {
    paint:new THREE.MeshPhysicalMaterial({color:'#f3f1e9',roughness:.48,metalness:.08,clearcoat:.22,clearcoatRoughness:.46}),
    frame:new THREE.MeshStandardMaterial({color:'#26372f',roughness:.62,metalness:.22}),
    rubber:new THREE.MeshStandardMaterial({color:'#242b26',roughness:.96}),
    metal:new THREE.MeshStandardMaterial({color:'#b4b7a5',roughness:.40,metalness:.62}),
    cream:new THREE.MeshStandardMaterial({color:'#e1d4af',roughness:.78}),
    seat:new THREE.MeshStandardMaterial({color:'#d9c7a0',roughness:.86}),
    seam:new THREE.MeshStandardMaterial({color:'#af9970',roughness:.95}),
    trim:new THREE.MeshStandardMaterial({color:'#b8a26f',roughness:.72,metalness:.15}),
    lamp:new THREE.MeshStandardMaterial({color:'#fff0c7',emissive:'#f4d99e',emissiveIntensity:.38,roughness:.34}),
    red:new THREE.MeshStandardMaterial({color:'#a44832',emissive:'#752a19',emissiveIntensity:.20,roughness:.44}),
  };
}

export function cartMaterialFor(name,palette){
  if(name.startsWith('Roda'))return name.includes('Preto')?palette.rubber:palette.metal;
  if(name.includes('Vomito'))return palette.paint;
  if(name.includes('004'))return palette.rubber;
  if(name.includes('Preto'))return palette.frame;
  if(name.includes('Metal'))return palette.metal;
  return palette.cream;
}

// All dimensions use the normalized model's frame, with the body pivot at .55m.
// Decorative pieces are batched by finish rather than adding a draw per bolt.
export function addCartDetails(chassis,wheels,materials){
  const batches=new Map();
  const add=(geometry,material,name,x,y,z,rotation=null)=>{
    const transform=new THREE.Matrix4().compose(new THREE.Vector3(x,y-.55,z),
      rotation?new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)):new THREE.Quaternion(),new THREE.Vector3(1,1,1));
    geometry.applyMatrix4(transform);
    if(!batches.has(material))batches.set(material,{geometries:[],names:[]});
    batches.get(material).geometries.push(geometry);batches.get(material).names.push(name);
  };
  const box=(w,h,d,r=.025)=>new RoundedBoxGeometry(w,h,d,2,r);
  add(box(1.075,.105,1.78,.045),materials.cream,'Rounded canopy',0,1.79,-.238);
  add(box(1.035,.027,1.735,.012),materials.trim,'Canopy edge trim',0,1.735,-.238);
  add(box(.69,.13,.50,.048),materials.seat,'Rounded bench cushion',0,.774,-.222);
  for(const side of [-1,1]){
    add(box(.321,.355,.105,.032),materials.seat,'Soft seat back',side*.172,1.075,-.493,[-.08,0,0]);
    // A single quiet seam on each pad reads as upholstery at game distance.
    add(new THREE.CylinderGeometry(.0025,.0025,.25,5),materials.seam,'Seat seam',side*.172,1.015,-.435,[0,0,Math.PI/2]);
    add(box(.16,.05,.52,.024),materials.frame,'Rounded entry step',side*.50,.355,.17);
    for(const offset of [-.13,0,.13])add(box(.10,.004,.014,.002),materials.rubber,'Step grip',side*.50,.383,.17+offset);
    add(box(.14,.080,.027,.020),materials.frame,'Rear light surround',side*.345,.422,-1.680);
    add(box(.105,.048,.012,.014),materials.red,'Rear reflector',side*.345,.422,-1.700);
  }
  add(box(.96,.105,.12,.044),materials.rubber,'Rounded front bumper',0,.370,1.143);
  add(box(.95,.10,.105,.039),materials.rubber,'Rounded rear bumper',0,.365,-1.635);
  add(box(.105,.080,.018,.028),materials.trim,'Hood badge',0,.723,1.049,[-.50,0,0]);
  add(new THREE.IcosahedronGeometry(.023,1),materials.cream,'Golf ball badge',0,.731,1.065);
  for(const [material,batch] of batches){
    const geometry=mergeGeometries(batch.geometries,false),mesh=new THREE.Mesh(geometry,material);
    mesh.name=`Cart details: ${batch.names[0]}`;mesh.userData.parts=batch.names;mesh.castShadow=mesh.receiveShadow=true;
    chassis.add(mesh);batch.geometries.forEach(g=>g.dispose());
  }
  for(const wheel of wheels){
    const side=Math.sign(wheel.x),parts=[];
    const part=(geometry,x,y=0,z=0,rotation=null)=>{
      geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),rotation?new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)):new THREE.Quaternion(),new THREE.Vector3(1,1,1)));parts.push(geometry);
    };
    part(new THREE.CylinderGeometry(.117,.117,.014,12),side*.100,0,0,[0,0,Math.PI/2]);
    part(new THREE.TorusGeometry(.111,.009,4,12),side*.110,0,0,[0,Math.PI/2,0]);
    for(let i=0;i<5;i++){
      const angle=i/5*Math.PI*2;part(new THREE.CylinderGeometry(.009,.009,.012,6),side*.113,Math.sin(angle)*.072,Math.cos(angle)*.072,[0,0,Math.PI/2]);
    }
    const mesh=new THREE.Mesh(mergeGeometries(parts,false),materials.metal);mesh.name='Inset alloy rim and lug nuts';mesh.castShadow=mesh.receiveShadow=true;wheel.spin.add(mesh);parts.forEach(g=>g.dispose());
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.038,.042,.018,10),materials.frame);cap.rotation.z=Math.PI/2;cap.position.x=side*.119;cap.name='Rounded hub cap';cap.castShadow=cap.receiveShadow=true;wheel.spin.add(cap);
  }
}
