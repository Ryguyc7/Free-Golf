import * as THREE from 'three';
import { golferLegInfluences } from './golfer-leg-binding.js';

// A continuous rounded leg replaces the compressed, uneven source mesh.
// Rings share vertices, including the end caps, for uninterrupted normals.
export function appendRoundedGolferLegs({positions,indices,weights,skinIndices},starts){
  const ranges=[],sides=32,radius=.067,bottom=-.022,footY=bottom+radius,topY=.43;
  for(const side of [-1,1]){
    const start=positions.length/3;
    const centre=y=>{
      const t=THREE.MathUtils.clamp((starts[30].y-y)/(starts[30].y-.068),0,1);
      const eased=t*t*(3-2*t);
      // Two almost-straight sections meet at a gently rounded knee. Keep
      // the bend small and forward, without bowing the entire calf.
      const knee=.52,rounding=.09,thigh=-.020*t/knee;
      const calf=THREE.MathUtils.lerp(-.020,-.008,(t-knee)/(1-knee));
      let depth=t<knee?thigh:calf;
      if(Math.abs(t-knee)<rounding){
        const u=(t-knee+rounding)/(2*rounding);
        const a=-.020*(knee-rounding)/knee,b=-.020+.012*rounding/(1-knee);
        depth=(1-u)**2*a+2*u*(1-u)*-.020+u*u*b;
      }
      return new THREE.Vector3(side*(.078+.036*eased),y,depth);
    };
    const vertex=(y,r,angle=0)=>{
      const point=centre(y);point.x+=Math.cos(angle)*r;point.z+=Math.sin(angle)*r;
      const index=positions.length/3;positions.push(...point.toArray());
      const selected=[...golferLegInfluences(point,starts)].filter(([,w])=>w>1e-8).sort((a,b)=>b[1]-a[1]).slice(0,4);
      const sum=selected.reduce((total,[,w])=>total+w,0);
      for(let j=0;j<4;j++){skinIndices.push(selected[j]?.[0]??0);weights.push((selected[j]?.[1]??0)/sum);}
      return index;
    };
    const pole=vertex(bottom,0),rings=[];
    const ring=(y,r)=>rings.push(Array.from({length:sides},(_,j)=>vertex(y,r,j*Math.PI*2/sides)));
    for(let j=1;j<=10;j++){const angle=j*Math.PI/20;ring(footY-radius*Math.cos(angle),radius*Math.sin(angle));}
    for(let j=1;j<=32;j++)ring(THREE.MathUtils.lerp(footY,topY,j/32),radius);
    for(let j=1;j<10;j++){const angle=j*Math.PI/20;ring(topY+radius*Math.sin(angle),radius*Math.cos(angle));}
    const cap=vertex(topY+radius,0);
    for(let j=0;j<sides;j++){
      const next=(j+1)%sides;indices.push(pole,rings[0][j],rings[0][next]);
      for(let row=0;row<rings.length-1;row++){
        const a=rings[row][j],b=rings[row+1][j],c=rings[row][next],d=rings[row+1][next];
        indices.push(a,b,c,c,b,d);
      }
      indices.push(cap,rings.at(-1)[next],rings.at(-1)[j]);
    }
    ranges.push({side,start,count:positions.length/3-start,rings});
  }
  return ranges;
}

export function fitRoundedLegsToRestPose(body){
  const geometry=body.geometry;if(geometry.userData.legsRestFitted)return;
  const p=geometry.attributes.position,n=geometry.attributes.normal,weights=geometry.attributes.skinWeight,indices=geometry.attributes.skinIndex;
  const matrix=new THREE.Matrix4(),blend=new THREE.Matrix4(),inverse=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),point=new THREE.Vector3();
  body.updateMatrixWorld(true);body.skeleton.update();
  for(const range of geometry.userData.legRanges)for(let i=range.start;i<range.start+range.count;i++){
    blend.elements.fill(0);
    for(let j=0;j<4;j++){
      const bone=indices.array[i*4+j],weight=weights.array[i*4+j];matrix.fromArray(body.skeleton.boneMatrices,bone*16);
      for(let k=0;k<16;k++)blend.elements[k]+=matrix.elements[k]*weight;
    }
    blend.premultiply(body.bindMatrixInverse).multiply(body.bindMatrix);
    // Preserve the intended smooth surface AFTER the standing knee pose.
    // Applying that pose to an already-rounded bind mesh creates ankle folds.
    inverse.copy(blend).invert();point.fromBufferAttribute(p,i).applyMatrix4(inverse);p.setXYZ(i,point.x,point.y,point.z);
    normalMatrix.setFromMatrix4(blend).invert();point.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();n.setXYZ(i,point.x,point.y,point.z);
  }
  p.needsUpdate=n.needsUpdate=true;geometry.computeBoundingSphere();geometry.userData.legsRestFitted=true;
}
