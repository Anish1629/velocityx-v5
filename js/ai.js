'use strict';
const AI = (()=>{
const clamp=World.clamp;
// Track geometry: distance along path, curvature, racing line and braking-aware speed profile
function prep(track){
  if(track.prepped)return track;
  const p=track.pts,n=p.length,closed=track.closed,I=i=>closed?((i%n)+n)%n:clamp(i,0,n-1);
  let s=0;track.s=p.map((q,i)=>{if(i)s+=Math.hypot(q.x-p[i-1].x,q.z-p[i-1].z);return s;});
  track.len=s+(closed?Math.hypot(p[0].x-p[n-1].x,p[0].z-p[n-1].z):0);
  const turn=p.map((q,i)=>{const a=p[I(i-3)],b=p[I(i+3)];let d=Math.atan2(b.x-q.x,b.z-q.z)-Math.atan2(q.x-a.x,q.z-a.z);d=Math.atan2(Math.sin(d),Math.cos(d));return d;});
  track.curv=turn.map(t=>t/18);
  track.line=turn.map((_,i)=>{let a=0;for(let k=-5;k<=5;k++)a+=turn[I(i+k)];return clamp(a/11*9,-1,1)*(track.w/2-2.6);}); // + = left
  track.prepped=true;return track;
}
function profile(track,lat,brake,vmax){
  const n=track.pts.length,v=track.curv.map(k=>Math.min(vmax,Math.sqrt(lat/Math.max(Math.abs(k),1e-4))));
  for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){const j=track.closed?(i+1)%n:Math.min(n-1,i+1);v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*brake*6));}
  return v;
}
function at(track,dist,lat){
  const p=track.pts,n=p.length;let d=dist;
  if(track.closed)d=((d%track.len)+track.len)%track.len;else d=clamp(d,0,track.len-.01);
  let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi+1)>>1;if(track.s[m]<=d)lo=m;else hi=m-1;}
  const a=p[lo],b=p[track.closed?(lo+1)%n:Math.min(n-1,lo+1)],seg=Math.hypot(b.x-a.x,b.z-a.z)||1,f=(d-track.s[lo])/seg;
  const h=Math.atan2(b.x-a.x,b.z-a.z)||0;
  return {x:a.x+(b.x-a.x)*f+Math.cos(h)*lat,z:a.z+(b.z-a.z)*f-Math.sin(h)*lat,y:a.y+(b.y-a.y)*f,h,i:lo};
}
const LEVELS=[{lat:.66,power:.82,name:'Beginner'},{lat:.84,power:.93,name:'Professional'},{lat:1.0,power:1.02,name:'Expert'}];
function driver(track,spec,level,dist,lat,skill){
  const L=LEVELS[level];
  const vmax=spec.top/3.6;
  return {track,spec,level,dist,lat,v:0,vmax,prof:profile(track,spec.grip*9.81*L.lat*skill,spec.grip*9.81*.8*L.lat,vmax),
    power:spec.hp*745*.8*L.power*skill,launch:spec.grip*9.81*(spec.drive==='AWD'?.95:.7)*L.power,x:0,z:0,y:0,h:0,finish:0,off:0,react:.15+Math.random()*.3+(2-level)*.1};
}
// others = [{dist,lat,v,who}]
function step(d,dt,others,playerGapAdapt,gripK,clock){
  const t=d.track,n=t.pts.length;const here=at(t,d.dist,0);
  if(clock<d.react)return place(d,dt);
  const look=here.i+Math.floor(d.v*.12);
  let target=d.prof[t.closed?look%n:Math.min(n-1,look)]*Math.sqrt(gripK)*playerGapAdapt;
  let want=t.line[here.i];
  for(const o of others){ if(o.who===d)continue;
    let gap=o.dist-d.dist;if(t.closed){gap=((gap%t.len)+t.len*1.5)%t.len-t.len/2;}
    const side=o.lat-d.lat;
    if(gap>0&&gap<10+d.v*.35){ if(Math.abs(side)<2.6){ want=o.lat+(o.lat>0?-3.6:3.6); if(gap<8)target=Math.min(target,o.v+(gap-5)); } } // overtake
    else if(gap<0&&gap>-14&&o.v>d.v&&Math.abs(t.curv[here.i])<.006&&d.level>0) want=want+(o.lat-want)*(d.level===2?.6:.35); // defend
    if(Math.abs(gap)<5&&Math.abs(side)<2.4) want=d.lat-Math.sign(side||1)*1.5; // avoid contact
  }
  const lim=t.w/2-1.6;want=clamp(want,-lim,lim);
  d.lat+=clamp(want-d.lat,-4.5*dt,4.5*dt);
  const acc=Math.min(d.launch*gripK,d.power/(d.spec.mass*Math.max(6,d.v)))-d.v*d.v*(d.power/(d.spec.mass*d.vmax**3));
  if(d.v<target)d.v=Math.min(target,d.v+acc*dt);else d.v=Math.max(target,d.v-d.spec.grip*9.81*.95*gripK*dt);
  d.v=Math.max(0,d.v);d.dist+=d.v*dt;
  return place(d,dt);
}
function place(d,dt){const q=at(d.track,d.dist,d.lat);d.x=q.x;d.z=q.z;d.y=q.y;d.h=q.h;return d;}
return {prep,profile,at,driver,step,place,LEVELS};
})();
