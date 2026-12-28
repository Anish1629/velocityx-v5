'use strict';
const TRACK_INFO={apex:'Grandstands, pit lane and flowing corners',city:'Street racing between the towers',pass:'Hairpins, climbs and a mountain tunnel',dunes:'Fast desert loop',coast:'Point-to-point beside the ocean',tour:'Full lap of the open world',drag:'600 m straight line'};
const TARGETS={apex:75,city:66,pass:100,dunes:62,coast:52,tour:150,drag:13};
const G={state:'menu',mode:null,race:null,car:null,mesh:null,cam:0,clock:0};
const CAMS=['Chase','Close bumper','Cockpit','Dashboard','Hood','Cinematic'];
const rivalsGroup=new T.Group();scene.add(rivalsGroup);
const gate=new T.Group();
{const m=new T.MeshBasicMaterial({color:'#00e5ff',transparent:true,opacity:.4,depthWrite:false});
 for(const s of[-1,1]){const p=new T.Mesh(new T.BoxGeometry(.6,7,.6),m);p.position.set(s,3.5,0);gate.add(p);}
 const top=new T.Mesh(new T.BoxGeometry(2,.7,.3),m);top.position.y=7;gate.add(top);gate.userData.mat=m;gate.visible=false;scene.add(gate);}
const markers=World.viewpoints.map(v=>{const m=new T.Mesh(new T.OctahedronGeometry(1.4),new T.MeshBasicMaterial({color:'#ffd400',transparent:true,opacity:.8}));m.position.set(v.x+7,World.ground(v.x+7,v.z).y+4,v.z);m.visible=false;scene.add(m);return m;});

function spawnCar(x,z,h){
  if(G.mesh){scene.remove(G.mesh);CarModel.dispose(G.mesh);}
  G.mesh=CarModel.build(CARS[S.car],cfgOf(S.car));scene.add(G.mesh);
  G.car=Physics.create(specOf(S.car),x,z,h);G.car.gear=1;
}
function clearRace(){rivalsGroup.children.forEach(CarModel.dispose);rivalsGroup.clear();G.race=null;gate.visible=false;markers.forEach(m=>m.visible=false);$('centre').textContent='';}

/* opts: {mode, track, laps, ai, diff, weather, time, prize, cls, round} */
function startSession(o){
  Sound.start();clearRace();G.last=o;
  env.weather=o.weather||'Clear';env.time=o.time??(o.mode==='street'?22:14);env.cycle=o.mode==='free';applyEnv();
  G.mode=o.mode;G.state='drive';G.clock=0;G.cam=G.cam===5?0:G.cam;si=0;skidM.count=0;
  World.traffic.forEach(t=>t.mesh.visible=o.mode==='free');
  if(o.mode==='free'){spawnCar(o.x??-63,o.z??140,o.h??Math.PI);markers.forEach(m=>m.visible=true);UI.drive();UI.toast('Free roam. Visit the gold markers for credits. M opens the map.');return;}
  const tr=AI.prep(World.tracks[o.track]);
  const r={o,tr,laps:tr.closed&&o.mode!=='drag'?o.laps||2:1,count:3.6,time:0,lapStart:0,lap:1,idx:0,dist:0,best:null,rivals:[],done:false,result:null,
    drift:0,combo:1,chain:0,chainT:0,replay:[],repT:0,wrong:0,lapTimes:[]};
  if(o.mode==='drift')r.limit=90;
  if(o.mode==='drag'){r.len=Math.min(600,tr.len-90);}
  const solo=o.mode==='time'||o.mode==='drift';
  const nAI=solo?0:o.mode==='drag'?1:o.ai;
  const back=o.mode==='drag'?4:nAI*7+14;
  const start=tr.closed?-back:Math.max(4,back);
  r.startDist=tr.closed?0:start;
  const p=AI.at(tr,start,o.mode==='drag'?3.5:-2.5);
  spawnCar(p.x,p.z,p.h);r.dist=tr.closed?-back:start;r.idx=p.i;
  // opponents drawn from cars of similar performance
  const me=specOf(S.car),pw=me.hp/me.mass;
  let pool=CARS.filter(c=>(CARS[S.car].body==='formula')===(c.body==='formula')&&c.id!==S.car&&!c.gone)
    .sort((a,b)=>Math.abs(a.hp/a.mass-pw)-Math.abs(b.hp/b.mass-pw)).slice(0,9);
  if(!pool.length)pool=[CARS[S.car]];
  for(let i=0;i<nAI;i++){const car=pool[(i*2)%pool.length]||pool[0];
    const sd=o.mode==='drag'?start:start+8+i*7, lat=o.mode==='drag'?-3.5:(i%2?-2.8:2.8);
    const d=AI.driver(tr,Physics.spec(car),o.diff,sd,lat,.97+Math.random()*.05);d.name=['M. Reyes','A. Tanaka','L. Moreau','S. Okafor','K. Novak','R. Iyer','J. Silva'][i%7];d.carName=car.name;
    d.mesh=CarModel.build(car,{livery:['Twin stripes','Racing','Race number','Geometric','Side flash','Carbon hood','Gradient'][i%7]});AI.place(d);d.mesh.position.set(d.x,d.y,d.z);d.mesh.rotation.y=d.h;rivalsGroup.add(d.mesh);r.rivals.push(d);}
  if(o.mode==='drag')r.finishDist=start+r.len;
  G.race=r;gate.visible=o.mode!=='drift';UI.drive();
  if(o.mode==='drift')UI.toast('Slide to score. Turn in, tap the handbrake, hold the throttle. Turn traction control off for bigger angles.',6000);
  if(o.mode==='drag'&&S.set.auto)UI.toast('Tip: hold the throttle on green. Manual gearbox is in Settings.');
}

function position(){const r=G.race;const prog=d=>d.finish?1e9-d.finish:d.dist;const mine=r.done?1e9-r.finishTime:r.dist;return 1+r.rivals.filter(d=>prog(d)>mine).length;}

function raceStep(dt){
  const r=G.race,c=G.car,tr=r.tr,n=tr.pts.length;
  if(r.count>0){const a=Math.ceil(r.count);r.count-=dt;const b=Math.ceil(r.count);if(b!==a&&b>0&&b<4)Sound.beep(440);if(r.count<=0){Sound.beep(880,.5);UI.flash('GO');}else $('centre').textContent=Math.min(3,Math.ceil(r.count));return false;}
  if(!r.done)r.time+=dt;
  const finishLine=r.finishDist??(tr.closed?r.laps*tr.len:tr.len-8);
  // opponents
  const everyone=[...r.rivals.map(d=>({dist:d.dist,lat:d.lat,v:d.v,who:d}))];
  {const q=tr.pts[r.idx],nx=tr.pts[(r.idx+1)%n],h=Math.atan2(nx.x-q.x,nx.z-q.z);everyone.push({dist:r.dist,lat:(c.x-q.x)*Math.cos(h)-(c.z-q.z)*Math.sin(h),v:Math.hypot(c.vx,c.vz),who:c});}
  for(const d of r.rivals){
    const gap=r.dist-d.dist,adapt=r.o.mode==='drag'?1:1+clamp(gap/600,-.07,.06)*(d.level===2?.5:1);
    AI.step(d,dt,everyone,adapt,env.grip,r.time);
    if(!d.finish&&d.dist>=finishLine)d.finish=r.time;
    d.mesh.position.set(d.x,d.y,d.z);d.mesh.rotation.y=d.h;d.mesh.userData.wheels.forEach(w=>w.userData.spin.rotation.x+=d.v*dt/.36);
    // contact with player
    const dx=c.x-d.x,dz=c.z-d.z,dist=Math.hypot(dx,dz);
    if(dist<2.7&&dist>0){const push=(2.7-dist),ux=dx/dist,uz=dz/dist;c.x+=ux*push*.7;c.z+=uz*push*.7;d.lat-=((ux*Math.cos(d.h)-uz*Math.sin(d.h))*push*.4);
      const rel=(c.vx-Math.sin(d.h)*d.v)*ux+(c.vz-Math.cos(d.h)*d.v)*uz;if(rel<0){c.vx-=ux*rel*.8;c.vz-=uz*rel*.8;d.v*=.99;if(-rel>4){Sound.burst(350,.6,.25);rumble(.6,150);}}}
  }
  // player progress: nearest sample in a forward window, so shortcuts do not count
  let best=r.idx,bd=1e9;for(let k=-8;k<=16;k++){let j=r.idx+k;if(tr.closed)j=(j+n)%n;else if(j<0||j>=n)continue;const d=(tr.pts[j].x-c.x)**2+(tr.pts[j].z-c.z)**2;if(d<bd){bd=d;best=j;}}
  if(Math.sqrt(bd)<tr.w/2+14){let ds=tr.s[best]-tr.s[r.idx];if(tr.closed){if(ds>tr.len/2)ds-=tr.len;if(ds<-tr.len/2)ds+=tr.len;}r.dist+=ds;r.idx=best;r.off=0;
    const q=tr.pts[best],nx=tr.pts[tr.closed?(best+1)%n:Math.min(n-1,best+1)];const along=(nx.x-q.x)*c.vx+(nx.z-q.z)*c.vz;r.wrong=along<-20?r.wrong+dt:0;}
  else r.off=(r.off||0)+dt;
  if(tr.closed&&r.o.mode!=='drift'){const lap=clamp(Math.floor(r.dist/tr.len)+1,1,99);if(lap>r.lap){const t=r.time-r.lapStart;r.lapTimes.push(t);r.best=Math.min(r.best??1e9,t);r.lapStart=r.time;r.lap=lap;Sound.beep(660,.3);if(lap<=r.laps)UI.flash(lap===r.laps?'FINAL LAP':'LAP '+lap);}}
  // checkpoint gate
  if(gate.visible){const every=tr.closed?tr.len/8:tr.len/6;let next=(Math.floor(Math.max(0,r.dist)/every)+1)*every;next=Math.min(next,finishLine);const q=AI.at(tr,next,0);gate.position.set(q.x,q.y,q.z);gate.rotation.y=q.h;gate.children[0].position.x=-tr.w/2;gate.children[1].position.x=tr.w/2;gate.children[2].scale.x=tr.w/2;
    gate.userData.mat.color.set(next>=finishLine?'#ffd400':'#00e5ff');}
  if(r.o.mode==='drift'){
    const sp=Math.hypot(c.vx,c.vz),ang=Math.abs(Math.atan2(c.v,Math.max(1,c.u))),on=c.surf==='road'||c.surf==='pave';
    if(ang>.17&&ang<1.5&&sp>9&&c.u>0&&on){r.chain+=ang*sp*dt*12*r.combo;r.chainT=1.2;r.combo=Math.min(5,r.combo+dt*.35);}
    else if((r.chainT-=dt)<=0&&r.chain){r.drift+=r.chain;r.chain=0;r.combo=1;}
    if(c.impact>5&&r.chain){r.chain=0;r.combo=1;UI.flash('CHAIN LOST');}
    if(r.time>=r.limit&&!r.done){r.drift+=r.chain;r.chain=0;finish();}
  }else if(!r.done&&r.dist>=finishLine){if(!tr.closed||r.o.mode==='drag')r.best=r.time;finish();}
  if(!r.done){r.repT-=dt;if(r.repT<=0){r.repT=1/20;if(r.replay.length<12000)r.replay.push([c.x,c.y,c.z,c.h,c.steer,...r.rivals.flatMap(d=>[d.x,d.y,d.z,d.h])]);}}
  return true;
}
function finish(){
  const r=G.race,o=r.o;r.done=true;r.finishTime=r.time;
  const pos=o.mode==='drift'?1:position();let prize=0,lines=[];
  S.stats.races++;
  const key=o.track+':'+o.mode;
  const lap=r.best??r.time;
  if(o.mode==='drift'){const sc=Math.round(r.drift);prize=Math.min(60000,sc*1.2)+1000;lines.push(['Drift score',sc.toLocaleString()]);
    if(sc>(S.records[key]||0)){S.records[key]=sc;prize+=3000;lines.push(['New personal best','+3,000 cr']);}S.stats.drift=Math.max(S.stats.drift,sc);}
  else{
    const val=o.mode==='time'?lap:r.time;
    lines.push(['Total time',UI.fmt(r.time)]);if(r.best&&o.mode!=='drag')lines.push(['Best lap',UI.fmt(r.best)]);
    if(!S.records[key]||val<S.records[key]){if(S.records[key]){prize+=3000;lines.push(['New record','+3,000 cr']);}S.records[key]=val;}
    if(o.mode==='time'){const t=TARGETS[o.track]*(o.laps?1:1);const med=val<t*.9?'Gold':val<t?'Silver':val<t*1.15?'Bronze':'None';prize+={Gold:12000,Silver:8000,Bronze:4000,None:1000}[med];lines.push(['Medal',med]);}
    else{const base=o.prize||[6000,11000,18000][o.diff]*(o.mode==='drag'?.5:1);const share=[1,.6,.4,.25,.18,.14,.1,.1][pos-1]||.1;prize+=base*share;if(pos===1)S.stats.wins++;lines.unshift(['Position',pos+' of '+(r.rivals.length+1)]);}
  }
  let title=o.mode==='drift'?'Drift complete':o.mode==='time'?'Time trial complete':pos===1?'Victory':'Finished P'+pos;
  if(o.career!==undefined&&pos<=3&&o.career===S.career){S.career++;lines.push(['Career',S.career>=CAREER.length?'Champion of Velocity X':'Next event unlocked']);save();}
  if(o.champ){const pts=[25,18,15,12,10,8,6,4];const ch=o.champ;const order=[{n:'You',t:r.time},...r.rivals.map(d=>({n:d.name,t:d.finish||r.time+(r.rivals.length&&(r.laps*r.tr.len-d.dist)/Math.max(20,d.v))}))].sort((a,b)=>a.t-b.t);
    order.forEach((e,i)=>ch.points[e.n]=(ch.points[e.n]||0)+pts[i]);const table=Object.entries(ch.points).sort((a,b)=>b[1]-a[1]);
    table.slice(0,5).forEach(([n,p],i)=>lines.push([`Standings ${i+1}: ${n}`,p+' pts']));
    if(ch.round===2){const champ=table.findIndex(e=>e[0]==='You');if(champ===0){prize+=80000;lines.push(['Championship won','+80,000 cr']);title='Formula Champion';}}
  }
  lines.push(['Credits earned','+'+Math.round(prize).toLocaleString()+' cr']);
  pay(prize);UI.flash(o.mode==='drift'?'TIME':'FINISH');
  setTimeout(()=>{if(G.race===r)UI.results(title,lines,o,r);},1600);
}
function resetCar(){
  const c=G.car,r=G.race;let q;
  if(r){q=AI.at(r.tr,r.tr.closed?((r.dist%r.tr.len)+r.tr.len)%r.tr.len:r.dist,0);}
  else{let best=1e9;for(const rd of World.roads)for(let i=0;i<rd.pts.length-1;i++){const p=rd.pts[i],d=(p.x-c.x)**2+(p.z-c.z)**2;if(d<best){best=d;q={x:p.x,z:p.z,h:Math.atan2(rd.pts[i+1].x-p.x,rd.pts[i+1].z-p.z)};}}}
  c.x=q.x;c.z=q.z;c.h=q.h;c.vx=c.vz=c.r=0;c.gear=1;
}
function exploreTick(dt){
  for(let i=0;i<World.viewpoints.length;i++){const v=World.viewpoints[i];markers[i].rotation.y+=dt*2;markers[i].visible=!S.found.includes(v.n);
    if(markers[i].visible&&Math.hypot(G.car.x-v.x,G.car.z-v.z)<18){S.found.push(v.n);pay(5000);UI.toast(`Discovered ${v.n}: +5,000 cr (${S.found.length}/${World.viewpoints.length})`);Sound.beep(990,.4);}}
  const reg=World.region(G.car.x,G.car.z),k='region '+reg;
  if(reg!=='Open Country'&&!S.found.includes(k)){S.found.push(k);pay(2000);UI.toast(`Entered ${reg}: +2,000 cr`);}
}

/* ---------- cameras ---------- */
const camPos=new T.Vector3(),look=new T.Vector3();let camH=0,shake=0,cineAnchor=null;
function updateCamera(dt,o){ // o: {x,y,z,h,vx,vz,ax,slip,mesh}
  const sp=Math.hypot(o.vx,o.vz),mode=G.cam,m=o.mesh,u=m.userData;
  const vh=sp>5&&(o.vx*Math.sin(o.h)+o.vz*Math.cos(o.h))>0?Math.atan2(o.vx,o.vz):o.h;
  const tgt=o.h+Math.atan2(Math.sin(vh-o.h),Math.cos(vh-o.h))*.5;
  camH+=Math.atan2(Math.sin(tgt-camH),Math.cos(tgt-camH))*Math.min(1,dt*5.5*S.set.cam);
  shake=Math.max(0,shake-dt*2.5);
  const sk=S.set.shake?(shake*.35+Math.max(0,sp-45)*.0007):0, jx=(Math.random()-.5)*sk, jy=(Math.random()-.5)*sk;
  m.visible=true;if(u.roof)u.roof.visible=mode!==2&&mode!==3;
  let fov=62+Math.min(20,sp*.22);
  const f=new T.Vector3(Math.sin(o.h),0,Math.cos(o.h));
  if(mode===0||mode===1){
    const dist=(mode===0?7:4.4)+clamp(o.ax*.09,-.8,1.1)+(u.formula?.4:0),ht=mode===0?2.5:1.35;
    camPos.set(o.x-Math.sin(camH)*dist+jx,o.y+ht+jy,o.z-Math.cos(camH)*dist);
    const gy=World.ground(camPos.x,camPos.z).y+.6;if(camPos.y<gy)camPos.y=gy;
    camera.position.copy(camPos);look.set(o.x+Math.sin(camH)*4,o.y+(mode===0?.9:1),o.z+Math.cos(camH)*4);camera.lookAt(look);
  }else if(mode===5){
    if(!cineAnchor||Math.hypot(cineAnchor.x-o.x,cineAnchor.z-o.z)>90){const side=Math.random()<.5?1:-1;cineAnchor=new T.Vector3(o.x+f.x*65+f.z*side*11,0,o.z+f.z*65-f.x*side*11);cineAnchor.y=Math.max(World.ground(cineAnchor.x,cineAnchor.z).y,o.y)+2+Math.random()*5;}
    camera.position.copy(cineAnchor);camera.lookAt(o.x,o.y+.8,o.z);fov=clamp(900/Math.hypot(cineAnchor.x-o.x,cineAnchor.z-o.z),18,55);
  }else{
    const se=u.seat;const local=mode===2?[se.x,se.y,se.z]:mode===3?[u.formula?0:.2,se.y+(u.formula?0:-.02),se.z+(u.formula?.25:.45)]:[0,u.formula?1.05:se.y-.02,u.formula?.7:se.z+1.55];
    m.updateMatrixWorld();const b=u.body;const p=new T.Vector3(local[0]+jx*.2,local[1]+jy*.2,local[2]-clamp(o.ax*.004,-.04,.05));b.localToWorld(p);camera.position.copy(p);
    const t=new T.Vector3(local[0],local[1]-.12-(mode===3?.12:0),local[2]+10);b.localToWorld(t);camera.lookAt(t);fov+=mode===2?8:4;
  }
  camera.fov+=(fov-camera.fov)*Math.min(1,dt*5);camera.updateProjectionMatrix();
}
function poseCar(c,dt){
  const m=G.mesh,u=m.userData;
  m.position.set(c.x,c.y,c.z);m.rotation.set(-Math.atan(c.slope||0),c.h,0,'YXZ');
  u.body.rotation.set(c.pitch,0,c.roll);
  u.wheels.forEach((w,i)=>{if(i<2)w.rotation.y=c.steer;w.userData.spin.rotation.x+=(c.spin&&i>1?c.u*2+20:c.u)*dt/.36;});
  u.steering.rotation.z=-c.steer*4.5;
  u.tail.emissiveIntensity=c.brake>.1?3.5:env.night>.3?1.2:.3;u.head.emissiveIntensity=env.night>.25||env.weather!=='Clear'?3:.4;
}
function effects(c,dt){
  const sp=Math.hypot(c.vx,c.vz),sh=Math.sin(c.h),ch=Math.cos(c.h);
  const sliding=(c.slip>.13&&sp>7)||c.spin||(c.abs===false&&c.brake>.9&&sp>15&&!S.set.abs);
  for(const s of[-.85,.85]){const x=c.x-sh*1.35+ch*s,z=c.z-ch*1.35-sh*s;
    if((c.surf==='road'||c.surf==='pave')){if(sliding){skidMark(x,c.y,z,Math.atan2(c.vx,c.vz));if(Math.random()<.5)puff(x,c.y+.9,z,'#cfd2d6',1.1,.32);}
      else if(env.rain&&sp>12&&Math.random()<.4)puff(x,c.y+.3,z,'#b9c8d8',1.6,.28);}
    else if(sp>6&&Math.random()<.55)puff(x,c.y+.3,z,c.surf==='sand'?'#d9b06a':'#8a7a55',1.8,.55);}
  const night=env.night>.25||env.weather==='Fog'||env.weather==='Rain';
  Night.neon(c.x,World.ground(c.x,c.z).y,c.z,c.h,cfgOf(S.car));
  Night.u.nHead.value.set(c.x+sh*2,c.y,c.z+ch*2,night?(env.night>.25?2.3:.8):0);Night.u.nDir.value.set(sh,ch,Night.high?1:0);
  if(c.impact>3){shake=Math.min(1,c.impact/15);rumble(c.impact/15,220);}
  else if(sliding||(c.surf!=='road'&&sp>8))rumble(.2,60);
}
function ambient(dt,x,y,z){
  for(const p of puffs){if(!p.s.visible)continue;p.life-=dt*1.1;if(p.life<=0){p.s.visible=false;continue;}p.s.scale.setScalar(p.size*(2.2-p.life));p.s.position.y+=dt*.8;p.s.material.opacity=p.op*p.life;}
  rain.visible=env.rain;if(env.rain){const a=rainGeo.attributes.position.array;for(let i=0;i<a.length;i+=6){a[i+1]-=26*dt;a[i+4]-=26*dt;if(a[i+1]<-2){a[i+1]+=30;a[i+4]+=30;}}rainGeo.attributes.position.needsUpdate=true;rain.position.set(camera.position.x,camera.position.y-10,camera.position.z);}
  sun.position.set(x,y,z).addScaledVector(env.sunDir,200);sun.target.position.set(x,y,z);sky.position.copy(camera.position);sky.material.uniforms.time.value+=dt;
}

/* ---------- replay ---------- */
function startReplay(r){G.state='replay';G.replay={r,t:0};G.cam=5;cineAnchor=null;gate.visible=false;UI.replay();}
function replayStep(dt){
  const rp=G.replay,a=rp.r.replay;rp.t+=dt*20;if(rp.t>=a.length-1)rp.t=0;
  const i=rp.t|0,f=rp.t-i,p=a[i],q=a[i+1]||p,L=(k)=>p[k]+(q[k]-p[k])*f,A=k=>p[k]+Math.atan2(Math.sin(q[k]-p[k]),Math.cos(q[k]-p[k]))*f;
  const o={x:L(0),y:L(1),z:L(2),h:A(3),vx:(q[0]-p[0])*20,vz:(q[2]-p[2])*20,ax:0,mesh:G.mesh};
  G.mesh.position.set(o.x,o.y,o.z);G.mesh.rotation.set(0,o.h,0);G.mesh.userData.wheels.forEach(w=>w.userData.spin.rotation.x+=Math.hypot(o.vx,o.vz)*dt/.36);
  rp.r.rivals.forEach((d,n)=>{const k=5+n*4;d.mesh.position.set(L(k),L(k+1),L(k+2));d.mesh.rotation.y=A(k+3);});
  updateCamera(dt,o);return o;
}

/* ---------- drive-in garages (free roam) ---------- */
const garageBtn=document.createElement('button');
garageBtn.style.cssText='position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:9;padding:14px 26px;font:bold 17px sans-serif;color:#051418;background:#00e5ff;border:0;border-radius:12px;box-shadow:0 6px 20px #0008;display:none';
document.body.appendChild(garageBtn);
let garageHere=null;
function garageTick(){
  const c=G.car,g=G.state==='drive'&&G.mode==='free'&&c?World.garageAt(c.x,c.z):null;
  garageHere=g&&Math.abs(c.u)<3?g:null;
  garageBtn.style.display=g?'block':'none';
  if(g)garageBtn.textContent=garageHere?(/Tuning|Works/.test(g.name)?'Open tuning bay · ':'Enter garage · ')+g.name+' (F)':'Stop to enter the garage';
}
function enterGarage(){
  const g=garageHere;if(!g)return;garageHere=null;garageBtn.style.display='none';garageBtn.blur();
  const time=env.time,weather=env.weather,s=Math.sin(g.yaw),co=Math.cos(g.yaw);
  G.home=()=>{G.home=null;$('panel').hidden=true;startSession({mode:'free',x:g.x+s*3,z:g.z+co*3,h:g.yaw,time,weather});UI.toast('Back on the road from '+g.name);};
  $('hud').hidden=true;if(/Tuning|Works/.test(g.name))UI.customise('upgrades');else UI.garage(G.home);
}
garageBtn.addEventListener('click',enterGarage);
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat)enterGarage();});
