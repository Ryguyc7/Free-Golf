import test from 'node:test';
import assert from 'node:assert/strict';
import { createTabCloseGuard } from '../src/tab-close-guard.js';

test('a started round requests a close warning until an intentional navigation disables it',()=>{
  const target=new EventTarget(),guard=createTabCloseGuard(target);
  const closing=()=>{
    const event=new Event('beforeunload',{cancelable:true});
    Object.defineProperty(event,'returnValue',{value:'',writable:true});
    target.dispatchEvent(event);return event;
  };
  assert.equal(closing().defaultPrevented,false);
  guard.setEnabled(true);const blocked=closing();assert.equal(blocked.defaultPrevented,true);assert.equal(blocked.returnValue,true);
  guard.setEnabled(true);assert.equal(closing().defaultPrevented,true);
  guard.setEnabled(false);assert.equal(closing().defaultPrevented,false);
  guard.setEnabled(true);guard.destroy();assert.equal(closing().defaultPrevented,false);
});
