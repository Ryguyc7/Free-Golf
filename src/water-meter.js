import './water-meter.css';

export function createWaterMeter(parent){
  const element=document.createElement('div');
  element.className='water-meter';element.hidden=true;
  element.setAttribute('role','meter');element.setAttribute('aria-label','Time remaining in water');
  element.setAttribute('aria-valuemin','0');element.setAttribute('aria-valuemax','100');
  element.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="water-meter-track" cx="32" cy="32" r="26"/><circle class="water-meter-fill" cx="32" cy="32" r="26" pathLength="100"/><path class="water-meter-drop" d="M32 19C28 25 23 30 23 36a9 9 0 0 0 18 0c0-6-5-11-9-17Z"/></svg>';
  const fill=element.querySelector('.water-meter-fill');
  parent.append(element);
  return {element,update(state,visible=true){
    element.hidden=!visible||!state.enabled||!state.wet;
    if(element.hidden)return;
    const percent=Math.round(state.remaining*100);
    fill.style.strokeDashoffset=String(100-state.remaining*100);
    element.classList.toggle('water-meter-low',state.remaining<=.3);
    element.setAttribute('aria-valuenow',String(percent));
    element.setAttribute('aria-valuetext',`${percent}% remaining`);
  }};
}
