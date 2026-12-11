import * as THREE from 'three';

// Fixed leaf marks on the solid 3D crown. Mip filtering averages tiny marks
// at distance; no screen noise, animated UVs, or camera-dependent tree images.
export function createTreeCanopyTexture(seed=2731){
  const size=128,data=new Uint8Array(size*size*4);data.fill(255);
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  for(let leaf=0;leaf<2100;leaf++){
    const x=random()*size,y=random()*size,angle=random()*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle);
    const length=1.4+random()*2.4,width=.6+random()*.7,shade=198+Math.floor(random()*47);
    for(let dz=-4;dz<=4;dz++)for(let dx=-4;dx<=4;dx++){
      const u=(dx*c-dz*s)/length,v=(dx*s+dz*c)/width;
      if(u*u+v*v>1)continue;
      const col=(Math.floor(x+dx)+size)%size,row=(Math.floor(y+dz)+size)%size,index=(row*size+col)*4;
      data[index]=data[index+1]=data[index+2]=shade;
    }
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  texture.name='Stable mip-filtered canopy leaves';texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;
  texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
