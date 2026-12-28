'use strict';
// On-screen controls for phones and tablets
const Touch=(()=>{
const coarse=matchMedia('(pointer: coarse)').matches;
const root=$('touch'),arrows=$('arrows'),wheel=$('wheel'),replayBar=$('replaybar'),map=$('map');
const on=()=>S.set.touch==='on'||(S.set.touch!=='off'&&coarse);
const held=new Map();
const buzz=ms=>{if(S.set.vibration&&navigator.vibrate)try{navigator.vibrate(ms);}catch(_){}};
const grab=(el,e)=>{e.preventDefault();Sound.start();try{el.setPointerCapture(e.pointerId);}catch(_){}};
// arrow steering: the thumb can slide from one arrow to the other
let arrowId=null;
function arrowAt(x){const r=arrows.getBoundingClientRect(),d=x<r.left+r.width/2?1:-1;touch.dir=d;for(const c of arrows.children)c.classList.toggle('on',+c.dataset.dir===d);}
function arrowEnd(){arrowId=null;touch.dir=0;for(const c of arrows.children)c.classList.remove('on');}
arrows.addEventListener('pointerdown',e=>{grab(arrows,e);arrowId=e.pointerId;buzz(8);arrowAt(e.clientX);});
arrows.addEventListener('pointermove',e=>{if(e.pointerId===arrowId)arrowAt(e.clientX);});
// wheel steering: turn it by dragging around the centre or sideways
let wheelId=null,wheelFrom=0;
function turn(v){touch.steer=-v;wheel.firstElementChild.style.transform=`rotate(${v*110}deg)`;}
function wheelEnd(){wheelId=null;turn(0);wheel.classList.remove('on');}
wheel.addEventListener('pointerdown',e=>{grab(wheel,e);wheelId=e.pointerId;wheelFrom=e.clientX;wheel.classList.add('on');});
wheel.addEventListener('pointermove',e=>{if(e.pointerId===wheelId)turn(clamp((e.clientX-wheelFrom)/(wheel.clientWidth*.55),-1,1));});
for(const t of['pointerup','pointercancel','lostpointercapture']){
  arrows.addEventListener(t,e=>{if(e.pointerId===arrowId)arrowEnd();});
  wheel.addEventListener(t,e=>{if(e.pointerId===wheelId)wheelEnd();});
}
map.addEventListener('pointerdown',e=>{if(on()){e.preventDefault();UI.toggleMap();}});
// landscape: browsers only allow locking the orientation in full screen, after a tap
async function landscape(){
  try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen({navigationUI:'hide'});}catch(_){}
  try{await screen.orientation.lock('landscape');}catch(_){}
}
$('gofull').addEventListener('click',landscape);
document.addEventListener('click',e=>{if(on()&&G.state==='menu'&&e.target.closest('#panel button'))landscape();},true);
// held pedals
for(const b of root.querySelectorAll('[data-hold]')){
  const k=b.dataset.hold;
  const set=v=>{touch[k]=k==='handbrake'?v:v?1:0;b.classList.toggle('on',v);};
  b.addEventListener('pointerdown',e=>{grab(b,e);held.set(b,set);buzz(10);set(true);});
  for(const t of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,()=>set(false));
}
// one-shot buttons reuse the keyboard actions
for(const b of document.querySelectorAll('[data-tap]'))b.addEventListener('pointerdown',e=>{e.preventDefault();buzz(8);const a=b.dataset.tap;if(a==='map')UI.toggleMap();else pressed[S.set.keys[a]]=true;});
function release(){arrowEnd();wheelEnd();for(const set of held.values())set(false);held.clear();}
addEventListener('blur',release);
addEventListener('contextmenu',e=>{if(on()&&e.target.tagName!=='INPUT')e.preventDefault();});
let shown=false;
function sync(){
  const enabled=on(),drive=enabled&&G.state==='drive';
  document.body.classList.toggle('touch',enabled);
  if(drive&&innerHeight>innerWidth){UI.pause();return;} // no driving in portrait
  if(shown&&!drive)release();
  arrows.hidden=S.set.steer==='wheel';wheel.hidden=!arrows.hidden;
  shown=drive;root.hidden=!drive;replayBar.hidden=G.state!=='replay';
  root.classList.toggle('manual',!S.set.auto);
}
return {sync,coarse};
})();
