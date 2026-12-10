import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createHoleMarker} from '../src/hole-marker.js';

test('current-hole marker follows the selected cup and its remaining flag, hiding outside gameplay or view',()=>{
  const previous=globalThis.document;
  const node=()=>({children:[],attributes:{},style:{},append(...children){this.children.push(...children);},setAttribute(key,value){this.attributes[key]=value;},remove(){this.removed=true;}});
  globalThis.document={createElement:node};
  try{
    const marker=createHoleMarker(node()),camera=new THREE.PerspectiveCamera(60,16/9,.025,650);
    camera.position.set(0,4,20);camera.lookAt(0,1,0);
    const cup={id:2,x:0,y:0,z:0,poleHeight:2.8},origin={x:3,z:4};
    const update=extra=>marker.update({camera,cup,origin,visible:true,width:1280,height:720,...extra});
    update();assert.equal(marker.element.hidden,false);
    assert.equal(marker.element.children[0].textContent,'5.0 m');
    assert.equal(marker.element.attributes['aria-label'],'Current hole 2, 5.0 metres away');
    const withFlag=marker.element.style.transform;
    cup.flagRemoved=true;update();assert.notEqual(marker.element.style.transform,withFlag,'the arrow points to the cup when the pin is removed');
    update({cup:{id:3,x:5,y:0,z:-10}});
    assert.equal(marker.element.children[0].textContent,'14.1 m');
    assert.equal(marker.element.attributes['aria-label'],'Current hole 3, 14.1 metres away');
    update({visible:false});assert.equal(marker.element.hidden,true);
    update({cup:{...cup,z:25}});assert.equal(marker.element.hidden,true);
    update({cup:null});assert.equal(marker.element.hidden,true);
    marker.destroy();assert.equal(marker.element.removed,true);
  }finally{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  }
});
