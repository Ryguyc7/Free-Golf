import * as THREE from 'three';
import {pondCliffRadius} from './cliff-rock.js';
import {createRockGeometry,createRockMaterial} from './rock-shapes.js';

function rimHeight(terrain,pond,x,z){
  const angle=Math.atan2((z-pond.z)/pond.rz,(x-pond.x)/pond.rx);
  return terrain.height(pond.x+Math.cos(angle)*pond.rx*1.43,pond.z+Math.sin(angle)*pond.rz*1.43);
}

const rockVertices=new Map();
function buryBelowRim(rock,terrain,pond){
  if(!rockVertices.has(rock.variant)){
    const geometry=createRockGeometry(rock);
    rockVertices.set(rock.variant,geometry.attributes.position.array.slice());geometry.dispose();
  }
  const vertices=rockVertices.get(rock.variant),c=Math.cos(rock.rotation),s=Math.sin(rock.rotation);
  let lower=0;
  // Fit the entire transformed rock, including the wide corners of a slab.
  // A centre-height estimate lets those corners rise through the grassy lip.
  for(let i=0;i<vertices.length;i+=3){
    const u=vertices[i]*rock.rx,v=vertices[i+2]*rock.rz;
    const x=rock.x+u*c+v*s,z=rock.z-u*s+v*c;
    const y=rock.y+(vertices[i+1]+.62)*rock.ry;
    const cap=Math.min(rimHeight(terrain,pond,x,z),terrain.landHeight?.(x,z)??Infinity)-.75;
    const ceiling=pondCliffRadius(x,z,pond)>1.28?Math.min(cap,terrain.height(x,z)-.08):cap;
    lower=Math.max(lower,y-ceiling);
  }
  rock.y-=lower;
  return rock;
}

function addUpperSlabs(rocks,terrain,pond){
  const perimeter=Math.PI*(3*(pond.rx+pond.rz)-Math.sqrt((3*pond.rx+pond.rz)*(pond.rx+3*pond.rz)));
  const count=Math.ceil(perimeter*1.22/5.6),phase=pond.x*.173+pond.z*.237;
  let seed=(Math.round(pond.x*271+pond.z*919+pond.rx*1613+pond.rz*3571)^0x2d8ba741)>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<count;i++){
    const tone=(Math.sin(i*71.7+phase)*43758.5453)%1*.5+.5;
    const noise=Math.sin(i*37.1+phase*5.3)*4531.733,shape=noise-Math.floor(noise);
    const variant=shape<.16?4:shape<.35?8:3;
    const angle=(i+.15*Math.sin(i*12.7+phase))*Math.PI*2/count;
    const target=1.16+.012*Math.sin(i*8.3+phase);
    let radius=target;
    for(let j=0;j<4;j++)radius+=target-pondCliffRadius(pond.x+Math.cos(angle)*pond.rx*radius,pond.z+Math.sin(angle)*pond.rz*radius,pond);
    const x=pond.x+Math.cos(angle)*pond.rx*radius,z=pond.z+Math.sin(angle)*pond.rz*radius;
    const cap=rimHeight(terrain,pond,x,z),height=Math.max(5,cap-(terrain.waterLevel??cap-8)+2+random()*2)*(variant===4?1.15:1);
    const ry=height/1.65;
    // A few rounded faces and modest proportions break up the repeated
    // outline without adding another layer of stones.
    const rotation=Math.PI/2-angle+(tone-.5)*.12+(random()-.5)*.08;
    rocks.push(buryBelowRim({kind:'rock',cliff:true,variant,x,z,
      y:cap-(.75+random()*.10)-ry*1.62,rx:(4.8+tone*1.2)*(1+random()*.12),ry,rz:(1.8+tone*.6)*(1+random()*.10),
      rotation,tint:.91+tone*.1,warmth:(random()-.5)*.07},terrain,pond));
  }
}

// These are embedded pieces of the cliff, not loose scenery stones. Keep their
// tops below the surrounding turf and their bases buried in the rock wall.
export function createCliffOutcropLayout(terrain){
  if(terrain.cliffRockLayout&&terrain.ponds===terrain.cliffRockPonds)return terrain.cliffRockLayout;
  const rocks=[];
  for(const pond of terrain.ponds??[]){
    // One overlapping layer of full-height slabs closes the seams. The old
    // scattered layer added a crowded pile without sealing the tapered ends.
    addUpperSlabs(rocks,terrain,pond);
  }
  return rocks;
}

export function createCliffOutcrops(terrain){
  const root=new THREE.Group();root.name='Embedded cliff rock faces';
  const rocks=createCliffOutcropLayout(terrain),material=createRockMaterial(),transform=new THREE.Object3D(),color=new THREE.Color();
  for(const variant of new Set(rocks.map(rock=>rock.variant))){
    const pieces=rocks.filter(rock=>rock.variant===variant),geometry=createRockGeometry({variant});
    const mesh=new THREE.InstancedMesh(geometry,material,pieces.length);mesh.name='Beveled cliff outcrops';mesh.castShadow=mesh.receiveShadow=true;
    pieces.forEach((rock,index)=>{
      transform.position.set(rock.x,rock.y+rock.ry*.62,rock.z);transform.rotation.set(0,rock.rotation,0);
      transform.scale.set(rock.rx,rock.ry,rock.rz);transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);
      mesh.setColorAt(index,color.setRGB(rock.tint*(1+rock.warmth),rock.tint,rock.tint*(1-rock.warmth*.65)));
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);
  }
  root.userData.obstacles=rocks;
  root.userData.dispose=()=>{root.traverse(mesh=>mesh.geometry?.dispose());material.dispose();};
  return root;
}
