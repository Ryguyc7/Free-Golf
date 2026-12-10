import * as THREE from 'three';
import { MAX_DIVOTS, TurfCutter, createTurfParticle, stepTurfParticle, kickTurfParticle } from './turf-physics.js';
import { TurfSurface } from './turf-surface.js';
import { createTurfMask } from './turf-mask.js';
import { createTurfTileGeometry, createSodGeometry } from './turf-geometry.js';
import { sweepClubBall } from './club-collision.js';

export class TurfDivots extends THREE.Group {
  constructor(terrain=null){
    super();this.name='Cut turf and divots';this.cutter=new TurfCutter();this.marks=[];this.particles=[];this.forward=new THREE.Vector3();
    this.surface=new TurfSurface();this.mask=createTurfMask(this.surface);this.uniforms=this.mask.uniforms;
    this.terrain=terrain;
    this.tileMeshes=new Map();this.dirtGeometry=new THREE.SphereGeometry(1,7,5);
    this.wallMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,flatShading:true});
    this.earthMaterial=new THREE.MeshStandardMaterial({color:'#b98f61',emissive:'#946b43',emissiveIntensity:.12,roughness:1});
    this.dirtMaterials=['#bd925f','#cba675','#a98154'].map(color=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.1,roughness:1}));
    this.grassMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:1});
  }

  resetStroke(){this.cutter.reset();}

  rebuildTiles(dirty){
    const rebuild=new Set(dirty);
    for(const key of dirty){
      const tile=this.surface.tiles.get(key);
      for(const [x,z] of [[tile.x-1,tile.z],[tile.x+1,tile.z],[tile.x,tile.z-1],[tile.x,tile.z+1]]){
        const adjacent=`${x},${z}`;if(this.tileMeshes.has(adjacent))rebuild.add(adjacent);
      }
    }
    for(const key of rebuild){
      const tile=this.surface.tiles.get(key),geometry=createTurfTileGeometry(this.surface,tile,this.terrain);
      let root=this.tileMeshes.get(key);
      if(root){for(const mesh of root.children)mesh.geometry.dispose();root.clear();}
      else{root=new THREE.Group();root.name='Irregular recessed turf';root.position.set(tile.x,0,tile.z);this.tileMeshes.set(key,root);this.add(root);}
      for(const [shape,material] of [[geometry.walls,this.wallMaterial],[geometry.floor,this.earthMaterial]]){
        const mesh=new THREE.Mesh(shape,material);mesh.receiveShadow=true;root.add(mesh);
      }
    }
    this.mask.refresh(dirty);
  }

  removeParticle(index){
    const {state,mesh}=this.particles[index];this.remove(mesh);
    if(state.kind==='sod')mesh.geometry.dispose();
    this.particles.splice(index,1);
  }

  cut(input){
    if(input.rotation)this.forward.set(-1,0,0).applyQuaternion(input.rotation);
    else this.forward.set(-1,0,0);
    const candidate=this.cutter.sample({...input,forward:this.forward});if(!candidate)return null;
    if((this.terrain?.sandWeight?.(candidate.x,candidate.z)??0)>.5){this.cutter.cutting=false;return null;}
    const impact=this.surface.remove(candidate,input.cup);
    if(!impact){this.cutter.cutting=false;return null;}
    this.rebuildTiles(impact.dirty);
    // Stroke history may expire; the terrain availability and holes never do.
    this.marks.push({impact});if(this.marks.length>MAX_DIVOTS)this.marks.shift();
    for(const fragment of impact.fragments){
      const state=createTurfParticle({...impact,x:fragment.x,z:fragment.z,groundHeight:this.terrain?.height(fragment.x,fragment.z)??0},0);
      state.width=fragment.width;state.length=fragment.length;state.size=Math.min(fragment.width,fragment.length)*.35;
      state.area=fragment.area;
      const geometry=createSodGeometry(fragment,impact.heading,state.height,this.terrain,Array.isArray(input.cup)?input.cup:input.cup?[input.cup]:[]);
      geometry.computeBoundingBox();
      const centreY=geometry.boundingBox.getCenter(new THREE.Vector3()).y;
      state.height=geometry.boundingBox.max.y-geometry.boundingBox.min.y;geometry.translate(0,-centreY,0);
      state.y=Math.max(state.y,(this.terrain?.height(state.x,state.z)??0)+state.height/2+.012);
      const mesh=new THREE.Mesh(geometry,[this.earthMaterial,this.grassMaterial]);
      mesh.castShadow=mesh.receiveShadow=true;mesh.position.set(state.x,state.y,state.z);mesh.rotation.y=state.ry;
      this.add(mesh);this.particles.push({state,mesh});
    }
    const count=Math.max(1,Math.round((3+Math.min(3,Math.floor(impact.speed*.18)))*Math.sqrt(impact.fraction)));
    for(let i=1;i<=count;i++){
      const triangle=impact.triangles[(i*37)%impact.triangles.length];
      const state=createTurfParticle({...impact,x:triangle.cx,z:triangle.cz,groundHeight:this.terrain?.height(triangle.cx,triangle.cz)??0},i);
      const mesh=new THREE.Mesh(this.dirtGeometry,this.dirtMaterials[i%this.dirtMaterials.length]);mesh.castShadow=mesh.receiveShadow=true;
      mesh.scale.setScalar(state.size);mesh.position.set(state.x,state.y,state.z);this.add(mesh);this.particles.push({state,mesh});
    }
    while(this.particles.length>180)this.removeParticle(0);
    return impact;
  }

  step(dt,wind,club){
    for(let i=this.particles.length-1;i>=0;i--){
      const {state,mesh}=this.particles[i];
      const from={x:state.x,y:state.y,z:state.z};
      stepTurfParticle(state,dt,wind,this.terrain);
      if(state.age>state.lifetime){this.removeParticle(i);continue;}
      if(state.kind==='sod'&&state.cooldown===0&&club?.canStrike&&club.visible){
        const contact=sweepClubBall({...club,ballFrom:from,ballTo:state,radius:state.size,dt});
        if(contact)kickTurfParticle(state,contact);
      }
      mesh.position.set(state.x,state.y,state.z);mesh.rotation.set(state.rx,state.ry,state.rz);
      const fade=Math.min(1,state.lifetime-state.age);
      if(fade<1)mesh.scale.multiplyScalar(Math.max(0,1-dt/Math.max(dt,fade)));
    }
  }
}
