import * as THREE from 'three';
import { GRASS_COLORS } from './grass-surface.js';

export function createCupInterior(cup){
  const root=new THREE.Group();root.name='Recessed golf cup';
  // Only the visual well is extended. Capture depth and ball physics stay the same.
  const depth=Math.max(cup.depth*5,cup.radius*12);
  const lipDepth=cup.radius*.18,innerRadius=cup.radius*.94;
  // A quarter ellipse joins the flat turf tangentially and turns smoothly
  // into the well, rather than folding across a few straight bevel strips.
  const bevelGeometry=new THREE.LatheGeometry(Array.from({length:17},(_,i)=>{
    const angle=i/16*Math.PI/2;
    // Tuck the outside beneath the turf to cover the tiny gap between the
    // circular shader cutout and the polygonal lip, without a raised outline.
    return new THREE.Vector2(i===0?cup.radius+.0015:cup.radius-(cup.radius-innerRadius)*Math.sin(angle),
      i===0?-.00005:-lipDepth*(1-Math.cos(angle)));
  }),64);
  const bevelColors=[],bevelPoints=bevelGeometry.attributes.position;
  const edgeColor=new THREE.Color(GRASS_COLORS.green),recessColor=new THREE.Color('#8a7549');
  for(let i=0;i<bevelPoints.count;i++){
    const recess=THREE.MathUtils.clamp(-bevelPoints.getY(i)/lipDepth,0,1);
    // Keep a visible layer of cut turf down the edge before meeting the soil.
    const shade=THREE.MathUtils.smoothstep(recess,.65,1);
    const color=edgeColor.clone().multiplyScalar(1-recess*.2).lerp(recessColor,shade);
    bevelColors.push(color.r,color.g,color.b);
  }
  bevelGeometry.setAttribute('color',new THREE.Float32BufferAttribute(bevelColors,3));
  const bevel=new THREE.Mesh(bevelGeometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,metalness:0}));
  bevel.receiveShadow=true;
  bevel.name='Rounded recessed cup lip';root.add(bevel);
  // A lit earth wall gives the opening readable depth instead of a thick
  // black ring around a flat black disc. It darkens gradually below the turf.
  const wallGeometry=new THREE.CylinderGeometry(innerRadius,innerRadius*.98,depth,64,96,true);
  const wallColors=[],wallPoints=wallGeometry.attributes.position;
  const soilColor=new THREE.Color('#a38b5b');
  for(let i=0;i<wallPoints.count;i++){
    const recess=depth*.5-wallPoints.getY(i);
    const shade=Math.exp(-recess/(cup.radius*.85))*(1-THREE.MathUtils.smoothstep(recess,cup.radius*2.5,cup.radius*4));
    const color=soilColor.clone().multiplyScalar(shade);
    wallColors.push(color.r,color.g,color.b);
  }
  wallGeometry.setAttribute('color',new THREE.Float32BufferAttribute(wallColors,3));
  const wallMaterial=new THREE.MeshStandardMaterial({side:THREE.BackSide,vertexColors:true,roughness:1,metalness:0});
  const wall=new THREE.Mesh(wallGeometry,wallMaterial);wall.receiveShadow=true;
  wall.name='Recessed cup wall';wall.position.y=-depth/2-lipDepth;root.add(wall);
  // A black termination beyond the fully faded wall prevents seeing the sky
  // through the ground, with no floor shading or central flag socket to reveal it.
  const voidEnd=new THREE.Mesh(new THREE.CircleGeometry(innerRadius*.98,64),new THREE.MeshBasicMaterial({color:0x000000,toneMapped:false}));
  voidEnd.name='Cup floor';voidEnd.rotation.x=-Math.PI/2;voidEnd.position.y=-depth-lipDepth;root.add(voidEnd);
  return root;
}
