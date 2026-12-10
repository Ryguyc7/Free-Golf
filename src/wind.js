import { BALL_RADIUS } from './physics.js';

export function sampleWind(time, speedKmh = 10, heading = 115) {
  const base = Math.max(0, Math.min(36, speedKmh));
  const gust = .85 + .25 * Math.sin(time * 1.25 + .6) + .12 * Math.sin(time * 2.7);
  const speed = base / 3.6 * gust;
  const direction = ((heading + (base ? 24 * Math.sin(time * .72) + 9 * Math.sin(time * 1.51) : 0)) % 360 + 360) % 360;
  const radians = direction * Math.PI / 180;
  return { x: Math.sin(radians) * speed, z: -Math.cos(radians) * speed, speed, heading: direction };
}

export function windDirection(heading) {
  return ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(((heading % 360 + 360) % 360) / 22.5) % 16];
}

export const MAX_WIND_WISPS=72;
export function windWispCount(speedKmh) {
  return speedKmh < .4 ? 0 : Math.min(MAX_WIND_WISPS, Math.round(6 + speedKmh * 1.65));
}

// Enforce spacing over the whole ribbons, not just their moving heads. Wind
// paths can converge after spawning, so this runs as they move as well.
export function spacedWindTrails(trails,focus){
  const selected=new Set(),occupied=[];
  let nearby=0;
  for(const trail of trails){
    if(trail.history.length<2)continue;
    const points=[trail.history[0],trail.history[Math.floor(trail.history.length/2)],trail.history.at(-1)];
    const near=points.some(point=>(point.x-focus.x)**2+(point.y-focus.y)**2+(point.z-focus.z)**2<36);
    if(near&&nearby>=3)continue;
    const crowded=occupied.some(other=>{
      const clearance=near||other.near?1.3:3.5;
      return points.some(point=>other.points.some(previous=>(point.x-previous.x)**2+(point.y-previous.y)**2+(point.z-previous.z)**2<clearance**2));
    });
    if(crowded)continue;
    selected.add(trail);occupied.push({points,near});if(near)nearby++;
  }
  return selected;
}

export function applyWindToBall(ball, wind, dt) {
  const ground=ball.groundHeight??0;
  if (!ball.moving || ball.inCup || ball.terrainGrounded===true || (ball.y <= ground+BALL_RADIUS + .003 && ball.vy <= .3)) return;
  const exposure = Math.min(.65, .3 + Math.max(0, ball.y -ground- BALL_RADIUS) * .025);
  const response=Math.max(0,Math.min(2,ball.windScale??1));
  ball.vx += wind.x * exposure * response * dt;
  ball.vz += wind.z * exposure * response * dt;
}

export function createWindTrail() {
  return { x: 0, y: 0, z: 0, age: Infinity, lifetime: 0, phase: 0, sampleTime: 0, history: [], initialized:false };
}

export function windTrailNeedsRespawn(trail,focus,layout={}){
  const vx=trail.x-focus.x,vy=trail.y-focus.y,vz=trail.z-focus.z;
  const index=layout.index??0,view=layout.view??{x:0,y:0,z:-1};
  const behind=index<24&&index%8===0&&trail.initialized&&vx*view.x+vy*view.y+vz*view.z<-.5;
  return trail.age>=trail.lifetime||Math.hypot(vx,vy,vz)>45||behind;
}

export function stepWindTrail(trail, dt, wind, focus, random = Math.random, layout = {}) {
  if (wind.speed < .01) { trail.history.length = 0; return; }
  const dx = wind.x / wind.speed, dz = wind.z / wind.speed;
  const index=layout.index??0,nearView=index<24&&index%8===0;
  const view=layout.view??{x:0,y:0,z:-1};
  const horizontal=Math.hypot(view.x,view.z);
  const rightX=horizontal>.001?-view.z/horizontal:1,rightZ=horizontal>.001?view.x/horizontal:0;
  const upX=-rightZ*view.y,upY=rightZ*view.x-rightX*view.z,upZ=rightX*view.y;
  if (windTrailNeedsRespawn(trail,focus,layout)&&(layout.allowRespawn!==false||!trail.initialized)) {
    const ground=Math.max(.18,focus.y-1.45);
    if(nearView){
      // Populate the actual view, including close to the feet when looking
      // down and overhead when looking up. These remain world-space trails.
      let distance=2.5+random()*11;
      if(view.y<-.15)distance=Math.min(distance,Math.max(.65,(focus.y-ground)/-view.y)*(.5+random()*.38));
      const lane=index/8-1;
      const side=(lane*.5+(random()-.5)*.3)*distance,vertical=(random()-.5)*distance*.65;
      trail.x=focus.x+view.x*distance+rightX*side+upX*vertical;
      trail.z=focus.z+view.z*distance+rightZ*side+upZ*vertical;
      trail.y=Math.max(ground,focus.y+view.y*distance+upY*vertical);
    }else{
      // Golden-angle rings distribute wind all around the observer instead
      // of placing every gust on whichever side happens to be upwind.
      const angle=index*2.399963229728653+(random()-.5)*.5;
      const radius=7+Math.sqrt(random())*(index%2?15:30);
      trail.x=focus.x+Math.cos(angle)*radius;
      trail.z=focus.z+Math.sin(angle)*radius;
      trail.y=index%4===1?ground+random()*1.5:focus.y+.3+random()*8;
    }
    trail.age = trail.initialized?0:.15+random()*.45;
    trail.lifetime = 2.6 + random()*2.8;
    trail.phase = random()*Math.PI*2; trail.sampleTime = 0;
    trail.history.length = 0;
    // A short existing tail avoids a blank volume while all wisps build
    // their first samples after loading, moving, or turning around.
    for(let i=11;i>=0;i--){
      const time=i*.035;
      trail.history.push({x:trail.x-wind.x*time-dz*Math.sin(time*4)*.10,y:trail.y+Math.sin(time*3)*.025,z:trail.z-wind.z*time+dx*Math.sin(time*4)*.10});
    }
    trail.initialized=true;
  }
  trail.age += dt;
  const curl = Math.sin(trail.age*2.4+trail.phase)*(.48+wind.speed*.065);
  trail.x += (wind.x - dz*curl)*dt;
  trail.z += (wind.z + dx*curl)*dt;
  trail.y += Math.cos(trail.age*1.9+trail.phase)*.15*dt;
  trail.sampleTime += dt;
  if (trail.sampleTime >= .035 || !trail.history.length) {
    trail.sampleTime %= .035;
    trail.history.push({x:trail.x,y:trail.y,z:trail.z});
    if (trail.history.length > 28) trail.history.shift();
  }
}
