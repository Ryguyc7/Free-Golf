import * as THREE from 'three';

export function createClubMaterials() {
  // Warm, matte finishes pick up the same course lighting as the golfer and
  // scenery. No private studio reflections or mirror-bright chrome.
  const metal=new THREE.MeshStandardMaterial({color:'#b5b9ad',metalness:0,roughness:.88});
  const shaft=new THREE.MeshStandardMaterial({color:'#929b90',metalness:0,roughness:.86});
  const dark=new THREE.MeshStandardMaterial({color:'#343e35',metalness:0,roughness:.92});
  const rubber=new THREE.MeshStandardMaterial({color:'#343a32',roughness:.98,metalness:0});
  return {metal,dark,shaft,rubber};
}
