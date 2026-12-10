import * as THREE from 'three';
import { golferModelHeight, PLAYER_LEG_SCALE } from '../player-proportions.js';
import { golferLegInfluences } from './golfer-leg-binding.js';
import { createClothMaterialDetail } from './cloth-material-detail.js';
const garmentGeometry=new WeakMap();
const torsoProfile=[
  [.164,.612,.157],[.162,.635,.153],[.151,.675,.141],[.135,.72,.130],
  [.124,.78,.124],[.117,.88,.119],[.109,.98,.109],[.103,1.055,.101],
];

// Thin fabric follows the existing skin, with open hems and a closed rounded
// shirt top. Rounded cross-sections avoid flat extruded front/back panels.
function garmentSurface(grids,segments=32){
  const positions=[],indices=[];
  for(const rows of grids){
    const start=positions.length/3;
    for(const ring of rows)for(const point of ring)positions.push(point.x,point.y,point.z);
    for(let row=0;row<rows.length-1;row++)for(let j=0;j<segments;j++){
      const a=start+row*(segments+1)+j,b=a+segments+1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  weldGarmentNormals(geometry);return geometry;
}

function weldGarmentNormals(geometry){
  // Join duplicated UV seams and the two crotch edges for continuous lighting.
  const p=geometry.attributes.position,n=geometry.attributes.normal,sums=new Map(),keys=[];
  for(let i=0;i<p.count;i++){
    // Numeric rounding merges +0/-0 at the front and back joins. String
    // formatting kept those identical seam vertices in separate normal groups.
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(value=>Math.round(value*1e6)).join(',');keys.push(key);
    if(!sums.has(key))sums.set(key,new THREE.Vector3());sums.get(key).add(new THREE.Vector3().fromBufferAttribute(n,i));
  }
  for(const sum of sums.values())sum.normalize();
  for(let i=0;i<n.count;i++){const normal=sums.get(keys[i]);n.setXYZ(i,normal.x,normal.y,normal.z);}
}

function shirtGeometry(){
  // Trace the original compact torso, with a little extra ease at the hem.
  const profile=new THREE.CatmullRomCurve3(torsoProfile.map(point=>new THREE.Vector3(...point))).getPoints(32);
  const top=profile.at(-1),cap=Array.from({length:12},(_,i)=>{
    const angle=(i+1)*Math.PI/24;
    return new THREE.Vector3(top.x*Math.cos(angle),top.y+.063*Math.sin(angle),top.z*Math.cos(angle));
  });
  const inside=point=>new THREE.Vector3(Math.max(0,point.x-.006),point.y-.006,Math.max(0,point.z-.006));
  // Close the full top, including the centre. The rounded shoulder rolls
  // inward over a broad dome, with a separate underside for fabric thickness.
  const shell=profile.concat(cap,cap.slice().reverse().map(inside),
    profile.slice().reverse().map(point=>new THREE.Vector3(point.x-.006,point.y,point.z-.006)),[profile[0]]);
  const rows=shell.map(point=>Array.from({length:33},(_,j)=>{
    const angle=j*Math.PI/16;return new THREE.Vector3(Math.cos(angle)*point.x,point.y,Math.sin(angle)*point.z-.005);
  }));
  return garmentSurface([rows]);
}

function shortsGeometry(body,{rolled=false}={}){
  const grids=[];
  for(const side of [-1,1]){
    // Fit the cuff to the actual compact thigh, not the old wide stance.
    const p=body.geometry.attributes.position,hemY=golferModelHeight(.34);
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=0;i<p.count;i++)if(Math.sign(p.getX(i))===side&&Math.abs(p.getY(i)-hemY)<.015){
      const point=body.getVertexPosition(i,new THREE.Vector3());
      minX=Math.min(minX,point.x);maxX=Math.max(maxX,point.x);minZ=Math.min(minZ,point.z);maxZ=Math.max(maxZ,point.z);
    }
    const centre=new THREE.Vector3((minX+maxX)/2,.34,(minZ+maxZ)/2),rows=[];
    const rx=(maxX-minX)/2+.010,rz=(maxZ-minZ)/2+.010;
    const leg=new THREE.Vector3(0,-1,0),across=new THREE.Vector3(1,0,0),depth=new THREE.Vector3(0,0,1);
    for(let row=0;row<=16;row++){
      const t=row/16,ring=[];
      for(let j=0;j<=32;j++){
        const u=j/32,outer=u<=.5;
        let start;
        if(outer){
          const theta=(side<0?Math.PI/2:-Math.PI/2)+u*Math.PI*2;
          start=new THREE.Vector3(Math.cos(theta)*.145,.645,Math.sin(theta)*.145);
        }else{
          const v=(u-.5)*2,angle=v*Math.PI,c=Math.abs(Math.cos(angle))<1e-10?0:Math.cos(angle);
          const sine=v===0||v===1?0:Math.sin(angle);
          // A rounded U under the pelvis, with a broad front and back.
          // An elliptical inseam started receding immediately below the
          // waistband and pulled the front into a deep, sharp vertical fold.
          // Keep a broad, almost vertical fly panel. Turn underneath only
          // near the crotch, so the front is not pulled into a high V crease.
          const y=.645-.187*Math.max(0,sine)**.2;
          // The gusset narrows with the surrounding leg. Keeping waist
          // depth all the way down here made it protrude like little wings
          // in side view, beyond the front and back of either cuff.
          const down=(.645-y)/(.645-.34),radius=THREE.MathUtils.lerp(.145,rz,down);
          start=new THREE.Vector3(0,y,
            centre.z*down+(side<0?-1:1)*radius*Math.sign(c)*Math.abs(c)**.5);
        }
        // Both leg loops meet at the central curved inseam, rather than
        // overlapping separate boxes or leaving a sharp V at the crotch.
        const theta=(side<0?Math.PI/2:-Math.PI/2)+u*Math.PI*2;
        const end=centre.clone().addScaledVector(across,Math.cos(theta)*rx).addScaledVector(depth,Math.sin(theta)*rz);
        // Keep a continuous taper and evenly spaced rows. Easing the lower
        // rows independently pulled the gusset outside its neighbours.
        const point=start.clone().lerp(end,t);
        if(rolled){
          const roll=.006*Math.exp(-(((point.y-.356)/.014)**4));
          point.addScaledVector(across,Math.cos(theta)*roll).addScaledVector(depth,Math.sin(theta)*roll);
        }
        if(point.y>.612){
          // The waistband tucks inside the shirt's inner wall. This prevents
          // upper corners from cutting through the curved hem on a turn.
          let i=0;while(i<torsoProfile.length-2&&point.y>torsoProfile[i+1][1])i++;
          const a=torsoProfile[i],b=torsoProfile[i+1],blend=THREE.MathUtils.clamp((point.y-a[1])/(b[1]-a[1]),0,1);
          const rx=THREE.MathUtils.lerp(a[0],b[0],blend)-.012,rz=THREE.MathUtils.lerp(a[2],b[2],blend)-.012;
          const radius=Math.hypot(point.x/rx,(point.z+.005)/rz);
          if(radius>1){const fit=THREE.MathUtils.lerp(1,1/radius,THREE.MathUtils.smoothstep(point.y,.612,.635));point.x*=fit;point.z=(point.z+.005)*fit-.005;}
        }
        ring.push(point);
      }
      rows.push(ring);
    }
    // Roll the fabric inward at the open cuff. The leg remains visible inside.
    const hem=rows.at(-1);
    rows.push(hem.map(point=>point.clone().lerp(centre,.055).addScaledVector(leg,-.003)));
    rows.push(hem.map(point=>point.clone().lerp(centre,.085).addScaledVector(leg,-.012)));
    // Reverse the strip because these rows travel from waist toward the feet.
    grids.push(rows.reverse());
  }
  const geometry=garmentSurface(grids),count=geometry.attributes.position.count;
  geometry.setAttribute('clothSide',new THREE.Float32BufferAttribute(Array.from({length:count},(_,i)=>i<count/2?-1:1),1));
  return geometry;
}

function subdivide(geometry){
  // Internal vertices let the fabric bend with the hips instead of spanning
  // an entire moving leg with one long, rigid triangle.
  const original=geometry.index?geometry.toNonIndexed():geometry;
  const p=original.attributes.position,n=original.attributes.normal,positions=[],normals=[],sides=[],sourceSides=original.attributes.clothSide;
  function triangle(a,b,c,na,nb,nc,depth=0,side=0){
    if(depth<3&&Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))>.1**2){
      const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);
      const nab=na.clone().add(nb).normalize(),nbc=nb.clone().add(nc).normalize(),nca=nc.clone().add(na).normalize();
      triangle(a,ab,ca,na,nab,nca,depth+1,side);triangle(ab,b,bc,nab,nb,nbc,depth+1,side);
      triangle(ca,bc,c,nca,nbc,nc,depth+1,side);triangle(ab,bc,ca,nab,nbc,nca,depth+1,side);return;
    }
    positions.push(...a.toArray(),...b.toArray(),...c.toArray());normals.push(...na.toArray(),...nb.toArray(),...nc.toArray());
    sides.push(side,side,side);
  }
  for(let i=0;i<p.count;i+=3)triangle(...[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,i+j)),...[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(n,i+j)),0,sourceSides?.getX(i)??0);
  const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));result.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  if(sourceSides)result.setAttribute('clothSide',new THREE.Float32BufferAttribute(sides,1));
  if(original!==geometry)original.dispose();geometry.dispose();return result;
}

function bindGarment(name,geometry,material,body){
  let cached=garmentGeometry.get(body.geometry);
  if(!cached){cached=new Map();garmentGeometry.set(body.geometry,cached);}
  if(cached.has(name)){geometry.dispose();return garmentMesh(name,cached.get(name),material,body);}
  geometry=subdivide(geometry);
  const p=geometry.attributes.position;
  // Author prints and seams in the relaxed fabric, before fitting it to the
  // skeleton. Patterns then follow walking/seated poses without sliding.
  geometry.setAttribute('clothPoint',p.clone());
  // Apply the same leg reduction as the skin and skeleton before binding.
  // The shirt/collar translate intact; the shorts shorten with the thighs.
  for(let i=0;i<p.count;i++)p.setY(i,golferModelHeight(p.getY(i)));
  const normal=geometry.attributes.normal;
  for(let i=0;i<normal.count;i++){
    const n=new THREE.Vector3().fromBufferAttribute(normal,i);
    if(p.getY(i)<golferModelHeight(.6))n.y/=PLAYER_LEG_SCALE;
    n.normalize();normal.setXYZ(i,n.x,n.y,n.z);
  }
  const indices=[],weights=[],point=new THREE.Vector3();
  const starts=body.skeleton.boneInverses.map(inverse=>new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert()));
  const posedStarts=body.skeleton.bones.map(bone=>bone.position.clone());
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i);const influences=new Map();
    if(name.startsWith('Golfer shorts')){
      // Smooth anatomical weights, rather than whichever triangle happens
      // to be nearest on the inverse-fitted leg mesh. Nearest-surface jumps
      // made adjacent cloth vertices twist in different directions.
      const cuffPoint=point.clone(),side=geometry.attributes.clothSide?.getX(i);
      // The two panel edges must select identical bones. Tiny sine/cosine
      // residues at x=0 otherwise break equal-weight ties in opposite ways,
      // opening a crack when the left and right legs move independently.
      for(const axis of ['x','y','z'])cuffPoint[axis]=Math.round(cuffPoint[axis]*1e6)/1e6;
      // The inner cuff can approach the centre line, but still belongs to
      // exactly one thigh. Blending it with the opposite leg stretches it
      // across the gap in walking and seated poses.
      if(side&&point.y<golferModelHeight(.45))cuffPoint.x=side*Math.max(.007,Math.abs(point.x));
      for(const [bone,weight] of golferLegInfluences(cuffPoint,posedStarts))influences.set(bone,weight);
    }else{
      // Shirt and collar belong to the spine, never the nearby thigh. This
      // keeps the hem and sleeves smooth even when the legs move underneath.
      const y=point.y;let lower=0;
      while(lower<8&&y>starts[lower+1].y)lower++;
      const t=THREE.MathUtils.clamp((y-starts[lower].y)/(starts[lower+1].y-starts[lower].y),0,1);
      influences.set(lower,1-t);influences.set(lower+1,t);
    }
    const selected=[...influences].filter(([,weight])=>weight>1e-8).sort((a,b)=>b[1]-a[1]).slice(0,4),sum=selected.reduce((value,[,weight])=>value+weight,0);
    for(let j=0;j<4;j++){indices.push(selected[j]?.[0]??0);weights.push((selected[j]?.[1]??0)/sum);}
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  if(name.startsWith('Golfer shorts'))fitShortsToRestPose(geometry,body);
  // Subdivision adds shared edge samples too. Weld the final samples after
  // binding so they cannot leave a dotted lighting seam across the fabric.
  weldGarmentNormals(geometry);
  cached.set(name,geometry);return garmentMesh(name,geometry,material,body);
}

function fitShortsToRestPose(geometry,body){
  // The authored cloth is the desired STANDING surface, not the skeleton's
  // old bent bind pose. Invert its skin transform once so resting shorts keep
  // their smooth surface and all animation is relative to that surface.
  body.skeleton.update();
  const p=geometry.attributes.position,n=geometry.attributes.normal,w=geometry.attributes.skinWeight,s=geometry.attributes.skinIndex;
  const blend=new THREE.Matrix4(),matrix=new THREE.Matrix4(),inverse=new THREE.Matrix4(),normals=new THREE.Matrix3(),point=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    blend.elements.fill(0);
    for(let j=0;j<4;j++){
      matrix.fromArray(body.skeleton.boneMatrices,s.array[i*4+j]*16);
      for(let k=0;k<16;k++)blend.elements[k]+=matrix.elements[k]*w.array[i*4+j];
    }
    blend.premultiply(body.bindMatrixInverse).multiply(body.bindMatrix);inverse.copy(blend).invert();
    point.fromBufferAttribute(p,i).applyMatrix4(inverse);p.setXYZ(i,point.x,point.y,point.z);
    normals.setFromMatrix4(blend).transpose();point.fromBufferAttribute(n,i).applyMatrix3(normals).normalize();n.setXYZ(i,point.x,point.y,point.z);
  }
  geometry.computeBoundingSphere();
}
function garmentMesh(name,geometry,material,body){
  const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;mesh.bind(body.skeleton,body.bindMatrix);
  mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;return mesh;
}

export function createStickClothing(character){
  if(character.clothing)return character.clothing;
  character.root.updateMatrixWorld(true);
  const shirtMaterial=new THREE.MeshStandardMaterial({color:'#487b56',roughness:.9});
  const shortsMaterial=new THREE.MeshStandardMaterial({color:'#d7caa5',roughness:.94});
  const trimMaterial=new THREE.MeshStandardMaterial({color:'#d7caa5',roughness:.9,side:THREE.DoubleSide});
  const shirtDetail=createClothMaterialDetail(shirtMaterial,'shirt'),shortsDetail=createClothMaterialDetail(shortsMaterial,'shorts');
  const shirt=bindGarment('Golfer shirt',shirtGeometry(),shirtMaterial,character.parts.body);
  const shorts=bindGarment('Golfer shorts',shortsGeometry(character.parts.body),shortsMaterial,character.parts.body);
  const classicShorts=shorts.geometry;
  const rolledShorts=bindGarment('Golfer shorts rolled',shortsGeometry(character.parts.body,{rolled:true}),shortsMaterial,character.parts.body).geometry;
  // Two small folded polo collar pieces, above the shirt rather than a
  // stripe painted around the neck. Plain/striped shirts keep a crew neck.
  const collar=new THREE.Group();collar.name='Polo collar';
  for(const side of [-1,1]){
    const shape=new THREE.Shape();shape.moveTo(side*.014,1.089);
    shape.lineTo(side*.047,1.106);shape.quadraticCurveTo(side*.051,1.108,side*.053,1.102);
    shape.lineTo(side*.061,1.074);shape.quadraticCurveTo(side*.063,1.070,side*.058,1.067);
    shape.lineTo(side*.032,1.050);shape.quadraticCurveTo(side*.028,1.047,side*.026,1.054);
    shape.lineTo(side*.011,1.083);shape.quadraticCurveTo(side*.009,1.087,side*.014,1.089);shape.closePath();
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:.002,bevelEnabled:true,bevelSegments:2,bevelSize:.0015,bevelThickness:.001,curveSegments:8}),positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i);positions.setZ(i,-.101*Math.sqrt(Math.max(.1,1-(x/.104)**2))-.009-positions.getZ(i));
    }
    geometry.computeVertexNormals();
    collar.add(bindGarment(side<0?'Left folded collar':'Right folded collar',geometry,trimMaterial,character.parts.body));
  }
  character.root.add(shirt,shorts,collar);
  character.clothing={shirt,shorts,collar,apply(style,colors){
    const {shirt:top,pants,skin,outfit,pantsStyle}=style;
    shirtMaterial.color.set(colors[top]);shortsMaterial.color.set(colors[pants]);
    trimMaterial.color.copy(shirtMaterial.color).lerp(new THREE.Color('#fff5d9'),.14);
    shorts.geometry=pantsStyle==='rolled'?rolledShorts:classicShorts;
    shirtDetail.apply(style);shortsDetail.apply(style);collar.visible=outfit==='polo'||outfit==='camp';
    character.parts.body.material.color.set(colors[skin]);
  }};
  return character.clothing;
}
