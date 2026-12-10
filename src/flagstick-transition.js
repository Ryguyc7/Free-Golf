// One reversible spring drives the fade and lift together. Keeping its
// velocity makes a mid-animation reversal continuous instead of snapping.
export class FlagstickTransition {
  constructor(removed=false){this.amount=removed?0:1;this.velocity=0;}
  step(removed,dt){
    const target=removed?0:1;
    if(dt>0){
      const rate=16,offset=this.amount-target,impulse=this.velocity+rate*offset,decay=Math.exp(-rate*dt);
      this.amount=target+(offset+impulse*dt)*decay;
      this.velocity=(this.velocity-rate*impulse*dt)*decay;
      if(this.amount<0||this.amount>1){this.amount=Math.max(0,Math.min(1,this.amount));this.velocity=0;}
      if(Math.abs(this.amount-target)<.0005&&Math.abs(this.velocity)<.008){this.amount=target;this.velocity=0;}
    }
    const eased=this.amount*this.amount*(3-2*this.amount);
    return {opacity:eased,lift:1-eased,visible:this.amount>0};
  }
}

// Flag assets can share materials with other flags or the fixed cup socket.
// Clone only the moving flag's materials so fading never affects those objects.
export function createFlagstickFade(){
  const clones=new Map(),materials=new Map(),nodes=new Map();
  const track=root=>root.traverse(node=>{
    if(!node.material||nodes.has(node))return;
    nodes.set(node,{castShadow:node.castShadow});
    const copy=source=>{
      if(!clones.has(source)){
        const material=source.clone();clones.set(source,material);
        materials.set(material,{opacity:source.opacity,transparent:source.transparent,depthWrite:source.depthWrite});
      }
      return clones.get(source);
    };
    node.material=Array.isArray(node.material)?node.material.map(copy):copy(node.material);
  });
  const apply=opacity=>{
    for(const [material,original] of materials){
      const transparent=original.transparent||opacity<1;
      if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true;}
      material.opacity=original.opacity*opacity;
      material.depthWrite=opacity<1?false:original.depthWrite;
    }
    // Do not leave an opaque floating shadow behind a faded pole.
    for(const [node,original] of nodes)node.castShadow=original.castShadow&&opacity===1;
  };
  return {track,apply};
}
