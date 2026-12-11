import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {createChampionshipLayout} from './championship-course.js';
import atlasData from './assets/course-map-atlas.json' with {type:'json'};
import {projectCourseMap} from './course-map-raster.js';

export function courseMapData(course,half=null){
  // This is the full championship course, even when the board is in the hub.
  // The eighteen separate islands use these authored routes in actual play.
  const {holes,bunkers}=createChampionshipLayout();
  const tee=holes[0].tee;
  const points=holes.flatMap(hole=>hole.route);
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const padding=Math.max(18,(maxX-minX)*.1,(maxZ-minZ)*.15);
  const bounds={minX:minX-padding,maxX:maxX+padding,minZ:minZ-padding,maxZ:maxZ+padding};
  // An exceptional round: birdies throughout, with eagles on the par fives.
  const par=holes.reduce((sum,hole)=>sum+hole.par,0),scores=holes.map(hole=>hole.par-(hole.par===5?2:1));
  const strokes=scores.reduce((sum,score)=>sum+score,0);
  const section=half===0||half===1,shown=section?holes.slice(half*9,half*9+9):holes;
  const shownScores=section?scores.slice(half*9,half*9+9):scores,shownPar=shown.reduce((sum,hole)=>sum+hole.par,0);
  const shownStrokes=shownScores.reduce((sum,score)=>sum+score,0);
  return {name:section?(half===0?'Front Nine':'Back Nine'):'The 18 Island Course',holes:shown,bunkers,tee:{x:tee.x,z:tee.z},bounds,par:shownPar,coursePar:par,
    record:{holder:'The Groundskeeper',scores:shownScores,strokes:shownStrokes,underPar:shownStrokes-shownPar,courseStrokes:strokes,courseUnderPar:strokes-par}};
}

export function createCourseMapTexture(course,renderer,{half=null}={}){
  const data=courseMapData(course,half),section=data.holes.length===9,canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1536;
  const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);
  ctx.scale(2,2);
  texture.name=`${data.name} map and groundskeeper record`;texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??4);
  const font=getComputedStyle(document.documentElement).getPropertyValue('--game-font').trim()||"'DynaPuff',sans-serif";
  let alive=true;texture.addEventListener('dispose',()=>{alive=false;});
  const atlas=new Image();let atlasReady=false;
  const tileWidth=section?294:148,tileHeight=section?136:106;
  const draw=()=>{
    if(!alive)return;
    ctx.fillStyle='#233f30';ctx.fillRect(0,0,1024,768);
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#fff3d2';
    ctx.font=`700 49px ${font}`;ctx.fillText(data.name.toUpperCase(),48,57,925);
    ctx.font=`600 23px ${font}`;ctx.fillStyle='#c7cfab';ctx.fillText(section?`HOLES ${data.holes[0].id}–${data.holes.at(-1).id}  ·  PAR ${data.par}`:`18 HOLES  ·  18 ISLANDS  ·  PAR ${data.par}`,50,111);
    ctx.font=`600 15px ${font}`;
    for(const [i,[label,color]] of [['TEE','#fff3d2'],['GREEN','#c4d38e'],['SAND','#e0cb97'],['WATER','#67978b']].entries()){
      const x=635+i*87;ctx.fillStyle=color;ctx.fillRect(x,105,9,9);ctx.fillStyle='#c7cfab';ctx.fillText(label,x+15,110);
    }
    // Eighteen independent, north-up maps. Each raster uses the exact seed,
    // local coordinates and terrain/surface masks of that playable island.
    atlasData.holes.filter(hole=>data.holes.some(shown=>shown.id===hole.id)).forEach((hole,index)=>{
      const columns=section?3:6,x=48+index%columns*(section?312:156),y=140+Math.floor(index/columns)*(section?145:115);
      ctx.fillStyle='#2d4939';ctx.beginPath();ctx.roundRect(x,y,tileWidth,tileHeight,7);ctx.fill();
      ctx.fillStyle='#e7d5a4';ctx.beginPath();ctx.arc(x+12,y+12,8,0,Math.PI*2);ctx.fill();
      ctx.textAlign='center';ctx.fillStyle='#233f30';ctx.font=`700 ${section?12:10}px ${font}`;ctx.fillText(String(hole.id),x+12,y+12);
      ctx.textAlign='left';ctx.fillStyle='#fff3d2';ctx.font=`600 ${section?14:10}px ${font}`;ctx.fillText(hole.name.toUpperCase(),x+26,y+12,tileWidth-32);
      const imageWidth=section?205:tileWidth-8;
      const image={x:x+(tileWidth-imageWidth)/2,y:y+24,width:imageWidth,height:imageWidth*hole.tile.height/hole.tile.width};
      if(atlasReady){
        const tile=hole.tile;ctx.imageSmoothingEnabled=true;ctx.drawImage(atlas,tile.x,tile.y,tile.width,tile.height,image.x,image.y,image.width,image.height);
        const tee=projectCourseMap(hole.tee,hole.bounds,image.width,image.height),green=projectCourseMap(hole.green,hole.bounds,image.width,image.height);
        ctx.fillStyle='#fff3d2';ctx.strokeStyle='#233f30';ctx.lineWidth=.6;
        ctx.beginPath();ctx.roundRect(image.x+tee.x-2,image.y+tee.y-2,4,4,1);ctx.fill();ctx.stroke();
        const gx=image.x+green.x,gy=image.y+green.y;
        ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx,gy-7);ctx.strokeStyle='#fff3d2';ctx.lineWidth=1.1;ctx.stroke();
        ctx.beginPath();ctx.moveTo(gx,gy-7);ctx.lineTo(gx+4.5,gy-5);ctx.lineTo(gx,gy-3);ctx.closePath();ctx.fillStyle='#ebc17b';ctx.fill();
      }
      ctx.textAlign='center';ctx.fillStyle='#c7cfab';ctx.font=`500 ${section?12:10}px ${font}`;ctx.fillText(`PAR ${hole.par}  ·  ${hole.length} m`,x+tileWidth/2,y+(section?125:98));
    });
    for(let half=0;half<(section?1:2);half++){
      const y=section?588:503+half*79;ctx.textAlign='left';ctx.font=`600 18px ${font}`;ctx.fillStyle='#c7cfab';
      ['HOLE','PAR','KEEPER'].forEach((label,row)=>ctx.fillText(label,48,y+row*24));
      data.holes.slice(half*9,half*9+9).forEach((hole,i)=>{
        const x=(section?176:194)+i*(section?85:91);ctx.textAlign='center';ctx.fillStyle='#fff3d2';ctx.fillText(String(hole.id),x,y);
        ctx.fillStyle='#c7cfab';ctx.fillText(String(hole.par),x,y+24);
        ctx.fillStyle=data.record.scores[half*9+i]<hole.par?'#efcc8b':'#fff3d2';ctx.fillText(String(data.record.scores[half*9+i]),x,y+48);
      });
      if(section){ctx.textAlign='center';ctx.fillStyle='#fff3d2';ctx.fillText('TOTAL',959,y);ctx.fillText(String(data.par),959,y+24);ctx.fillStyle='#efcc8b';ctx.fillText(String(data.record.strokes),959,y+48);}
    }
    ctx.strokeStyle='#718260';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(48,655);ctx.lineTo(976,655);ctx.stroke();
    ctx.textAlign='left';ctx.fillStyle='#c7cfab';ctx.font=`600 21px ${font}`;ctx.fillText('COURSE RECORD',48,686);
    ctx.fillStyle='#fff3d2';ctx.font=`700 31px ${font}`;ctx.fillText(data.record.holder,48,733,540);
    ctx.textAlign='right';ctx.fillStyle='#c7cfab';ctx.font=`600 22px ${font}`;ctx.fillText(`COURSE PAR  ${data.coursePar}`,970,686);
    ctx.fillStyle='#fff3d2';ctx.font=`700 32px ${font}`;ctx.fillText(`${data.record.courseStrokes} STROKES  (${data.record.courseUnderPar})`,970,733);
    texture.needsUpdate=true;
  };
  atlas.onload=()=>{atlasReady=true;draw();};atlas.src=publicAsset('images/course-hole-maps.png');
  draw();document.fonts?.load(`700 49px ${font}`).then(draw).catch(()=>{});return texture;
}

const boxPlanes=[{x:1,y:0,z:0,constant:1},{x:-1,y:0,z:0,constant:1},{x:0,y:1,z:0,constant:1},
  {x:0,y:-1,z:0,constant:1},{x:0,y:0,z:1,constant:1},{x:0,y:0,z:-1,constant:1}];

export function placeCourseMapSign(scene,chair,course,{texture=null,renderer=null}={}){
  if(!chair)return null;
  chair.updateWorldMatrix(true,false);
  const root=new THREE.Group();root.name='Front nine and back nine course signs';
  const right=new THREE.Vector3(1,0,0).transformDirection(chair.matrixWorld);
  root.position.copy(chair.getWorldPosition(new THREE.Vector3())).addScaledVector(right,-5.90);root.position.y=0;
  const tee=course.terrain.tees?.[0]??course.holes?.[0]?.tee??{x:0,z:-1.25};
  const wood=new THREE.MeshStandardMaterial({color:'#a58051',roughness:.96});
  const postWood=new THREE.MeshStandardMaterial({color:'#785733',roughness:1});
  const boltMaterial=new THREE.MeshStandardMaterial({color:'#514532',roughness:.9});
  const parts=[],boards=[],textures=new Set();let board;
  const add=(name,geometry,material,position)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.set(...position);mesh.castShadow=mesh.receiveShadow=true;
    board.add(mesh);parts.push(mesh);return mesh;
  };
  scene.add(root);
  for(let half=0;half<2;half++){
    board=new THREE.Group();board.name=half===0?'Front nine course sign':'Back nine course sign';
    board.position.copy(right).multiplyScalar(half===0?-1.35:1.35);root.add(board);
    const world=board.getWorldPosition(new THREE.Vector3());
    board.rotation.y=Math.atan2(tee.x-world.x,tee.z-world.z);
    const feet=[-.96,.96].map(x=>new THREE.Vector3(x,0,-.035).applyQuaternion(board.quaternion).add(world));
    board.position.y=Math.max(...feet.map(p=>course.terrain.height(p.x,p.z)));
    for(const [i,x] of [-.96,.96].entries()){
      const bottom=course.terrain.height(feet[i].x,feet[i].z)-board.position.y-.025,top=2.42;
      add('Round map sign post',new THREE.CylinderGeometry(.055,.075,top-bottom,8),postWood,[x,(top+bottom)/2,-.035]);
    }
    add('Rounded solid wooden map frame',new RoundedBoxGeometry(2.44,1.88,.15,2,.035),wood,[0,1.45,0]);
    // Real wooden braces and a solid back remain visible when walking around.
    for(const y of [.87,2.03])add('Rear map sign brace',new RoundedBoxGeometry(2.23,.095,.07,1,.012),postWood,[0,y,-.10]);
    const boardTexture=texture??(typeof document==='undefined'?null:createCourseMapTexture(course,renderer,{half}));
    if(boardTexture)textures.add(boardTexture);
    const faceMaterial=new THREE.MeshStandardMaterial({color:boardTexture?'#ffffff':'#233f30',map:boardTexture,roughness:1,
      emissive:'#ffffff',emissiveMap:boardTexture,emissiveIntensity:boardTexture ? .10 : 0});
    const face=add('Painted hole map and course record',new THREE.PlaneGeometry(2.21,1.6575),faceMaterial,[0,1.45,.080]);
    face.castShadow=false;
    for(const x of [-1.15,1.15])for(const y of [.60,2.30]){
      const bolt=add('Dark map board fixing',new THREE.CylinderGeometry(.014,.014,.009,7),boltMaterial,[x,y,.081]);bolt.rotation.x=Math.PI/2;
    }
    board.userData.courseMap=courseMapData(course,half);boards.push(board);
  }
  root.updateMatrixWorld(true);
  root.userData.courseMap=courseMapData(course);
  root.userData.boards=boards;
  root.userData.clearing={x:root.position.x,z:root.position.z,radius:2.8};
  root.userData.obstacles=parts.filter(part=>part.name==='Round map sign post'||part.name==='Rounded solid wooden map frame').map(part=>{
    part.geometry.computeBoundingBox();const box=part.geometry.boundingBox,size=box.getSize(new THREE.Vector3()),centre=part.localToWorld(box.getCenter(new THREE.Vector3()));
    return {kind:'rock',name:part.name,x:centre.x,z:centre.z,y:centre.y-size.y*.31,rx:size.x/2,ry:size.y/2,rz:size.z/2,rotation:part.parent.rotation.y,importedRock:{planes:boxPlanes,tops:[]}};
  });
  root.userData.dispose=()=>{
    const geometries=new Set(),materials=new Set();root.traverse(part=>{if(part.geometry)geometries.add(part.geometry);if(part.material)materials.add(part.material);});
    for(const geometry of geometries)geometry.dispose();for(const material of materials)material.dispose();for(const item of textures)item.dispose();root.removeFromParent();
  };
  return root;
}
