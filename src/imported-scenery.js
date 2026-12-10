import * as THREE from 'three';
import { importedClumps } from './tree-pack.js';
import { ROCK_VARIANTS } from './rock-shapes.js';

export function createImportedSceneryPatch(layout,{treePack,stone,boulders}){
  const root=new THREE.Group();root.name='Imported woodland patch';
  const foliageTrees=[],transform=new THREE.Object3D();
  const batch=(geometry,material,count,name)=>{
    if(!geometry||!count)return null;
    const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh;
  };
  for(const model of treePack.models){
    const trees=layout.trees.filter(tree=>tree.importedModel===model);if(!trees.length)continue;
    const material=model.material.clone();
    const wood=batch(model.wood,material,trees.length,`Imported wood ${model.id}`);
    const leaves=batch(model.leaves,material,trees.length,`Imported foliage ${model.id}`);
    trees.forEach((tree,index)=>{
      transform.position.set(tree.x,tree.y-.025,tree.z);transform.rotation.set(0,tree.rotation,0);transform.scale.setScalar(tree.scale);transform.updateMatrix();
      for(const mesh of [wood,leaves])if(mesh){mesh.setMatrixAt(index,transform.matrix);mesh.setColorAt(index,new THREE.Color().setScalar(.96+tree.seed*.07));}
      if(leaves)foliageTrees.push({clumps:importedClumps(tree).map(clump=>({...clump,mesh:leaves,index,matrix:transform.matrix.clone()}))});
    });
  }
  for(let variant=0;variant<ROCK_VARIANTS;variant++){
    const rocks=layout.rocks.filter(rock=>!rock.importedRock&&(rock.variant??0)===variant);
    const mesh=batch(boulders[variant],stone,rocks.length,'Low-poly boulders');
    rocks.forEach((rock,index)=>{
      transform.position.set(rock.x,rock.y+rock.ry*.62,rock.z);transform.rotation.set(0,rock.rotation,0);transform.scale.set(rock.rx,rock.ry,rock.rz);transform.updateMatrix();
      mesh.setMatrixAt(index,transform.matrix);mesh.setColorAt(index,new THREE.Color().setScalar(.98));
    });
  }
  const outcrops=layout.rocks.filter(rock=>rock.importedRock);
  const outcrop=batch(treePack.outcrop.geometry,treePack.outcrop.material.clone(),outcrops.length,'Imported rock outcrops');
  outcrops.forEach((rock,index)=>{
    transform.position.set(rock.x,rock.y+rock.ry*.62,rock.z);transform.rotation.set(0,rock.rotation,0);transform.scale.set(rock.rx,rock.ry,rock.rz);transform.updateMatrix();outcrop.setMatrixAt(index,transform.matrix);
  });
  for(const mesh of root.children){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
  root.userData.layout=layout;root.userData.foliageTrees=foliageTrees;return root;
}
