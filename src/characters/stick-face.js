import * as THREE from 'three';
import { FACE_CATALOGS, faceFeatureLayout, FACE_PALETTE, FACE_PAINT_SHADOWS } from './face-expressions.js';
import { composeFace } from './face-composition.js';
import { createFaceAdjustment } from './face-adjustments.js';
import { eyeColor } from './eye-colors.js';

const colorRoles=Object.keys(FACE_PALETTE),palette=FACE_PALETTE;
function drawingPaths(data){
  const tokens=data.match(/[MLQCZ]|[-+]?(?:\d*\.?\d+)(?:[eE][-+]?\d+)?/g)??[],paths=[];
  let path=null,i=0;
  const number=()=>Number(tokens[i++]);
  while(i<tokens.length){
    const command=tokens[i++];
    if(command==='M'){if(path)paths.push(path);path=new THREE.Path();path.moveTo(number(),number());}
    else if(command==='L')path.lineTo(number(),number());
    else if(command==='Q')path.quadraticCurveTo(number(),number(),number(),number());
    else if(command==='C')path.bezierCurveTo(number(),number(),number(),number(),number(),number());
    else if(command==='Z')path.closePath();
    else throw new Error(`Unsupported face drawing command: ${command}`);
  }
  if(path)paths.push(path);return paths;
}

function buildDrawing(art,kind,id,radius){
  const position=[],normals=[],colors=[],pupils=[],layers=[],roles=[],paintBlend=[],brows=[],clips=[];
  let paintTop=0,paintHeight=0,isBrow=false,clip=null;
  const {scale,y:centre}=faceFeatureLayout(kind,id);
  function addTriangle(a,b,c,color,pupil,layer,depth=0){
    if(depth<5&&Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))>5.5**2){
      const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);
      addTriangle(a,ab,ca,color,pupil,layer,depth+1);addTriangle(ab,b,bc,color,pupil,layer,depth+1);
      addTriangle(ca,bc,c,color,pupil,layer,depth+1);addTriangle(ab,bc,ca,color,pupil,layer,depth+1);return;
    }
    for(const point of [a,b,c]){
      const x=(point.x-64)*scale,y=(32-point.y)*scale+centre;
      const z=-Math.sqrt(Math.max(.0001,radius*radius-x*x-y*y));
      position.push(x,y,z-layer);normals.push(x/radius,y/radius,z/radius);
      colors.push(1,1,1);pupils.push(pupil?1:0);layers.push(layer);roles.push(colorRoles.indexOf(color));
      brows.push(isBrow?1:0);
      clips.push(...(clip?[(clip[0]-64)*scale,(32-clip[1])*scale+centre,clip[2]*scale,clip[3]*scale]:[0,0,0,0]));
      paintBlend.push(kind==='eyes'&&FACE_PAINT_SHADOWS[color]&&paintHeight>10?THREE.MathUtils.clamp((point.y-paintTop)/paintHeight,0,1):0);
    }
  }
  function fill(points,color,pupil,layer){
    if(!color||color==='none'||points.length<3)return;
    const shape=new THREE.Shape(points),g=new THREE.ShapeGeometry(shape,12),p=g.attributes.position,ids=g.index?.array;
    for(let i=0;i<(ids?.length??p.count);i+=3){
      const triangle=[0,1,2].map(j=>new THREE.Vector2(p.getX(ids?.[i+j]??i+j),p.getY(ids?.[i+j]??i+j)));
      addTriangle(...triangle,color,pupil,layer);
    }
    g.dispose();
  }
  function stroke(points,width,color,pupil,layer){
    if(!color||color==='none'||points.length<2)return;
    const closed=points[0].distanceToSquared(points.at(-1))<1e-8;
    if(closed)points=points.slice(0,-1);
    const left=[],right=[];
    for(let i=0;i<points.length;i++){
      const before=points[(i-1+points.length)%points.length],after=points[(i+1)%points.length];
      const tangent=(!closed&&i===0?after.clone().sub(points[i]):!closed&&i===points.length-1?points[i].clone().sub(before):after.clone().sub(before)).normalize();
      const normal=new THREE.Vector2(-tangent.y,tangent.x).multiplyScalar(width/2);
      left.push(points[i].clone().add(normal));right.push(points[i].clone().sub(normal));
    }
    for(let i=0;i<(closed?points.length:points.length-1);i++){
      const next=(i+1)%points.length;addTriangle(left[i],right[i],left[next],color,pupil,layer);addTriangle(right[i],right[next],left[next],color,pupil,layer);
    }
    if(!closed)for(const end of [points[0],points.at(-1)])fill(Array.from({length:16},(_,i)=>new THREE.Vector2(end.x+Math.cos(i*Math.PI/8)*width/2,end.y+Math.sin(i*Math.PI/8)*width/2)),color,pupil,layer);
  }
  art.forEach((primitive,index)=>{
    isBrow=primitive.brow??false;clip=primitive.clip??null;
    const layer=.0013+index*.00006;
    const paths=primitive.type==='ellipse'?[new THREE.Path().absellipse(primitive.x,primitive.y,primitive.rx,primitive.ry,0,Math.PI*2,false)]:drawingPaths(primitive.d);
    const fillRole=kind==='mouth'&&primitive.fill==='ink'?'dark':kind==='eyes'&&primitive.fill==='dark'?'iris':primitive.fill;
    const contours=paths.map(path=>path.getPoints(16)),ys=contours.flat().map(point=>point.y);
    paintTop=Math.min(...ys);paintHeight=Math.max(...ys)-paintTop;
    for(const points of contours){fill(points,fillRole,primitive.pupil,layer);stroke(points,primitive.width,primitive.stroke,primitive.pupil,layer+.000025);}
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('facePupil',new THREE.Float32BufferAttribute(pupils,1));geometry.setAttribute('faceLayer',new THREE.Float32BufferAttribute(layers,1));
  geometry.setAttribute('faceBrow',new THREE.Float32BufferAttribute(brows,1));geometry.setAttribute('faceClip',new THREE.Float32BufferAttribute(clips,4));
  geometry.userData.colorRoles=roles;geometry.userData.paintBlend=paintBlend;geometry.computeBoundingSphere();geometry.computeBoundingBox();
  const withoutBrows=new THREE.Box3(),point=new THREE.Vector3();
  for(let i=0;i<pupils.length;i++)if(!brows[i])withoutBrows.expandByPoint(point.fromBufferAttribute(geometry.attributes.position,i));
  geometry.userData.withoutBrows=withoutBrows;return geometry;
}

function decalMaterial(kind,radius,uniforms){
  const adjustment=createFaceAdjustment(kind,radius);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,fog:true,depthWrite:false,roughness:.86,metalness:0});
  // Test against the head, then layer the vector strokes in drawing order.
  // Not writing ink depth prevents tiny overlapping facial layers flickering.
  material.userData.flatFaceDecal=true;
  material.userData.faceAdjustment=adjustment;
  const offset={value:new THREE.Vector2()};material.userData.faceOffset=offset;
  material.name=`Painted ${kind}`;material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,adjustment.uniforms,{faceOffset:offset});
    shader.vertexShader=`uniform float faceBlink,faceMouth,faceIndependentBrows;uniform vec2 faceGaze,faceOffset;
      attribute float facePupil,faceLayer,faceBrow;attribute vec4 faceClip;
      varying vec2 faceClipPoint;varying float faceClipEnabled,faceVisible,faceSide;\n`+shader.vertexShader;
    shader.vertexShader=adjustment.declarations+shader.vertexShader;
    const surfacePoint=`
      vec2 facePoint=position.xy;
      ${kind==='eyes'?'facePoint+=faceGaze*facePupil;facePoint.y=.042+(facePoint.y-.042)*faceBlink;':kind==='mouth'?'facePoint.y=-.09+(facePoint.y+.09)*faceMouth;':''}
      facePoint+=faceOffset;
      ${adjustment.glsl}
    `;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      {${surfacePoint}objectNormal=normalize(vec3(facePoint,-sqrt(max(.0001,${radius*radius}-dot(facePoint,facePoint)))));}`);
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      ${surfacePoint}transformed=vec3(facePoint,-sqrt(max(.0001,${radius*radius}-dot(facePoint,facePoint)))-faceLayer);
      faceVisible=1.0-faceBrow*faceIndependentBrows;faceSide=facePoint.x;
      faceClipEnabled=step(.0001,faceClip.z);
      faceClipPoint=(position.xy+faceGaze*facePupil-faceClip.xy)/max(faceClip.zw,vec2(.0001));`);
    shader.fragmentShader=`uniform float faceEyePatch;varying vec2 faceClipPoint;varying float faceClipEnabled,faceVisible,faceSide;\n`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(faceVisible<.5)discard;
      ${kind==='eyes'?'if(faceEyePatch>.5&&faceSide<0.0)discard;if(faceClipEnabled>.5&&dot(faceClipPoint,faceClipPoint)>1.0)discard;':''}`);
  };
  material.customProgramCacheKey=()=>`painted-golfer-${kind}-adjustable-v2`;return material;
}

export function createStickFace(head,{blinkInterval=4.2}={}){
  const radius=head.geometry.parameters.radius,root=new THREE.Group();root.name='Golfer face';head.add(root);
  const uniforms={faceBlink:{value:1},faceGaze:{value:new THREE.Vector2()},faceMouth:{value:1},faceIndependentBrows:{value:0},faceEyePatch:{value:0}};
  const materials=Object.fromEntries(Object.keys(FACE_CATALOGS).map(kind=>[kind,decalMaterial(kind,radius,uniforms)]));
  // Some features are only built after selection; include their materials in
  // portrait lighting before their first mesh exists.
  root.userData.portraitMaterials=Object.values(materials);
  const groups=Object.fromEntries(Object.keys(FACE_CATALOGS).map(kind=>[kind,{}])),cache=new Map();let current={},lightInk=false,currentIris=eyeColor('dark');
  for(const [kind,catalog] of Object.entries(FACE_CATALOGS))for(const id of Object.keys(catalog)){
    const group=new THREE.Group();group.name=`${id} ${kind}`;group.visible=false;groups[kind][id]=group;root.add(group);
  }
  let time=0,blinkTime=-1,nextBlink=blinkInterval,blinkCount=0,expressionTime=10;
  function recolor(geometry){
    const colors=geometry.attributes.color;
    const values=colorRoles.map(role=>new THREE.Color(role==='iris'?currentIris:role==='ink'&&lightInk?'#fff4dc':role==='frame'&&lightInk?'#dabd84':palette[role]));
    const shadows=colorRoles.map(role=>role==='iris'?new THREE.Color(currentIris).lerp(new THREE.Color('#14202d'),.35):new THREE.Color(role==='ink'&&lightInk?'#d5c6a5':role==='frame'&&lightInk?'#a38655':FACE_PAINT_SHADOWS[role]??palette[role]));
    const paint=new THREE.Color();
    for(let i=0;i<colors.count;i++){
      const role=geometry.userData.colorRoles[i];paint.copy(values[role]).lerp(shadows[role],geometry.userData.paintBlend[i]);
      colors.setXYZ(i,paint.r,paint.g,paint.b);
    }colors.needsUpdate=true;
  }
  function apply(style){
    for(const material of Object.values(materials))material.userData.faceAdjustment.apply(style);
    const changed=current.eyes!==style.eyes||current.mouth!==style.mouth;
    current=Object.fromEntries(Object.entries(FACE_CATALOGS).map(([kind,catalog])=>[kind,catalog[style[kind]]?style[kind]:'none']));
    const useLightInk=style.skin==='deepBrown'||style.skin==='darkBrown';
    const nextIris=eyeColor(style.eyeColor),recolorAll=lightInk!==useLightInk||currentIris!==nextIris;
    lightInk=useLightInk;currentIris=nextIris;
    const bounds={};
    uniforms.faceIndependentBrows.value=current.brows!=='none'?1:0;
    uniforms.faceEyePatch.value=current.detail==='eyePatch'?1:0;
    for(const [kind,catalog] of Object.entries(FACE_CATALOGS)){
      const key=`${kind}:${current[kind]}`,group=groups[kind][current[kind]];
      if(!cache.has(key)&&catalog[current[kind]].art.length){
        const geometry=buildDrawing(catalog[current[kind]].art,kind,current[kind],radius);recolor(geometry);
        const mesh=new THREE.Mesh(geometry,materials[kind]);mesh.name=`2D ${current[kind]} ${kind}`;mesh.renderOrder=2+Object.keys(FACE_CATALOGS).indexOf(kind);mesh.castShadow=false;mesh.receiveShadow=true;group.add(mesh);cache.set(key,mesh);
      }
      if(cache.has(key)){
        const geometry=cache.get(key).geometry;
        const box=kind==='eyes'&&uniforms.faceIndependentBrows.value?geometry.userData.withoutBrows:geometry.boundingBox;
        bounds[kind]={minX:box.min.x,maxX:box.max.x,minY:box.min.y,maxY:box.max.y};
      }
      for(const [id,part] of Object.entries(groups[kind]))part.visible=id===current[kind];
    }
    const offsets=composeFace(current,bounds);
    for(const [kind,offset] of Object.entries(offsets))materials[kind].userData.faceOffset.value.set(offset.x,offset.y);
    if(recolorAll)for(const mesh of cache.values())recolor(mesh.geometry);
    if(changed){expressionTime=0;blinkTime=-1;uniforms.faceBlink.value=1;}
  }
  function update(dt,movement={}){
    if(!(dt>0))return;
    dt=Math.min(dt,.1);time+=dt;expressionTime+=dt;
    if(time>=nextBlink&&blinkTime<0){blinkTime=0;blinkCount++;nextBlink=time+blinkInterval+.7*Math.sin(blinkCount*2.7);}
    if(blinkTime>=0){blinkTime+=dt;const t=blinkTime/.19;uniforms.faceBlink.value=1-.94*Math.sin(Math.min(1,t)*Math.PI)**2;if(t>=1){blinkTime=-1;uniforms.faceBlink.value=1;}}
    const gaze=uniforms.faceGaze.value;
    gaze.x=THREE.MathUtils.damp(gaze.x,.003*Math.sin(time*.62)+.0012*Math.sin(time*1.07),3,dt);
    gaze.y=THREE.MathUtils.damp(gaze.y,.0016*Math.sin(time*.47),3,dt);
    const lively=['laugh','gasp','openSmile','tongue','blep','oh'].includes(current.mouth);
    const speed=Math.hypot(movement.x??0,movement.z??0);
    uniforms.faceMouth.value=1+(lively ? .07 : .018)*Math.sin(time*(lively?3:1.8))+Math.sin(expressionTime*12)*.08*Math.exp(-expressionTime*6)+Math.min(speed,4)*.004;
  }
  return {root,groups,materials,uniforms,apply,update,get style(){return {...current};},get blinkCount(){return blinkCount;},get meshes(){return [...cache.values()];}};
}
