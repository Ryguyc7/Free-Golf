import * as THREE from 'three';

export function createContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32,32,3,32,32,31);
  gradient.addColorStop(0,'rgba(0,0,0,.75)');
  gradient.addColorStop(.4,'rgba(0,0,0,.35)');
  gradient.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;ctx.fillRect(0,0,64,64);
  const material = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),color:'#243b23',transparent:true,opacity:.35,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.30,.30),material);
  shadow.rotation.x = -Math.PI/2;
  shadow.renderOrder = 1;
  return shadow;
}
