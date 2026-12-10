import * as THREE from 'three';
import { createImpactModels } from './impact-models.js';
import './impact-display.css';

export function createImpactDisplay(container,{renderer,clubRigs,ballMesh}) {
  const panel=document.createElement('section');
  panel.className='impact-display';panel.setAttribute('aria-label','Last impact');
  panel.setAttribute('aria-hidden','true');
  const canvas=document.createElement('canvas');
  canvas.width=480;canvas.height=360;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Contact points on the actual club head and ball');
  panel.append(canvas);container.append(panel);
  const context=canvas.getContext('2d');
  const image=context.createImageData(canvas.width,canvas.height);
  const pixels=new Uint8Array(canvas.width*canvas.height*4);
  const target=new THREE.WebGLRenderTarget(canvas.width,canvas.height,{samples:4});
  target.texture.colorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#e2f3f2','#657844',1.35));
  const light=new THREE.DirectionalLight('#fff0c9',2.2);light.position.set(-3,5,2);scene.add(light);
  const camera=new THREE.OrthographicCamera(-.32,.32,.24,-.24,.01,10);
  const focus=new THREE.Vector3(0,.065,.06);
  camera.position.copy(focus).add(new THREE.Vector3(-1,.18,.13));camera.lookAt(focus);
  let timeout,models;

  const render=(impact)=>{
    const rig=Object.values(clubRigs).find(rig=>rig.head.name===impact.name);
    if(!rig)return;
    if(models){scene.remove(models.root);models.dispose();}
    models=createImpactModels(rig,ballMesh,impact,camera.position);scene.add(models.root);
    // Render once per impact with the same renderer, so the real metal's
    // reflection map is shared and no extra WebGL context or loop is needed.
    const previousTarget=renderer.getRenderTarget();
    const clearColor=renderer.getClearColor(new THREE.Color()),clearAlpha=renderer.getClearAlpha();
    const viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4());
    const scissorTest=renderer.getScissorTest(),autoClear=renderer.autoClear;
    try{
      renderer.setRenderTarget(target);renderer.setViewport(0,0,canvas.width,canvas.height);
      renderer.setScissorTest(false);renderer.setClearColor(0x000000,0);renderer.autoClear=true;
      renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,canvas.width,canvas.height,pixels);
    }finally{
      renderer.setRenderTarget(previousTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);renderer.setClearColor(clearColor,clearAlpha);renderer.autoClear=autoClear;
    }
    const row=canvas.width*4;
    for(let y=0;y<canvas.height;y++)image.data.set(pixels.subarray((canvas.height-1-y)*row,(canvas.height-y)*row),y*row);
    context.putImageData(image,0,0);
  };
  return {
    show(impact) {
      if(!impact)return;
      clearTimeout(timeout);render(impact);
      const horizontal=Math.round(Math.abs(impact.face.x)*1000),vertical=Math.round(Math.abs(impact.face.y)*1000);
      const marks=[];
      if(horizontal>2)marks.push(`${horizontal} mm ${impact.face.x>0?'heel':'toe'}`);
      if(vertical>2)marks.push(`${vertical} mm ${impact.face.y>0?'high':'low'}`);
      const label=marks.length?marks.join(' · '):'Centre';
      panel.setAttribute('aria-label',`${impact.name} impact: ${label}${impact.backhand?' · back':''}`);
      panel.setAttribute('aria-hidden','false');panel.classList.add('is-visible');
      timeout=setTimeout(()=>{panel.classList.remove('is-visible');panel.setAttribute('aria-hidden','true');},10000);
    },
    clear() {
      clearTimeout(timeout);panel.classList.remove('is-visible');panel.setAttribute('aria-hidden','true');
    },
  };
}
