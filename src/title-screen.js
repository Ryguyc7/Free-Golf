import {createTitleScene} from './title-scene.js';
import {createTitleStartTransition} from './title-layout.js';
import './title-screen.css';

export async function showTitleScreen({window:win=window,onStart}){
  const doc=win.document,loading=doc.getElementById('loading-screen');
  const canvas=doc.createElement('canvas');canvas.id='title-canvas';canvas.setAttribute('aria-label','A golf hole and fairway leading to the Free Golf wooden sign');
  const controls=doc.createElement('section');controls.className='title-controls';controls.setAttribute('aria-label','Main menu');
  const button=doc.createElement('button');button.type='button';button.className='title-start';button.textContent='Click to start';button.disabled=true;controls.append(button);
  const blackout=doc.createElement('div');blackout.className='title-blackout';blackout.setAttribute('aria-hidden','true');
  doc.body.replaceChildren(...(loading?[loading]:[]),canvas,controls,blackout);doc.body.className='title-screen';
  const title=await createTitleScene(canvas,{width:win.innerWidth,height:win.innerHeight,progress:win.golfLoading?.progress,
    reducedMotion:win.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false});
  let frame,previous=performance.now(),destroyed=false;
  const draw=now=>{if(destroyed)return;title.draw(Math.min(.05,(now-previous)/1000));previous=now;frame=win.requestAnimationFrame(draw);};
  frame=win.requestAnimationFrame(draw);
  const resize=()=>title.resize(win.innerWidth,win.innerHeight);win.addEventListener('resize',resize);
  const destroy=()=>{
    if(destroyed)return;destroyed=true;win.cancelAnimationFrame(frame);win.removeEventListener('resize',resize);doc.removeEventListener('keydown',keydown);
    canvas.removeEventListener('click',activate);title.destroy();canvas.remove();controls.remove();blackout.remove();doc.body.classList.remove('title-screen');
  };
  const start=createTitleStartTransition({
    fadeOut:()=>new Promise(resolve=>{
      button.disabled=true;blackout.classList.add('covered');
      if(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches){resolve();return;}
      // A timeout also completes the fade in a background or throttled tab.
      let timer;const done=()=>{win.clearTimeout(timer);blackout.removeEventListener('transitionend',done);resolve();};
      blackout.addEventListener('transitionend',done,{once:true});timer=win.setTimeout(done,680);
    }),
    showLoading:()=>{doc.body.classList.add('title-started');win.golfLoading.show();},
    disposeTitle:destroy,launchGame:onStart,
  });
  const activate=()=>start().catch(()=>win.golfLoading?.fail());
  function keydown(event){if(button.disabled||!['Enter','Space'].includes(event.code)||event.repeat)return;event.preventDefault();activate();}
  doc.addEventListener('keydown',keydown);button.addEventListener('click',activate);canvas.addEventListener('click',activate);
  button.disabled=false;title.draw(0);win.golfLoading.ready();
  return {start:activate,destroy};
}
