import * as THREE from 'three';

// Two-metre coast patches resolve smaller wave facets, then coarsen in both
// directions away from the island. Extending
// dense rows straight to the horizon created hundreds-of-metres-long slivers.
export function createOceanGeometry(seed=0){
  const cells=[],horizontal=new Map(),vertical=new Map(),vertexSizes=new Map();
  const phase=((seed>>>0)%1009)*.17;
  const hash=(x,z)=>{const value=Math.sin(x*127.1+z*311.7+phase)*43758.5453;return value-Math.floor(value);};
  const key=(x,z)=>`${x},${z}`;
  const add=(map,line,value)=>{if(!map.has(line))map.set(line,new Set());map.get(line).add(value);};
  const corner=(x,z,size)=>{
    add(horizontal,z,x);add(vertical,x,z);
    const id=key(x,z);vertexSizes.set(id,Math.min(size,vertexSizes.get(id)??Infinity));
  };
  const subdivide=(x,z,size)=>{
    const distance=Math.max(0,Math.abs(x+size/2+96)-size/2-256,Math.abs(z+size/2)-size/2-192);
    const target=distance===0?2:distance<64?4:distance<192?8:distance<448?16:distance<960?32:distance<1920?64:128;
    if(size>target){
      const half=size/2;
      subdivide(x,z,half);subdivide(x+half,z,half);subdivide(x,z+half,half);subdivide(x+half,z+half,half);
      return;
    }
    cells.push({x,z,size});
    corner(x,z,size);corner(x+size,z,size);corner(x,z+size,size);corner(x+size,z+size,size);
  };
  subdivide(-2144,-2048,4096);
  for(const map of [horizontal,vertical])for(const [line,values] of map)map.set(line,[...values].sort((a,b)=>a-b));
  const interval=(values,min,max)=>{
    let low=0,high=values.length;
    while(low<high){const middle=(low+high)>>>1;if(values[middle]<min)low=middle+1;else high=middle;}
    const result=[];for(let i=low;i<values.length&&values[i]<=max;i++)result.push(values[i]);return result;
  };
  const vertices=new Map();
  const point=(x,z)=>{
    const id=key(x,z);if(vertices.has(id))return vertices.get(id);
    const size=vertexSizes.get(id),boundary=x===-2144||x===1952||z===-2048||z===2048;
    const jitter=boundary?0:size*.36;
    const result=[x+(hash(x,z)-.5)*jitter,0,z+(hash(z,x+13)-.5)*jitter];vertices.set(id,result);return result;
  };
  const positions=[],tones=[];
  const triangle=(a,b,c)=>{
    positions.push(...a,...b,...c);
    const tone=.94+hash((a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3)*.12;
    tones.push(tone,tone,tone);
  };
  for(const {x,z,size} of cells){
    // Include the finer neighbour's edge vertices so detail transitions have
    // no T-junction cracks when the shared wave shader displaces the surface.
    const outline=[
      ...interval(vertical.get(x),z,z+size).slice(0,-1).map(v=>point(x,v)),
      ...interval(horizontal.get(z+size),x,x+size).slice(0,-1).map(v=>point(v,z+size)),
      ...interval(vertical.get(x+size),z,z+size).reverse().slice(0,-1).map(v=>point(x+size,v)),
      ...interval(horizontal.get(z),x,x+size).reverse().slice(0,-1).map(v=>point(v,z)),
    ];
    if(outline.length===4){
      const [a,c,d,b]=outline;
      if(hash(x+7,z-23)>.5){triangle(a,c,b);triangle(b,c,d);}
      else{triangle(a,c,d);triangle(a,d,b);}
    }else{
      const centre=[x+size/2,0,z+size/2];
      for(let i=0;i<outline.length;i++)triangle(centre,outline[i],outline[(i+1)%outline.length]);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('oceanFacetTone',new THREE.Float32BufferAttribute(tones,1));
  geometry.computeVertexNormals();return geometry;
}
