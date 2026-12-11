import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {POWER_UPS} from './power-ups.js';

// Small, tactile props with the same warm canvas, cream ceramic and muted
// greens as the golfer's gear. No photo textures or glass transparency.
export function createPowerUpModel(id,{display=false}={}){
  const root=new THREE.Group();root.name=POWER_UPS[id].name;
  const material=(name,color,roughness=.8)=>{const value=new THREE.MeshStandardMaterial({color,roughness});value.name=name;return value;};
  const cream=material('Warm ivory','#eee0bb'),sage=material('Glazed sage ceramic','#73866b',.42),wood=material('Warm walnut','#8d6544',.94);
  const gold=material('Soft ochre trim','#c6a366',.7),dark=material('Deep warm brown','#4b3829',.95);
  const mesh=(name,geometry,mat,position=[0,0,0],parent=root)=>{const part=new THREE.Mesh(geometry,mat);part.name=name;part.position.set(...position);part.castShadow=part.receiveShadow=true;parent.add(part);return part;};
  const lathe=(name,profile,mat,position=[0,0,0])=>mesh(name,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),20),mat,position);
  const roundBox=(name,size,position,mat,radius=.009)=>mesh(name,new RoundedBoxGeometry(...size,2,radius),mat,position);
  const ring=(name,radius,tube,y,mat)=>{const part=mesh(name,new THREE.TorusGeometry(radius,tube,6,24),mat,[0,y,0]);part.rotation.x=Math.PI/2;return part;};
  const curve=(name,points,radius,mat,parent=root)=>mesh(name,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),16,radius,6,false),mat,[0,0,0],parent);
  const ellipsoid=(name,position,scale,mat,parent=root)=>{const part=mesh(name,new THREE.SphereGeometry(1,12,8),mat,position,parent);part.scale.set(...scale);return part;};
  const handle=(name,x,y,scale,mat)=>curve(name,[[x,y+.04*scale,0],[x+.047*scale,y+.035*scale,0],[x+.055*scale,y-.006*scale,0],[x+.032*scale,y-.043*scale,0],[x,y-.035*scale,0]],.011*scale,mat);
  const leaf=(parent,name,length,width,mat)=>{
    const shape=new THREE.Shape();shape.moveTo(0,0);
    shape.bezierCurveTo(-width*.9,length*.15,-width,length*.50,-width*.45,length*.73);
    shape.quadraticCurveTo(-width*.38,length*.9,0,length);
    shape.quadraticCurveTo(width*.38,length*.9,width*.45,length*.73);
    shape.bezierCurveTo(width,length*.50,width*.9,length*.15,0,0);
    return mesh(name,new THREE.ExtrudeGeometry(shape,{depth:.002,bevelEnabled:true,bevelSize:.0014,bevelThickness:.001,bevelSegments:1,curveSegments:5}),mat,[0,0,0],parent);
  };
  if(id==='beer'){
    const green=material('Emerald green bottle','#07865b',.30);green.metalness=.08;
    const capGold=material('Golden bottle cap','#e0b84d',.43);capGold.metalness=.25;
    const labelGold=material('Golden oval bottle label','#c8a52e',.86),ivory=material('Ivory label inset','#e9e5c9',.88);
    const ink=material('Charcoal bottle label band','#20282a',.90);
    lathe('Rounded green beer bottle',[[0,.003],[.035,.003],[.044,.006],[.049,.014],[.051,.025],[.051,.127],
      [.050,.139],[.046,.149],[.038,.158],[.029,.165],[.023,.175],[.021,.188],[.0195,.235],[.021,.243],[.021,.250],[0,.250]],green);
    ring('Rounded green bottle lip',.0205,.002,.247,green);
    const cap=mesh('Crimped gold bottle cap',new THREE.LatheGeometry([[0,.246],[.021,.246],[.024,.247],[.024,.251],[.023,.255],[.016,.257],[0,.257]].map(p=>new THREE.Vector2(...p)),48),capGold);
    const capPoints=cap.geometry.attributes.position;
    for(let i=0;i<capPoints.count;i++){
      const x=capPoints.getX(i),z=capPoints.getZ(i),r=Math.hypot(x,z);
      if(r>.021){const corrugation=1+.035*Math.cos(Math.atan2(z,x)*16);capPoints.setXYZ(i,x*corrugation,capPoints.getY(i),z*corrugation);}
    }
    cap.geometry.computeVertexNormals();
    // Wrap each layer of the label around the bottle's rounded body.
    const label=(name,shape,depth,mat)=>{
      const flat=new THREE.ShapeGeometry(shape,16),points=flat.attributes.position,ids=flat.index.array,positions=[];
      const triangle=(a,b,c,level=0)=>{
        if(level<5&&Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))>.008**2){
          const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);
          triangle(a,ab,ca,level+1);triangle(ab,b,bc,level+1);triangle(ca,bc,c,level+1);triangle(ab,bc,ca,level+1);return;
        }
        for(const p of [a,b,c])positions.push(p.x,p.y+.082,Math.sqrt(.051**2-p.x*p.x)+depth);
      };
      for(let i=0;i<ids.length;i+=3)triangle(...[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(points,ids[i+j])));
      flat.dispose();const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();mesh(name,geometry,mat);
    };
    const oval=(rx,ry)=>new THREE.Shape().absellipse(0,0,rx,ry,0,Math.PI*2,false);
    label('Gold oval bottle label',oval(.033,.048),.0006,labelGold);
    label('Ivory oval label centre',oval(.025,.036),.0010,ivory);
    const band=new THREE.Shape();band.moveTo(-.034,-.007);band.lineTo(.033,-.016);band.quadraticCurveTo(.037,-.016,.037,-.012);
    band.lineTo(.037,.004);band.quadraticCurveTo(.037,.008,.033,.009);band.lineTo(-.033,.018);band.quadraticCurveTo(-.037,.018,-.037,.014);
    band.lineTo(-.037,-.003);band.quadraticCurveTo(-.037,-.007,-.034,-.007);
    label('Dark diagonal bottle label band',band,.0015,ink);
  }else if(id==='coffee'){
    lathe('Rounded sage coffee mug',[[0,.009],[.038,.009],[.052,.017],[.058,.045],[.063,.139],[.061,.158],[.055,.163],[.050,.154],[.051,.052],[0,.030]],sage);
    ring('Cream rolled ceramic rim',.056,.006,.156,cream);ring('Mug foot',.044,.004,.014,cream);
    handle('Soft ceramic mug handle',.055,.090,.95,sage);
    mesh('Recessed coffee surface',new THREE.CylinderGeometry(.050,.050,.003,20),dark,[0,.144,0]);
    const milk=curve('Cream coffee swirl',[[.026,.146,.012],[.010,.147,.027],[-.019,.147,.018],[-.023,.147,-.008],[-.004,.147,-.023],[.016,.147,-.008],[.004,.147,.006]],.002,cream);
    milk.castShadow=false;
    ellipsoid('Cream mug medallion',[0,.083,.059],[.025,.025,.003],cream);
    const bean=ellipsoid('Coffee bean emblem',[0,.083,.063],[.007,.012,.002],wood);bean.rotation.z=-.45;
  }else if(id==='mushroom'){
    const red=material('Muted terracotta mushroom cap','#b9755f',.79),spots=material('Cream cap patches','#eeddb6',.94),gill=material('Warm mushroom underside','#c9b689',.95);
    lathe('Soft curved mushroom stalk',[[0,.002],[.025,.002],[.035,.014],[.030,.042],[.020,.084],[.025,.113],[0,.117]],cream,[-.008,0,0]);
    const cap=lathe('Rounded irregular mushroom cap',[[0,.108],[.055,.106],[.092,.116],[.100,.130],[.090,.160],[.065,.192],[.030,.211],[0,.216]],red);
    const points=cap.geometry.attributes.position;
    for(let i=0;i<points.count;i++){const x=points.getX(i),y=points.getY(i),z=points.getZ(i);points.setXYZ(i,x*(1+.045*Math.sin(Math.atan2(z,x)*3)),y+.004*Math.sin(x*20+z*14),z*.94);}cap.geometry.computeVertexNormals();
    ellipsoid('Cream mushroom underside',[0,.112,0],[.089,.010,.084],gill);
    const upper=[[0,.216],[.030,.211],[.065,.192],[.090,.160],[.100,.130]];
    const capHeight=(x,z)=>{
      const angle=Math.atan2(z/.94,x),ux=x/(1+.045*Math.sin(angle*3)),uz=z/.94,r=Math.hypot(ux,uz);
      const i=Math.max(1,upper.findIndex(point=>point[0]>=r)),a=upper[i-1],b=upper[i];
      return THREE.MathUtils.lerp(a[1],b[1],(r-a[0])/(b[0]-a[0]))+.004*Math.sin(ux*20+uz*14)+.0009;
    };
    for(const [x,z,sx,sz] of [[-.042,.031,.021,.014],[.033,.028,.017,.019],[.004,-.017,.018,.013],[.066,-.025,.013,.017],[-.048,-.046,.018,.012]]){
      const positions=[x,capHeight(x,z),z],indices=[],segments=16;
      for(let ring=1;ring<=3;ring++)for(let i=0;i<segments;i++){const angle=i/segments*Math.PI*2,px=x+Math.cos(angle)*sx*ring/3,pz=z+Math.sin(angle)*sz*ring/3;positions.push(px,capHeight(px,pz),pz);}
      for(let i=0;i<segments;i++)indices.push(0,1+(i+1)%segments,1+i);
      for(let ring=1;ring<3;ring++)for(let i=0;i<segments;i++){const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=1+ring*segments+i,d=1+ring*segments+(i+1)%segments;indices.push(a,b,c,b,d,c);}
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
      mesh('Cream spot fitted to mushroom cap',geometry,spots);
    }
    for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;curve('Subtle underside gill',[[Math.cos(angle)*.031,.103,Math.sin(angle)*.031],[Math.cos(angle)*.060,.106,Math.sin(angle)*.057],[Math.cos(angle)*.085,.115,Math.sin(angle)*.079]],.0013,cream);}
  }else if(id==='weed'){
    const green=material('Muted green leaf','#6f895b',.92),light=material('Sage leaf variation','#8e9f68',.94);
    if(display){
      lathe('Small rounded herb jar',[[0,0],[.031,0],[.041,.012],[.043,.053],[.039,.064],[.034,.065],[.032,.058],[.032,.024],[0,.014]],sage);
      ring('Herb jar cream lip',.036,.004,.063,cream);
    }
    const fan=new THREE.Group();fan.name='Sculpted herb leaf fan';fan.position.y=display?.046:.005;fan.rotation.x=-.20;root.add(fan);
    curve('Curved herb stem',[[0,0,0],[.003,.040,0],[0,.075,0]],.0026,gold,fan);
    for(let i=-3;i<=3;i++){
      const branch=new THREE.Group();branch.position.set(0,.027,0);branch.rotation.z=-i*.38;branch.rotation.y=i*.08;fan.add(branch);
      const length=.124-Math.abs(i)*.020;leaf(branch,'Rounded tapered herb leaf',length,.016-Math.abs(i)*.0015,i%2?light:green);
      curve('Leaf centre vein',[[0,.004,.004],[0,length*.5,.004],[0,length*.85,.003]],.0009,gold,branch);
    }
  }else{
    const cigar=id==='cigar',length=cigar?.215:.20,radius=cigar?.022:.0125;
    const wrapper=material(cigar?'Warm tobacco wrapper':'Ivory cigarette paper',cigar?'#9e704b':'#ece1c6',.94),ash=material('Soft charcoal end','#6c6659',1);
    const cylinder=(name,r1,r2,height,x,mat)=>{const part=mesh(name,new THREE.CylinderGeometry(r1,r2,height,16),mat,[x,radius+.004,0]);part.rotation.z=Math.PI/2;return part;};
    cylinder(cigar?'Rounded cigar wrapper':'Paper cigarette body',radius*.92,radius,length,0,wrapper);
    ellipsoid('Rounded mouth end',[-length/2,radius+.004,0],[.004,radius,radius],wrapper);
    if(cigar){
      cylinder('Cream cigar band',radius+.001,radius+.001,.040,-.034,cream);
      cylinder('Ochre band edging',radius+.0015,radius+.0015,.003,-.055,gold);cylinder('Ochre band edging',radius+.0015,radius+.0015,.003,-.014,gold);
      ellipsoid('Small green cigar band seal',[-.034,radius+.005,radius+.003],[.010,.007,.002],sage);
      const seam=[];for(let i=0;i<=22;i++){const t=i/22,a=t*Math.PI*5;seam.push([-length*.44+t*length*.84,radius+.004+Math.cos(a)*(radius+.0003),Math.sin(a)*(radius+.0003)]);}
      curve('Subtle rolled tobacco seam',seam,.0007,wood);
    }else{
      const filter=material('Warm ochre paper filter','#c19a65',.96);cylinder('Rounded cigarette filter',radius+.0002,radius+.0002,.052,-.076,filter);
      cylinder('Filter paper seam',radius+.0007,radius+.0007,.002,-.049,cream);
    }
    cylinder('Unlit soft ash tip',radius*.95,radius*.95,.008,length/2,ash);
    if(display){
      const rest=roundBox(cigar?'Rounded cigar presentation rest':'Cream cigarette packet',[cigar?.235:.22,.006,cigar?.083:.11],[0,.0005,-.012],cigar?wood:cream,.001);
      roundBox('Sage presentation stripe',[.035,.002,cigar?.076:.104],[-.029,.0045,-.012],sage,.0008);
      if(!cigar){roundBox('Packet folded end',[.025,.014,.107],[-.098,.0045,-.012],gold,.002);}
      rest.receiveShadow=true;
    }
  }
  return root;
}
