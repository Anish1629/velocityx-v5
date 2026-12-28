'use strict';
const Physics = (()=>{
const G=9.81, clamp=World.clamp;
const RATIOS=[3.25,2.25,1.7,1.36,1.12,.95,.82];

// Effective figures after upgrades and parts
function spec(car,cfg,up){
  up=up||{};const u=k=>up[k]||0;
  const tyre={Street:[.96,1],Sport:[1,1],Slick:[1.08,.8],'Off-road':[.92,1.35]}[(cfg&&cfg.tyreType)||(car.body==='formula'?'Slick':'Sport')];
  const exh=cfg?{Stock:1,Stack:1.01,Sport:1.015,Race:1.03,'Side pipes':1.02}[cfg.exhaust]||1:1;
  const hp=car.hp*(1+.05*u('engine')+.06*(car.turbo?u('turbo'):u('turbo')*.6))*exh;
  return {hp,tq:car.tq*(1+.05*u('engine')+.07*u('turbo'))*exh,
    mass:car.mass*(1-.012*u('suspension')-.01*u('aero')),
    top:car.top*(1+.015*u('engine')+.012*u('turbo')),
    grip:car.grip*(1+.035*u('tyres')+.015*u('suspension'))*tyre[0],
    df:car.df*(1+.18*u('aero'))+((cfg&&cfg.spoiler==='GT wing')?.35:(cfg&&cfg.spoiler==='Wing')?.18:0)+(cfg&&cfg.splitter==='Yes'?.08:0),
    brake:(1.12+.09*u('brakes')),shift:.22*(1-.22*u('transmission')),offroad:tyre[1],
    stiff:1+.08*u('suspension')+(cfg&&cfg.height==='Low'?.05:cfg&&cfg.height==='Raised'?-.05:0),
    drive:car.drive,cyl:car.cyl,turbo:car.turbo||u('turbo')>0};
}
const zeroTo100=s=>Math.max(1.9,1000*1.0/(Math.min(s.grip*G*(s.drive==='AWD'?1:s.drive==='RWD'?.72:.6),s.hp*745*.8/s.mass/16)*36));

function create(spec,x,z,h){
  const ev=spec.cyl===0;
  return {spec,x,z,y:World.ground(x,z).y,h,vx:0,vz:0,u:0,v:0,r:0,steer:0,gear:1,rpm:900,shiftT:0,ax:0,ay:0,slip:0,spin:false,
    abs:false,tc:false,surf:'road',impact:0,throttle:0,brake:0,maxRpm:ev?16000:spec.hp>950&&spec.mass<900?12000:8200,ev,pitch:0,roll:0,pv:0,rv:0};
}
function step(c,inp,dt,env,assist){
  const s=c.spec,m=s.mass;
  const sh=Math.sin(c.h),ch=Math.cos(c.h);
  let u=c.vx*sh+c.vz*ch, v=c.vx*ch-c.vz*sh;           // forward, left
  const g=World.ground(c.x,c.z);c.surf=g.surf;
  let surf={road:1,pave:.92,grass:.62,sand:.6,water:.4}[g.surf];
  if(g.surf!=='road')surf=Math.min(1,surf*s.offroad);
  const mu=s.grip*surf*env.grip*1.08;
  const speed=Math.hypot(u,v);
  const L=2.7,a=1.3,b=1.4,hcg=.45;
  const down=s.df*speed*speed*.9;       // newtons per (m/s)^2
  const Fzf=clamp(m*G*b/L-m*c.ax*hcg/L+down*.45,m*G*.15,1e6);
  const Fzr=clamp(m*G*a/L+m*c.ax*hcg/L+down*.55,m*G*.15,1e6);

  let throttle=inp.throttle,brake=inp.brake,reverse=false;
  // gearbox
  if(assist.auto){
    if(c.gear===-1){ if(inp.throttle>.1&&u>-1){c.gear=1;} else {reverse=true;throttle=inp.brake;brake=inp.throttle;} }
    else if(inp.brake>.1&&u<.8&&inp.throttle<.1){c.gear=-1;reverse=true;throttle=inp.brake;brake=0;}
    else if(c.gear===0)c.gear=1;
  }else{
    if(inp.up&&c.gear<7){c.gear++;c.shiftT=s.shift;}
    if(inp.down&&c.gear>-1){c.gear--;c.shiftT=s.shift;}
    if(c.gear===-1){reverse=true;}
  }
  const vtop=s.top/3.6;
  const wheelRps=c.maxRpm/RATIOS[6]/(vtop*1.02);   // rpm per m/s per ratio
  const ratio=c.gear===-1?3.2:c.gear===0?0:(c.ev?1:RATIOS[c.gear-1]);
  const perMs=c.ev?c.maxRpm/(vtop*1.02):wheelRps*ratio;
  let rpm=Math.abs(u)*perMs;
  if(c.gear===0||(speed<8&&c.gear===1&&throttle>0))rpm=Math.max(rpm,900+throttle*c.maxRpm*.5);
  c.rpm+=(clamp(rpm,900,c.maxRpm)-c.rpm)*Math.min(1,dt*14);
  if(assist.auto&&c.gear>0&&!c.ev&&c.shiftT<=0){
    if(rpm>c.maxRpm*.93&&c.gear<7&&!c.spin){c.gear++;c.shiftT=s.shift;}
    else if(c.gear>1&&Math.abs(u)*wheelRps*RATIOS[c.gear-2]<c.maxRpm*(throttle>.8?.8:.6)){c.gear--;c.shiftT=s.shift*.6;}
  }
  c.shiftT-=dt;
  // drive force: torque curve limited by power
  const P=s.hp*745.7*.86, x=clamp(c.rpm/c.maxRpm,0,1);
  const curve=c.ev?1:clamp(.62+1.5*x-1.15*x*x,0,1.1);
  let drive=0;
  if(c.gear!==0){
    const fGear=s.tq*curve*perMs*.1047*.88;
    drive=Math.min(fGear,P/Math.max(8,Math.abs(u)))*throttle;
    if(rpm>c.maxRpm)drive=0;
    if(c.shiftT>0)drive*=.15;
    if(reverse)drive=u>-9?-Math.min(drive,m*4):0;
  }
  // brakes
  let bf=brake*m*G*s.brake*(assist.brakeAssist?1.15:1)*(1+down/(m*G));
  if(assist.brakeAssist&&env.autoBrake)bf=Math.max(bf,m*G*.7);
  const bdir=u>0.3?1:u<-0.3?-1:0;
  let fxF=-bdir*bf*.62, fxR=-bdir*bf*.38;
  const share=s.drive==='FWD'?[1,0]:s.drive==='AWD'?[.4,.6]:[0,1];
  fxF+=drive*share[0];fxR+=drive*share[1];
  const capF=mu*Fzf,capR=mu*Fzr;
  c.abs=c.tc=c.spin=false;let lockF=1,lockR=1;
  const limit=(fx,cap,driven,front)=>{
    if(Math.abs(fx)<=cap*.96)return fx;
    const braking=fx*u<0;
    if(braking){ if(assist.abs){c.abs=true;return Math.sign(fx)*cap*.93;} if(front)lockF=.3;else lockR=.45;return Math.sign(fx)*cap*.8;}
    if(assist.tc){c.tc=true;return Math.sign(fx)*cap*.9;}
    c.spin=true;if(front)lockF=.55;else lockR=.5;return Math.sign(fx)*cap*.86;
  };
  fxF=limit(fxF,capF,share[0],true);fxR=limit(fxR,capR,share[1],false);
  if(inp.handbrake){fxR=-bdir*capR*.55;lockR=.32;}

  // steering
  const lock=.62/(1+speed/(assist.steerAssist?19:27));
  let target=inp.steer*lock;                               // +1 = left
  if(assist.steerAssist&&speed>6&&u>0)target+=clamp(Math.atan2(v,u),-.5,.5)*.75;
  c.steer+=clamp(target-c.steer,-dt*2.8,dt*2.8);
  const d=c.steer;

  const au=Math.max(Math.abs(u),4);
  const alphaF=Math.atan2(v+a*c.r,au)-d*(u<-.5?-1:1), alphaR=Math.atan2(v-b*c.r,au);
  const tyre=al=>Math.sin(1.45*Math.atan(9.5*s.stiff*al));
  const lat=(cap,fx,k)=>Math.sqrt(Math.max(cap*cap*.12,cap*cap-fx*fx*.8))*k;
  const Fyf=-tyre(alphaF)*lat(capF,fxF,lockF), Fyr=-tyre(alphaR)*lat(capR,fxR,lockR)*1.06;
  c.slip=Math.abs(Math.atan2(v,au))*(speed>5?1:0);

  const roll=(g.surf==='road'||g.surf==='pave')?.013:(g.surf==='sand'?.07*(2-s.offroad):.06);
  const cd=Math.max(.2,(P-.013*m*G*vtop)/(vtop*vtop*vtop));
  const res=-Math.sign(u)*(cd*u*u+roll*m*G*(Math.abs(u)>.3?1:0)+(c.gear!==0&&throttle<.05?m*.6:0)*(Math.abs(u)>1?1:0));
  // gradient
  const hf=World.ground(c.x+sh*2,c.z+ch*2).y, hb=World.ground(c.x-sh*2,c.z-ch*2).y;
  const slope=clamp((hf-hb)/4,-.3,.3);
  const axF=(fxF*Math.cos(d)+fxR+res-Fyf*Math.sin(d))/m-G*slope*.8;
  const ayF=(Fyf*Math.cos(d)+Fyr+fxF*Math.sin(d))/m;
  const u0=u;
  u+=(axF+v*c.r)*dt; v+=(ayF-u*c.r)*dt;
  const inertia=m*1.75;
  let yaw=(a*(Fyf*Math.cos(d)+fxF*Math.sin(d))-b*Fyr)/inertia;
  if(s.drive!=='FWD'&&throttle>.5&&Math.abs(c.r)>.2&&!assist.tc)yaw+=Math.sign(c.r)*.55*throttle*(s.drive==='RWD'?1:.5); // limited slip differential
  c.r+=yaw*dt; c.r*=1-dt*.9;
  c.stm=false;
  if(assist.stability&&!inp.handbrake&&speed>8){const want=clamp(u*Math.tan(d)/L,-mu*G/au,mu*G/au);c.stm=Math.abs(want-c.r)>.12;c.r+=(want-c.r)*Math.min(1,dt*3);v*=1-dt*1.2;}
  // kinematic blend at walking pace
  const k=clamp((Math.abs(u)-1)/5,0,1);
  if(k<1){const rk=u*Math.tan(d)/L;c.r=c.r*k+rk*(1-k);v*=1-(1-k)*Math.min(1,dt*12);}
  if((bdir!==0&&brake>0||throttle<.02)&&Math.abs(u)<.4&&u0*u<=0.05)u=0;
  c.u=u;c.v=v;c.ax+=(axF-c.ax)*Math.min(1,dt*8);c.ay+=(ayF-c.ay)*Math.min(1,dt*8);
  c.h+=c.r*dt;
  const s2=Math.sin(c.h),c2=Math.cos(c.h);
  c.vx=u*s2+v*c2;c.vz=u*c2-v*s2;
  c.x+=c.vx*dt;c.z+=c.vz*dt;
  c.impact=World.collide(c,1.25);
  const sp=Math.hypot(c.vx,c.vz);
  if(sp>.3){const ax=c.x+c.vx/sp*2.2,az=c.z+c.vz/sp*2.2,ahead=World.ground(ax,az);
    if(ahead.surf!=='road'&&ahead.y-World.ground(c.x,c.z).y>1.25){c.x-=c.vx*dt;c.z-=c.vz*dt;c.u*=-.2;c.v*=-.2;c.vx*=-.2;c.vz*=-.2;c.r*=.5;c.impact=Math.max(c.impact,sp*.6);}}
  c.y=World.ground(c.x,c.z).y;c.slope=slope;c.throttle=throttle;c.brake=brake;
  // suspension: sprung body pitch and roll
  c.pv+=((-c.ax*.0045/s.stiff-c.pitch)*90-c.pv*11)*dt;c.pitch+=c.pv*dt;
  c.rv+=((c.ay*.0055/s.stiff-c.roll)*80-c.rv*10)*dt;c.roll+=c.rv*dt;
}
return {spec,create,step,zeroTo100};
})();
