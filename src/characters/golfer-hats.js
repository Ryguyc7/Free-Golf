import * as THREE from 'three';

export const GOLFER_HAT_STYLES=['none','cap','bucket','beanie','visor'];
export const GOLFER_HAT_COLORS={cream:'#d7caa5',forest:'#476b4d',blue:'#5b8097',sage:'#87966d',ochre:'#bf9e5c',clay:'#ae7860',red:'#b94944',charcoal:'#39413a'};

export function createGolferHats(head){
  const root=new THREE.Group();root.name='Golfer hats';root.scale.setScalar(head.geometry.parameters.radius/.28);head.add(root);
  const material=new THREE.MeshStandardMaterial({color:GOLFER_HAT_COLORS.cream,roughness:.92,metalness:0,side:THREE.DoubleSide});
  const trim=new THREE.MeshStandardMaterial({roughness:.96,metalness:0});
  const styles={};
  const sphere=new THREE.SphereGeometry(1,32,16);
  const add=(group,name,geometry,mat=material)=>{const mesh=new THREE.Mesh(geometry,mat);mesh.name=name;group.add(mesh);return mesh;};
  const band=(group,radius,y,tube=.008)=>{const mesh=add(group,'Rounded hat band',new THREE.TorusGeometry(radius,tube,8,40),trim);mesh.rotation.x=Math.PI/2;mesh.position.y=y;return mesh;};
  const brim=group=>{const mesh=add(group,'Soft curved visor brim',sphere);mesh.scale.set(.226,.014,.145);mesh.position.set(0,.182,-.235);mesh.rotation.x=-.18;};
  for(const id of GOLFER_HAT_STYLES.filter(id=>id!=='none')){
    const group=new THREE.Group();group.name=`${id} hat`;group.visible=false;styles[id]=group;root.add(group);
    if(id==='cap'){
      add(group,'Rounded cap crown',new THREE.SphereGeometry(.293,32,18,0,Math.PI*2,0,.89));
      band(group,.228,.184,.006);brim(group);
      const button=add(group,'Cap top button',sphere,trim);button.scale.set(.012,.007,.012);button.position.y=.296;
    }else if(id==='bucket'){
      const profile=[[0,.326],[.10,.326],[.173,.322],[.192,.312],[.208,.278],[.221,.23],[.231,.184],
        [.245,.17],[.278,.155],[.309,.143],[.318,.139],[.321,.133],[.316,.128],[.302,.130],[.274,.141],[.239,.159],[.226,.176]];
      add(group,'Soft bucket crown and brim',new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),40));
      band(group,.228,.194,.009);
    }else if(id==='beanie'){
      const crown=add(group,'Soft knit crown',new THREE.SphereGeometry(.298,32,20,0,Math.PI*2,0,.91));crown.scale.y=1.06;
      const profile=[[.226,.179],[.234,.180],[.242,.189],[.243,.207],[.238,.215],[.231,.215],[.225,.205],[.226,.179]];
      add(group,'Rounded folded beanie cuff',new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),40),trim);
      const pom=add(group,'Small knit pompom',sphere,trim);pom.scale.set(.029,.025,.029);pom.position.y=.333;
    }else{
      band(group,.235,.181,.014);brim(group);
    }
  }
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  return {root,styles,material,trim,apply(style){
    material.color.set(GOLFER_HAT_COLORS[style.hatColor]??GOLFER_HAT_COLORS.cream);
    trim.color.copy(material.color).lerp(new THREE.Color('#f4e7ca'),.16);
    for(const [id,group] of Object.entries(styles))group.visible=id===style.hat;
  }};
}

export function hatSvg(id,color){
  const shape={
    cap:'M25 52Q24 24 49 24Q73 24 75 52Q69 58 25 55Z M25 52Q15 53 11 60Q37 65 68 56Z',
    bucket:'M30 29Q50 21 70 29L76 54Q86 58 88 65Q50 78 12 65Q14 58 24 54Z',
    beanie:'M27 57Q24 27 50 26Q76 27 73 57Z M27 53Q50 58 73 53L75 65Q50 73 25 65Z M44 20Q50 11 56 20Q58 28 50 29Q42 28 44 20Z',
    visor:'M25 45Q50 35 75 45L74 54Q50 45 26 54Z M26 48Q14 49 10 59Q34 67 71 54Z',
  }[id];
  const gradient=`hat-preview-${id}`;
  return `<svg viewBox="0 0 100 90" aria-hidden="true" focusable="false"><defs><linearGradient id="${gradient}" x2=".7" y2="1"><stop stop-color="#fff4dc" stop-opacity=".22"/><stop offset="1" stop-color="#1b3126" stop-opacity=".17"/></linearGradient></defs><ellipse cx="50" cy="76" rx="28" ry="3" fill="#20382a" opacity=".12"/>${shape?`<path d="${shape}" fill="${color}" stroke="#263d2b" stroke-opacity=".15" stroke-linejoin="round"/><path d="${shape}" fill="url(#${gradient})"/>`:'<circle cx="50" cy="45" r="20" fill="none" stroke="#7d9077" stroke-width="3"/><path d="M36 31L64 59" stroke="#7d9077" stroke-width="3" stroke-linecap="round"/>'}</svg>`;
}
