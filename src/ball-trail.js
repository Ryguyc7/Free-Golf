import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const MAX_POINTS=1200;
const COLORS=['#8b5cff','#329aff','#45eeef','#ffe68a'].map(color=>new THREE.Color(color));

export class BallTrail extends THREE.Group {
  constructor(){
    super();this.name='Color ball trail';
    this.points=[];this.tip=new THREE.Vector3();this.dirty=false;
    this.positions=new Float32Array(MAX_POINTS*6);
    this.colors=new Float32Array(MAX_POINTS*6);
    this.geometry=new LineSegmentsGeometry();
    this.geometry.setPositions(this.positions);this.geometry.setColors(this.colors);
    this.positionBuffer=this.geometry.attributes.instanceStart.data;
    this.colorBuffer=this.geometry.attributes.instanceColorStart.data;
    this.positionBuffer.setUsage(THREE.DynamicDrawUsage);
    this.colorBuffer.setUsage(THREE.DynamicDrawUsage);
    this.geometry.instanceCount=0;
    // One solid stroke avoids bright beads where translucent end caps overlap.
    const material=new LineMaterial({linewidth:5,vertexColors:true,depthWrite:false,toneMapped:false,alphaToCoverage:true});
    this.trailMaterial=material;this.fadeElapsed=null;this.faded=false;
    const line=new Line2(this.geometry,material);
    line.frustumCulled=false;this.add(line);
    this.color=new THREE.Color();
  }

  reset(point){
    this.points.length=0;this.geometry.instanceCount=0;this.dirty=false;
    this.fadeElapsed=null;this.faded=false;this.trailMaterial.opacity=1;this.trailMaterial.transparent=false;
    if(point)this.sample(point);
  }

  sample(point){
    if(this.fadeElapsed!==null||this.faded)return;
    if(this.points.length&&this.tip.x===point.x&&this.tip.y===point.y&&this.tip.z===point.z)return;
    this.tip.set(point.x,point.y,point.z);
    if(!this.points.length||this.tip.distanceToSquared(this.points.at(-1))>.04){
      if(this.points.length===MAX_POINTS)this.points.shift();
      this.points.push(this.tip.clone());
    }
    this.dirty=true;
  }

  update(dt=0,{inCup=false}={}){
    if(inCup&&this.fadeElapsed===null&&!this.faded){
      this.fadeElapsed=0;this.trailMaterial.transparent=true;
    }
    // Fade even when the path has stopped changing, including while the
    // trace checkbox is off. A new shot restores the normal solid stroke.
    if(this.fadeElapsed!==null){
      this.fadeElapsed+=Math.max(0,dt);
      const t=Math.min(1,this.fadeElapsed);
      this.trailMaterial.opacity=1-t*t*(3-2*t);
      if(t===1){
        this.points.length=0;this.geometry.instanceCount=0;this.dirty=false;
        this.fadeElapsed=null;this.faded=true;return;
      }
    }
    if(!this.dirty)return;
    this.dirty=false;
    const extra=this.points.length&&this.tip.distanceToSquared(this.points.at(-1))>1e-8;
    const count=this.points.length+(extra?1:0);
    const positions=this.positionBuffer.array,colors=this.colorBuffer.array;
    const pointAt=index=>index<this.points.length?this.points[index]:this.tip;
    const writeColor=(t,offset)=>{
      const mix=THREE.MathUtils.clamp(t,0,1)*(COLORS.length-1),index=Math.min(COLORS.length-2,Math.floor(mix));
      this.color.copy(COLORS[index]).lerp(COLORS[index+1],mix-index).toArray(colors,offset);
    };
    for(let i=0;i<count-1;i++){
      pointAt(i).toArray(positions,i*6);pointAt(i+1).toArray(positions,i*6+3);
      writeColor(i/(count-1),i*6);writeColor((i+1)/(count-1),i*6+3);
    }
    this.geometry.instanceCount=Math.max(0,count-1);
    this.positionBuffer.needsUpdate=true;this.colorBuffer.needsUpdate=true;
  }
}
