import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Faces point along -X; the heel/hosel sits on +Z. Visual detail stays separate
// from the striking origin, loft and rigid assembly used by the simulation.
export function createClubHead(profile, metal, dark, shaftDirection = new THREE.Vector3(0,1,0)) {
  const root = new THREE.Group(); root.name = profile.name;
  const finish=(base,color,roughness,metalness=0)=>{
    const material=base.clone();material.color.set(color);material.roughness=roughness;material.metalness=metalness;
    material.envMap=null;material.envMapIntensity=0;return material;
  };
  const stone=finish(metal,'#b5b9ad',.88);
  const satin=finish(metal,'#9ca596',.9);
  const graphite=finish(dark,'#2d3831',.94);
  const accent=finish(dark,'#baa174',.94);
  const white=finish(metal,'#ddd7bc',.94);

  if(profile.head==='driver') {
    const crown=new THREE.Mesh(driverCrown(),graphite);crown.name='Rounded matte driver crown';root.add(crown);
    const face=extrudeFace(driverFaceOutline(.251,.112),.010,stone);
    face.name='Broad rounded driver face';face.position.set(-.094,-.002,-.008);root.add(face);
    for(const side of [-1,1])addGrooves(root,dark,-.1025,.030,.058,5,-.002,-.008+side*.067);
    const alignment=new THREE.Mesh(new THREE.ShapeGeometry(chevron()),white);
    alignment.name='Small driver alignment mark';alignment.userData.collision=false;
    alignment.rotation.set(-Math.PI/2,0,Math.PI/2);alignment.position.set(.015,.090,-.008);root.add(alignment);
  } else if(profile.head==='hockey') {
    const wood=finish(metal,'#b28a55',.95);
    const tape=finish(dark,'#ded6ba',.98);
    const outline=new THREE.Shape();
    outline.moveTo(-.24,-.041);
    outline.quadraticCurveTo(-.278,-.035,-.265,.012);
    outline.quadraticCurveTo(-.257,.044,-.218,.046);
    outline.lineTo(.080,.034);outline.quadraticCurveTo(.118,.030,.115,-.012);
    outline.lineTo(.096,-.041);outline.closePath();
    const blade=extrudeFace(outline,.022,wood);blade.name='Curved wooden hockey blade';root.add(blade);
    // A continuous tape sleeve keeps the striking face flat, with visible
    // wrapping seams drawn as cosmetic detail rather than raised colliders.
    const sleeve=plate(.235,.082,.026,.012,tape);
    sleeve.position.set(0,.001,-.105);sleeve.name='Taped hockey blade';root.add(sleeve);
    for(let i=0;i<6;i++) {
      const seam=new THREE.Mesh(new THREE.BoxGeometry(.0003,.075,.001),white);
      seam.position.set(-.0161,.001,-.211+i*.038);
      seam.userData.collision=false;root.add(seam);
    }
  } else if(profile.head==='putter') {
    const body=new THREE.Mesh(putterBody(),graphite);body.name='Simple rounded pocket mallet';root.add(body);
    const pocket=new THREE.Mesh(putterFloor(),finish(dark,'#3e483e',.98));pocket.name='Recessed putter pocket';root.add(pocket);
    const face=plate(.248,.039,.004,.009,stone);face.name='Matte putter face';face.position.x=-.044;root.add(face);
    addGrooves(root,dark,-.0479,.011,.215,4);
    const alignment=new THREE.Mesh(new THREE.BoxGeometry(.024,.0015,.004),white);
    alignment.position.set(-.013,.030,0);alignment.userData.collision=false;root.add(alignment);
  } else {
    const wedge=profile.head==='wedge';
    const width=wedge?.266:(profile.name==='5 Iron'?.286:.274);
    const height=wedge?.148:.126,depth=wedge?.060:.047;
    const body=extrudeFace(ironOutline(width,height,wedge),depth,stone);
    body.name=wedge?'Rounded wedge forging':'Swept cavity iron';
    // Thin topline and heavier sole; the striking face remains flat.
    const position=body.geometry.attributes.position;
    for(let i=0;i<position.count;i++) {
      const y=position.getY(i),x=position.getX(i);
      if(x>0)position.setX(i,x*(.57+.43*THREE.MathUtils.clamp((height/2-y)/height,0,1)));
    }
    body.geometry.computeVertexNormals();root.add(body);
    const face=extrudeFace(ironOutline(width*.90,height*.82,wedge),.0025,satin);
    face.position.set(-depth/2-.002,-.001,-.002);root.add(face);
    addGrooves(root,dark,-depth/2-.0055,height*.27,width*.68,5,-.006,-.014);
    if(wedge) {
      const muscle=extrudeFace(ironOutline(width*.77,height*.42,true),.011,satin);
      muscle.position.set(depth*.36,-.026,-.007);root.add(muscle);
    } else {
      const cavity=extrudeFace(ironOutline(width*.77,height*.59,false),.003,graphite);
      cavity.position.set(depth*.41,-.001,-.004);root.add(cavity);
      const muscle=plate(width*.65,.025,.009,.01,satin);
      muscle.position.set(depth*.46,-.033,-.012);root.add(muscle);
    }
  }

  const neck=new THREE.Group();neck.name='hosel';neck.position.set(.015,0,.085);
  neck.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),shaftDirection);root.add(neck);
  const hockey=profile.head==='hockey';
  const neckMaterial=hockey?finish(metal,'#b28a55',.95):profile.head==='driver'?graphite:stone;
  const hosel=new THREE.Mesh(hockey?new THREE.BoxGeometry(.022,.125,.028):new THREE.CylinderGeometry(.012,.020,.125,16),neckMaterial);
  hosel.position.y=.068;neck.add(hosel);
  const ferrule=new THREE.Mesh(new THREE.CylinderGeometry(.013,.014,.031,16),graphite);
  ferrule.position.y=.122;neck.add(ferrule);
  const collar=new THREE.Mesh(new THREE.CylinderGeometry(.0145,.0145,.005,16),profile.head==='driver'?white:accent);
  collar.position.y=.133;neck.add(collar);
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  return root;
}

function driverCrown(){
  // A continuous rounded back sweeps into the broad face, rather than a
  // clipped sphere with a separate shiny sole and racing trim.
  const sections=[[-.094,0,0],[-.094,.060,.127],[-.071,.072,.141],[.015,.086,.147],[.085,.078,.139],[.151,.055,.110],[.197,.029,.061],[.215,0,0]];
  const sides=32,positions=[],indices=[];
  sections.forEach(([x,height,width],row)=>{
    for(let j=0;j<=sides;j++){
      const angle=j/sides*Math.PI*2,sine=Math.sin(angle);
      positions.push(x,.003+sine*height*(sine<0?(row<3?.9:.75):1),-.008+Math.cos(angle)*width);
      if(row<sections.length-1&&j<sides){const a=row*(sides+1)+j,b=a+sides+1;indices.push(a,b,a+1,b,b+1,a+1);}
    }
  });
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  const joined=mergeVertices(geometry,1e-6);geometry.dispose();joined.computeVertexNormals();return joined;
}

function driverFaceOutline(width,height){
  const shape=new THREE.Shape(),w=width/2,h=height/2;
  shape.moveTo(-w*.96,-h*.23);
  shape.bezierCurveTo(-w*1.02,h*.30,-w*.88,h*.72,-w*.54,h*.88);
  shape.quadraticCurveTo(0,h*1.03,w*.73,h*.67);
  shape.quadraticCurveTo(w*1.03,h*.39,w*.96,-h*.18);
  shape.quadraticCurveTo(w*.87,-h*.83,w*.31,-h*.92);
  shape.quadraticCurveTo(-w*.68,-h*1.01,-w*.96,-h*.23);shape.closePath();return shape;
}

function putterBody(){
  const shape=new THREE.Shape();shape.moveTo(-.145,-.037);shape.lineTo(.145,-.037);
  shape.quadraticCurveTo(.156,.025,.145,.080);shape.quadraticCurveTo(.140,.121,.102,.123);
  shape.lineTo(-.102,.123);shape.quadraticCurveTo(-.140,.121,-.145,.080);
  shape.quadraticCurveTo(-.156,.025,-.145,-.037);shape.closePath();
  const hole=new THREE.Path();hole.moveTo(-.094,.015);hole.lineTo(.094,.015);
  hole.quadraticCurveTo(.106,.050,.070,.076);hole.quadraticCurveTo(0,.099,-.070,.076);
  hole.quadraticCurveTo(-.106,.050,-.094,.015);hole.closePath();shape.holes.push(hole);
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.049,steps:1,curveSegments:6,bevelEnabled:true,bevelSegments:3,bevelSize:.005,bevelThickness:.005});
  geometry.applyMatrix4(new THREE.Matrix4().set(0,1,0,0, 0,0,1,-.0245, 1,0,0,0, 0,0,0,1));return geometry;
}

function putterFloor(){
  const shape=new THREE.Shape();shape.moveTo(-.112,-.033);shape.lineTo(.112,-.033);
  shape.quadraticCurveTo(.130,.055,.085,.097);shape.quadraticCurveTo(0,.118,-.085,.097);
  shape.quadraticCurveTo(-.130,.055,-.112,-.033);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.008,steps:1,curveSegments:5,bevelEnabled:false});
  geometry.applyMatrix4(new THREE.Matrix4().set(0,1,0,0, 0,0,1,-.020, 1,0,0,0, 0,0,0,1));return geometry;
}

function chevron() {
  const shape=new THREE.Shape();shape.moveTo(-.009,-.009);shape.lineTo(.009,0);shape.lineTo(-.009,.009);shape.lineTo(-.004,0);shape.closePath();return shape;
}

function ironOutline(width,height,wedge) {
  const s=new THREE.Shape(),w=width/2,h=height/2;
  s.moveTo(-w*.75,-h);
  s.quadraticCurveTo(-w*1.03,-h*.92,-w,-h*.2);
  s.quadraticCurveTo(-w*1.02,h*.86,-w*.65,h);
  s.quadraticCurveTo(-w*.12,h*(wedge?1.10:.94),w*.50,h*.37);
  s.quadraticCurveTo(w*.90,h*.10,w*.92,-h*.30);
  s.quadraticCurveTo(w*.99,-h*.80,w*.66,-h*.91);
  s.quadraticCurveTo(0,-h*1.08,-w*.75,-h);s.closePath();return s;
}

function addGrooves(root,material,x,spread,width,count,y=0,z=0) {
  for(let i=0;i<count;i++) {
    const fraction=i/(count-1)*2-1;
    const groove=new THREE.Mesh(new THREE.BoxGeometry(.0008,.0012,width*(1-Math.abs(fraction)*.16)),material);
    groove.userData.collision=false; // Cosmetic engraving, not a raised impact surface.
    groove.position.set(x,y+fraction*spread,z);root.add(groove);
  }
}

function extrudeFace(shape,thickness,material) {
  const bevel=Math.min(.003,thickness*.27);
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:thickness,steps:1,curveSegments:5,bevelEnabled:true,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel});
  geometry.rotateY(-Math.PI/2);geometry.translate(thickness/2,0,0);return new THREE.Mesh(geometry,material);
}

function plate(width,height,thickness,radius,material) {
  const s=new THREE.Shape(),x=-width/2,y=-height/2,w=width,h=height,r=Math.min(radius,width/2,height/2);
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return extrudeFace(s,thickness,material);
}

export function orientClubHead(head,profile,faceAngle=0) {
  head.rotation.set(0,-faceAngle,-THREE.MathUtils.degToRad(profile.loft),'YXZ');
}
