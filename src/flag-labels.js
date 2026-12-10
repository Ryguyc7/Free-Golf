import * as THREE from 'three';

export function flagLabelFont(size){
  const family=typeof getComputedStyle==='function'&&globalThis.document?.documentElement
    ?getComputedStyle(document.documentElement).getPropertyValue('--game-font').trim():'';
  return `700 ${size}px ${family||"'DynaPuff', sans-serif"}`;
}

export function redrawFlagLabel(draw,size,text){
  const font=flagLabelFont(size);draw(font);
  // Canvas text is baked into a texture: redraw when the HUD font finishes
  // loading so a browser fallback never remains permanently on the flag.
  globalThis.document?.fonts?.load(font,String(text)).then(()=>draw(flagLabelFont(size))).catch(()=>{});
}

export function smoothFlagLabelTexture(texture){
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=8;return texture;
}
