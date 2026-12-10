import * as THREE from 'three';
import { PLAYER_LEG_HEIGHT_LOSS } from './player-proportions.js';
import { createStrapClearance } from './player-strap-clearance.js';

// A round rope runs over the shoulder, across the chest and around the hip.
// Its two ends terminate inside fixed loops on the canvas bag.
export function createPlayerBagStrap(material,{topHeight=.60,bottomHeight=.30,body=null,space=null,surfaces=[]}={}){
  const radius=.012,clearance=body&&space?createStrapClearance(body,space,{surfaces,ropeRadius:radius}):null;
  const guideSegments=40,segments=160,sides=18,positions=new Float32Array((segments+1)*sides*3),colors=new Float32Array(positions.length),indices=[];
  for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;indices.push(a,b,c,b,d,c);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.setIndex(indices);
  const ropeMaterial=material.clone();ropeMaterial.color.set('#c39966');ropeMaterial.roughness=1;ropeMaterial.vertexColors=true;
  const mesh=new THREE.Mesh(geometry,ropeMaterial);mesh.name='Carrying strap';
  const anchors=[new THREE.Vector3(-.035,topHeight,-.15),new THREE.Vector3(.145,bottomHeight,-.085)];
  mesh.userData.ropeRadius=radius;mesh.userData.anchors=anchors;mesh.userData.ropeSegments=segments;mesh.userData.ropeSides=sides;
  const leather=new THREE.MeshStandardMaterial({color:'#795335',roughness:1});
  for(const [index,anchor] of anchors.entries()){
    const normal=new THREE.Vector3(anchor.x,0,anchor.z/.95).normalize(),attachment=new THREE.Group();
    attachment.name=index?'Lower rope attachment':'Upper rope attachment';attachment.position.copy(anchor);
    attachment.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(.027,.027,.012,10),leather);
    pad.name='Leather rope mounting patch';pad.rotation.x=Math.PI/2;pad.position.z=-.005;attachment.add(pad);
    const attachmentMaterial=material.clone();attachmentMaterial.color.set('#c39966');
    const loop=new THREE.Mesh(new THREE.TorusGeometry(.017,.005,6,12),attachmentMaterial);
    loop.name='Bag rope attachment loop';loop.position.z=.003;attachment.add(loop);
    const knot=new THREE.Mesh(new THREE.SphereGeometry(radius*1.35,10,8),attachmentMaterial);
    knot.name='Rope end knot';knot.scale.set(1,.8,1);knot.position.z=.006;attachment.add(knot);mesh.add(attachment);
  }
  const points=Array.from({length:13},()=>new THREE.Vector3());
  const [top,shoulder,front,hip,side,bottom,topBend,shoulderBend,hipBend,returnBend,bagBend,chestUpper,chestLower]=points;
  const curves=[new THREE.QuadraticBezierCurve3(top,topBend,shoulder),
    new THREE.QuadraticBezierCurve3(shoulder,shoulderBend,front),new THREE.CubicBezierCurve3(front,chestUpper,chestLower,hip),
    new THREE.QuadraticBezierCurve3(hip,hipBend,side),new THREE.CubicBezierCurve3(side,returnBend,bagBend,bottom)];
  const ends=[8,12,28,32,40],centres=Array.from({length:guideSegments+1},()=>new THREE.Vector3());
  const relaxed=centres.map(()=>new THREE.Vector3()),samples=Array.from({length:segments+1},()=>new THREE.Vector3()),
    tangents=samples.map(()=>new THREE.Vector3()),widths=samples.map(()=>new THREE.Vector3());
  const smoothCurve=new THREE.CatmullRomCurve3(centres,false,'centripetal');
  const inverse=new THREE.Matrix4(),normal=new THREE.Vector3(),vertex=new THREE.Vector3(),frontDirection=new THREE.Vector3(),transport=new THREE.Quaternion();
  const previous=new Float64Array(17).fill(Infinity);
  return {mesh,update(bag,bob=0){
    bag.updateMatrix();
    const values=[...bag.matrix.elements,bob];if(values.every((v,i)=>Math.abs(v-previous[i])<.00001))return;
    previous.set(values);inverse.copy(bag.matrix).invert();
    top.copy(anchors[0]).applyMatrix4(bag.matrix);
    // Attach to the outer side of the bag, keeping the return run around the
    // hip instead of pulling it inward through the golfer's shorts.
    bottom.copy(anchors[1]).applyMatrix4(bag.matrix);
    shoulder.set(-.09,.98+bob-PLAYER_LEG_HEIGHT_LOSS,.10);front.set(-.09,.925+bob-PLAYER_LEG_HEIGHT_LOSS,.038);
    hip.set(.11,.64+bob-PLAYER_LEG_HEIGHT_LOSS,.008);side.set(.15,.60+bob-PLAYER_LEG_HEIGHT_LOSS,.10);
    // Its front outline stays straight; only the depth follows the rounded chest.
    chestUpper.lerpVectors(front,hip,1/3).z=-.001;
    chestLower.lerpVectors(front,hip,2/3).z=-.020;
    frontDirection.subVectors(chestUpper,front).normalize();
    shoulderBend.copy(front).addScaledVector(frontDirection,-.025);
    topBend.copy(shoulder).addScaledVector(vertex.subVectors(shoulderBend,shoulder),-.5);
    hipBend.copy(hip).addScaledVector(frontDirection.subVectors(hip,chestLower).normalize(),.025);
    returnBend.copy(side).addScaledVector(vertex.subVectors(side,hipBend),.7);
    bagBend.copy(bottom).add(vertex.set(.01,.02,-.04));
    for(let i=0,section=0,start=0;i<=guideSegments;i++){
      while(i>ends[section]){start=ends[section];section++;}
      const t=(i-start)/(ends[section]-start);
      curves[section].getPoint(t,centres[i]);
      if(i>0&&i<guideSegments)clearance?.fit(centres[i],bob,i>=12&&i<=28);
    }
    // Clearance projection can introduce corners where the chest changes to
    // the shoulder/hip. Relax the whole path against that surface, keeping
    // both attachment points fixed, before making one continuous smooth curve.
    for(let pass=0;pass<6;pass++){
      for(let i=1;i<guideSegments;i++)relaxed[i].copy(centres[i-1]).add(centres[i+1]).multiplyScalar(.5).lerp(centres[i],.55);
      for(let i=1;i<guideSegments;i++){
        centres[i].copy(relaxed[i]);
        // The chest is one taut diagonal, not a hanging loop. Let its depth
        // follow the shirt while preserving the straight front silhouette.
        if(i>=12&&i<=28){
          const t=(i-12)/16;centres[i].x=THREE.MathUtils.lerp(front.x,hip.x,t);centres[i].y=THREE.MathUtils.lerp(front.y,hip.y,t);
        }
        clearance?.fit(centres[i],bob,i>=12&&i<=28);
      }
    }
    for(let i=0;i<=segments;i++){
      smoothCurve.getPoint(i/segments,samples[i]);smoothCurve.getTangent(i/segments,tangents[i]);
    }
    // Transport the circular frame with minimum rotation so neighbouring
    // rope rings stay smoothly aligned around the shoulder and hip.
    const chestRing=48;
    widths[chestRing].set(0,0,1).cross(tangents[chestRing]).normalize();
    const carry=(from,to)=>{
      transport.setFromUnitVectors(tangents[from],tangents[to]);
      widths[to].copy(widths[from]).applyQuaternion(transport)
        .addScaledVector(tangents[to],-widths[to].dot(tangents[to])).normalize();
    };
    for(let i=chestRing+1;i<=segments;i++)carry(i-1,i);
    for(let i=chestRing-1;i>=0;i--)carry(i+1,i);
    let distanceAlong=0;
    for(let i=0;i<=segments;i++){
      if(i)distanceAlong+=samples[i].distanceTo(samples[i-1]);
      const twist=distanceAlong*Math.PI*2/.06;
      normal.crossVectors(tangents[i],widths[i]).normalize();
      for(let j=0;j<sides;j++){
        const angle=j/sides*Math.PI*2;
        // Three helical lobes give the rope real twisted-strand relief like
        // the supplied coiled model, along the fitted path in one draw call.
        const strand=Math.cos(3*(angle-twist)),r=radius*(.88+.12*strand),shade=.91+.09*strand;
        vertex.copy(samples[i]).addScaledVector(widths[i],Math.cos(angle)*r).addScaledVector(normal,Math.sin(angle)*r);
        vertex.applyMatrix4(inverse);
        geometry.attributes.position.setXYZ(i*sides+j,vertex.x,vertex.y,vertex.z);
        geometry.attributes.color.setXYZ(i*sides+j,shade,shade,shade);
      }
    }
    geometry.attributes.position.needsUpdate=geometry.attributes.color.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
  }};
}
