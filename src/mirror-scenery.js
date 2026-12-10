import { leafBuffers, applyLeafBuffers } from './forest-leaf-shell.js';

// Keep the normal course untouched. The small reflection needs the outer
// leaves for its silhouette, but not buried leaves or far-away grass blades.
export function createMirrorScenery(scene){
  const leaves=[],grass=[];
  scene.traverse(node=>{
    if(node.userData.outerLeaves)leaves.push({node,saved:null});
    if(node.name==='Middle blended grass'||node.name==='Distant grass to 200 m')grass.push({node,visible:false});
  });
  return {render(draw){
    for(const entry of grass){entry.visible=entry.node.visible;entry.node.visible=false;}
    for(const entry of leaves){
      const {node}=entry;entry.saved=null;
      if(node.visible&&node.geometry!==node.userData.outerLeaves.geometry){
        entry.saved=leafBuffers(node);applyLeafBuffers(node,node.userData.outerLeaves);
      }
    }
    try{return draw();}finally{
      for(const entry of leaves)if(entry.saved)applyLeafBuffers(entry.node,entry.saved);
      for(const entry of grass)entry.node.visible=entry.visible;
    }
  }};
}
