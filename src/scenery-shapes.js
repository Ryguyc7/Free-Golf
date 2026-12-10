import * as THREE from 'three';
import { createOakSprays, createPineTier } from './foliage-sprays.js';
import { importedClumps } from './tree-pack.js';
export { createRockGeometry, ROCK_PLANES } from './rock-shapes.js';

export const PINE_TIER_COUNT=6;

export function createTrunkGeometry({branch=false}={}){
  // Open ends stay buried inside the trunk or foliage; capped overlapping
  // tubes were exposing dark cut faces around the old branch joins.
  const geometry=new THREE.CylinderGeometry(branch?.18:.58,1,1,branch?8:9,branch?3:4,true),points=geometry.attributes.position,colors=[];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i),height=y+.5;
    const angle=Math.atan2(z,x),flare=1+(branch?.025:.08)*Math.exp(-height*12);
    const grain=1+.04*Math.sin(angle*3+height*1.7)+.025*Math.sin(height*Math.PI*2);
    const bend=Math.sin(height*Math.PI);
    points.setXYZ(i,x*flare*grain+.035*bend,y,z*flare*grain+.025*bend);
    const tint=.96+.035*Math.sin(angle*5)+height*.035;
    colors.push(tint,tint,tint);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();return geometry;
}

// Branches start on the actual leaning centreline and finish inside the same
// crown lobes used by rendering/collision, rather than pointing past the leaves.
export function treeWoodSegments(tree){
  const s=tree.scale??tree.trunkHeight/4.7,a=tree.rotation??0,seed=tree.seed??.5;
  const base=new THREE.Vector3(tree.x,tree.y-.08*s,tree.z);
  const tip=new THREE.Vector3(tree.x+Math.cos(a)*(.07+seed*.07)*s,tree.y+tree.trunkHeight*(tree.species==='pine'?.86:1),
    tree.z+Math.sin(a)*(.07+seed*.07)*s);
  const pointAt=y=>base.clone().lerp(tip,(y-base.y)/(tip.y-base.y));
  const segments=[{from:base,to:tip,radius:tree.radius,oval:.91+seed*.15,branch:false}];
  if(tree.species==='pine')return segments;
  const crowns=treeLeafClumps(tree);
  for(let i=0;i<2;i++){
    const crown=crowns[i+1],height=tree.y+tree.trunkHeight*(i===0?.65+seed*.035:.72+seed*.035);
    const from=pointAt(height),axis=pointAt(crown.y);
    const to=new THREE.Vector3(THREE.MathUtils.lerp(axis.x,crown.x,.84),crown.y-crown.ry*.18,
      THREE.MathUtils.lerp(axis.z,crown.z,.84));
    segments.push({from,to,radius:tree.radius*(i===0?.53+seed*.06:.38+(1-seed)*.065),
      oval:.88+(i===0?seed:1-seed)*.18,branch:true});
  }
  return segments;
}

// Shared shapes keep the visible crowns and rock facets aligned with impacts.
export function treeLeafClumps(tree){
  if(tree.importedModel)return importedClumps(tree);
  const s=tree.scale??tree.trunkHeight/4.7,a=tree.rotation??0,tall=tree.tall;
  if(tree.species==='pine')return [
    [2.15,1.72,1.27],[3.27,1.50,1.22],[4.35,1.26,1.17],
    [5.36,1.01,1.09],[6.29,.75,1],[6.90,.54,.67],
  ].map(([y,width,height],index)=>{
    const phase=(tree.seed??.5)*13+index*2.4;
    const variation=1+.035*Math.sin(phase)+.012*Math.cos(index*5.2+(tree.seed??.5)*37);
    const heightVariation=1+.035*Math.sin(phase+2.1);
    return {kind:'leaves',shape:'pine',index,
      x:tree.x+(Math.sin(a+index)*.035+Math.cos(phase)*.035)*s,y:tree.y+(y+.04*Math.cos(phase))*s,
      z:tree.z+(Math.cos(a+index)*.035+Math.sin(phase)*.035)*s,
      rx:width*s*variation,ry:height*s*heightVariation,rz:width*s*variation*(.94+Math.sin(a+index)*.055),
      rotation:a+index*.51+Math.sin(phase)*.35};
  });
  const birch=tree.species==='birch';
  const lobes=birch?[
    [0,5.8,0,1.2,1.95,1.05],[.72,4.8,.08,1.05,1.5,.97],
    [-.65,5.4,.35,.95,1.6,1], [.05,4.5,-.7,.9,1.35,.9],[-.12,7,.1,.75,1.2,.7],
  ]:[
    [0,5.3,0,2.05,1.35,1.8],[1.35,4.6,.15,1.72,1.15,1.45],
    [-1.15,4.95,.65,1.66,1.2,1.55],[.2,4.7,-1.25,1.55,1.1,1.6],
    [-.2,6.15,.05,1.5,1.05,1.3],
  ];
  return lobes.map(([x,y,z,rx,ry,rz],index)=>{
    const variation=1+Math.sin((tree.seed??.5)*31+index*2.4)*.075;
    // Build the silhouette from overlapping round clusters. Nonuniform scales
    // were also squeezing and stretching every folded leaf in the cluster.
    const radius=Math.cbrt(rx*ry*rz)*s*variation;
    return {kind:'leaves',x:tree.x+(x*Math.cos(a)+z*Math.sin(a))*s,
      y:tree.y+(!tree.species&&tall?y*1.13:y)*s,z:tree.z+(-x*Math.sin(a)+z*Math.cos(a))*s,
      rx:radius,ry:radius,rz:radius,rotation:a+index*.73,index};
  });
}

function ringCrown(levels,sides,{pine=false}={}){
  const positions=[],colors=[];
  const point=(ring,side)=>{
    const [y,radius]=levels[ring],angle=side/sides*Math.PI*2;
    const edge=pine?1+.055*Math.sin(angle*3)+.035*Math.cos(angle*5):1+.13*Math.sin(angle*3+.5)+.075*Math.cos(angle*2-1);
    const x=Math.cos(angle)*radius*edge+(pine?.035*y:.16*y);
    const z=Math.sin(angle)*radius*edge+(pine?0:.1*Math.sin(y*2));
    return [x,y+(pine?0:Math.sin(angle*2+.7)*radius*.08),z];
  };
  const triangle=(a,b,c)=>{
    for(const p of [a,b,c]){
      positions.push(...p);const tint=.88+(p[1]+1)*.11;
      colors.push(tint,tint,pine?tint*1.01:tint*.96);
    }
  };
  for(let ring=0;ring<levels.length-1;ring++)for(let side=0;side<sides;side++){
    const a=point(ring,side),b=point(ring,side+1),c=point(ring+1,side),d=point(ring+1,side+1);
    triangle(a,c,b);triangle(b,c,d);
  }
  for(let side=0;side<sides;side++){
    const bottomY=levels[0][0];
    triangle([pine?.035*bottomY:.16*bottomY,bottomY,pine?0:.1*Math.sin(bottomY*2)],point(0,side),point(0,side+1));
    triangle([pine?.035:.16,levels.at(-1)[0],pine?0:.1*Math.sin(2)],point(levels.length-1,side+1),point(levels.length-1,side));
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();return geometry;
}

// Both levels retain all the same leaves; only their edge lobes simplify.
export function createLeafGeometry({detailed=true}={}){
  return createOakSprays(createLeafCore(),{detailed});
}

function createLeafCore(){
  const source=new THREE.IcosahedronGeometry(1,0),vertices=source.attributes.position;
  const clumps=[[0,0,0,1.08,1.02,1.06,.1]];
  const positions=[],colors=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const normal=new THREE.Vector3(),edge=new THREE.Vector3(),tint=new THREE.Color();
  const shade=new THREE.Color('#366c38'),middle=new THREE.Color('#6e9e47'),light=new THREE.Color('#b5ce70');
  for(let clump=0;clump<clumps.length;clump++){
    const [cx,cy,cz,sx,sy,sz,angle]=clumps[clump],cosine=Math.cos(angle),sine=Math.sin(angle);
    const point=(index,target)=>{
      const x=vertices.getX(index),y=vertices.getY(index),z=vertices.getZ(index);
      const irregular=1+.075*Math.sin(x*9+y*5+z*7+clump*2.4);
      target.set(cx+(x*cosine+z*sine)*sx*irregular,
        cy+y*sy*irregular+.035*Math.sin(x*6+clump),cz+(-x*sine+z*cosine)*sz*irregular);
    };
    for(let i=0;i<vertices.count;i+=3){
      point(i,a);point(i+1,b);point(i+2,c);
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
      const noise=Math.sin(i*2.71+clump*5.37)*.5+.5;
      const value=THREE.MathUtils.clamp(.42+normal.y*.32+(a.y+b.y+c.y)*.08+noise*.16,0,1);
      tint.copy(value<.5?shade:middle).lerp(value<.5?middle:light,value<.5?value*2:(value-.5)*2);
      for(const p of [a,b,c]){positions.push(p.x,p.y,p.z);colors.push(tint.r,tint.g,tint.b);}
    }
  }
  source.dispose();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();geometry.userData.foliageDetail='core';
  return geometry;
}

// Broad, closed tiers retain the same full silhouette at both detail levels.
export function createPineGeometry({detailed=true}={}){
  return createPineTier({detailed});
}

// A convex envelope keeps ball impacts stable across foliage detail changes.
const pineGeometry=ringCrown([[-1.16,.01],[-1.08,.88],[-.96,1.06],[1,.012]],6,{pine:true}),pinePositions=pineGeometry.attributes.position;
export const PINE_PLANES=[];
for(let i=0;i<pinePositions.count;i+=3){
  const a=new THREE.Vector3().fromBufferAttribute(pinePositions,i);
  const b=new THREE.Vector3().fromBufferAttribute(pinePositions,i+1);
  const c=new THREE.Vector3().fromBufferAttribute(pinePositions,i+2);
  const normal=b.sub(a).cross(c.sub(a)).normalize();
  PINE_PLANES.push({x:normal.x,y:normal.y,z:normal.z,constant:normal.dot(a)});
}
pineGeometry.dispose();
