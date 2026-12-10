import test from 'node:test';
import assert from 'node:assert/strict';
import {pondCliffRadius,pondRockRelief,pondRockBlocks,rockBlockCell,pondRockLayout,createPondRockField,samplePondRockField} from '../src/cliff-rock.js';
import {createTerrain} from '../src/terrain.js';

test('rocky banks have bounded rounded outcrops without a seam or changes to pond centres',()=>{
  const pond={x:-28,z:12,rx:12,rz:15},offsets=[],reliefs=[];
  for(let i=0;i<360;i++){
    const angle=i/360*Math.PI*2,x=pond.x+Math.cos(angle)*pond.rx*1.12,z=pond.z+Math.sin(angle)*pond.rz*1.12;
    const radius=pondCliffRadius(x,z,pond);offsets.push((radius-1.12)*12);reliefs.push(pondRockRelief(x,z,pond,radius));
    const epsilon=.0001,next=pondCliffRadius(x+epsilon,z,pond);
    assert.ok(Math.abs(next-radius)<.0001,'no discontinuity between adjacent points');
  }
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>1,'the outline has visible, metre-scale variation');
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>2,'broad irregular shoulders break up the perfect bowl outline');
  assert.ok(offsets.every(value=>Math.abs(value)<=1.55+1e-10));
  assert.ok(Math.max(...reliefs)-Math.min(...reliefs)>.45,'the bank face has real protrusions and recesses');
  assert.equal(pondCliffRadius(pond.x,pond.z,pond),0);assert.equal(pondRockRelief(pond.x,pond.z,pond,0),0);
  for(const angle of [-Math.PI+1e-7,Math.PI-1e-7]){
    const radius=pondCliffRadius(pond.x+Math.cos(angle)*pond.rx*1.12,pond.z+Math.sin(angle)*pond.rz*1.12,pond);
    assert.ok(Math.abs(radius-pondCliffRadius(pond.x-pond.rx*1.12,pond.z,pond))<1e-6);
  }
});

test('the irregular shoreline changes the actual drop while protected pads and distant grass remain unchanged',()=>{
  const pond={x:-28,z:12,rx:12,rz:15};
  const options={island:true,ponds:[pond],bunkers:[]};
  const rocky=createTerrain(18072,[],options),plain=createTerrain(18072,[],{...options,ponds:[{...pond,rockiness:0}]});
  let difference=0;
  for(let i=0;i<64;i++)for(const radius of [.85,.9,.95,1,1.05,1.1,1.2]){
    const angle=i/64*Math.PI*2,x=pond.x+Math.cos(angle)*pond.rx*radius,z=pond.z+Math.sin(angle)*pond.rz*radius;
    difference=Math.max(difference,Math.abs(rocky.height(x,z)-plain.height(x,z)));
  }
  assert.ok(difference>.4,'the irregular lip affects the collision boundary, not just its appearance');
  assert.equal(rocky.height(0,-1.25),plain.height(0,-1.25),'the starting pad is protected');
  assert.equal(rocky.height(50,50),plain.height(50,50),'distant grass is unchanged');
});

test('the turf behind the rock cliff keeps its natural level without a raised backing wall',()=>{
  const pond={x:-28,z:12,rx:12,rz:15};
  const terrain=createTerrain(18072,[],{island:true,ponds:[pond],bunkers:[]});
  const land=createTerrain(18072,[],{island:true,ponds:[],bunkers:[]});
  for(let i=0;i<96;i++)for(const target of [1.38,1.4,1.45]){
    const angle=i/96*Math.PI*2,dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
    let radius=target;
    for(let j=0;j<5;j++)radius+=target-pondCliffRadius(pond.x+dx*radius,pond.z+dz*radius,pond);
    const x=pond.x+dx*radius,z=pond.z+dz*radius;
    assert.ok(Math.abs(terrain.height(x,z)-land.height(x,z))<.06,'the grass reaches the stones without an extra mound or sloping wall');
  }
});

test('slabs have broad raised faces and recessed rounded joints without grid discontinuities',()=>{
  const samples=[];
  for(let seed=0;seed<12;seed++)for(let t=-2;t<3;t+=.037){
    const cell=rockBlockCell(t,.67,24,seed);samples.push(cell);
    assert.ok(cell.bevel>=0&&cell.bevel<=1);assert.ok(Number.isFinite(cell.relief));
    for(const [u,v] of [[1,t],[t,1]]){
      const before=rockBlockCell(u-1e-7,v-1e-7,24,seed),after=rockBlockCell(u+1e-7,v+1e-7,24,seed);
      assert.ok(Math.abs(before.relief-after.relief)<1e-4,'crossing a grid boundary must not create a height seam');
    }
  }
  assert.ok(samples.filter(p=>p.bevel>.98).length>samples.length*.2,'large, calm stone faces remain');
  assert.ok(samples.filter(p=>p.bevel<.1).length>samples.length*.05,'joints separate the stone slabs');
  assert.ok(Math.max(...samples.map(p=>p.relief))-Math.min(...samples.map(p=>p.relief))>.8);
});

test('stone slabs wrap around the pond without a join and feather flush into the grassy cap',()=>{
  const pond={x:-28,z:12,rx:12,rz:15};
  for(const r of [.95,1.05,1.12,1.24]){
    const point=a=>[pond.x+Math.cos(a)*pond.rx*r,pond.z+Math.sin(a)*pond.rz*r];
    const a=point(-Math.PI+1e-7),b=point(Math.PI-1e-7);
    assert.ok(Math.abs(pondRockBlocks(...a,pond).relief-pondRockBlocks(...b,pond).relief)<1e-5);
    assert.ok(Math.abs(pondRockRelief(...a,pond,pondCliffRadius(...a,pond))-pondRockRelief(...b,pond,pondCliffRadius(...b,pond)))<1e-5);
  }
  assert.equal(pondRockRelief(-12,16,pond,1.35),0,'the relief ends before the original terrain resumes');
  assert.ok(Math.abs(pondRockRelief(-12,16,pond,1.35-1e-6))<1e-8,'the cap has no raised ledge or abrupt cut');
});

test('scattered rock masses mix large slabs with smaller broken pieces and stay deterministic',()=>{
  const pond={x:4.36,z:1.52,rx:12,rz:15},sites=pondRockLayout(pond);
  assert.deepEqual(sites,pondRockLayout({...pond}),'reloading a hole preserves its rock shapes');
  assert.notDeepEqual(sites,pondRockLayout({...pond,x:pond.x+2}),'different ponds have different arrangements');
  assert.ok(sites.length>25&&sites.length<200);
  const sizes=sites.map(site=>site.spacing),heights=sites.map(site=>site.height);
  assert.ok(Math.max(...sizes)/Math.min(...sizes)>4,'small fragments and broad slabs coexist');
  assert.ok(Math.max(...heights)-Math.min(...heights)>.8,'ledges project by different amounts');
  assert.ok(new Set(sites.map(site=>site.z.toFixed(4))).size===sites.length,'the stones do not share regular rows');
});

test('baked cliff material samples the same irregular rock field used for terrain heights',()=>{
  const pond={x:4.36,z:1.52,rx:12,rz:15},field=createPondRockField(pond);
  assert.ok(field.data.length<300000,'the local rock field remains small');
  let checked=0;
  for(let row=3;row<field.rows;row+=17)for(let col=5;col<field.columns;col+=19){
    const x=field.minX+col*field.step,z=field.minZ+row*field.step;
    if(Math.hypot((x-pond.x)/pond.rx,(z-pond.z)/pond.rz)>1.5)continue;
    const rock=samplePondRockField(x,z,pond),offset=(row*field.stride+col)*4;
    for(const [channel,value] of [rock.bevel,rock.tone,rock.face,rock.relief].entries())assert.ok(Math.abs(field.data[offset+channel]-value)<1e-6);
    checked++;
  }
  assert.ok(checked>40);
  const col=Math.floor(field.columns*.63),row=Math.floor(field.rows*.56),index=(row*field.stride+col)*4;
  const midpoint=samplePondRockField(field.minX+(col+.5)*field.step,field.minZ+(row+.5)*field.step,pond);
  assert.ok(Math.abs(midpoint.relief-(field.data[index+3]+field.data[index+7]+field.data[index+field.stride*4+3]+field.data[index+(field.stride+1)*4+3])/4)<1e-7,'collision detail interpolates the same four texels as the material');
});
