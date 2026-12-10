import {Vector3} from 'three';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {POWER_UP_IDS} from './power-ups.js';

// Scope the lens change to drawing so walking, drone zoom and customization
// keep their own camera settings, with no accumulating FOV offset.
export function withPowerUpFov(camera,amount,draw){
  if(!camera.isPerspectiveCamera||!(amount>0))return draw();
  const original=camera.fov;
  camera.fov=original+6*Math.min(1,amount);camera.updateProjectionMatrix();
  try{return draw();}
  finally{camera.fov=original;camera.updateProjectionMatrix();}
}

// Fade separate profiles behind the HTML HUD.
export function createPowerUpFilter({reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false}={}){
  const pass=new ShaderPass({uniforms:{tDiffuse:{value:null},weightsA:{value:new Vector3()},weightsB:{value:new Vector3()},time:{value:0},motion:{value:reducedMotion?0:1}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform sampler2D tDiffuse;uniform vec3 weightsA,weightsB;uniform float time,motion;varying vec2 vUv;
      void main(){
        float beer=weightsA.x,cigar=weightsA.y,cigarette=weightsA.z;
        float mushroom=weightsB.x,weed=weightsB.y,coffee=weightsB.z;
        vec2 off=vUv-.5;float radius=length(off);float edge=smoothstep(.18,.65,radius);
        vec2 uv=vUv;
        // Beer: slow amber sway and a slight peripheral double image.
        uv.x+=beer*motion*.004*sin(time*1.25)*(edge*.7+.3);
        uv.y+=beer*motion*.0015*cos(time*.9)*edge;
        vec2 wave=vec2(sin(vUv.y*9.0+time*.65*motion),cos(vUv.x*8.0-time*.55*motion));
        uv+=wave*mushroom*motion*.009*(.25+edge*.75);
        uv=clamp(uv,vec2(.004),vec2(.996));
        vec3 color=texture2D(tDiffuse,uv).rgb;
        vec3 doubleImage=texture2D(tDiffuse,clamp(uv+vec2(.004*motion,0.0),vec2(.004),vec2(.996))).rgb;
        color=mix(color,doubleImage,beer*edge*.16);
        color=mix(color,color*vec3(1.065,1.015,.92),beer*.55);
        // Warm cigar smoke and cooler, thinner cigarette wisps.
        float curl=.5+.5*sin(vUv.y*14.0+vUv.x*7.0-time*.5*motion);
        float smoke=edge*(.045+.045*curl);
        color=mix(color,vec3(.56,.44,.30),cigar*smoke);
        color=mix(color,vec3(.66,.71,.72),cigarette*smoke*.85);
        color*=1.0-cigar*edge*.035;
        // Weed: a diffused lens with drifting haze, never a pixelated TV signal.
        // Mist covers the whole scene; the HTML HUD is outside this pass.
        // Extra taps only run while this profile is visible, in the existing pass.
        if(weed>.0001){
          float softEdge=smoothstep(.12,.58,radius);
          float softness=.58+.42*softEdge;
          float drift=time*.16*motion;
          float mist=.5+.25*sin(vUv.x*7.0+vUv.y*4.0+drift)
            +.25*sin(vUv.y*8.0-vUv.x*3.0-drift*.7);
          float aspect=abs(dFdy(vUv.y))/max(abs(dFdx(vUv.x)),.000001);
          vec2 spread=vec2(1.0/aspect,1.0)*(.003+.003*softEdge);
          vec3 diffuse=color*4.0;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(1,0),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(-1,0),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(0,1),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(0,-1),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(.707,.707),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(-.707,.707),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(.707,-.707),vec2(0),vec2(1))).rgb;
          diffuse+=texture2D(tDiffuse,clamp(uv+spread*vec2(-.707,-.707),vec2(0),vec2(1))).rgb;
          diffuse/=12.0;
          color=mix(color,diffuse,weed*softness*.82);
          // A little highlight diffusion and translucent sage/gold mist.
          color+=max(diffuse-vec3(.35),vec3(0.0))*weed*softness*.10;
          vec3 haze=mix(vec3(.22,.28,.19),vec3(.34,.29,.20),mist);
          color=mix(color,haze,weed*softness*(.12+.08*mist));
          color*=1.0-weed*softness*.025;
        }
        // Mushroom: bold red/cyan anaglyph ghosts, like colored 3D glasses.
        // Two views of the same rendered image; no second scene render.
        if(mushroom>.0001){
          float aspect=abs(dFdy(vUv.y))/max(abs(dFdx(vUv.x)),.000001);
          float separation=(.006+.010*edge)*(1.0+.12*motion*sin(time*.65));
          vec2 shift=vec2(separation/aspect,.0015*edge*motion*sin(time*.4));
          vec3 left=texture2D(tDiffuse,clamp(uv-shift,vec2(.001),vec2(.999))).rgb;
          vec3 right=texture2D(tDiffuse,clamp(uv+shift,vec2(.001),vec2(.999))).rgb;
          // Cross-feed some luminance so green scenery splits visibly in red
          // too, while preserving enough of the real colors to read the course.
          float leftLight=dot(left,vec3(.2126,.7152,.0722));
          vec3 glasses=vec3(mix(left.r,leftLight,.65),right.g,right.b);
          glasses.b+=dot(right,vec3(.2126,.7152,.0722))*.13;
          float light=dot(glasses,vec3(.2126,.7152,.0722));
          glasses=mix(vec3(light),glasses,1.22);
          color=mix(color,glasses,mushroom*.94);
          color+=mushroom*edge*vec3(.022,.004,.025);
        }
        // Coffee: short, softly tapered streaks travel out toward the edges.
        // Fixed, varied lanes avoid a spinning sunburst; the shot stays clear.
        float aspect=abs(dFdy(vUv.y))/max(abs(dFdx(vUv.x)),.000001);
        vec2 coffeeOffset=off*vec2(aspect,1.0);
        float angle=atan(coffeeOffset.y,coffeeOffset.x+.00001);
        float lane=(angle+3.14159265)/6.2831853*64.0;
        float seed=fract(sin(floor(lane)*127.1+19.7)*43758.5453);
        float phase=fract(time*(.45+seed*.30)*motion+seed);
        float rim=max(abs(off.x),abs(off.y))*2.0;
        float head=.62+phase*.55,tail=head-(.10+seed*.14);
        float segment=smoothstep(tail,tail+.06,rim)*(1.0-smoothstep(head-.04,head,rim));
        float life=smoothstep(0.0,.12,phase)*(1.0-smoothstep(.82,1.0,phase));
        float width=.035+seed*.045,antialias=clamp(fwidth(lane),.025,.22);
        float beam=1.0-smoothstep(width,width+antialias,abs(fract(lane)-.5));
        float coffeeEdge=smoothstep(.55,.86,rim);
        float streak=beam*segment*life*(.45+seed*.55);
        color+=coffee*coffeeEdge*streak*.018*vec3(1.0,.90,.72);
        color*=1.0+coffee*coffeeEdge*.012;
        gl_FragColor=vec4(max(color,vec3(0.0)),1.0);
      }`});
  pass.enabled=false;const target=new Float32Array(6);
  return {pass,render:(camera,draw)=>withPowerUpFov(camera,pass.uniforms.weightsB.value.y,draw),setActive(id){
    const index=POWER_UP_IDS.indexOf(id===true?'mushroom':id);target.fill(0);if(index>=0)target[index]=1;
  },update(dt){
    if(!Number.isFinite(dt)||dt<0)return;
    pass.uniforms.time.value+=dt;const blend=1-Math.exp(-4*dt);
    const a=pass.uniforms.weightsA.value,b=pass.uniforms.weightsB.value;
    for(let i=0;i<6;i++){
      const vector=i<3?a:b,j=i%3,current=vector.getComponent(j);
      let value=current+(target[i]-current)*blend;if(Math.abs(value-target[i])<.0001)value=target[i];vector.setComponent(j,value);
    }
    pass.enabled=a.lengthSq()+b.lengthSq()>.000001;
  }};
}
