import * as THREE from 'three';

let colorMap,cliffMap;
export function rockColorTexture(){
  if(typeof document==='undefined'||typeof document.createElementNS!=='function')return null;
  if(!colorMap){
    colorMap=new THREE.TextureLoader().load(new URL('./assets/rock-pack-color.jpg',import.meta.url).href,updateCliffGrain);
    colorMap.colorSpace=THREE.SRGBColorSpace;colorMap.anisotropy=4;
  }
  return colorMap;
}

function updateCliffGrain(){
  if(!cliffMap||!colorMap?.image?.width)return;
  const size=64,canvas=cliffMap.image,context=canvas.getContext('2d');
  context.drawImage(colorMap.image,780,630,size,size,0,0,size,size);
  const source=context.getImageData(0,0,size,size),result=context.createImageData(size,size);
  // Crossfade offset patches, rather than mirroring them. Each source edge
  // disappears into a patch interior, making the small grain tile seamless.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const wx=Math.sin(Math.PI*x/size)**2,wy=Math.sin(Math.PI*y/size)**2;
    const shiftedX=(x+size/2)%size,shiftedY=(y+size/2)%size,index=(y*size+x)*4;
    for(let channel=0;channel<3;channel++){
      const read=(px,py)=>source.data[(py*size+px)*4+channel];
      result.data[index+channel]=(read(x,y)*wx+read(shiftedX,y)*(1-wx))*wy
        +(read(x,shiftedY)*wx+read(shiftedX,shiftedY)*(1-wx))*(1-wy);
    }
    result.data[index+3]=255;
  }
  context.putImageData(result,0,0);cliffMap.needsUpdate=true;
}

export function cliffGrainTexture(){
  if(typeof document==='undefined')return null;
  if(!cliffMap){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const context=canvas.getContext('2d');context.fillStyle='#9b948c';context.fillRect(0,0,64,64);
    cliffMap=new THREE.CanvasTexture(canvas);cliffMap.name='Seamless cliff stone grain';
    cliffMap.colorSpace=THREE.SRGBColorSpace;cliffMap.anisotropy=4;
    cliffMap.wrapS=cliffMap.wrapT=THREE.RepeatWrapping;
    rockColorTexture();updateCliffGrain();
  }
  return cliffMap;
}

export const CLIFF_STONE_TEXTURE_GLSL=`
uniform sampler2D cliffStoneMap;
vec3 cliffStoneDetail(vec3 p,vec3 surfaceNormal){
  // A dedicated repeating grain tile keeps atlas seams and painted bevels
  // out of every mip level, including on distant cliff faces.
  // Interpolated world normals stay finite at grazing angles. Normalizing
  // screen derivatives in a varying branch can feed invalid pixels to bloom.
  vec3 weights=pow(max(abs(surfaceNormal),vec3(.0001)),vec3(4.0));
  weights/=max(dot(weights,vec3(1.0)),.0001);
  vec3 warped=p+vec3(sin(p.z*.73+p.y*.29),sin(p.x*.61-p.z*.37),sin(p.y*.53+p.x*.31))*.32;
  return texture2D(cliffStoneMap,warped.zy*1.3+vec2(1.7,3.1)).rgb*weights.x
    +texture2D(cliffStoneMap,warped.xz*1.3+vec2(7.3,2.8)).rgb*weights.y
    +texture2D(cliffStoneMap,warped.xy*1.3+vec2(4.2,8.6)).rgb*weights.z;
}`;
