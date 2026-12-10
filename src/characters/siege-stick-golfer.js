import * as THREE from 'three';
import baked from './siege-stick-body.json' with {type:'json'};
import { PlayerGait } from '../player-gait.js';
import { PLAYER_HEIGHT, golferModelHeight } from '../player-proportions.js';
import { appendRoundedGolferLegs, fitRoundedLegsToRestPose } from './rounded-golfer-legs.js';

// Keep Siege's original compact torso and skeleton, with continuous rounded
// legs joined beneath the shorts rather than the distorted source leg mesh.
let geometry;
const HEAD_Y=golferModelHeight(1.43),HEAD_RADIUS=.28;
// End the skin inside the shirt collar, leaving the separate head floating.
const NECK_CUT_Y=golferModelHeight(1.075);
// Short legs, a compact torso and a larger head keep the stick silhouette
// while giving it much stockier proportions. Use the same shape for the skin
// and bind skeleton so the rounded body and legs stay continuous.
function compactHeight(y){
  if(y<=1.05)return .012+(y-.012)*(.60-.012)/(1.05-.012);
  if(y<=1.64)return .60+(y-1.05)*(.50/.59);
  return 1.10+(y-1.64)*((1.43-1.10)/.34);
}
const sourceLeg=baked.bones.slice(30,42);
function compactPoint([x,sourceY,z]){
  let y=golferModelHeight(compactHeight(sourceY));
  if(sourceY<1.05){
    // Bring the centre of each leg beneath its hip without narrowing its
    // rounded cross-section. Apply the same reshaping to the bind skeleton.
    const segment=sourceLeg.find(bone=>sourceY>=bone.end[1])??sourceLeg.at(-1);
    const t=THREE.MathUtils.clamp((segment.start[1]-sourceY)/(segment.start[1]-segment.end[1]),0,1);
    const centreX=Math.abs(THREE.MathUtils.lerp(segment.start[0],segment.end[0],t));
    const centreZ=THREE.MathUtils.lerp(segment.start[2],segment.end[2],t);
    const down=THREE.MathUtils.clamp((1.05-sourceY)/.93,0,1);
    x=Math.sign(x)*(Math.abs(x)-centreX+.065+.03*down);
    z-=centreZ*.58;
    // The leg-height compression flattened the end caps. Restore vertical
    // volume at the feet, feathering into the shin and retaining the sole.
    const foot=THREE.MathUtils.clamp((sourceY-.012)/.30,0,1);
    y+=.04*Math.sin(Math.PI*foot);
    // Relaxing the bow lifts the old end caps. Extend only the lower shin
    // back to its original sole level so head height and body scale stay put.
    y-=.025*(1-THREE.MathUtils.smoothstep(sourceY,.12,.45));
  }
  return [x*1.2,y,z*1.2];
}
const restBones=baked.bones.map(record=>({
  start:compactPoint(record.start),end:compactPoint(record.end),plane:record.plane,
}));
const axisX=new THREE.Vector3(),axisY=new THREE.Vector3(),axisZ=new THREE.Vector3(),basis=new THREE.Matrix4();
function orientation(direction,plane,out=new THREE.Quaternion()){
  const y=axisY.copy(direction).normalize(),x=axisX.copy(plane).addScaledVector(y,-plane.dot(y));
  if(x.lengthSq()<.0001){x.set(0,0,1);x.addScaledVector(y,-x.dot(y));if(x.lengthSq()<.0001)x.set(1,0,0);}
  x.normalize();
  return out.setFromRotationMatrix(basis.makeBasis(x,y,axisZ.crossVectors(x,y).normalize()));
}
function skinGeometry(){
  if(geometry)return geometry;
  const armWeight=vertex=>{
    let weight=0;
    for(let j=0;j<4;j++){
      const i=vertex*4+j;
      if(baked.skinIndex[i]>=10&&baked.skinIndex[i]<30)weight+=baked.skinWeight[i];
    }
    return weight;
  };
  const positions=[],weights=[],skinIndices=[],indices=[],remap=new Map();
  const vertex=source=>{
    if(remap.has(source))return remap.get(source);
    const index=positions.length/3;remap.set(source,index);
    positions.push(...compactPoint(baked.position.slice(source*3,source*3+3)));
    weights.push(...baked.skinWeight.slice(source*4,source*4+4));
    skinIndices.push(...baked.skinIndex.slice(source*4,source*4+4));return index;
  };
  for(let i=0;i<baked.indices.length;i+=3){
    const triangle=baked.indices.slice(i,i+3);
    if(!triangle.some(i=>{
      const y=compactPoint(baked.position.slice(i*3,i*3+3))[1];
      return armWeight(i)>.49||y<.385||y>NECK_CUT_Y;
    }))indices.push(...triangle.map(vertex));
  }
  // Close the shoulders, hidden collar and lower torso independently. The new
  // rounded legs meet the torso inside the shorts, above their cuffs.
  const edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;
    if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
  }
  const remaining=new Set([...edges.values()].flat()),adjacent=new Map();
  for(const [a,b] of edges.values())for(const [from,to] of [[a,b],[b,a]]){
    if(!adjacent.has(from))adjacent.set(from,[]);adjacent.get(from).push(to);
  }
  while(remaining.size){
    const points=[],pending=[remaining.values().next().value];
    while(pending.length){const id=pending.pop();if(!remaining.delete(id))continue;points.push(id);pending.push(...adjacent.get(id));}
    const members=new Set(points),boundary=[...edges.values()].filter(([a])=>members.has(a)),centre=new THREE.Vector3();
    for(const i of points)centre.add(new THREE.Vector3().fromArray(positions,i*3));
    centre.divideScalar(points.length);
    const cap=positions.length/3;positions.push(...centre.toArray());
    let nearest=0,distance=Infinity;
    for(let i=0;i<10;i++){
      const d=centre.distanceToSquared(new THREE.Vector3(...restBones[i].start));
      if(d<distance){distance=d;nearest=i;}
    }
    skinIndices.push(nearest,0,0,0);weights.push(1,0,0,0);
    for(const [a,b] of boundary)indices.push(b,a,cap);
  }
  const legRanges=appendRoundedGolferLegs({positions,weights,skinIndices,indices},restBones.map(bone=>new THREE.Vector3(...bone.start)));
  geometry=new THREE.BufferGeometry();geometry.userData.legRanges=legRanges;
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndices,4));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  geometry.computeBoundingSphere();return geometry;
}

export function createSiegeStickGolfer({height=PLAYER_HEIGHT}={}){
  const root=new THREE.Group();root.name='Siege stick golfer';
  const material=new THREE.MeshStandardMaterial({color:0x050607,roughness:.65,metalness:0});
  const skin=new THREE.SkinnedMesh(skinGeometry(),material);skin.name='Stick body';skin.frustumCulled=false;
  const skeletonRoot=new THREE.Bone();
  const bones=restBones.map(record=>{
    const bone=new THREE.Bone(),start=new THREE.Vector3(...record.start),end=new THREE.Vector3(...record.end);
    bone.position.copy(start);bone.quaternion.copy(orientation(end.sub(start),new THREE.Vector3(...record.plane)));
    skeletonRoot.add(bone);return bone;
  });
  skin.add(skeletonRoot);skin.bind(new THREE.Skeleton(bones));root.add(skin);
  // The source stance bows toward +Z, while the golfer and club face -Z.
  // Pose the leg chains after binding so the knees bend forward without
  // mirroring the mesh winding or changing the planted ankle positions.
  for(let i=30;i<54;i++){
    const record=restBones[i],start=new THREE.Vector3(...record.start),end=new THREE.Vector3(...record.end);
    const plane=new THREE.Vector3(...record.plane);
    start.z=-start.z;end.z=-end.z;plane.z=-plane.z;
    bones[i].position.copy(start);bones[i].quaternion.copy(orientation(end.sub(start),plane));
  }
  fitRoundedLegsToRestPose(skin);
  // Ground the reshaped, rounded feet rather than reusing the tall skin's
  // floor offset; bending a thicker lower leg changes its lowest point.
  skin.updateMatrixWorld(true);
  const vertices=skin.geometry.attributes.position,point=new THREE.Vector3();
  let floor=Infinity;
  for(let i=0;i<vertices.count;i++)if(vertices.getY(i)<.60){
    point.fromBufferAttribute(vertices,i);skin.applyBoneTransform(i,point);floor=Math.min(floor,point.y);
  }
  const scale=height/(HEAD_Y+HEAD_RADIUS-floor);root.scale.setScalar(scale);root.position.y=-floor*scale;
  const head=new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS,32,24),material);head.name='Stick head';head.position.y=HEAD_Y;root.add(head);
  root.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true;});
  const gait=new PlayerGait();
  const starts=bones.map(bone=>bone.position.clone());
  const ends=restBones.map((record,i)=>new THREE.Vector3(...record.end).setZ(i>=30&&i<54?-record.end[2]:record.end[2]));
  const lengths=restBones.map(record=>new THREE.Vector3(...record.start).distanceTo(new THREE.Vector3(...record.end)));
  const upperRotations=bones.slice(0,30).map(bone=>bone.quaternion.clone());
  const chains=[0,1].map(leg=>[...Array.from({length:12},(_,j)=>30+leg*12+j),54+leg*3,55+leg*3,56+leg*3]);
  const plane=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3(),direction=new THREE.Vector3();
  const legPivot=new THREE.Vector3(),legRotation=new THREE.Quaternion(),legAngles=new THREE.Euler();
  function updateLocomotion(dt,movement){
    if(!(dt>0))return;
    gait.step(dt,movement);
    const seated=!!movement.seated,bob=seated?0:gait.bob/scale;
    const seatedLift=.05/scale,seatedHeadDrop=(movement.seatedHeadDrop??.05)/scale,hipY=starts[30].y;
    const torsoY=y=>{const t=THREE.MathUtils.clamp((y-hipY)/(HEAD_Y-hipY),0,1);return y+seatedLift*(1-t)-seatedHeadDrop*t;};
    for(let i=0;i<30;i++){
      const bone=bones[i];bone.position.copy(starts[i]);
      if(seated){
        from.copy(starts[i]);to.copy(ends[i]);from.y=torsoY(from.y);to.y=torsoY(to.y);
        direction.subVectors(to,from);bone.position.copy(from);plane.fromArray(restBones[i].plane);
        orientation(direction,plane,bone.quaternion);bone.scale.set(1,direction.length()/lengths[i],1);
      }else{bone.position.y+=bob;bone.quaternion.copy(upperRotations[i]);bone.scale.set(1,1,1);}
    }
    head.position.y=HEAD_Y+bob-(seated?seatedHeadDrop:0);
    for(let leg=0;leg<2;leg++){
      const first=30+leg*12,hip=starts[first].y,ankle=ends[first+11].y,offset=seated?{x:0,z:0,lift:0,knee:0}:gait.legs[leg];
      legPivot.copy(starts[first]);
      const legLength=Math.max(.1,(hip-ankle)*scale);
      legAngles.set(Math.asin(THREE.MathUtils.clamp(-offset.z/legLength,-.45,.45)),0,
        Math.asin(THREE.MathUtils.clamp(offset.x/legLength,-.4,.4)),'XYZ');
      legRotation.setFromEuler(legAngles);
      const deform=(point)=>{
        if(seated){
          // Turn the complete, short leg forward as one rigid shape about
          // the hip. Keep its length and natural curve; do not stretch the
          // thighs to reach the seat edge or fold the shins down afterwards.
          const y=point.y-hip,z=point.z-starts[first].z;
          point.y=hip+seatedLift-z;
          point.z=starts[first].z+y;
        }else{
          // Swing each short leg from the hip as one rounded shape. The old
          // per-height offsets lengthened and bowed the calf on every step.
          point.sub(legPivot).applyQuaternion(legRotation).add(legPivot);
          point.y+=bob+offset.lift/scale;
        }
      };
      for(const i of chains[leg]){
        from.copy(starts[i]);to.copy(ends[i]);deform(from);deform(to);
        direction.subVectors(to,from);plane.fromArray(restBones[i].plane);if(i<54)plane.z=-plane.z;
        bones[i].position.copy(from);orientation(direction,plane,bones[i].quaternion);
        bones[i].scale.set(1,direction.length()/lengths[i],1);
      }
    }
    skin.updateMatrixWorld(true);
  }
  const ragdollHip=starts[30].clone().lerp(starts[42],.5);
  const ragdollFeet=[ends[41].clone(),ends[53].clone()];
  function poseRagdollLegs(feet,weight=1){
    for(let leg=0;leg<2;leg++){
      legPivot.copy(starts[30+leg*12]);
      legRotation.setFromUnitVectors(ragdollFeet[leg].clone().sub(legPivot).normalize(),feet[leg].clone().sub(legPivot).normalize());
      legRotation.slerp(new THREE.Quaternion(),1-weight);
      for(const i of chains[leg]){
        from.copy(starts[i]).sub(legPivot).applyQuaternion(legRotation).add(legPivot);
        to.copy(ends[i]).sub(legPivot).applyQuaternion(legRotation).add(legPivot);
        direction.subVectors(to,from);plane.fromArray(restBones[i].plane);if(i<54)plane.z=-plane.z;
        bones[i].position.copy(from);orientation(direction,plane,bones[i].quaternion);bones[i].scale.set(1,1,1);
      }
    }
    skin.updateMatrixWorld(true);
  }
  return {root,parts:{body:skin,head},gait,updateLocomotion,
    ragdollAnchors:[new THREE.Vector3(0,HEAD_Y,0),ragdollHip,...ragdollFeet],
    poseRagdollLegs,resetRagdollLegs:()=>updateLocomotion(1/180,{x:0,z:0,grounded:true})};
}
