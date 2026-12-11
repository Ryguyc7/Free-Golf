import {GRAPHICS_PRESETS} from './graphics-settings.js';
import './graphics-settings.css';

export function createGraphicsSettingsUI({root,graphics}){
  const fields=[
    ['resolutionScale','3D resolution',[['0.5','50%'],['0.65','65%'],['0.75','75%'],['0.85','85%'],['1','100%'],['1.25','125%'],['1.5','150%']]],
    ['shadowQuality','Shadows',[['off','Off'],['low','Low'],['medium','Medium'],['high','High']]],
    ['grassQuality','Grass detail',[['off','Off'],['low','Low'],['medium','Medium'],['high','High']]],
    ['treeQuality','Tree detail',[['low','Low'],['medium','Medium'],['high','High']]],
    ['weatherEffects','Rain & splashes',[['off','Off'],['low','Low'],['high','High']]],
    ['frameLimit','Frame-rate limit',[['0','Unlimited'],['30','30 FPS'],['60','60 FPS'],['120','120 FPS'],['144','144 FPS']]],
  ];
  const section=document.createElement('div');section.className='graphics-settings';
  section.innerHTML=`<label>Graphics quality<select data-quality aria-label="Graphics quality"><option value="auto">Auto · recommended</option>${Object.entries(GRAPHICS_PRESETS).map(([id,p])=>`<option value="${id}">${p.name}</option>`).join('')}<option value="custom" disabled>Custom</option></select></label>
    <p data-status role="status"></p><p data-live></p>
    ${fields.map(([key,label,options])=>`<label>${label}<select data-graphics="${key}" aria-label="${label}">${options.map(([value,name])=>`<option value="${value}">${name}</option>`).join('')}</select></label>`).join('')}
    <label class="checkbox"><input type="checkbox" data-graphics="dynamicResolution"> Adjust resolution to maintain frame rate</label>
    <label class="checkbox"><input type="checkbox" data-graphics="bloom"> Bloom / light glow</label>
    <button type="button" class="menu-button" data-auto>Auto-detect best settings</button>
    <p class="graphics-hint">Auto balances detail for a smooth 60 FPS, or 30 FPS when capped. Settings save on this device. Lower detail keeps the same course and gameplay.</p>`;
  root.prepend(section);
  const select=section.querySelector('[data-quality]'),status=section.querySelector('[data-status]');
  const controls=[...section.querySelectorAll('[data-graphics]')];
  select.addEventListener('change',()=>graphics.preset(select.value));
  for(const field of controls)field.addEventListener('change',()=>graphics.set(field.dataset.graphics,field.type==='checkbox'?field.checked:field.value));
  section.querySelector('[data-auto]').addEventListener('click',()=>graphics.preset('auto'));
  return {sync(value=graphics.value){
    select.value=value.mode;
    status.textContent=value.mode==='auto'?`Auto: ${GRAPHICS_PRESETS[value.tier].name} · adjusts as you play`:`${value.mode==='custom'?'Custom':GRAPHICS_PRESETS[value.mode].name} · recommended starting point: ${GRAPHICS_PRESETS[value.recommended].name}`;
    for(const field of controls)if(field.type==='checkbox')field.checked=value[field.dataset.graphics];else field.value=String(value[field.dataset.graphics]);
  },updateStats({fps,ratio}){section.querySelector('[data-live]').textContent=`${fps} FPS · ${Math.round(ratio*100)}% current 3D resolution`;},destroy(){section.remove();}};
}
