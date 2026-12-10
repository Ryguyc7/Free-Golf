import * as THREE from 'three';
import { redrawFlagLabel, smoothFlagLabelTexture } from './flag-labels.js';

// The supplied mesh has empty UVs. Recover its triangular cloth layout from
// shared edges, so printed details stay attached throughout every morph frame.
export function mapFlagCloth(geometry){
  const positions=geometry.attributes.position,index=geometry.index,vertices=[],ids=[],lookup=new Map(),edges=new Map();
  for(let i=0;i<positions.count;i++){
    const position=new THREE.Vector3().fromBufferAttribute(positions,i);
    const key=position.toArray().map(value=>Math.round(value*1e6)).join(',');
    if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push({position,neighbours:new Set(),boundary:new Set(),uv:new THREE.Vector2(.25,.25)});}
    ids.push(lookup.get(key));
  }
  const count=index?index.count:positions.count;
  for(let i=0;i<count;i+=3)for(let edge=0;edge<3;edge++){
    const a=ids[index?index.getX(i+edge):i+edge],b=ids[index?index.getX(i+(edge+1)%3):i+(edge+1)%3];
    vertices[a].neighbours.add(b);vertices[b].neighbours.add(a);
    const key=[a,b].sort((x,y)=>x-y).join(',');edges.set(key,(edges.get(key)??0)+1);
  }
  for(const [edge,count] of edges)if(count===1){
    const [a,b]=edge.split(',').map(Number);vertices[a].boundary.add(b);vertices[b].boundary.add(a);
  }
  const boundary=vertices.map((vertex,id)=>({...vertex,id})).filter(vertex=>vertex.boundary.size);
  const maxX=Math.max(...boundary.map(vertex=>vertex.position.x));
  const hoist=boundary.filter(vertex=>vertex.position.x>maxX-.025).sort((a,b)=>a.position.z-b.position.z);
  const top=hoist[0].id,bottom=hoist.at(-1).id,ring=[bottom];
  let previous=-1,current=bottom;
  do{
    const next=[...vertices[current].boundary].find(id=>id!==previous);
    if(next===bottom)break;
    ring.push(next);previous=current;current=next;
  }while(ring.length<=boundary.length);
  const topIndex=ring.indexOf(top);
  const freeIndex=topIndex<ring.length/2?topIndex+(ring.length-topIndex)/2:topIndex/2;
  const corners=[{index:0,uv:new THREE.Vector2(0,0)},{index:topIndex,uv:new THREE.Vector2(0,1)},
    {index:Math.round(freeIndex),uv:new THREE.Vector2(1,0)}].sort((a,b)=>a.index-b.index);
  for(let i=0;i<3;i++){
    const start=corners[i],end=corners[(i+1)%3],length=(end.index-start.index+ring.length)%ring.length;
    for(let step=0;step<length;step++)vertices[ring[(start.index+step)%ring.length]].uv.copy(start.uv).lerp(end.uv,step/length);
  }
  for(let pass=0;pass<220;pass++)for(const vertex of vertices)if(!vertex.boundary.size){
    vertex.uv.set(0,0);for(const neighbour of vertex.neighbours)vertex.uv.add(vertices[neighbour].uv);
    vertex.uv.divideScalar(vertex.neighbours.size);
  }
  const uvs=new Float32Array(positions.count*2);
  for(let i=0;i<ids.length;i++)vertices[ids[i]].uv.toArray(uvs,i*2);
  geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
}

function texture(width,height,pixel,colorSpace=THREE.SRGBColorSpace){
  const data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const color=pixel((x+.5)/width,(y+.5)/height,x,y),offset=(y*width+x)*4;
    data[offset]=color[0];data[offset+1]=color[1];data[offset+2]=color[2];data[offset+3]=255;
  }
  const result=new THREE.DataTexture(data,width,height);result.colorSpace=colorSpace;
  result.magFilter=THREE.LinearFilter;result.minFilter=THREE.LinearMipmapLinearFilter;
  result.generateMipmaps=true;result.anisotropy=4;result.needsUpdate=true;return result;
}

function inside(x,y,polygon){
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}

const holeDigits={
  2:['01110','10001','00001','00010','00100','01000','11111'],
  3:['11110','00001','00001','01110','00001','00001','11110'],
  4:['10010','10010','10010','11111','00010','00010','00010'],
  5:['11111','10000','10000','11110','00001','00001','11110'],
  6:['01110','10000','10000','11110','10001','10001','01110'],
};

export function finishGolfFlag(pole,cloth,holeNumber=1){
  mapFlagCloth(cloth.geometry);
  const size=1024,canvas=globalThis.document?.createElement('canvas');
  if(canvas)canvas.width=canvas.height=size;
  const context=canvas?.getContext('2d');
  const canDrawText=Boolean(context?.createImageData&&context?.getImageData&&context?.putImageData);
  const cream=[246,231,193],gold=[208,167,90],red=[177,35,43];
  const numeral=[[-.25,.28],[.02,.48],[.17,.48],[.17,-.37],[.33,-.37],[.33,-.52],[-.29,-.52],[-.29,-.37],[-.06,-.37],[-.06,.21],[-.25,.10]];
  const design=texture(size,size,(u,v)=>{
    const edge=Math.min(u,v,(1-u-v)/Math.SQRT2);
    if(edge<.018)return cream;
    if(edge<.024)return gold;
    // A fine dashed seam follows the binding around the triangular flag.
    if(edge>.030&&edge<.033&&Math.floor((u+v*1.37)*115)%2===0)return [217,125,108];
    const x=(u-.235)/.125,y=(v-.355)/.125,radius=Math.hypot(x,y);
    if(radius<1){
      if(radius>.91&&radius<.95)return gold;
      const digit=holeDigits[holeNumber];
      const column=Math.floor((x+.34)/.68*5),row=Math.floor((.5-y)*7);
      const ink=digit?column>=0&&column<5&&row>=0&&row<7&&digit[row][column]==='1':inside(x,y,numeral);
      // Headless geometry checks retain a tiny fallback numeral. In the game,
      // antialiased canvas text replaces it with the actual loaded HUD font.
      if(!canDrawText&&ink)return red;
      return cream;
    }
    const shade=1+v*.09-u*.035;
    return [red[0]*shade,red[1]*shade,red[2]*shade];
  });
  design.name=`Scarlet flag, cream binding and hole ${holeNumber}`;
  design.userData.holeNumber=holeNumber;
  smoothFlagLabelTexture(design);
  if(canDrawText){
    const background=design.image.data.slice();
    redrawFlagLabel(font=>{
      const image=context.createImageData(size,size);image.data.set(background);
      context.putImageData(image,0,0);context.save();
      // DataTexture rows follow UV-v from the bottom; flip the canvas text
      // locally so the numeral stays upright on the animated triangular UVs.
      context.translate(size*.235,size*.355);context.scale(1,-1);
      context.font=font;context.textAlign='center';context.textBaseline='middle';context.fillStyle='#b1232b';
      context.fillText(String(holeNumber),0,0);context.restore();
      design.image.data.set(context.getImageData(0,0,size,size).data);design.needsUpdate=true;
    },Math.round(size*.145),holeNumber);
  }
  const weave=texture(64,64,(_u,_v,x,y)=>{
    const value=128+(x%4===0?10:0)-(y%4===0?9:0);return [value,value,value];
  },THREE.NoColorSpace);
  weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(24,24);
  cloth.material=new THREE.MeshStandardMaterial({color:'#ffffff',map:design,roughness:.92,metalness:0,
    bumpMap:weave,bumpScale:.0008,side:THREE.DoubleSide,dithering:true});
  cloth.material.name='Woven scarlet golf flag';

  const positions=pole.geometry.attributes.position,bounds=new THREE.Box3().setFromBufferAttribute(positions),uvs=new Float32Array(positions.count*2);
  const original=pole.geometry.attributes.uv;
  for(let i=0;i<positions.count;i++){
    uvs[i*2]=original?.getX(i)??0;uvs[i*2+1]=(positions.getY(i)-bounds.min.y)/(bounds.max.y-bounds.min.y);
  }
  pole.geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
  const stripes=texture(8,512,(_u,v)=>{
    const band=v*7,fraction=band-Math.floor(band);
    if(fraction<.012||fraction>.988)return gold;
    return Math.floor(band)%2?[29,47,42]:[235,235,214];
  });
  pole.material=new THREE.MeshStandardMaterial({color:'#ffffff',map:stripes,roughness:.42,metalness:.18});
  pole.material.name='Ivory and forest flagstick';
}
