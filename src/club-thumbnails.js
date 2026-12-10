import * as THREE from 'three';
import { CLUB_ORDER, CLUBS } from './physics.js';
import { createClubRig } from './club-rig.js';
import { createClubMaterials } from './club-materials.js';
import {clubVariant,applyClubVariantAppearance} from './club-variants.js';
const cache=new Map();

// Render the same procedural heads used by the game once, then display static
// images in the HUD. No extra WebGL canvas or render loop remains running.
export function createClubThumbnails({variants={},ids=CLUB_ORDER}={}) {
  const images={},missing=ids.filter(id=>!cache.has(`${id}:${variants[id]??'base'}`));
  for(const id of ids)if(!missing.includes(id))images[id]=cache.get(`${id}:${variants[id]??'base'}`);
  if(!missing.length)return images;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(200, 240);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#f0f6ff', '#626b57', 2.5));
  const key = new THREE.DirectionalLight('#fff4df', 4);
  key.position.set(-3, 5, 5);scene.add(key);
  const fill = new THREE.DirectionalLight('#d5eaff', 2);
  fill.position.set(3, 1, -3);scene.add(fill);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 20);
  const finishes=createClubMaterials(renderer);
  const geometries = new Set(), materials = new Set([finishes.metal,finishes.dark,finishes.shaft,finishes.rubber]);

  try {
    for (const id of missing) {
      const profile = CLUBS[id],rig=createClubRig(profile,finishes),club=rig.root;
      applyClubVariantAppearance(rig,clubVariant(id,variants[id]));
      club.rotation.z = -.18;
      scene.add(club);
      const bounds = new THREE.Box3().setFromObject(club);
      const centre = bounds.getCenter(new THREE.Vector3());
      const height = bounds.getSize(new THREE.Vector3()).y * 1.16;
      const width = height * 200 / 240;
      camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;
      camera.position.copy(centre).add(new THREE.Vector3(-3,.35,4));
      camera.lookAt(centre);camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      images[id] = renderer.domElement.toDataURL('image/png');
      cache.set(`${id}:${variants[id]??'base'}`,images[id]);
      club.traverse(node=>{
        if(node.isMesh){
          geometries.add(node.geometry);
          for(const material of Array.isArray(node.material)?node.material:[node.material])materials.add(material);
        }
      });
      scene.remove(club);
    }
    return images;
  } finally {
    for(const geometry of geometries)geometry.dispose();
    for(const material of materials)material.dispose();
    renderer.dispose();renderer.forceContextLoss();
  }
}
