'use strict';
let last=performance.now(),acc=0,envT=0,hudT=0;
function frame(now){
  requestAnimationFrame(frame);
  const cap=S.set.fps;if(cap&&now-last<1000/cap-2)return;
  const dt=Math.min(.05,(now-last)/1000);last=now;
  tick(dt);
}
function tick(dt){
  Touch.sync();
  if(G.state==='menu'||(G.state==='paused'&&!G.mesh)){
    if(gAuto)gYaw+=dt*.25;
    const touchUI=document.body.classList.contains('touch'),wide=innerWidth>800||(touchUI&&innerWidth>innerHeight),side=$('panel').className==='side';
    const d=side?8.2:9.5;gcam.position.set(Math.sin(gYaw)*d,2.6,Math.cos(gYaw)*d);gcam.lookAt(0,.6,0);
    if(wide&&(side||(!touchUI&&$('panel').className==='main')))gcam.setViewOffset(innerWidth,innerHeight,side?innerWidth*.19:-innerWidth*.14,0,innerWidth,innerHeight);
    else if(side)gcam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.27,innerWidth,innerHeight);else gcam.clearViewOffset();
    Night.u.nHead.value.w=Night.u.nLamp.value=0;Night.neon(0,0,0,showcase?showcase.rotation.y:0,showId>=0?cfgOf(showId):null);
    gscene.environment=scene.environment;renderer.setRenderTarget(null);renderer.render(gscene,gcam);return;
  }
  const inp=readInput(dt),c=G.car;
  if(inp.pause){if(G.state==='drive')UI.pause();else if(G.state==='paused'){G.state='drive';UI.drive();}else if(G.state==='replay'){G.state='results';G.cam=0;G.showResults();}}
  if(keys.KeyM&&!G.mapDown)UI.toggleMap();G.mapDown=keys.KeyM;
  if(inp.camera){G.cam=(G.cam+1)%6;cineAnchor=null;}
  let view=c;
  if(G.state==='drive'){
    if(inp.reset)resetCar();
    const r=G.race;
    const live=r?raceStep(dt):true;
    let i=inp;
    if(!live)i={throttle:inp.throttle,brake:1,handbrake:true,steer:inp.steer};
    if(r&&r.done)i={throttle:0,brake:.6,handbrake:false,steer:0};
    const assist={...S.set};
    if(!live){ // revving on the grid
      c.rpm+=(900+inp.throttle*c.maxRpm*.75-c.rpm)*Math.min(1,dt*8);c.throttle=inp.throttle;c.gear=1;
    }else{
      const n=Math.ceil(dt/(1/120)),h=dt/n;let imp=0;
      for(let k=0;k<n;k++){Physics.step(c,{...i,up:k===0&&i.up,down:k===0&&i.down},h,env,assist);imp=Math.max(imp,c.impact);}
      c.impact=imp;
    }
    for(const t of World.traffic){if(!t.mesh.visible)continue;const dx=c.x-t.x,dz=c.z-t.z,d=Math.hypot(dx,dz);
      if(d<2.8&&d>0){c.x+=dx/d*(2.8-d);c.z+=dz/d*(2.8-d);const vn=(c.vx*dx+c.vz*dz)/d;if(vn<0){c.vx-=dx/d*vn*1.3;c.vz-=dz/d*vn*1.3;c.impact=Math.max(c.impact,-vn);}t.bump=2;}}
    if(!r)exploreTick(dt);
    const kmh=Math.abs(c.u)*3.6;S.stats.km+=Math.abs(c.u)*dt/1000;S.stats.driveTime+=dt;S.stats.topSpeed=Math.max(S.stats.topSpeed,kmh);
    poseCar(c,dt);effects(c,dt);updateCamera(dt,{...c,mesh:G.mesh});
    Sound.update(c,cfgOf(S.car),env);
    if(r)Sound.others(r.rivals.map(d=>({v:d.v,dist:Math.hypot(d.x-c.x,d.z-c.z)})).sort((a,b)=>a.dist-b.dist));else Sound.others([]);
    if(env.cycle){env.time=(env.time+dt/30)%24;envT+=dt;if(envT>.5){envT=0;applyEnv();}}
    hudT+=dt;if(hudT>1/30){hudT=0;UI.hud();}
  }else if(G.state==='replay')view=replayStep(dt);
  if(G.state!=='paused')World.update(dt,c.x,c.z,env.night);
  garageTick();Night.u.nLamp.value=Math.min(1,env.night*1.4);ambient(G.state==='paused'?0:dt,view.x,view.y,view.z);
  const blur=S.set.blur&&S.set.quality!=='low'&&G.state==='drive'?clamp((Math.abs(c.u)-28)/55,0,1)*(G.cam===5?0:.07):0;
  if(blur>.002){renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.setRenderTarget(null);blurMat.uniforms.amt.value=blur;renderer.render(blurScene,ortho);}
  else{renderer.setRenderTarget(null);renderer.render(scene,camera);}
}
addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G.state==='drive')UI.pause();});
applyEnv();applyQuality();
document.documentElement.style.setProperty('--hud',S.set.hudScale);document.body.classList.toggle('contrast',S.set.highContrast);
Sound.setVolumes(S.set);
$('loading').remove();
UI.menu();
requestAnimationFrame(frame);
