import * as THREE from 'three';

// A small shared texture gives broad, broken bark strokes without extra mesh.
export function createBarkTexture(){
  const width=128,height=256,data=new Uint8Array(width*height*4);
  const smooth=(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width,v=(y+.5)/height;let line=0,highlight=0;
    for(let i=0;i<8;i++){
      const phase=i*2.39,centre=(i+.45)/8+Math.sin(v*7+phase)*.009+Math.sin(v*17+phase)*.003;
      const wrap=value=>Math.abs(value-Math.round(value));
      const breaks=smooth(-.5,-.2,Math.sin(v*22+phase));
      line=Math.max(line,(1-smooth(.003,.011,wrap(u-centre)))*breaks);
      highlight=Math.max(highlight,(1-smooth(.002,.008,wrap(u-centre-.013)))*breaks);
    }
    const shade=1-line*.14+highlight*.055,index=(y*width+x)*4;
    data[index]=Math.min(255,Math.round(244*shade));
    data[index+1]=Math.min(255,Math.round(238*shade));
    data[index+2]=Math.min(255,Math.round(225*shade));data[index+3]=255;
  }
  const texture=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
  texture.name='Simple broken bark lines';texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}

export function createBarkMaterial(){
  return new THREE.MeshStandardMaterial({color:'#956e50',map:createBarkTexture(),roughness:1,vertexColors:true});
}
