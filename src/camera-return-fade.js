import './camera-return-fade.css';

export function createCameraReturnFade(parent=document.body){
  const element=document.createElement('div');element.className='camera-return-fade';element.hidden=true;
  element.setAttribute('aria-hidden','true');parent.append(element);
  let previous=-1;
  return {update(opacity){
    const value=Math.max(0,Math.min(1,opacity));if(value===previous)return;previous=value;
    element.hidden=value===0;element.style.opacity=String(value);
  },destroy(){element.remove();}};
}
