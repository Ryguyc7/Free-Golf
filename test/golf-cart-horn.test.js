import test from 'node:test';
import assert from 'node:assert/strict';
import {playGolfCartHorn} from '../src/golf-cart-horn.js';

function audio(){
  const notes=[],envelope=[],gain={gain:{
    setValueAtTime:(value,time)=>envelope.push({value,time}),
    linearRampToValueAtTime:(value,time)=>envelope.push({value,time}),
    exponentialRampToValueAtTime:(value,time)=>envelope.push({value,time}),
  },connect(){},disconnect(){this.disconnected=true;}};
  return {currentTime:10,state:'suspended',notes,envelope,gain,
    resume(){this.resumed=true;return Promise.resolve();},createGain:()=>gain,
    createOscillator(){const note={frequency:{setValueAtTime(value){note.hz=value;}},connect(){},
      start(time){this.started=time;},stop(time){this.stopped=time;},disconnect(){this.disconnected=true;}};notes.push(note);return note;},
  };
}

test('a honk unlocks audio, plays two short tones and cleans up all voices',()=>{
  const context=audio();assert.equal(playGolfCartHorn(context),true);assert.equal(context.resumed,true);
  assert.deepEqual(context.notes.map(note=>note.hz),[350,440]);
  for(const note of context.notes){assert.equal(note.type,'triangle');assert.equal(note.started,10);assert.ok(note.stopped>10.3&&note.stopped<10.5);}
  assert.equal(context.envelope[0].value,0);assert.ok(context.envelope.at(-1).value<.001);
  context.notes[0].onended();assert.equal(context.gain.disconnected,undefined);
  context.notes[1].onended();assert.ok(context.notes.every(note=>note.disconnected));assert.equal(context.gain.disconnected,true);
});

test('rapid honks do not stack and a later press can honk again',()=>{
  const context=audio();playGolfCartHorn(context);context.currentTime+=.2;
  assert.equal(playGolfCartHorn(context),false);assert.equal(context.notes.length,2);
  context.currentTime+=.3;assert.equal(playGolfCartHorn(context),true);assert.equal(context.notes.length,4);
});
