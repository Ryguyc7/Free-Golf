import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const silhouette=[[0,0],[.32,.025],[.51,.075],[.64,.16],[.73,.29],[.785,.44],[.81,.68],
  [.815,.94],[.805,1.18],[.785,1.40],[.76,1.62],[.71,1.82],[.61,1.99],[.44,2.12],[.22,2.18],[0,2.20]];
const radiusAt=y=>{
  for(let i=1;i<silhouette.length;i++)if(y<=silhouette[i][1]){
    const [a,ay]=silhouette[i-1],[b,by]=silhouette[i];return THREE.MathUtils.lerp(a,b,(y-ay)/(by-ay));
  }
  return 0;
};
const faceZ=(x,y)=>Math.sqrt(Math.max(.01,radiusAt(y)**2-x*x));
export { faceZ as gentlemanFaceZ };

function bodySection(from,to){
  const profile=[[radiusAt(from),from],...silhouette.filter(([,y])=>y>from&&y<to),[radiusAt(to),to]];
  const curve=new THREE.SplineCurve(profile.map(([r,y])=>new THREE.Vector2(r,y)));
  const geometry=new THREE.LatheGeometry(curve.getPoints(60),64);
  return geometry;
}

function curvedShape(shape,depth=.055,bevel=.04){
  return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:6,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:20});
}

function moustacheGeometry(side){
  const geometry=new THREE.SphereGeometry(1,48,32),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=(p.getX(i)+1)/2,x=side*.52*t**1.35,cy=-.07*t+.015*Math.sin(t*Math.PI);
    const y=cy+p.getY(i)*.13,worldX=x+side*.015;
    const z=.04+.05*Math.sin(t*Math.PI)+p.getZ(i)*.10+faceZ(worldX,y+1.60)-faceZ(0,1.60);
    p.setXYZ(i,x,y,z);
  }
  if(side<0){const index=geometry.index;for(let i=0;i<index.count;i+=3){const a=index.getX(i);index.setX(i,index.getX(i+2));index.setX(i+2,a);}}
  geometry.computeVertexNormals();return geometry;
}

const collarLower=theta=>1.255-.27*(1-Math.abs(Math.sin(theta)))*(Math.cos(theta)>0?1:.12);

function bowWing(){
  const s=new THREE.Shape();s.moveTo(-.03,.065);
  s.bezierCurveTo(-.10,.08,-.20,.145,-.25,.10);
  s.bezierCurveTo(-.29,.06,-.29,-.08,-.25,-.11);
  s.bezierCurveTo(-.20,-.145,-.10,-.08,-.03,-.06);
  s.quadraticCurveTo(-.015,0,-.03,.065);return s;
}

function capCrown(){
  const positions=[],uv=[],indices=[],sides=64,rings=24;
  for(let ring=0;ring<=rings;ring++){
    const phi=ring/rings*Math.PI/2,r=Math.cos(phi),height=Math.pow(Math.sin(phi),.92)*.43;
    for(let side=0;side<=sides;side++){
      const theta=side/sides*Math.PI*2,front=Math.cos(theta);
      const x=Math.sin(theta)*r*.87,z=front*r*.735+.015*r;
      positions.push(x,height-.055*Math.max(0,front)*r,z);
      uv.push(x/1.74+.5,z/1.47+.5);
    }
  }
  for(let ring=0;ring<rings;ring++)for(let side=0;side<sides;side++){
    const a=ring*(sides+1)+side,b=a+1,c=a+sides+1,d=c+1;indices.push(a,b,c,b,d,c);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}

function collarGeometry(){
  const positions=[],uv=[],indices=[],sides=96;
  for(let ring=0;ring<=8;ring++)for(let side=0;side<=sides;side++){
    const theta=side/sides*Math.PI*2;
    const y=THREE.MathUtils.lerp(collarLower(theta),1.405,ring/8),r=radiusAt(y)+.018;
    positions.push(Math.sin(theta)*r,y,Math.cos(theta)*r);uv.push(side/sides,ring/8);
  }
  for(let ring=0;ring<8;ring++)for(let side=0;side<sides;side++){
    const a=ring*(sides+1)+side,b=a+1,c=a+sides+1,d=c+1;indices.push(a,b,c,b,d,c);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}

export function createGentlemanGolfer({textures={},scale=1}={}){
  const root=new THREE.Group();root.name='Gentleman Golfer';root.scale.setScalar(scale);
  const parts={},homes=new Map(),directions=new Map();
  const mat=(name,color,roughness=.7,map=null)=>{
    const material=new THREE.MeshStandardMaterial({color:map?'#ffffff':color,roughness,metalness:0,map});material.name=name;return material;
  };
  const materials={skin:mat('Warm peach skin','#efb285',.72),nose:mat('Nose peach','#f2b68b',.68),
    hair:mat('Ivory moustache and eyebrows','#f2e9e5',.66),eyes:mat('Soft black eyes','#181b18',.6),
    tweed:mat('Brown plaid tweed','#a36640',.93,textures.tweed),knit:mat('Cream cable knit','#e8cca1',.97,textures.knit),
    brown:mat('Chocolate brown base','#613b27',.8),trim:mat('Vest brown trim','#65432e',.82),
    shirt:mat('Ivory shirt collar','#f5edeb',.82),red:mat('Burgundy bow tie','#ad2d21',.65),button:mat('Button centre','#c2a082',.7)};
  for(const role of ['tweed','knit'])if(textures[`${role}Normal`]){
    materials[role].normalMap=textures[`${role}Normal`];materials[role].normalScale.setScalar(role==='knit'?.5:.16);
  }
  function part(name,position=[0,0,0],direction=[0,0,0]){
    const group=new THREE.Group();group.name=name;group.position.fromArray(position);root.add(group);parts[name]=group;
    homes.set(group,group.position.clone());directions.set(group,new THREE.Vector3(...direction));return group;
  }
  function mesh(parent,name,geometry,material,position=[0,0,0],size=null){
    const object=new THREE.Mesh(geometry,material);object.name=name;object.position.fromArray(position);
    if(size)object.scale.fromArray(size);object.castShadow=object.receiveShadow=true;parent.add(object);return object;
  }
  mesh(part('Body skin',[0,0,0],[0,.35,0]),'Skin shell',bodySection(1.21,2.20),materials.skin);
  mesh(part('Brown base',[0,0,0],[0,-.4,0]),'Rounded base',bodySection(0,.44),materials.brown);
  const vest=bodySection(.44,1.39);for(let i=0;i<vest.attributes.uv.count;i++)vest.attributes.uv.setX(i,vest.attributes.uv.getX(i)*2);
  mesh(part('Knitted vest',[0,0,0],[-.7,0,0]),'Vest shell',vest,materials.knit);
  mesh(part('Shirt collar',[0,0,0],[.7,.15,0]),'White V collar',collarGeometry(),materials.shirt);
  const trimPoints=Array.from({length:97},(_,i)=>{
    const theta=i/96*Math.PI*2,y=collarLower(theta),r=radiusAt(y)+.026;
    return new THREE.Vector3(Math.sin(theta)*r,y,Math.cos(theta)*r);
  });
  mesh(part('Vest V trim',[0,0,0],[.7,0,0]),'Brown neckline piping',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPoints,true),160,.026,7,true),materials.trim);
  const hat=part('Hat',[0,2.095,0],[0,.75,0]);
  mesh(hat,'Hat crown',capCrown(),materials.tweed);
  const bandPoints=Array.from({length:65},(_,i)=>{const t=i/64*Math.PI*2;return new THREE.Vector3(Math.sin(t)*.85,-.018-.055*Math.max(0,Math.cos(t)),Math.cos(t)*.72+.015);});
  mesh(hat,'Hat rolled band',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bandPoints,true),96,.045,8,true),materials.tweed);
  const brim=new THREE.SphereGeometry(1,48,16),brimUV=brim.attributes.uv,brimPosition=brim.attributes.position;
  for(let i=0;i<brimUV.count;i++)brimUV.setXY(i,brimPosition.getX(i)*.69/1.74+.5,(brimPosition.getZ(i)*.27+.68)/1.47+.5);
  mesh(hat,'Hat brim',brim,materials.tweed,[0,-.050,.68],[.69,.048,.27]);
  for(const side of [-1,1]){
    const label=side<0?'Left':'Right',x=side*.285;
    const brow=part(`${label} eyebrow`,[x,1.91,faceZ(x,1.91)+.015],[side*.4,.25,.5]);
    mesh(brow,`${label} white eyebrow`,new RoundedBoxGeometry(.30,.12,.085,4,.047),materials.hair);brow.rotation.z=side*-.035;
    const eye=part(`${label} eye`,[0,0,0],[side*.38,.1,.6]);
    class EyeCurve extends THREE.Curve{getPoint(t,target=new THREE.Vector3()){
      const px=x+.095*Math.cos(t*Math.PI),py=1.75+.066*Math.sin(t*Math.PI);return target.set(px,py,faceZ(px,py)+.021);
    }}
    mesh(eye,`${label} smiling eye`,new THREE.TubeGeometry(new EyeCurve(),24,.018,8,false),materials.eyes);
    const moustache=part(`${label} moustache`,[side*.015,1.60,faceZ(0,1.60)+.015],[side*.55,0,.6]);
    mesh(moustache,`${label} moustache lobe`,moustacheGeometry(side),materials.hair);
    const hand=part(`${label} hand`,[side*.955,1.025,.04],[side*.65,0,0]);
    mesh(hand,`${label} rounded hand`,new THREE.SphereGeometry(1,32,24),materials.skin,[0,0,0],[.17,.195,.175]);
  }
  mesh(part('Nose',[0,1.724,faceZ(0,1.724)+.055],[0,.1,.8]),'Round nose',new THREE.SphereGeometry(1,32,24),materials.nose,[0,0,0],[.102,.095,.092]);
  const bow=part('Bow tie',[0,1.205,faceZ(0,1.205)+.025],[0,0,.8]);
  mesh(bow,'Bow tie left wing',curvedShape(bowWing(),.045,.032),materials.red);
  const right=mesh(bow,'Bow tie right wing',curvedShape(bowWing(),.045,.032),materials.red);right.rotation.y=Math.PI;right.position.z=.045;
  mesh(bow,'Bow tie knot',new RoundedBoxGeometry(.14,.17,.12,4,.045),materials.red,[0,0,.07]);
  const button=part('Shirt button',[0,1.025,faceZ(0,1.025)+.040],[0,-.15,.65]);
  mesh(button,'Button white rim',new THREE.SphereGeometry(1,24,16),materials.shirt,[0,0,0],[.062,.062,.022]);
  mesh(button,'Button beige centre',new THREE.SphereGeometry(1,24,16),materials.button,[0,0,.020],[.035,.035,.014]);
  root.userData={character:'Gentleman Golfer',modular:true,forward:'+Z',units:'metres',partNames:Object.keys(parts)};
  return {root,parts,materials,setExploded(amount){for(const [group,home] of homes)group.position.copy(home).addScaledVector(directions.get(group),amount);}};
}
