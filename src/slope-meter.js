import { FLAT_SLOPE_PERCENT } from './slope-flow.js';

export function formatSlopeReading(value){
  if(!value)return '—';
  return value.slope<FLAT_SLOPE_PERCENT?'Flat':`${value.slope.toFixed(1)}% downhill ${value.arrow}`;
}

export function createSlopeMeter(parent,view){
  const element=document.createElement('div');element.id='slope-meter';element.hidden=true;
  element.setAttribute('aria-label','Local slope and downhill direction');
  element.title='Dots move downhill; faster means steeper. Faint colors compare nearby ground height.';
  element.innerHTML='<div class="slope-meter-heading"><span>LOCAL SLOPE</span><strong class="slope-reading"></strong></div><div class="slope-meter-hint">Faster dots = steeper</div>';
  const reading=element.querySelector('.slope-reading');parent.append(element);
  let lastText='';
  return {element,update(){
    element.hidden=!view.enabled||view.opacity<=.005;
    if(element.hidden)return;
    element.style.opacity=String(view.opacity);
    const text=formatSlopeReading(view.reading);
    if(text!==lastText){reading.textContent=text;lastText=text;}
  }};
}
