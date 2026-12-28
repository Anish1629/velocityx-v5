'use strict';
const $=id=>document.getElementById(id), T=THREE, clamp=World.clamp;

/* ---------- save data ---------- */
const DEFAULT_SAVE={credits:25000,owned:[...STARTERS],car:0,cfg:{},up:{},career:0,records:{},found:[],
  stats:{races:0,wins:0,km:0,topSpeed:0,drift:0,earned:0,driveTime:0},
  set:{quality:'medium',scale:1,fps:0,master:.7,engine:.8,fx:.8,ambient:.5,cam:1,sens:1,auto:true,abs:true,tc:true,stability:true,brakeAssist:false,steerAssist:true,
    blur:true,shake:true,touch:'auto',steer:'arrows',hudScale:1,highContrast:false,vibration:true,
    keys:{throttle:'KeyW',brake:'KeyS',left:'KeyA',right:'KeyD',handbrake:'Space',up:'ShiftLeft',down:'ControlLeft',camera:'KeyC',reset:'KeyR',pause:'Escape'},
    pad:{throttle:7,brake:6,handbrake:0,up:5,down:4,camera:3,reset:8,pause:9}}};
const SAVE_KEY='velocityx-save-v1';
let S=structuredClone(DEFAULT_SAVE);
// phones start on light graphics
if(matchMedia('(pointer: coarse)').matches)S.set.quality='low';
const touch={steer:0,dir:0,throttle:0,brake:0,handbrake:false};
try{const j=JSON.parse(localStorage.getItem(SAVE_KEY));if(j)S={...S,...j,stats:{...S.stats,...j.stats},set:{...S.set,...j.set,keys:{...S.set.keys,...(j.set||{}).keys},pad:{...S.set.pad,...(j.set||{}).pad}}};}catch(e){}
const save=()=>{try{localStorage.setItem(SAVE_KEY,JSON.stringify(S));}catch(e){}};
// retired cars in an old save are refunded
for(const id of[...S.owned])if(!CARS[id]||CARS[id].gone){S.owned=S.owned.filter(q=>q!==id);S.credits+=CARS[id]?CARS[id].price:0;}
if(!S.owned.length)S.owned=[...STARTERS];if(!S.owned.includes(S.car))S.car=S.owned[0];
const cfgOf=id=>Object.assign(CarModel.defaults(CARS[id]),S.cfg[id]||{});
const specOf=id=>Physics.spec(CARS[id],cfgOf(id),S.up[id]);
const pay=n=>{n=Math.round(n);S.credits+=n;S.stats.earned+=n;save();};

/* ---------- renderer and scene ---------- */
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.15,5000);
scene.fog=new T.Fog('#aac4dd',200,2200);
const hemi=new T.HemisphereLight('#cfe4ff','#55503f',1);scene.add(hemi);
const sun=new T.DirectionalLight('#fff',2.5);sun.castShadow=true;scene.add(sun,sun.target);
Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:10,far:500});sun.shadow.bias=-.0004;sun.shadow.normalBias=.4;
World.build(scene);

const sky=new T.Mesh(new T.SphereGeometry(3800,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
  uniforms:{top:{value:new T.Color()},hor:{value:new T.Color()},sunDir:{value:new T.Vector3()},sunCol:{value:new T.Color()},cloud:{value:0},night:{value:0},time:{value:0}},
  vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform vec3 top,hor,sunDir,sunCol;uniform float cloud,night,time;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
  float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){float y=max(d.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=max(dot(d,sunDir),0.);c+=sunCol*(pow(s,900.)*4.+pow(s,12.)*.25);
  if(y>0.){vec2 p=d.xz/(d.y+.12)*1.6+time*.004;float n=nz(p)*.5+nz(p*2.3)*.27+nz(p*5.1)*.15+nz(p*11.)*.08;float k=smoothstep(.72-cloud*.55,.98-cloud*.45,n)*smoothstep(0.,.15,y);
  vec2 sp=vec2(atan(d.z,d.x)*220.,d.y*330.);float r=h(floor(sp));float star=step(.988,r)*smoothstep(.32,.05,length(fract(sp)-.5))*(.35+.65*h(floor(sp)+7.))*(.85+.15*sin(time*2.+r*90.));
  c+=night*star*(1.-cloud)*(1.-k)*smoothstep(.03,.25,y);
  float md=dot(d,normalize(vec3(-.45,.5,-.7)));c+=night*(1.-k*.8)*(smoothstep(.99955,.99968,md)*vec3(.85,.88,.95)+pow(max(md,0.),300.)*vec3(.12,.15,.22));
  vec3 cl=mix(hor,vec3(1.),.45)*(1.-cloud*.4)*(1.-night*.8);cl*=.82+.3*smoothstep(.55,.95,n+nz(p*3.+4.)*.12);c=mix(c,cl,k*.92);}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}));
sky.frustumCulled=false;scene.add(sky);
const pmrem=new T.PMREMGenerator(renderer);let envRT=null,envKey='';
function refreshEnv(){
  const s=new T.Scene();const c=sky.clone();c.scale.setScalar(.02);s.add(c);
  const floor=new T.Mesh(new T.CircleGeometry(60,24),new T.MeshBasicMaterial({color:scene.fog.color.clone().multiplyScalar(.35)}));floor.rotation.x=-Math.PI/2;floor.position.y=-3;s.add(floor);
  for(let i=0;i<6;i++){const p=new T.Mesh(new T.PlaneGeometry(14,3),new T.MeshBasicMaterial({color:new T.Color().setScalar(env.night>.5?1.4:2.2)}));p.position.set(Math.sin(i)*30,14,Math.cos(i)*30);p.lookAt(0,0,0);s.add(p);}
  if(envRT)envRT.dispose();envRT=pmrem.fromScene(s,0,.1,200);scene.environment=envRT.texture;
}

/* ---------- time of day and weather ---------- */
const env={time:14,weather:'Clear',cycle:true,grip:1,rain:false,night:0,wet:0,autoBrake:false};
const WEATHERS=['Clear','Cloudy','Rain','Fog'];
const C=h=>new T.Color(h);
function applyEnv(){
  const t=env.time,el=Math.sin((t-6)/12*Math.PI),night=clamp((.12-el)/.3,0,1),dusk=clamp(1-Math.abs(el-.12)/.35,0,1);
  const w=env.weather,cloud={Clear:.15,Cloudy:.7,Rain:1,Fog:.6}[w],dull={Clear:0,Cloudy:.35,Rain:.6,Fog:.35}[w];
  env.night=night;env.rain=w==='Rain';env.grip=w==='Rain'?.72:w==='Fog'?.95:1;
  const top=C('#2e6fd0').lerp(C('#3a2f6b'),dusk).lerp(C('#030716'),night).lerp(C('#59636e').multiplyScalar(1-night*.9),dull);
  const hor=C('#b7d5ef').lerp(C('#ff9a5a'),dusk).lerp(C('#141c38'),night).lerp(C('#8d959e').multiplyScalar(1-night*.85),dull);
  const az=(t-6)/12*Math.PI,dir=new T.Vector3(Math.cos(az)*.85,Math.max(.09,el),.45).normalize();
  const u=sky.material.uniforms;u.top.value.copy(top);u.hor.value.copy(hor);u.sunDir.value.copy(dir);u.sunCol.value.set('#fff2d0').lerp(C('#ff8a3a'),dusk).multiplyScalar((1-night*.8)*(1-dull*1.4>0?1-dull*1.4:0));u.cloud.value=cloud;u.night.value=night;
  sun.color.set('#fff4e0').lerp(C('#ff9d55'),dusk).lerp(C('#8fa8e8'),night);sun.intensity=(2.6*(1-night)+.35*night)*(1-dull*.8);env.sunDir=dir;
  hemi.color.copy(top).lerp(C('#ffffff'),.5);hemi.intensity=1.15*(1-night*.7)+dull*.4;
  scene.fog.color.copy(hor);scene.fog.near=w==='Fog'?15:w==='Rain'?80:300;scene.fog.far=w==='Fog'?260:w==='Rain'?800:2600;
  renderer.toneMappingExposure=1+night*.15;
  const M=World.mats;M.building.emissiveIntensity=night*1.6;if(M.shop)M.shop.emissiveIntensity=night*.22;if(M.reflW){M.reflW.color.set(night>.3?'#f4f8ff':'#9a9a9a');M.reflA.color.set(night>.3?'#ffc23a':'#9a7428');}M.lamp.color.set(night>.3?'#ffe6bd':'#777');if(M.roadLamp)M.roadLamp.color.set(night>.3?'#fff0d4':'#8a8f96');Night.u.nLamp.value=clamp(night*1.4,0,1);
  hemi.color.lerp(C('#8496c8'),night);hemi.groundColor.set('#3a3f4a');hemi.intensity+=night*.85;sun.intensity+=night*.45;
  const wet=env.rain?1:0;M.road.roughness=wet?.12:.85;M.road.metalness=wet?.55:0;M.race.roughness=wet?.15:.8;M.race.metalness=wet?.5:0;M.road.color.setScalar(wet?.7:1);M.road.normalScale.setScalar(wet?.08:.55);M.race.normalScale.setScalar(wet?.08:.45);
  const key=[w,Math.round(t*2)].join();if(key!==envKey){envKey=key;refreshEnv();}
}

/* ---------- effects ---------- */
const rainGeo=new T.BufferGeometry(),RN=2600,rp=new Float32Array(RN*6);
for(let i=0;i<RN;i++){const x=Math.random()*60-30,y=Math.random()*30,z=Math.random()*60-30;rp.set([x,y,z,x+.03,y+.7,z],i*6);}
rainGeo.setAttribute('position',new T.BufferAttribute(rp,3));
const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:'#b8cbe0',transparent:true,opacity:.45}));rain.frustumCulled=false;scene.add(rain);
const puffTex=World.canvasTex(64,64,g=>{const r=g.createRadialGradient(32,32,2,32,32,31);r.addColorStop(0,'rgba(255,255,255,.8)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});
const puffs=[];for(let i=0;i<90;i++){const s=new T.Sprite(new T.SpriteMaterial({map:puffTex,transparent:true,depthWrite:false,opacity:0}));s.visible=false;scene.add(s);puffs.push({s,life:0});}
let pi=0;
function puff(x,y,z,color,size,op){const p=puffs[pi++%puffs.length];p.life=1;p.size=size;p.op=op;p.s.visible=true;p.s.material.color.set(color);p.s.position.set(x+(Math.random()-.5),y,z+(Math.random()-.5));}
const skid=[],skidGeo=new T.PlaneGeometry(.3,1.9);skidGeo.rotateX(-Math.PI/2);
const skidM=new T.InstancedMesh(skidGeo,new T.MeshBasicMaterial({color:'#08080a',transparent:true,opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),700);skidM.count=0;skidM.frustumCulled=false;scene.add(skidM);
let si=0;const dm=new T.Object3D();
function skidMark(x,y,z,h){dm.position.set(x,y+.11,z);dm.rotation.set(0,h,0);dm.updateMatrix();skidM.setMatrixAt(si,dm.matrix);si=(si+1)%700;skidM.count=Math.min(700,skidM.count+1);skidM.instanceMatrix.needsUpdate=true;}

// radial speed blur
const rt=new T.WebGLRenderTarget(4,4,{samples:4,type:T.HalfFloatType});
const blurScene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
const blurMat=new T.ShaderMaterial({uniforms:{tex:{value:rt.texture},amt:{value:0}},depthTest:false,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v;uniform sampler2D tex;uniform float amt;void main(){vec2 d=v-vec2(.5,.45);float k=amt*smoothstep(.1,.7,length(d));vec3 c=vec3(0.);for(int i=0;i<8;i++)c+=texture2D(tex,v-d*k*float(i)/8.).rgb;gl_FragColor=vec4(c/8.,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`});
blurScene.add(new T.Mesh(new T.PlaneGeometry(2,2),blurMat));
function applyQuality(){
  const q=S.set.quality;
  renderer.setPixelRatio(Math.min(devicePixelRatio,q==='high'?2:q==='medium'?1.25:1)*S.set.scale);
  renderer.shadowMap.enabled=q!=='low';sun.castShadow=q!=='low';
  const sz=q==='high'?2048:1024;if(sun.shadow.mapSize.x!==sz){sun.shadow.mapSize.set(sz,sz);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  resize();
}
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(gcam){gcam.aspect=camera.aspect;gcam.updateProjectionMatrix();}const v=renderer.getDrawingBufferSize(new T.Vector2());rt.setSize(v.x,v.y);}

/* ---------- showroom ---------- */
const gscene=new T.Scene(),gcam=new T.PerspectiveCamera(38,innerWidth/innerHeight,.1,100);
gscene.background=C('#0a0c12');
{const floor=new T.Mesh(new T.CircleGeometry(14,48),new T.MeshStandardMaterial({color:'#15171f',roughness:.42,metalness:.6}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;gscene.add(floor);
 const ring=new T.Mesh(new T.TorusGeometry(4.3,.03,8,90),new T.MeshBasicMaterial({color:'#00e0ff'}));ring.rotation.x=Math.PI/2;ring.position.y=.02;gscene.add(ring);
 for(let i=0;i<10;i++){const a=i/10*6.283,m=new T.Mesh(new T.BoxGeometry(.12,5,.12),new T.MeshBasicMaterial({color:i%2?'#ff2b6a':'#3a4a7a'}));m.position.set(Math.sin(a)*12,2.5,Math.cos(a)*12);gscene.add(m);}
 gscene.add(new T.HemisphereLight('#dfe8ff','#201a18',.8));const k=new T.DirectionalLight('#fff',2);k.position.set(4,7,5);k.castShadow=true;k.shadow.mapSize.set(1024,1024);gscene.add(k);
 const r=new T.DirectionalLight('#6fb6ff',1.4);r.position.set(-6,3,-4);gscene.add(r);}
let showcase=null,gYaw=.7,gDrag=null,gAuto=true,showId=-1;
function showCar(id){if(showcase){gscene.remove(showcase);CarModel.dispose(showcase);}showId=id;showcase=CarModel.build(CARS[id],cfgOf(id));gscene.add(showcase);}
$('view').addEventListener('pointerdown',e=>{gDrag=e.clientX;gAuto=false;});
addEventListener('pointerup',()=>gDrag=null);addEventListener('pointercancel',()=>gDrag=null);
addEventListener('pointermove',e=>{if(gDrag!==null){gYaw+=(e.clientX-gDrag)*.008;gDrag=e.clientX;}});

/* ---------- input ---------- */
const keys={},pressed={};
addEventListener('keydown',e=>{
  if(UI.capture){e.preventDefault();UI.capture(e.code);return;}
  if(e.target.tagName==='INPUT')return;
  if(G.state==='drive'||G.state==='paused')e.preventDefault();
  if(!e.repeat)pressed[e.code]=true;keys[e.code]=true;
});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
addEventListener('beforeunload',e=>{if(G.state==='drive'){e.preventDefault();e.returnValue='';}});
let padPrev=[],steerSm=0,pad=null;
function readInput(dt){
  const K=S.set.keys,P=S.set.pad;pad=[...(navigator.getGamepads?navigator.getGamepads():[])].find(p=>p)||null;
  const hit=a=>{let h=!!pressed[K[a]]||(a==='up'&&pressed.KeyE)||(a==='down'&&pressed.KeyQ);if(pad){const b=pad.buttons[P[a]];if(b&&b.pressed&&!padPrev[P[a]])h=true;}return h;};
  const held=a=>keys[K[a]]||keys[{throttle:'ArrowUp',brake:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[a]];
  let steer=clamp((held('left')?1:0)-(held('right')?1:0)+touch.dir,-1,1);
  steerSm+=clamp(steer-steerSm,-dt*(steer?3.2:6)*S.set.sens,dt*(steer?3.2:6)*S.set.sens);
  const i={throttle:held('throttle')?1:0,brake:held('brake')?1:0,handbrake:!!keys[K.handbrake],steer:clamp(steerSm*S.set.sens,-1,1),up:hit('up'),down:hit('down'),camera:hit('camera'),reset:hit('reset'),pause:hit('pause')};
  if(pad){const ax=pad.axes[0]||0;if(Math.abs(ax)>.08)i.steer=clamp(-Math.sign(ax)*Math.pow((Math.abs(ax)-.08)/.92,1.4)*S.set.sens,-1,1);
    i.throttle=Math.max(i.throttle,pad.buttons[P.throttle]?.value||0);i.brake=Math.max(i.brake,pad.buttons[P.brake]?.value||0);i.handbrake=i.handbrake||!!pad.buttons[P.handbrake]?.pressed;
    padPrev=pad.buttons.map(b=>b.pressed);}
  i.throttle=Math.max(i.throttle,touch.throttle);i.brake=Math.max(i.brake,touch.brake);i.handbrake=i.handbrake||touch.handbrake;
  if(touch.steer)i.steer=clamp(touch.steer*S.set.sens,-1,1);
  for(const k in pressed)delete pressed[k];
  return i;
}
function rumble(s,ms){if(S.set.vibration&&pad&&pad.vibrationActuator)pad.vibrationActuator.playEffect('dual-rumble',{duration:ms,strongMagnitude:Math.min(1,s),weakMagnitude:Math.min(1,s*.6)}).catch(()=>{});}
