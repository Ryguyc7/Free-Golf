import * as THREE from 'three';

export const FOLIAGE_FADE_START=2.6;
export const FOLIAGE_FADE_END=.25;
export const FOLIAGE_MIN_OPACITY=.08;

export function foliageOpacity(distance){
  return THREE.MathUtils.lerp(FOLIAGE_MIN_OPACITY,1,
    THREE.MathUtils.smoothstep(distance,FOLIAGE_FADE_END,FOLIAGE_FADE_START));
}

// Approximate signed distance to the broadleaf and tapered pine silhouettes.
export function foliageDistance(point,clump){
  const angle=clump.rotation??0,c=Math.cos(angle),s=Math.sin(angle);
  const dx=point.x-clump.x,dz=point.z-clump.z;
  const x=(dx*c-dz*s)/clump.rx,y=(point.y-clump.y)/clump.ry,z=(dx*s+dz*c)/clump.rz;
  if(clump.shape!=='pine')return (Math.hypot(x,y,z)-1)*Math.min(clump.rx,clump.ry,clump.rz);
  const width=y>=-.59?(1-y)/1.59:y>=-.76?.86+(y+.76)*.14/.17:(y+.86)*.86/.1;
  const lean=.035*Math.max(0,(y+.59)/1.59);
  return Math.max((y-1)*clump.ry,(-.86-y)*clump.ry,
    (Math.hypot(x-lean,z)-width)*Math.min(clump.rx,clump.rz));
}

export function createFoliageVisibility(root,trees){
  const active=new Map(),point=new THREE.Vector3(),hidden=new THREE.Matrix4().makeScale(0,0,0);
  const records=trees.map(tree=>({clumps:tree.clumps,
    minX:Math.min(...tree.clumps.map(c=>c.x-c.rx*1.4))-FOLIAGE_FADE_START,
    maxX:Math.max(...tree.clumps.map(c=>c.x+c.rx*1.4))+FOLIAGE_FADE_START,
    minY:Math.min(...tree.clumps.map(c=>c.y-c.ry*1.4))-FOLIAGE_FADE_START,
    maxY:Math.max(...tree.clumps.map(c=>c.y+c.ry*1.4))+FOLIAGE_FADE_START,
    minZ:Math.min(...tree.clumps.map(c=>c.z-c.rz*1.4))-FOLIAGE_FADE_START,
    maxZ:Math.max(...tree.clumps.map(c=>c.z+c.rz*1.4))+FOLIAGE_FADE_START,
  }));
  const reveal=tree=>{
    const materials=new Map(),ghosts=[],seen=new Map();
    for(const clump of tree.clumps){
      const {mesh,index,matrix}=clump;
      if(!seen.has(mesh))seen.set(mesh,new Set());
      if(seen.get(mesh).has(index))continue;
      seen.get(mesh).add(index);
      if(!materials.has(mesh.material)){
        const material=mesh.material.clone();
        if(mesh.instanceColor){
          const tint=new THREE.Color();mesh.getColorAt(index,tint);material.color.multiply(tint);
        }
        material.transparent=true;material.depthWrite=false;material.forceSinglePass=true;
        materials.set(mesh.material,material);
      }
      const ghost=new THREE.Mesh(mesh.geometry,materials.get(mesh.material));
      ghost.name='See-through tree leaves';ghost.matrixAutoUpdate=false;ghost.matrix.copy(matrix);
      ghost.receiveShadow=true;mesh.parent.add(ghost);ghosts.push({ghost,clump});
      mesh.setMatrixAt(index,hidden);mesh.instanceMatrix.needsUpdate=true;
    }
    const state={opacity:1,materials,ghosts};active.set(tree,state);return state;
  };
  const restore=(tree,state)=>{
    for(const {ghost,clump:{mesh,index,matrix}} of state.ghosts){
      mesh.setMatrixAt(index,matrix);mesh.instanceMatrix.needsUpdate=true;ghost.removeFromParent();
    }
    for(const material of state.materials.values())material.dispose();
    active.delete(tree);
  };
  return {update(cameraPosition,dt=1/60){
    point.copy(cameraPosition);root.worldToLocal(point);
    const blend=1-Math.exp(-Math.max(0,Math.min(.1,dt))/.12);
    for(const tree of records){
      let state=active.get(tree);
      const nearby=point.x>=tree.minX&&point.x<=tree.maxX&&point.y>=tree.minY&&point.y<=tree.maxY&&point.z>=tree.minZ&&point.z<=tree.maxZ;
      // Fade according to clearance from the visible canopy, before the camera
      // enters it. Smoothing works both ways when walking or following a ball.
      const distance=nearby?Math.min(...tree.clumps.map(clump=>foliageDistance(point,clump))):Infinity;
      const target=foliageOpacity(distance);
      if(target<1&&!state)state=reveal(tree);
      if(!state)continue;
      state.opacity+=(target-state.opacity)*blend;
      for(const material of state.materials.values())material.opacity=state.opacity;
      for(const {ghost,clump} of state.ghosts)ghost.geometry=clump.mesh.geometry;
      if(target===1&&state.opacity>.995)restore(tree,state);
    }
  }};
}
