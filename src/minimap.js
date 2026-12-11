import {bakeMinimap,minimapProject,minimapDirection,minimapScale,minimapIsOverview} from './minimap-map.js';
import './minimap.css';

const WIDTH=192,HEIGHT=352,STORAGE_KEY='free-golf-minimap';
const defaultYield=()=>new Promise(resolve=>setTimeout(resolve,0));

export function createMinimap({course,scenery={},rocks=[],parent=document.getElementById('hud'),storage=null,yieldWork=defaultYield}={}){
  if(!storage)try{storage=globalThis.localStorage;}catch{}
  const root=document.createElement('section');root.className='course-minimap';root.setAttribute('aria-label','Live hole minimap');root.hidden=true;
  root.innerHTML='<header><strong data-hole>HOLE MAP</strong><span data-distance></span></header><div class="minimap-image"><canvas width="192" height="352" aria-label="Whole hole from tee to green, with live markers"></canvas><span data-loading>Preparing map…</span></div>';
  parent.append(root);
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),header=root.querySelector('[data-hole]'),distance=root.querySelector('[data-distance]'),loading=root.querySelector('[data-loading]');
  let enabled=true,alive=true,version=0,current=null,currentHole=null,elapsed=0,lastLabel='',pending=null;
  try{enabled=storage?.getItem(STORAGE_KEY)!=='false';}catch{}
  const setting=document.createElement('label');setting.className='checkbox';setting.innerHTML='<input type="checkbox"> Minimap';
  const checkbox=setting.querySelector('input');checkbox.checked=enabled;
  const overview=minimapIsOverview(course),mapKey=hole=>overview?'playground':hole.id;
  root.setAttribute('aria-label',overview?'Whole playground minimap':'Live hole minimap');
  const graphics=[...document.querySelectorAll('#settings .option-section')].find(node=>node.querySelector('summary')?.textContent.trim()==='Graphics');
  graphics?.querySelector('.option-section-content')?.append(setting);
  checkbox.addEventListener('change',()=>{
    enabled=checkbox.checked;try{storage?.setItem(STORAGE_KEY,String(enabled));}catch{}
    if(!enabled){root.hidden=true;if(!current){version++;currentHole=null;pending=null;}}
  });
  const project=(p,edge=false)=>minimapProject(p,current.frame,WIDTH,HEIGHT,{clampToEdge:edge});
  function canopy(context,tree){
    const p=project(tree),scale=WIDTH/current.frame.width;
    if(p.x< -5||p.x>WIDTH+5||p.y< -5||p.y>HEIGHT+5)return;
    const radius=Math.max(.75,Math.min(5.5,(tree.scale??1)*1.45*scale));
    context.fillStyle='#1c35257a';context.beginPath();context.ellipse(p.x+radius*.4,p.y+radius*.5,radius*1.2,radius,0,0,Math.PI*2);context.fill();
    const pine=tree.importedModel?.variant==='pine'||tree.variant===3;
    context.fillStyle=pine?'#315f43':'#49783c';context.beginPath();context.arc(p.x,p.y,radius,0,Math.PI*2);context.fill();
    context.fillStyle=pine?'#477853':'#628e47';context.beginPath();context.arc(p.x-radius*.22,p.y-radius*.23,radius*.66,0,Math.PI*2);context.fill();
    context.fillStyle='#7d9d534d';context.beginPath();context.arc(p.x-radius*.35,p.y-radius*.38,radius*.32,0,Math.PI*2);context.fill();
  }
  function boulder(context,rock){
    const p=project(rock),scale=WIDTH/current.frame.width;
    if(p.x< -6||p.x>WIDTH+6||p.y< -6||p.y>HEIGHT+6)return;
    const rx=Math.max(.8,Math.min(8,(rock.rx??rock.radius??1)*scale)),ry=Math.max(.65,Math.min(7,(rock.rz??rock.radius??1)*scale));
    context.fillStyle='#33413480';context.beginPath();context.ellipse(p.x+.8,p.y+1,rx,ry,0,0,Math.PI*2);context.fill();
    context.fillStyle='#929184';context.beginPath();context.moveTo(p.x-rx,p.y);context.lineTo(p.x-rx*.45,p.y-ry);context.lineTo(p.x+rx*.55,p.y-ry*.7);context.lineTo(p.x+rx,p.y+ry*.5);context.lineTo(p.x-rx*.3,p.y+ry);context.closePath();context.fill();
    context.strokeStyle='#c9c3ac';context.lineWidth=.5;context.beginPath();context.moveTo(p.x-rx,p.y);context.lineTo(p.x-rx*.45,p.y-ry);context.lineTo(p.x+rx*.55,p.y-ry*.7);context.stroke();
  }
  async function prepare(hole=course.holes[0]){
    if(!enabled||!alive)return null;
    const key=mapKey(hole);
    if(currentHole===key&&pending)return pending;
    if(currentHole===key&&current)return current;
    currentHole=key;current=null;loading.hidden=false;const ticket=++version;
    pending=(async()=>{
      const raster=await bakeMinimap(course,hole,{width:WIDTH,height:HEIGHT,yieldWork,cancelled:()=>!alive||ticket!==version});
      if(!raster||!alive||ticket!==version)return null;
      const background=document.createElement('canvas');background.width=WIDTH;background.height=HEIGHT;
      const context=background.getContext('2d');context.putImageData(new ImageData(raster.pixels,WIDTH,HEIGHT),0,0);
      current={...raster,background};
      context.save();context.globalCompositeOperation='source-atop';
      for(const rock of [...(scenery.rocks??[]),...rocks])boulder(context,rock);
      for(const tree of scenery.trees??[])canopy(context,tree);
      const tee=project(raster.frame.tee);context.fillStyle='#e4d6b3';context.strokeStyle='#334a30';context.lineWidth=1;
      context.beginPath();context.roundRect(tee.x-2.6,tee.y-2.6,5.2,5.2,1);context.fill();context.stroke();
      context.restore();
      loading.hidden=true;elapsed=1;return current;
    })();
    return pending;
  }
  function circle(p,radius,color){ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle='#14211ed9';ctx.stroke();}
  function playerArrow(p,yaw,color='#7ee2f0',size=5){
    const direction=minimapDirection(-Math.sin(yaw),-Math.cos(yaw),current.frame),angle=Math.atan2(direction.y,direction.x)+Math.PI/2;
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(0,-size);ctx.lineTo(size*.7,size*.75);ctx.lineTo(0,size*.4);ctx.lineTo(-size*.7,size*.75);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#14211e';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
  }
  const worldPosition=player=>player.position??player;
  return {root,prepare,
    update({dt=0,player,ball,hole=course.holes[0],visible=true,players=[],localId,carts=[]}){
      root.hidden=!enabled||!visible;if(root.hidden)return;
      if(currentHole!==mapKey(hole)){prepare(hole);return;}
      if(!current)return;
      elapsed+=dt;if(elapsed<.08)return;elapsed=0;
      ctx.clearRect(0,0,WIDTH,HEIGHT);ctx.drawImage(current.background,0,0);
      // The camera never moves this map. Player heading and an N indicator
      // explain its orientation while the course stays steady under a shot.
      const north=minimapDirection(0,-1,current.frame),northAngle=Math.atan2(north.y,north.x)+Math.PI/2;
      ctx.save();ctx.translate(15,20);ctx.fillStyle='#15241bb8';ctx.beginPath();ctx.arc(0,0,11,0,Math.PI*2);ctx.fill();ctx.rotate(northAngle);
      ctx.fillStyle='#fff4d4';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(3,4);ctx.lineTo(0,1);ctx.lineTo(-3,4);ctx.closePath();ctx.fill();ctx.restore();
      ctx.font='700 8px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff4d4';ctx.fillText('N',15,39);
      for(const cart of carts){const position=cart.physics?.position??cart.position;if(!position)continue;const p=project(position);if(p.outside)continue;ctx.fillStyle='#d9d8b5';ctx.strokeStyle='#233c30';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(p.x-2,p.y-3,4,6,1);ctx.fill();ctx.stroke();}
      for(const member of players){if(member.id===localId||!member.connected||!member.ready||!member.pose)continue;const p=project(member.pose,true);circle(p,2.8,'#e5baee');}
      for(const cup of overview?course.holes:[hole]){
        const pin=project(cup,true),selected=cup.id===hole.id;
        if(overview){
          circle(pin,selected?6.4:5.2,selected?'#edb16b':'#24472f');
          ctx.fillStyle=selected?'#253324':'#fff4d4';ctx.font='700 8px sans-serif';ctx.textAlign='center';ctx.fillText(String(cup.id),pin.x,pin.y+2.8);
        }else{
          ctx.strokeStyle='#fff2d2';ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(pin.x,pin.y+3);ctx.lineTo(pin.x,pin.y-9);ctx.stroke();
          ctx.fillStyle='#ed9d66';ctx.beginPath();ctx.moveTo(pin.x,pin.y-10);ctx.lineTo(pin.x+8,pin.y-7);ctx.lineTo(pin.x,pin.y-4);ctx.closePath();ctx.fill();
        }
      }
      const playerPosition=worldPosition(player),you=project(playerPosition,true);
      // Draw the ball above the player when standing at address: it remains
      // easy to locate even when both markers occupy the same map pixel.
      playerArrow(you,player.rotation?.y??player.yaw??0);
      if(ball&&!ball.holed&&!ball.inWater){const p=project(ball,true);ctx.beginPath();ctx.arc(p.x,p.y,5.5,0,Math.PI*2);ctx.strokeStyle='#fff9';ctx.lineWidth=1;ctx.stroke();circle(p,2.8,'#fff9de');}
      const scale=minimapScale(current.frame,WIDTH);ctx.strokeStyle='#fff4d4';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(12,HEIGHT-15);ctx.lineTo(12+scale.pixels,HEIGHT-15);ctx.stroke();
      ctx.textAlign='left';ctx.font='600 8px sans-serif';ctx.fillStyle='#fff4d4';ctx.fillText(`${scale.meters} m`,12,HEIGHT-21);
      const label=overview?'PLAYGROUND':`${course.round?'HOLE':'H'} ${hole.id}${hole.par?` · PAR ${hole.par}`:''}`;
      if(label!==lastLabel){lastLabel=label;header.textContent=label;canvas.setAttribute('aria-label',overview?`Whole playground island minimap with all ${course.holes.length} holes, trees, coastline, player and ball`:`Whole hole ${hole.id} island minimap: fairway, green, sand, water, trees, player, ball and flag`);}
      distance.textContent=`${Math.round(Math.hypot((ball??playerPosition).x-hole.x,(ball??playerPosition).z-hole.z))} m`;
    },
    destroy(){alive=false;version++;current=null;root.remove();setting.remove();},
  };
}
