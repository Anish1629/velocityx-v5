'use strict';
// All sound is synthesised with WebAudio; no sample files.
const Sound = (()=>{
let ctx=null,master,engineBus,fxBus,n={},rivals=[],lastThrottle=0,lastGear=1,vol={master:.7,engine:.8,fx:.8,ambient:.5};
function noiseSrc(){const s=ctx.createBufferSource();s.buffer=n.noise;s.loop=true;s.start();return s;}
function chain(src,type,freq,q,dest){const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;const g=ctx.createGain();g.gain.value=0;src.connect(f);f.connect(g);g.connect(dest);return {f,g};}
function osc(type,dest){const o=ctx.createOscillator();o.type=type;o.connect(dest);o.start();return o;}
function start(){
  if(ctx){ctx.resume();return;}
  try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
  master=ctx.createGain();master.connect(ctx.destination);engineBus=ctx.createGain();engineBus.connect(master);fxBus=ctx.createGain();fxBus.connect(master);
  n.amb=ctx.createGain();n.amb.connect(master);
  const b=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;n.noise=b;
  const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=900;const g=ctx.createGain();g.gain.value=0;f.connect(g);g.connect(engineBus);
  n.engF=f;n.engG=g;n.o1=osc('sawtooth',f);n.o2=osc('square',f);n.o3=osc('sawtooth',f);
  const tg=ctx.createGain();tg.gain.value=0;tg.connect(engineBus);n.turboG=tg;n.turbo=osc('sine',tg);
  n.squeal=chain(noiseSrc(),'bandpass',1100,9,fxBus);n.wind=chain(noiseSrc(),'lowpass',500,.5,fxBus);n.rain=chain(noiseSrc(),'highpass',2500,.3,n.amb);
  n.crowd=chain(noiseSrc(),'bandpass',700,.8,n.amb);n.city=chain(noiseSrc(),'lowpass',220,.7,n.amb);n.sea=chain(noiseSrc(),'lowpass',420,.4,n.amb);
  for(let i=0;i<3;i++){const rg=ctx.createGain();rg.gain.value=0;rg.connect(engineBus);const rf=ctx.createBiquadFilter();rf.type='lowpass';rf.frequency.value=700;rf.connect(rg);rivals.push({g:rg,o:osc('sawtooth',rf)});}
  setVolumes(vol);
}
function setVolumes(v){vol=v;if(!ctx)return;master.gain.value=v.master;engineBus.gain.value=v.engine;fxBus.gain.value=v.fx;n.amb.gain.value=v.ambient;}
const set=(p,v,t=.04)=>p.setTargetAtTime(v,ctx.currentTime,t);
function burst(freq,gain,dur,type='lowpass'){if(!ctx)return;const s=ctx.createBufferSource();s.buffer=n.noise;const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;const g=ctx.createGain(),t=ctx.currentTime;g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(fxBus);s.start(t,Math.random());s.stop(t+dur);}
function beep(freq,dur=.15,gain=.2){if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;o.frequency.value=freq;g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(fxBus);o.start(t);o.stop(t+dur);}
function update(car,cfg,env){
  if(!ctx)return;
  if(!car){set(n.engG.gain,0);set(n.turboG.gain,0);for(const k of['squeal','wind','rain','crowd','city','sea'])set(n[k].g.gain,0);rivals.forEach(r=>set(r.g.gain,0));return;}
  const s=car.spec,rpm=car.rpm,th=car.throttle;
  const loud={Stock:1,Stack:1.1,Sport:1.2,Race:1.45,'Side pipes':1.35}[cfg.exhaust]||1;
  if(car.ev){const f=180+rpm*.11;set(n.o1.frequency,f);set(n.o2.frequency,f*1.5);set(n.o3.frequency,f*2.01);n.o1.type=n.o2.type=n.o3.type='sine';n.engF.frequency.value=5000;set(n.engG.gain,.04+th*.05);}
  else{n.o1.type=n.o3.type='sawtooth';n.o2.type='square';const f=rpm/60*s.cyl/2*(s.cyl>=10?.62:1);
    set(n.o1.frequency,f,.02);set(n.o2.frequency,f*.5,.02);set(n.o3.frequency,f*(s.cyl===8?1.26:s.cyl>=12?2.0:1.5)+3,.02);
    set(n.engF.frequency,(350+rpm*.28+th*1500)*(cfg.exhaust==='Race'?1.4:1));set(n.engG.gain,(.07+th*.09)*loud);}
  set(n.turbo.frequency,1500+rpm*.6,.1);set(n.turboG.gain,s.turbo&&!car.ev?th*Math.max(0,rpm/car.maxRpm-.35)*.035:0,.2);
  if(lastThrottle>.7&&th<.15&&rpm>car.maxRpm*.55&&!car.ev){const k=cfg.exhaust==='Race'?5:2;for(let i=0;i<k;i++)setTimeout(()=>burst(1400,.45*loud,.07),60+i*90+Math.random()*60);if(s.turbo)burst(3500,.18,.3,'highpass');}
  if(car.gear!==lastGear){burst(500,.35,.09);lastGear=car.gear;}
  lastThrottle=th;
  const sp=Math.hypot(car.vx,car.vz);
  const sq=(car.surf==='road'||car.surf==='pave')&&sp>6?Math.min(1,Math.max(0,car.slip-.09)*5+(car.spin||car.abs?.5:0)):0;
  set(n.squeal.g.gain,sq*.3);set(n.squeal.f.frequency,900+sp*7);
  set(n.wind.g.gain,Math.min(.45,sp*sp/14000));set(n.wind.f.frequency,300+sp*14);
  set(n.rain.g.gain,env.rain?.12:0);
  set(n.crowd.g.gain,Math.max(0,1-Math.hypot(car.x+40,car.z-870)/350)*.22*(1+.3*Math.sin(ctx.currentTime*1.7)));
  set(n.city.g.gain,Math.max(0,1-Math.hypot(car.x,car.z)/600)*.25);
  set(n.sea.g.gain,Math.max(0,1-Math.abs(car.x+1450)/300)*.3*(1+.6*Math.sin(ctx.currentTime*.8)),.3);
  if(car.impact>2){burst(300+Math.random()*300,Math.min(1,car.impact/18),.35);}
}
function others(list){if(!ctx)return;rivals.forEach((r,i)=>{const o=list[i];if(!o){set(r.g.gain,0);return;}set(r.o.frequency,60+(o.v%22)*9+o.v,.05);set(r.g.gain,Math.max(0,1-o.dist/90)*.09);});}
return {start,update,others,beep,burst,setVolumes,get ready(){return !!ctx}};
})();
