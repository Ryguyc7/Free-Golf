import test from 'node:test';
import assert from 'node:assert/strict';
import {minimapFrame,minimapProject,minimapWorld,minimapDirection,minimapSurface,bakeMinimap,minimapScale,minimapCoverage,minimapIsOverview} from '../src/minimap-map.js';
import {createCourse} from '../src/course.js';

test('playground overview includes every hole and the entire dry island rather than one fairway',()=>{
  const course=createCourse(undefined,'island'),frame=minimapFrame(course,course.holes[0]);
  assert.equal(minimapIsOverview(course),true);assert.equal(frame.outline.kind,'island');assert.ok(frame.height>450);
  for(const hole of course.holes){
    const p=minimapProject(hole,frame);assert.equal(p.outside,false,`hole ${hole.id} is visible`);
    assert.equal(minimapCoverage(hole,frame.outline),1);
    const selected=minimapFrame(course,hole);
    for(const key of ['forward','right','centerU','centerV','width','height'])assert.deepEqual(selected[key],frame[key],'changing targets keeps the whole-island map steady');
  }
  let forestSamples=0;
  for(let z=-160;z<=160;z+=8)for(let x=-360;x<=160;x+=8){
    if(course.terrain.landHeight(x,z)<course.waterLevel+.2)continue;
    const p=minimapProject({x,z},frame);assert.equal(p.outside,false,'every dry coastline/forest sample fits inside the map');forestSamples++;
  }
  assert.ok(forestSamples>900,'include the wider island forest, not just playable lanes');
});

test('whole-island cutout retains inland water while removing the surrounding ocean',()=>{
  const course=createCourse(undefined,'course18',{holeIndex:7}),frame=minimapFrame(course);
  assert.equal(frame.outline.kind,'island');assert.equal(minimapIsOverview(course),false);
  const pond=course.terrain.ponds[0],water={x:pond.x+pond.rx*.7,z:pond.z};
  assert.equal(minimapSurface(course,water.x,water.z).kind,'water');assert.equal(minimapCoverage(water,frame.outline),1);
  assert.equal(minimapCoverage({x:500,z:500},frame.outline),0);
});

test('all eighteen hole maps put the tee below the flag and include the full authored route without stretching',()=>{
  for(let index=0;index<18;index++){
    const course=createCourse(undefined,'course18',{holeIndex:index}),hole=course.holes[0],frame=minimapFrame(course,hole),tee=minimapProject(hole.tee,frame),pin=minimapProject(hole,frame);
    assert.ok(pin.y<tee.y);assert.ok(Math.abs(frame.width/frame.height-192/352)<1e-12);
    for(const point of hole.route){const p=minimapProject(point,frame);assert.ok(p.x>0&&p.x<192&&p.y>0&&p.y<352);}
    for(const point of frame.outline.route)for(let i=0;i<12;i++){
      const edge={x:point.x+Math.cos(i*Math.PI/6)*(frame.outline.radius+.75),z:point.z+Math.sin(i*Math.PI/6)*(frame.outline.radius+.75)},p=minimapProject(edge,frame);
      assert.ok(p.x>2&&p.x<190&&p.y>2&&p.y<350,'the entire grass outline and its rounded ends stay inside the map');
    }
    const deltaX=minimapProject({x:hole.x+1,z:hole.z},frame),deltaZ=minimapProject({x:hole.x,z:hole.z+1},frame);
    assert.ok(Math.abs(Math.hypot(deltaX.x-pin.x,deltaX.y-pin.y)-Math.hypot(deltaZ.x-pin.x,deltaZ.y-pin.y))<1e-10);
    for(const point of [hole.tee,hole,...hole.route]){
      const p=minimapProject(point,frame),world=minimapWorld(p.x,p.y,frame);
      assert.ok(Math.hypot(point.x-world.x,point.z-world.z)<1e-10);
    }
  }
});

test('markers outside the overview stay on its edge and player headings use the same rotation as terrain',()=>{
  const course=createCourse(undefined,'course18'),frame=minimapFrame(course),p=minimapProject({x:10000,z:10000},frame,192,352,{clampToEdge:true});
  assert.equal(p.outside,true);assert.ok(p.x>=8&&p.x<=184&&p.y>=8&&p.y<=344);
  const direction=minimapDirection(frame.forward.x,frame.forward.z,frame);assert.ok(Math.abs(direction.x)<1e-12);assert.ok(direction.y<-.999);
  const scale=minimapScale(frame);assert.ok(scale.meters>0&&scale.pixels>0&&scale.pixels<192*.31);
});

test('the minimap samples real green, sand, pond water, ocean and null-water practice terrain',()=>{
  const course=createCourse(undefined,'course18',{holeIndex:7}),hole=course.holes[0];
  assert.equal(minimapSurface(course,hole.x,hole.z).kind,'green');
  const water=course.terrain.ponds.find(p=>p.island)?.rx??course.terrain.ponds[0].rx,pond=course.terrain.ponds[0];
  const submerged={x:pond.x+water*.7,z:pond.z};assert.equal(minimapSurface(course,submerged.x,submerged.z).kind,'water');
  for(const bunker of course.terrain.bunkers)if(course.terrain.height(bunker.x,bunker.z)>course.waterLevel)assert.equal(minimapSurface(course,bunker.x,bunker.z).kind,'sand');
  const practice={holes:[{x:0,z:20,radius:.16}],waterLevel:null,terrain:{fairwayOnly:true,sample:()=>({height:-1,nx:0,ny:1,nz:0}),sandWeight:()=>0}};
  assert.notEqual(minimapSurface(practice,0,10).kind,'water','null is not a water level of zero');
});

test('background baking yields, cuts away the rectangular surroundings and cancels obsolete worlds',async()=>{
  const course={holes:[{id:1,x:0,z:30,radius:.16}],waterLevel:null,terrain:{sample:()=>({height:0,nx:0,ny:1,nz:0})}};
  let ticks=0,yields=0,cancelled=false;
  const map=await bakeMinimap(course,course.holes[0],{width:24,height:48,now:()=>ticks++,budgetMs:2,yieldWork:async()=>{yields++;}});
  assert.ok(yields>4);assert.equal(map.pixels.length,24*48*4);
  const alphas=Array.from(map.pixels).filter((_,i)=>i%4===3);assert.ok(alphas.includes(0));assert.ok(alphas.includes(255));assert.ok(alphas.some(a=>a>0&&a<255),'the cutout edge is antialiased');
  for(const [x,y] of [[0,0],[23,0],[0,47],[23,47]])assert.equal(map.pixels[(y*24+x)*4+3],0,'corners have no background rectangle');
  for(const point of [map.frame.tee,course.holes[0]])assert.equal(minimapCoverage(point,map.frame.outline),1,'both complete end caps are included');
  const stopped=await bakeMinimap(course,course.holes[0],{width:24,height:48,now:()=>ticks++,budgetMs:0,cancelled:()=>cancelled,yieldWork:async()=>{cancelled=true;}});
  assert.equal(stopped,null);
});
