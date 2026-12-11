import test from 'node:test';
import assert from 'node:assert/strict';
import { bindFullscreenToggle } from '../src/fullscreen.js';
import {GAME_FRAME_ID,hostedGameUrl,fullscreenDocument} from '../src/game-host.js';

function setup({reject=false,keyboard=null}={}){
  const doc=new EventTarget(),button=new EventTarget(),attributes=new Map(),errors=[];
  button.setAttribute=(key,value)=>attributes.set(key,value);button.blur=()=>{};
  doc.fullscreenElement=null;
  doc.defaultView=new EventTarget();doc.defaultView.navigator={keyboard};
  doc.documentElement={async requestFullscreen(){
    if(reject)throw new Error('Blocked');
    doc.fullscreenElement=doc.documentElement;doc.dispatchEvent(new Event('fullscreenchange'));
  }};
  doc.exitFullscreen=async()=>{doc.fullscreenElement=null;doc.dispatchEvent(new Event('fullscreenchange'));};
  const control=bindFullscreenToggle(button,{document:doc,onError:message=>errors.push(message)});
  return {doc,button,attributes,errors,control};
}

test('fullscreen toggles the whole page and follows browser-initiated exits',async()=>{
  const {doc,button,attributes,control}=setup();
  assert.equal(attributes.get('aria-label'),'Enter fullscreen');
  assert.equal(button.textContent,'Fullscreen');
  await control.toggle();assert.equal(doc.fullscreenElement,doc.documentElement);
  assert.equal(attributes.get('aria-pressed'),'true');assert.equal(button.title,'Exit fullscreen');
  assert.equal(button.textContent,'Exit fullscreen');
  await doc.exitFullscreen();assert.equal(attributes.get('aria-pressed'),'false');
  assert.equal(button.textContent,'Fullscreen');
  await control.toggle();await control.toggle();assert.equal(doc.fullscreenElement,null);
  assert.equal(button.disabled,false);control.destroy();
});

test('a blocked fullscreen request leaves a usable button without an unhandled rejection',async()=>{
  const {button,attributes,errors,control}=setup({reject:true});await control.toggle();
  assert.equal(errors.length,1);assert.equal(button.disabled,false);assert.equal(attributes.get('aria-pressed'),'false');
});

test('fullscreen belongs to the persistent host and stays active across next-hole document replacements',async()=>{
  const {doc:host,control:hostControl}=setup();hostControl.destroy();
  const child=()=>{
    const doc=new EventTarget(),view=new EventTarget(),button=new EventTarget(),attributes=new Map();
    doc.defaultView=view;view.frameElement={id:GAME_FRAME_ID,ownerDocument:host};
    button.setAttribute=(key,value)=>attributes.set(key,value);button.blur=()=>{};
    return {doc,view,button,attributes,control:bindFullscreenToggle(button,{document:doc})};
  };
  const first=child();await first.control.toggle();
  assert.equal(host.fullscreenElement,host.documentElement);assert.equal(first.attributes.get('aria-pressed'),'true');
  first.view.dispatchEvent(new Event('pagehide'));
  const next=child();assert.equal(next.attributes.get('aria-pressed'),'true','the next hole sees the existing fullscreen session');
  assert.equal(next.button.textContent,'Exit fullscreen');
  assert.equal(host.fullscreenElement,host.documentElement,'N must not replace or exit the fullscreen document');
  await next.control.toggle();assert.equal(host.fullscreenElement,null);
  assert.equal(next.attributes.get('aria-pressed'),'false');
  assert.equal(first.attributes.get('aria-pressed'),'true','the old game releases listeners on unload');next.control.destroy();
});

test('the host keeps hole/map URLs and fullscreen targeting within its own game',()=>{
  const href='http://localhost:5173/?map=course18&holes=9&hole=1';
  assert.equal(hostedGameUrl(href,'http://localhost:5173/?map=course18&holes=9&hole=2'),
    'http://localhost:5173/?map=course18&holes=9&hole=2');
  assert.equal(hostedGameUrl(href,'https://example.com/?hole=2'),null);
  assert.equal(hostedGameUrl(href,'http://localhost:5173/other.html'),null);
  const doc={defaultView:{frameElement:{id:'external-frame'}}};assert.equal(fullscreenDocument(doc),doc);
});

test('fullscreen captures only Escape once and releases it when fullscreen ends',async()=>{
  const requests=[];let releases=0;
  const keyboard={lock:async keys=>requests.push(keys),unlock:()=>releases++};
  const {doc,control,attributes}=setup({keyboard});
  assert.deepEqual(requests,[]);assert.equal(releases,0);
  await control.toggle();assert.deepEqual(requests,[['Escape']]);
  doc.dispatchEvent(new Event('fullscreenchange'));assert.equal(requests.length,1,'UI refreshes cannot duplicate permission requests');
  assert.equal(attributes.get('aria-pressed'),'true');
  await control.toggle();assert.equal(releases,1);assert.equal(attributes.get('aria-pressed'),'false');
  control.destroy();
});

test('the game captures Escape through the host and preserves it during next-hole reloads',async()=>{
  const requests=[];let releases=0;
  const keyboard={lock:async keys=>requests.push(keys),unlock:()=>releases++};
  const {doc:host,control:hostControl}=setup({keyboard});hostControl.destroy();
  const child=new EventTarget(),view=new EventTarget(),button=new EventTarget();
  child.defaultView=view;view.frameElement={id:GAME_FRAME_ID,ownerDocument:host};
  view.navigator={keyboard:{lock:()=>assert.fail('iframe keyboard API must not be used')}};
  button.setAttribute=()=>{};button.blur=()=>{};
  const control=bindFullscreenToggle(button,{document:child});
  await control.toggle();assert.deepEqual(requests,[['Escape']]);
  view.dispatchEvent(new Event('pagehide'));assert.equal(releases,0,'the persistent host keeps its Escape capture');
  assert.equal(host.fullscreenElement,host.documentElement);
});

test('denied keyboard access does not break fullscreen or leave its toggle disabled',async()=>{
  const keyboard={lock:async()=>{throw new Error('Permission denied');},unlock:()=>{}};
  const {control,doc,button,errors}=setup({keyboard});await control.toggle();
  await Promise.resolve();assert.equal(doc.fullscreenElement,doc.documentElement);
  assert.equal(button.disabled,false);assert.deepEqual(errors,['Allow keyboard access to keep Esc inside fullscreen.']);
  await control.toggle();assert.equal(doc.fullscreenElement,null);control.destroy();
});
