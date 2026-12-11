import * as THREE from 'three';
import {TITLE_POND,TITLE_TEE} from './title-landscape.js';
import {createTeeBoxMarkers} from './tee-box-markers.js';
import {createBallTee,createTeeBall} from './ball-tee.js';
import {createBallGeometry,createBallMaterial} from './ball-visuals.js';
import {createOcean} from './ocean.js';

// Use the real water shader on a small local mesh, rather than constructing
// the gameplay ocean's horizon geometry for a decorative pond.
export function createTitlePondGeometry(){
  const positions=[TITLE_POND.x,0,TITLE_POND.z],indices=[],segments=96,rings=20;
  for(let ring=1;ring<=rings;ring++)for(let i=0;i<segments;i++){
    const angle=i/segments*Math.PI*2,r=ring/rings*1.3*(1+.055*Math.sin(angle*3)+.035*Math.cos(angle*5));
    positions.push(TITLE_POND.x+Math.cos(angle)*TITLE_POND.rx*r,0,TITLE_POND.z+Math.sin(angle)*TITLE_POND.rz*r);
  }
  for(let i=0;i<segments;i++)indices.push(0,1+(i+1)%segments,1+i);
  for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
    const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;
    indices.push(a,b,c,b,d,c);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export function createTitleWaterTerrain(terrain){
  // Half-metre depth texels around the pond keep the game's shallow-water
  // color and contact foam aligned with the rounded bank.
  const size=96,segments=192,stride=segments+1,heights=new Float32Array(stride*stride);
  for(let row=0;row<=segments;row++)for(let col=0;col<=segments;col++){
    heights[row*stride+col]=terrain.height(col*size/segments-size/2,row*size/segments-size/2);
  }
  return {seed:terrain.seed,size,segments,heights};
}

export function createTitleFeatures(terrain){
  const root=new THREE.Group();root.name='Opening pond and starting tee';
  // A sheltered pond shares the ocean's finish, with centimetre-sized ripples
  // instead of ocean swells that visibly lift and drain the entire shoreline.
  const ocean=createOcean(createTitleWaterTerrain(terrain),TITLE_POND.waterLevel,
    {geometry:createTitlePondGeometry(),waveAmplitude:TITLE_POND.waveAmplitude,waveSpeed:TITLE_POND.waveSpeed});
  ocean.name='Opening pond using gameplay water';ocean.children[0].name='Opening water feature';root.add(ocean);
  // The tee surface is the shared course turf beneath these markers. It has
  // the same circular feathered edge and grass detail as a playable hole.
  root.add(createTeeBoxMarkers(terrain,TITLE_TEE));
  const teeBall=createTeeBall(terrain,TITLE_TEE),tee=createBallTee();tee.position.set(teeBall.x,teeBall.groundHeight,teeBall.z);root.add(tee);
  const ball=new THREE.Mesh(createBallGeometry(),createBallMaterial());
  ball.name='Starting tee ball';ball.position.set(teeBall.x,teeBall.y,teeBall.z);ball.castShadow=ball.receiveShadow=true;root.add(ball);
  return {root,update(dt){ocean.userData.update(dt);}};
}
