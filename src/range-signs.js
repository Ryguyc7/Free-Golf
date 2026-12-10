import * as THREE from 'three';

function clippedBoard(width,height,corner,depth){
  const x=width/2,y=height/2,shape=new THREE.Shape();
  shape.moveTo(-x+corner,-y);shape.lineTo(x-corner,-y);shape.lineTo(x,-y+corner);
  shape.lineTo(x,y-corner);shape.lineTo(x-corner,y);shape.lineTo(-x+corner,y);
  shape.lineTo(-x,y-corner);shape.lineTo(-x,-y+corner);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1});
  geometry.translate(0,0,-depth/2);return geometry;
}

export function createRangeSign(distance,{x,z,terrain,labelTexture=null,heading=Math.atan2(-x,-1.25-z)}={}){
  const root=new THREE.Group();root.name=`${distance} m distance sign`;
  root.position.set(x,(terrain?.height(x,z)??0)+1.1,z);
  // Fixed toward the tee at placement; walking around reveals the solid back.
  root.rotation.y=heading;
  root.userData.distance=distance;
  const wood=new THREE.MeshStandardMaterial({color:'#9c704a',roughness:1,flatShading:true});
  const bark=new THREE.MeshStandardMaterial({color:'#6d4c35',roughness:1,flatShading:true});
  const green=new THREE.MeshStandardMaterial({color:'#315c3d',roughness:.95,flatShading:true});
  const brass=new THREE.MeshStandardMaterial({color:'#cbb78c',roughness:.75,metalness:.15,flatShading:true});
  const add=(geometry,material,name)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh;
  };
  // Embed the supports in the board thickness so side views show a solid join.
  const supportZ=0;
  for(const side of [-1,1]){
    const post=add(new THREE.CylinderGeometry(.062,.085,1.6,6),bark,'Tapered wooden post');
    post.position.set(side*.65,-.7,supportZ);
    const cap=add(new THREE.CylinderGeometry(.075,.062,.055,6),wood,'Wooden post cap');
    cap.position.set(side*.65,.125,supportZ);
  }
  add(clippedBoard(2.02,1.02,.105,.16),wood,'Thick clipped-corner wooden frame');
  const face=add(clippedBoard(1.82,.82,.075,.035),green,'Inset green sign board');face.position.z=.092;
  const back=add(clippedBoard(1.82,.82,.075,.025),bark,'Solid wooden back');back.position.z=-.085;
  for(const side of [-1,1])for(const level of [-1,1]){
    const bolt=add(new THREE.CylinderGeometry(.023,.023,.014,6),brass,'Hexagonal fixing');
    bolt.rotation.x=Math.PI/2;bolt.position.set(side*.855,level*.335,.12);
  }
  if(labelTexture){
    const label=new THREE.Mesh(new THREE.PlaneGeometry(1.62,.71),new THREE.MeshStandardMaterial({
      map:labelTexture,transparent:true,alphaTest:.015,depthWrite:false,roughness:1,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
      emissive:'#ffffff',emissiveMap:labelTexture,emissiveIntensity:.12,
    }));
    label.name='Painted distance in game font';label.position.z=.113;root.add(label);
  }
  return root;
}

export function createRangeLabelTexture(distance,renderer){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=336;
  const context=canvas.getContext('2d');
  const font=getComputedStyle(document.documentElement).getPropertyValue('--game-font').trim()||"'DynaPuff',sans-serif";
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const draw=()=>{
    context.clearRect(0,0,canvas.width,canvas.height);
    context.textBaseline='middle';context.textAlign='left';context.fillStyle='#fff3d2';
    context.font=`700 224px ${font}`;const numberWidth=context.measureText(String(distance)).width;
    context.font=`700 94px ${font}`;const unitWidth=context.measureText('m').width;
    const left=(canvas.width-numberWidth-unitWidth-20)/2;
    context.font=`700 224px ${font}`;context.fillText(String(distance),left,174);
    context.font=`700 94px ${font}`;context.fillText('m',left+numberWidth+20,205);
    texture.needsUpdate=true;
  };
  draw();
  // Repaint after the same web font used by the HUD is ready, rather than
  // permanently baking the browser fallback into the distance markers.
  document.fonts?.load(`700 224px ${font}`,String(distance)).then(draw).catch(()=>{});
  return texture;
}
