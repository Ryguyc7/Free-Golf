import * as THREE from 'three';

function woodGrain(variant){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1024,192);
  const knotX=variant===1?775:195+variant*110,knotY=variant===1?120:69;
  ctx.lineCap='round';
  // Long flowing grain bends around a small knot, with broad painted highlights.
  for(let line=0;line<12;line++){
    const baseline=8+line*16,phase=line*.73+variant*1.9;
    const trace=offset=>{
      ctx.beginPath();
      for(let x=0;x<=1024;x+=8){
        const nearKnot=Math.exp(-(((x-knotX)/125)**2));
        const bend=Math.exp(-(((baseline-knotY)/53)**2))*(baseline<knotY?-17:17)*nearKnot;
        const y=baseline+Math.sin(x*.009+phase)*4+Math.sin(x*.021+phase)*1.5+bend+offset;
        if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.stroke();
    };
    ctx.strokeStyle=`rgba(76,48,24,${line%3===0?.23:.12})`;ctx.lineWidth=line%3===0?2.6:1.25;trace(0);
    ctx.strokeStyle='rgba(255,242,206,.25)';ctx.lineWidth=1.6;trace(-2.4);
  }
  for(let ring=0;ring<3;ring++){
    ctx.beginPath();ctx.ellipse(knotX,knotY,10+ring*11,3+ring*3.1,-.05,0,Math.PI*2);
    ctx.strokeStyle=ring===0?'rgba(73,43,20,.28)':'rgba(90,55,24,.13)';ctx.lineWidth=1.8;ctx.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.name='Painted flowing sign wood grain';
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}

function plankGeometry(row){
  const left=-2.84+(row%3)*.023,right=2.83-(row%2)*.035,half=.279;
  const points=[
    [left+.055,-half+.008],[left+1.7,-half-.008],[right-.09,-half+.014],
    [right,-half+.08],[right-.014,-.035],
    ...(row===1||row===4?[[right-.075,.015],[right-.012,.072]]:[]),
    [right-.045,half-.027],[right-.12,half],[.83,half+.008],[-1.2,half-.004],
    [left+.042,half-.025],[left-.013,half-.09],
    ...(row===2||row===5?[[left+.062,.058],[left-.008,-.018]]:[]),
    [left+.008,-half+.076],
  ];
  const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.13,steps:1,bevelEnabled:true,
    bevelThickness:.022,bevelSize:.022,bevelSegments:2,curveSegments:1});
  geometry.translate(0,0,-.065);
  const positions=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<positions.count;i++)uv.setXY(i,positions.getX(i)/5.7+.5,positions.getY(i)/.61+.5);
  return geometry;
}

export function createMenuSign(scene){
  const root=new THREE.Group();root.name='Wooden clubhouse noticeboard';root.position.set(-2.85,0,-.7);scene.add(root);
  const finish=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.94,flatShading:true,...extra});
  const add=(geometry,material,position,name)=>{
    const part=new THREE.Mesh(geometry,material);part.position.set(...position);part.name=name;
    part.castShadow=part.receiveShadow=true;root.add(part);return part;
  };
  const grains=[0,1,2].map(woodGrain),colors=['#ad8b5d','#a28054','#b39264'];
  const postGrain=grains[0].clone();postGrain.center.set(.5,.5);postGrain.rotation=Math.PI/2;
  const postWood=finish('#80613e',{map:postGrain}),cutWood=finish('#c8b181');
  for(const x of [-2.52,2.52]){
    const geometry=new THREE.CylinderGeometry(.115,.14,4.25,8,3);
    const vertices=geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const y=vertices.getY(i);vertices.setX(i,vertices.getX(i)+.013*Math.sin((y+2.125)*1.3));
    }
    geometry.computeVertexNormals();
    add(geometry,[postWood,cutWood,postWood],[x,2.115,-.065],'Round timber sign post');
  }
  const nails=finish('#4e4b42',{metalness:.45,roughness:.7});
  const nailGeometry=new THREE.CylinderGeometry(.034,.03,.022,7);
  nailGeometry.rotateX(Math.PI/2);
  for(let row=0;row<6;row++){
    const face=finish(colors[row%3],{map:grains[row%3]});
    const edge=finish(colors[row%3],{map:grains[row%3]});edge.color.multiplyScalar(.87);
    const plank=add(plankGeometry(row),[face,edge],[Math.sin(row*2.7)*.018,.71+row*.625,0],'Hand-cut beveled sign plank');
    plank.rotation.z=Math.sin(row*1.9)*.004;
    for(const side of [-1,1]){
      const x=side*2.48,y=plank.position.y+Math.sin(row*2.3+side)*.035;
      const nail=add(nailGeometry,nails,[x,y,.102],'Dark forged sign nail');nail.rotation.z=row*.37+side*.2;
    }
  }
  return root;
}
