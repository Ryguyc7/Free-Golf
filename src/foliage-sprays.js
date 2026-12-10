import * as THREE from 'three';

function foliageBuilder(palette){
  const positions=[],colors=[],edge=new THREE.Vector3(),normal=new THREE.Vector3(),tint=new THREE.Color();
  const shade=new THREE.Color(palette[0]),middle=new THREE.Color(palette[1]),light=new THREE.Color(palette[2]);
  const triangle=(a,b,c,variation=.5,up=null)=>{
    normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
    if(up&&normal.dot(up)<0){[b,c]=[c,b];normal.negate();}
    const value=THREE.MathUtils.clamp(.28+normal.y*.23+(a.y+b.y+c.y)*.055+variation*.27,0,1);
    tint.copy(value<.5?shade:middle).lerp(value<.5?middle:light,value<.5?value*2:(value-.5)*2);
    for(const p of [a,b,c]){positions.push(p.x,p.y,p.z);colors.push(tint.r,tint.g,tint.b);}
  };
  return {triangle,finish(detail,species){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();Object.assign(geometry.userData,{foliageDetail:detail,foliageSpecies:species});
    return geometry;
  }};
}

const oakPalette=['#3f7437','#82aa44','#c4d96b'];
const pinePalette=['#214d38','#39694a','#668b60'];
const up=new THREE.Vector3(0,1,0);

function addCore(builder,geometry,scale){
  const vertices=geometry.attributes.position,index=geometry.index,count=index?.count??vertices.count;
  for(let i=0;i<count;i+=3){
    const points=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(vertices,index?index.getX(i+j):i+j).multiply(scale));
    builder.triangle(...points,-.5);
  }
  geometry.dispose();
}

export function createOakSprays(core,{detailed=true}={}){
  const builder=foliageBuilder(oakPalette);
  addCore(builder,core,new THREE.Vector3(.65,.65,.63));
  // Seeded variation breaks up the evenly spaced, matching oval "scales".
  // Lobed sides, a tapered tip and a folded vein give each piece a leaf shape.
  let seed=0x6f616b;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const outline=[[0,0],[-.10,.12],[-.23,.25],[-.15,.39],[-.28,.53],[-.17,.76],
    [0,1],[.19,.76],[.26,.55],[.15,.40],[.22,.24],[.09,.12]];
  for(let leaf=0;leaf<28;leaf++){
    const angle=leaf*2.39996323+(random()-.5)*1.9,y=1-2*(leaf+.1+random()*.8)/28;
    const ring=Math.sqrt(1-y*y),length=.44+random()*.34,phase=random();
    const normal=new THREE.Vector3(Math.cos(angle)*ring+(random()-.5)*.45,
      .18+y*.83+(random()-.5)*.45,Math.sin(angle)*ring+(random()-.5)*.45).normalize();
    const side=new THREE.Vector3().crossVectors(up,normal).normalize();
    const direction=new THREE.Vector3().crossVectors(side,normal).normalize();
    const twist=(random()-.5)*Math.PI*2;
    side.applyAxisAngle(normal,twist);direction.applyAxisAngle(normal,twist);
    const reach=.73+random()*.25,widthScale=.75+random()*.55,curl=.025+random()*.06;
    const root=new THREE.Vector3(Math.cos(angle)*ring*reach,y*(.74+random()*.18),Math.sin(angle)*ring*reach)
      .addScaledVector(direction,-length*.43);
    const point=(width,t,ridge=0)=>root.clone().addScaledVector(direction,t*length)
      .addScaledVector(side,width*length*widthScale)
      .addScaledVector(normal,Math.sin(t*Math.PI)*.035-t*t*curl+ridge);
    const centre=point(0,.48,.028),fullBoundary=outline.map(([w,t])=>point(w*(.87+random()*.26),t));
    // Keep every leaf at exactly the same seeded position, size and rotation.
    // Only its small lobes simplify far away; the crown never becomes a blob.
    const boundary=detailed?fullBoundary:fullBoundary.filter((_point,index)=>index%2===0);
    for(let i=0;i<boundary.length;i++)builder.triangle(centre,boundary[i],boundary[(i+1)%boundary.length],phase,normal);
  }
  return builder.finish(detailed?'layered':'distant','oak');
}

// A concave bell profile carries most of each layer. Only the short hem is
// serrated, so the foliage reads as a curved skirt rather than large saw teeth.
export function createPineTier({detailed=true}={}){
  const builder=foliageBuilder(pinePalette);
  const sides=detailed?32:16;
  const tip=new THREE.Vector3(.012,1,-.008),underside=new THREE.Vector3(0,-.66,0),notches=[],needles=[],middle=[],upper=[];
  for(let side=0;side<sides;side++){
    const angle=side/sides*Math.PI*2;
    const uneven=.015*Math.sin(angle*3+.65)+.008*Math.sin(angle*5-1.2);
    const rootRadius=.99+uneven,needleAngle=angle+Math.PI/sides;
    const reach=1.015+uneven+.006*Math.sin(side*2.1);
    notches.push(new THREE.Vector3(Math.cos(angle)*rootRadius,-.70+.009*Math.sin(angle*3+.7),Math.sin(angle)*rootRadius));
    needles.push(new THREE.Vector3(Math.cos(needleAngle)*reach,-.82+.015*Math.sin(side*1.7+.4),Math.sin(needleAngle)*reach));
    const ridgeRadius=.51+.012*Math.sin(angle*3+.3);
    middle.push(new THREE.Vector3(Math.cos(angle)*ridgeRadius,-.18+.012*Math.sin(angle*3+.7),Math.sin(angle)*ridgeRadius));
    upper.push(new THREE.Vector3(Math.cos(angle)*.20,.45,Math.sin(angle)*.20));
  }
  for(let side=0;side<sides;side++){
    const next=(side+1)%sides,a=notches[side],b=notches[next],needle=needles[side];
    const ma=middle[side],mb=middle[next],variation=.50+.11*Math.sin(side*2.1+.3);
    const bodyVariation=.50+.03*Math.sin(side/sides*Math.PI*6+.3);
    const ua=upper[side],ub=upper[next];
    builder.triangle(tip,ub,ua,bodyVariation);
    builder.triangle(ua,ub,ma,bodyVariation);
    builder.triangle(ub,mb,ma,bodyVariation);
    builder.triangle(ma,mb,a,bodyVariation);
    builder.triangle(mb,b,a,bodyVariation);
    builder.triangle(a,b,needle,variation);
    builder.triangle(a,needle,underside,variation-.20);
    builder.triangle(needle,b,underside,variation-.20);
  }
  return builder.finish(detailed?'tiered':'distant','pine');
}
