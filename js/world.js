'use strict';
const World = (()=>{
const T = THREE;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

function relief(x,z){ // ridges and gullies, added away from roads and the base garage
  const m=smooth((-z-640)/330)*(1-smooth((Math.abs(x)-1000)/300))*smooth((Math.hypot(x+440,z+760)-130)/90);if(m<=0)return 0;
  let d=99;near(x,z,(g,q)=>{d=Math.min(d,q-g.w/2);});
  const r=1-Math.abs(Math.sin(x/61+Math.sin(z/47)*1.7));
  return m*smooth((d-9)/30)*(24*r*r+5*Math.sin(x/23+z/31)*Math.sin(z/19)+30*Math.pow(Math.max(0,Math.sin(x/260+1)*Math.sin(z/210)),2));
}
function rawH(x,z){
  let h=0;
  const m=smooth((-z-620)/330)*(1-smooth((Math.abs(x)-1000)/300));
  if(m>0) h+=m*(46+30*Math.sin(x/190)*Math.cos(z/170)+12*Math.sin(x/83+z/97));
  const d=smooth((x-650)/250)*(1-smooth((Math.abs(z)-900)/300));
  if(d>0) h+=d*(5+4.5*Math.sin(x/41+Math.sin(z/70))*Math.sin(z/57));
  if(x<-1500) h-=Math.min(10,(-1500-x)/12);
  return h;
}
const inInlet=(x,z)=>x<-1220&&Math.abs(z-60)<90;

/* ---------- road splines ---------- */
function resample(pts,closed,step){
  const out=[]; const n=pts.length, segs=closed?n:n-1; let carry=0;
  for(let i=0;i<segs;i++){const a=pts[i],b=pts[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let t=carry; while(t<L){out.push([a[0]+(b[0]-a[0])*t/L,a[1]+(b[1]-a[1])*t/L]);t+=step;} carry=t-L;}
  if(!closed) out.push(pts[n-1]);
  return out;
}
function spline(ctrl,closed){
  const c=new T.CatmullRomCurve3(ctrl.map(p=>new T.Vector3(p[0],0,p[1])),closed,'centripetal');
  const d=c.getPoints(ctrl.length*60).map(v=>[v.x,v.z]); if(closed)d.pop();
  return resample(d,closed,6);
}
function rounded(poly,r){ // closed polygon with rounded corners
  const out=[],n=poly.length;
  for(let i=0;i<n;i++){const p=poly[(i+n-1)%n],c=poly[i],q=poly[(i+1)%n];
    const u=(a,b)=>{const L=Math.hypot(a[0]-b[0],a[1]-b[1]);return[(a[0]-b[0])/L,(a[1]-b[1])/L]};
    const A=u(p,c),B=u(q,c),s=[c[0]+A[0]*r,c[1]+A[1]*r],e=[c[0]+B[0]*r,c[1]+B[1]*r];
    for(let k=0;k<=10;k++){const t=k/10,m=1-t;out.push([m*m*s[0]+2*m*t*c[0]+t*t*e[0],m*m*s[1]+2*m*t*c[1]+t*t*e[1]]);}
  }
  return resample(out,true,6);
}

const roads=[]; const grid=new Map(), CELL=40;
function addRoad(xz,opt){
  const o=Object.assign({w:14,closed:false,kind:'road'},opt);
  let y=xz.map(p=>rawH(p[0],p[1])); const n=y.length;
  for(let pass=0;pass<3;pass++){const s=y.slice();for(let i=0;i<n;i++){let a=0,c=0;for(let k=-7;k<=7;k++){let j=i+k;if(o.closed)j=(j+n)%n;else j=clamp(j,0,n-1);a+=s[j];c++;}y[i]=a/c;}}
  o.pts=xz.map((p,i)=>({x:p[0],z:p[1],y:inInlet(p[0],p[1])?Math.max(y[i],3.5*smooth((90-Math.abs(p[1]-60))/45)):y[i]}));
  roads.push(o);
  const segs=o.closed?n:n-1;
  for(let i=0;i<segs;i++){const a=o.pts[i],b=o.pts[(i+1)%n],s={a,b,w:o.w,kind:o.kind,r:o};
    const k=Math.floor((a.x+b.x)/2/CELL)+','+Math.floor((a.z+b.z)/2/CELL); if(!grid.has(k))grid.set(k,[]); grid.get(k).push(s);}
  return o;
}
const hit={d:1e9,y:0,w:0,kind:null};
function nearestRoad(x,z){
  hit.d=1e9;hit.kind=null; const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL); let best=1e9;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const l=grid.get((cx+i)+','+(cz+j)); if(!l)continue;
    for(const s of l){const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,t=clamp(((x-s.a.x)*dx+(z-s.a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const d=Math.hypot(x-s.a.x-dx*t,z-s.a.z-dz*t), edge=d-s.w/2;
      if(edge<best){best=edge;hit.d=d;hit.y=s.a.y+(s.b.y-s.a.y)*t;hit.w=s.w;hit.kind=s.kind;}}}
  return hit;
}
const onWalk=(x,z)=>{if(Math.abs(x)>=352||Math.abs(z)>=352)return false;const a=(x+360)%120,b=(z+360)%120;return a>8&&a<112&&b>8&&b<112;};
function ground(x,z){const g=ground0(x,z);for(const q of garages){const l=toLocal(q,x,z);if(Math.abs(l.x)<8.5&&l.z>-7.5&&l.z<12.5){g.y=q.y;g.surf='pave';return g;}}if(g.surf!=='road'&&onWalk(x,z)&&g.y<.2)g.y=.2;return g;}
function ground0(x,z){
  const r=nearestRoad(x,z);
  if(r.kind){const e=r.d-r.w/2; if(e<=1) return {y:r.y,surf:'road'};
    const t=smooth((e-1)/5), h=meshY(x,z); return {y:r.y+(h-r.y)*t,surf:surfAt(x,z)};}
  return {y:meshY(x,z),surf:surfAt(x,z)};
}
let HF=null;
function meshY(x,z){ // height of the terrain triangle that is actually drawn
  if(!HF)return rawH(x,z);
  const fx=clamp((x+1900)/10,0,379.999),fz=clamp((z+1900)/10,0,379.999),i=fx|0,j=fz|0,u=fx-i,v=fz-j,k=j*381+i;
  const a=HF[k],b=HF[k+381],c=HF[k+382],d=HF[k+1];
  return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
}
function near(x,z,fn){const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const s of grid.get((cx+i)+','+(cz+j))||[]){const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,L=dx*dx+dz*dz||1,t=clamp(((x-s.a.x)*dx+(z-s.a.z)*dz)/L,0,1);
    fn(s,Math.hypot(x-s.a.x-dx*t,z-s.a.z-dz*t),s.a.y+(s.b.y-s.a.y)*t,dx/Math.sqrt(L),dz/Math.sqrt(L));}}
const audit={before:0,after:0};
function penetrations(fix){let n=0;for(const r of roads){if(r.lake)continue;r.pts.forEach((p,i)=>{const q=r.pts[i+1]||p;
    for(const t of[0,.5]){const x=p.x+(q.x-p.x)*t,z=p.z+(q.z-p.z)*t,y=p.y+(q.y-p.y)*t,L=Math.hypot(q.x-p.x,q.z-p.z)||1,nx=(q.z-p.z)/L,nz=-(q.x-p.x)/L;if(inInlet(x,z))continue;
      for(const k of[-.55,-.25,0,.25,.55]){const ex=x+nx*k*r.w,ez=z+nz*k*r.w,over=meshY(ex,ez)-(y-.03);if(over>0){n++;if(fix)fix(ex,ez,over);}}}});}return n;}
function surfAt(x,z){
  if(Math.abs(x)<385&&Math.abs(z)<385) return 'pave';
  if(x>620&&Math.abs(z)<1000) return 'sand';
  if(x<-1500) return 'water';
  return 'grass';
}
function region(x,z){
  if(Math.abs(x)<450&&Math.abs(z)<450)return 'Velocity City';
  if(z<-620&&Math.abs(x)<1150)return 'Serpent Mountains';
  if(x<-950)return 'Azure Coast';
  if(x>650&&Math.abs(z)<950)return 'Ember Desert';
  if(z>720)return 'Apex International';
  return 'Open Country';
}

/* ---------- tracks ---------- */
const tracks={};
function addTrack(id,name,road){tracks[id]={id,name,pts:road.pts,closed:road.closed,w:road.w};}
function defineRoads(){
  addTrack('apex','Apex International Circuit',addRoad(spline([[-250,900],[150,900],[380,930],[420,1040],[320,1110],[200,1060],[100,1130],[180,1240],[360,1220],[440,1310],[330,1400],[0,1380],[-180,1300],[-300,1360],[-430,1280],[-380,1150],[-240,1120],[-200,1030],[-360,990],[-380,920]],true),{closed:true,w:18,kind:'circuit'}));
  addTrack('city','Neon Streets',addRoad(rounded([[-360,-240],[0,-240],[0,-360],[360,-360],[360,0],[240,0],[240,360],[-120,360],[-120,120],[-360,120]],28),{closed:true,w:16,kind:'city'}));
  addTrack('pass','Serpent Pass',addRoad(spline([[-520,-760],[-330,-860],[-420,-980],[-250,-1010],[-160,-900],[-20,-960],[-110,-1100],[-330,-1150],[-360,-1270],[-100,-1300],[150,-1220],[90,-1090],[200,-1000],[330,-1110],[460,-1220],[620,-1120],[500,-980],[600,-850],[420,-760],[180,-800],[-100,-720],[-330,-700]],true),{closed:true,w:13}));
  addTrack('dunes','Dune Run',addRoad(spline([[760,-420],[1000,-520],[1270,-430],[1330,-200],[1150,-80],[1300,120],[1420,360],[1250,540],[1000,470],[880,620],[700,500],[820,270],[720,80],[840,-130]],true),{closed:true,w:14}));
  addTrack('coast','Azure Coast Highway',addRoad(spline([[-1180,-820],[-1330,-620],[-1390,-380],[-1340,-150],[-1370,60],[-1340,260],[-1420,480],[-1350,720],[-1150,900],[-900,980]],false),{w:18}));
  const ring=spline([[-1180,-820],[-800,-860],[-520,-760],[-100,-640],[420,-760],[760,-640],[760,-420],[720,80],[700,500],[650,820],[380,930],[0,780],[-500,840],[-900,980],[-1060,640],[-960,200],[-1040,-300]],true);
  addTrack('tour','Grand Tour',addRoad(ring,{closed:true,w:16}));
  // spurs and city grid
  for(const p of [[[0,-360],[10,-500],[-100,-640]],[[360,0],[540,20],[720,80]],[[-360,0],[-660,-20],[-960,200]],[[0,360],[-20,540],[0,780]],[[0,780],[-60,880],[-100,900]],[[-1340,-150],[-1200,-240],[-1040,-300]],[[-500,840],[-420,900],[-380,920]]]) addRoad(spline(p,false),{w:14});
  for(let v=-360;v<=360;v+=120){ addRoad(resample([[v,-360],[v,360]],false,6),{w:14,kind:'city'}); addRoad(resample([[-360,v],[360,v]],false,6),{w:14,kind:'city'}); }
  tracks.drag={id:'drag',name:'Desert Drag Strip',closed:false,w:20,pts:addRoad(resample([[950,780],[950,1380]],false,6),{w:20,kind:'circuit'}).pts};
  addRoad(spline([[650,820],[800,790],[950,780]],false),{w:12});
  for(const [w,p] of[[10,[[-660,-20],[-665,150],[-680,300],[-680,420],[-680,540]]],[9,[[-785,420],[-680,420],[-575,420]]],[10,[[-660,-20],[-700,-180],[-700,-300],[-700,-360],[-700,-430]]],
    [10,[[-900,980],[-860,1100],[-790,1180],[-750,1200]]],[10,[[950,1380],[955,1450],[1030,1485],[1150,1485],[1260,1485]]],[10,[[540,20],[515,160],[520,300],[525,430],[470,520]]],
    [9,[[-250,900],[-210,916],[-170,921],[60,921],[100,916],[150,900]]],[9,[[-210,916],[-228,945],[-210,961],[0,961],[100,961],[125,940],[100,916]]]])addRoad(spline(p,false),{w});
  addRoad(resample([[521,370],[662,370]],false,4),{w:9}).lake=true;
  // roads that meet share one height, so junctions have no steps
  for(let j=1;j<roads.length;j++)for(const p of roads[j].pts){let best=50,y=0;
    for(let i=0;i<j;i++)for(const q of roads[i].pts){const d=Math.abs(p.x-q.x)+Math.abs(p.z-q.z)<70?Math.hypot(p.x-q.x,p.z-q.z):99;if(d<best){best=d;y=q.y;}}
    if(best<50)p.y+=(y-p.y)*(1-smooth((best-10)/40));}
  for(const p of roads.find(r=>r.lake).pts)p.y=p.x>530&&p.x<650?3.2*Math.sin(Math.PI*(p.x-530)/120):0;
}

/* ---------- textures ---------- */
function canvasTex(w,h,draw,repeat){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t;
}
const noise=(g,w,h,base,amp,n)=>{g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<n;i++){const v=rnd()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${rnd()*amp})`;g.fillRect(rnd()*w,rnd()*h,2,2);}};

const colliders={boxes:new Map(),circles:new Map()};
function put(map,x,z,o){const k=Math.floor(x/CELL)+','+Math.floor(z/CELL);if(!map.has(k))map.set(k,[]);map.get(k).push(o);}
const mats={};
const dummy=new T.Object3D(), col=new T.Color();
function inst(scene,geo,mat,list,shadow){
  const m=new T.InstancedMesh(geo,mat,list.length);
  list.forEach((o,i)=>{dummy.position.set(o.x,o.y,o.z);dummy.rotation.set(o.rx||0,o.ry||0,o.rz||0);dummy.scale.set(o.sx||1,o.sy||1,o.sz||1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(o.c!==undefined)m.setColorAt(i,col.set(o.c));});
  m.castShadow=!!shadow;m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);return m;
}
const clearOfRoad=(x,z,m)=>{if(places.some(p=>Math.hypot(x-p.x,z-p.z)<p.r))return false;if(garages.some(g=>Math.hypot(x-g.x,z-g.z)<22))return false;const r=nearestRoad(x,z);return !r.kind||r.d>r.w/2+m;};

function buildTerrain(scene){
  const size=3800,seg=380,g=new T.PlaneGeometry(size,size,seg,seg);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,cols=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);let y;
    const r=nearestRoad(x,z),raw=rawH(x,z);
    if(r.kind){const e=r.d-r.w/2,t=smooth((e-9)/24);let low=r.y;near(x,z,(s,d,sy)=>{if(d<s.w/2+9&&sy<low)low=sy;});y=(low-.3)*(1-t)+raw*t;}else y=raw;
    if(inInlet(x,z))y=-6;else if(Math.hypot(x-590,z-370)<44)y=-1.5;
    y+=relief(x,z)+hills(x,z);
    p.setY(i,y);
    const s=surfAt(x,z);
    if(z<-640&&y>2){const steep=Math.hypot(meshY0(x+8,z)-meshY0(x-8,z),meshY0(x,z+8)-meshY0(x,z-8))/16,n=Math.sin(x/13+z/29)*Math.sin(z/11);
      col.set(y+n*9>98?'#e8edf2':steep>.55?(Math.sin(y/3.5)>0?'#7d7468':'#655e55'):y+n*8>66?'#8b8274':n>.35?'#56703a':n<-.45?'#6e6141':'#3f6b35');}
    else if(y<-.8)col.set('#8d7f5c');else if(s==='pave')col.set('#4a4d52');else if(s==='sand')col.set('#c9a262');
    else if(x<-1390)col.set('#e3cf98');else if(z<-700&&y>62)col.set('#77736c');else col.set('#3f6b35');
    col.offsetHSL(0,0,(rnd()-.5)*.05);cols.set([col.r,col.g,col.b],i*3);}
  HF=new Float32Array(p.count);for(let i=0;i<p.count;i++)HF[i]=p.getY(i);
  audit.before=penetrations();
  // lower any ground vertex that lets the terrain poke through a road
  for(let pass=0;pass<6;pass++)penetrations((x,z,over)=>{const i=clamp((x+1900)/10|0,0,379),j=clamp((z+1900)/10|0,0,379);for(const k of[j*381+i,j*381+i+1,(j+1)*381+i,(j+1)*381+i+1])HF[k]-=over*.7;});
  audit.after=penetrations();for(let i=0;i<p.count;i++)p.setY(i,HF[i]);
  g.setAttribute('color',new T.BufferAttribute(cols,3));g.computeVertexNormals();
  for(let i=0;i<2600*4;i++)rnd(); // keeps the random sequence, so scenery stays where it was
  // gentle large-scale colour patches, to hide texture tiling
  const patch=Tex.fbm(64,3),colA=g.attributes.color;
  for(let i=0;i<p.count;i++){const k=1+(patch(p.getX(i)/size+.5,p.getZ(i)/size+.5)-.5)*.7;colA.setXYZ(i,colA.getX(i)*k,colA.getY(i)*k,colA.getZ(i)*k*.96);}
  // sort triangles into grass / sand / paving / rock
  const src=g.index.array,lists=[[],[],[],[]];
  for(let t=0;t<src.length;t+=3){const a=src[t],b=src[t+1],c=src[t+2];
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3,s=surfAt(x,z);
    lists[s==='pave'?2:(s==='sand'||y<-.8||x<-1390)?1:(z<-700&&y>52)?3:0].push(a,b,c);}
  g.setIndex(lists.flat());let at=0;lists.forEach((l,i)=>{g.addGroup(at,l.length,i);at+=l.length;});
  // [texture, metres per tile, bump strength, brightness]
  const ms=[['grass',7,1,1.35],['sand',11,.35,1.1],['paving',12,.5,1.3],['rock',26,1,1.2]].map(([n,m,k,br])=>{
    const mat=Tex.use(new T.MeshStandardMaterial({vertexColors:true,roughness:1}),n,size/m,size/m,k);mat.color.setScalar(br);return mat;});
  const m=new T.Mesh(g,ms);m.receiveShadow=true;scene.add(m);
}
function ribbon(pts,closed,off,w,lift,vScale){
  const n=pts.length,pos=[],uv=[],idx=[];let len=0;const count=closed?n+1:n;
  for(let k=0;k<count;k++){const i=k%n,a=pts[closed?(i+n-1)%n:Math.max(0,i-1)],b=pts[closed?(i+1)%n:Math.min(n-1,i+1)],p=pts[i];
    let dx=b.x-a.x,dz=b.z-a.z;const L=Math.hypot(dx,dz)||1;dx/=L;dz/=L;const nx=dz,nz=-dx;
    if(k){const q=pts[(k-1)%n];len+=Math.hypot(p.x-q.x,p.z-q.z);}
    pos.push(p.x+nx*(off-w/2),p.y+lift,p.z+nz*(off-w/2),p.x+nx*(off+w/2),p.y+lift,p.z+nz*(off+w/2));
    uv.push(0,len/vScale,1,len/vScale);
    if(k){const v=k*2;idx.push(v-2,v,v-1,v-1,v,v+1);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildRoads(scene){
  for(let i=0;i<18000*4;i++)rnd();
  mats.road=Tex.use(new T.MeshStandardMaterial({roughness:.85,metalness:0,side:T.DoubleSide}),'road',1,1,.35);
  Night.wear(mats.road,'WEAR_ROAD');
  mats.race=Tex.use(new T.MeshStandardMaterial({roughness:.8,side:T.DoubleSide}),'race',1,1,.45);
  Night.wear(mats.race,'WEAR_ROAD');
  const curbM=Tex.use(new T.MeshStandardMaterial({roughness:.7,side:T.DoubleSide}),'curb');
  const rail=new T.MeshStandardMaterial({color:'#aab2bd',metalness:.7,roughness:.35,side:T.DoubleSide});
  const plain=Tex.use(new T.MeshStandardMaterial({roughness:.85,side:T.DoubleSide}),'plain',1,1,.35);
  Night.wear(plain,'WEAR_ROAD');
  roads.forEach((r,ri)=>{const g=ribbon(r.pts,r.closed,0,r.w,.06,12),src=g.index.array,p=g.attributes.position,own=[],over=[],dup=[];
    for(let k=0;k*6<src.length;k++){let o=false,d2=false;
      for(const v of[k*2,k*2+2]){const lx=p.getX(v),lz=p.getZ(v),rx=p.getX(v+1),rz=p.getZ(v+1),mx=(lx+rx)/2,mz=(lz+rz)/2,dx=rz-lz,dz=lx-rx,L=Math.hypot(dx,dz)||1;
        for(const [x,z] of[[lx,lz],[mx,mz],[rx,rz]])near(x,z,(s,d,y,ux,uz)=>{if(s.r===r)return;const same=Math.abs(ux*dx+uz*dz)/L>.96;
          if(same&&x===mx&&z===mz&&d<2.5){if(roads.indexOf(s.r)<ri)d2=true;}else if(d<s.w/2-.3&&!(same&&near0(mx,mz,s.r)))o=true;});}
      (d2?dup:o?over:own).push(...src.slice(k*6,k*6+6));}
    const flat=g.clone(),uv=flat.attributes.uv;for(let v=0;v<uv.count;v++)uv.setXY(v,p.getX(v)/r.w,p.getZ(v)/12);
    for(const [geo,list,mat,dy] of[[g,own,r.kind==='circuit'?mats.race:mats.road,0],[flat,over,plain,0],[flat.clone(),dup,plain,-.035]]){if(!list.length)continue;geo.setIndex(list);const m=new T.Mesh(geo,mat);m.position.y=dy;m.receiveShadow=true;scene.add(m);}
    if(r.kind==='circuit')for(const s of[-1,1])scene.add(new T.Mesh(ribbon(r.pts,r.closed,s*(r.w/2+.6),1.2,.1,6),curbM));});
  buildBridge(scene);buildGuards(scene);
}
function near0(x,z,road){let hit=false;near(x,z,(s,d)=>{if(s.r===road&&d<2.5)hit=true;});return hit;}
function buildGuards(scene){ // steel guard rails along the mountain roads
  const steel=new T.MeshStandardMaterial({color:'#c3c9d1',metalness:.75,roughness:.35,side:T.DoubleSide}),posts=[],refl=[];
  for(const r of roads)for(const side of[-1,1]){let run=[];
    const flush=()=>{railRun(scene,run,side*(r.w/2+1.2),steel,posts);run=[];};
    r.pts.forEach((p,i)=>{const a=r.pts[Math.max(0,i-1)],b=r.pts[Math.min(r.pts.length-1,i+1)],L=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=(b.z-a.z)/L,nz=-(b.x-a.x)/L,o=side*(r.w/2+1.2),x=p.x+nx*o,z=p.z+nz*o;
      let blocked=!(p.z<-660&&Math.abs(p.x)<1150);near(x,z,(s,d)=>{if(s.r!==r&&d<s.w/2+1.5)blocked=true;});
      if(blocked){flush();return;}
      run.push(p);if(i%3===0)refl.push({x,y:p.y+1.12,z,sx:.2,sy:.16,sz:.2});
      for(const q of[p,{x:(p.x+b.x)/2,z:(p.z+b.z)/2}]){const cx=q.x+nx*o,cz=q.z+nz*o;put(colliders.circles,cx,cz,{x:cx,z:cz,r:.8});}});
    flush();}
  const box=new T.BoxGeometry(1,1,1);inst(scene,box,steel,posts,true);inst(scene,box,new T.MeshBasicMaterial({color:'#ffb020'}),refl);
}
function buildBridge(scene){
  const stone=Tex.tiled(Tex.use(new T.MeshStandardMaterial({color:'#c3c4c2',roughness:.85}),'concrete'),6);
  const steel=new T.MeshStandardMaterial({color:'#c8472f',metalness:.5,roughness:.45,side:T.DoubleSide});
  const deck=[],piers=[],caps=[],posts=[];
  for(const r of roads){const span=r.pts.filter(p=>inInlet(p.x,p.z));if(span.length<2)continue;
    span.forEach((p,i)=>{const q=span[Math.min(i+1,span.length-1)],o=span[Math.max(0,i-1)],a=Math.atan2(q.x-o.x,q.z-o.z);
      deck.push({x:p.x,y:p.y-.75,z:p.z,ry:a,sx:r.w+1.8,sy:1.3,sz:6.4});
      if(i%5===2){const h=p.y+7;piers.push({x:p.x,y:p.y-1.4-h/2,z:p.z,ry:a,sx:r.w*.22,sy:h,sz:1.6});caps.push({x:p.x,y:p.y-1.9,z:p.z,ry:a,sx:r.w+.6,sy:1,sz:2.6});}
      for(const s of[-1,1]){const x=p.x+Math.cos(a)*s*(r.w/2+.5),z=p.z-Math.sin(a)*s*(r.w/2+.5);posts.push({x,y:p.y+.65,z,ry:a,sx:.3,sy:1.3,sz:.3});put(colliders.circles,x,z,{x,z,r:1});}});
    for(const s of[-1,1])for(const [lift,w] of[[1.3,.4],[.75,.2],[.15,.9]])scene.add(new T.Mesh(ribbon(span,false,s*(r.w/2+.5),w,lift,6),steel));
  }
  if(!deck.length)return;const box=new T.BoxGeometry(1,1,1),bars=[],lamps=[];
  posts.forEach((o,i)=>{for(let k=-2;k<=2;k++)bars.push({x:o.x+Math.sin(o.ry)*k,y:o.y,z:o.z+Math.cos(o.ry)*k,sx:.09,sy:1.25,sz:.09});lamps.push({x:o.x,y:o.y+.78,z:o.z,sx:.45,sy:.28,sz:.45});});
  inst(scene,box,steel,bars,true);inst(scene,box,new T.MeshBasicMaterial({color:'#ffe9b0'}),lamps);
  inst(scene,box,stone,deck,true);inst(scene,new T.CylinderGeometry(.5,.6,1,16),stone,piers,true);inst(scene,box,stone,caps,true);inst(scene,box,steel,posts,true);
}
function buildSea(scene){
  const mat=new T.MeshStandardMaterial({color:'#0b5f7c',roughness:.12,metalness:.35,transparent:true,opacity:.92});
  const time={value:0};mats.seaTime=time;mats.seaMat=mat;
  mat.onBeforeCompile=sh=>{sh.uniforms.uT=time;
    sh.vertexShader='varying vec3 vW;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='uniform float uT;varying vec3 vW;\n'+sh.fragmentShader
     .replace('#include <color_fragment>','#include <color_fragment>\nfloat shallow=smoothstep(-1700.,-1400.,vW.x);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04,.36,.38),shallow);')
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 g=vec2(0.);vec2 d=vec2(1.,.3);float f=.11,a=.11;
      for(int i=0;i<5;i++){vec2 k=normalize(d);g+=k*a*cos(dot(k,vW.xz)*f+uT*sqrt(9.8*f));d=vec2(d.x*.3-d.y*.95,d.x*.95+d.y*.3);f*=1.8;a*=.72;}
      g*=1./(1.+length(vViewPosition)*.004);
      normal=normalize((viewMatrix*vec4(-g.x,1.,-g.y,0.)).xyz);`);};
  const sea=new T.Mesh(new T.PlaneGeometry(2600,3800),mat);sea.rotation.x=-Math.PI/2;sea.position.set(-2520,-1.2,0);sea.receiveShadow=true;scene.add(sea);
}
/* ---------- drive-in garages ---------- */
const garages=[];
function findGarages(){
  const flat=(x,z)=>{let lo=1e9,hi=-1e9;for(let i=-12;i<=12;i+=6)for(let j=-12;j<=12;j+=6){const h=meshY(x+i,z+j);lo=Math.min(lo,h);hi=Math.max(hi,h);}return{lo,hi};};
  const roadAt=(x,z)=>{let b=null,bd=1e9;for(const r of roads)for(const p of r.pts){const d=Math.hypot(p.x-x,p.z-z);if(d<bd){bd=d;b={x:p.x,z:p.z,y:p.y,w:r.w,d};}}return b;};
  const add=(name,x,z,road)=>{const h=flat(x,z);garages.push({name,x,z,road,y:Math.max(.26,h.hi+.06),yaw:Math.atan2(road.x-x,road.z-z)});};
  add('City Central',60,88,{x:60,z:120,y:0,w:14});
  for(const [name,ax,az] of[['Azure Coast',-1240,-430],['Ember Desert',870,-40],['Serpent Base',-440,-690],['Apex Paddock',260,780],['Westfield Homes',-610,300],['Ironworks Tuning',-750,-250],['Drift Works',-680,1180],['Southfield Motors',1020,1440],['Lakeside Retreat',470,250]]){
    search:for(let rad=0;rad<=200;rad+=10)for(let a=0;a<6.28;a+=.4){const x=ax+Math.cos(a)*rad,z=az+Math.sin(a)*rad,r=roadAt(x,z),h=flat(x,z);
      if(r.d>r.w/2+17&&r.d<r.w/2+40&&h.hi-h.lo<1.2){add(name,x,z,r);break search;}}}
}
const toLocal=(g,x,z)=>{const s=Math.sin(g.yaw),c=Math.cos(g.yaw),dx=x-g.x,dz=z-g.z;return{x:dx*c-dz*s,z:dx*s+dz*c};};
function garageAt(x,z){return garages.find(g=>{const l=toLocal(g,x,z);return Math.abs(l.x)<6&&l.z>-6&&l.z<5;})||null;}
function buildGarages(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8},o)),lit=(c,k=.35)=>M(c,{emissive:c,emissiveIntensity:k});
  const tex=(w,h,draw,rx=1,ry=1)=>{const t=canvasTex(w,h,draw,true);t.repeat.set(rx,ry);return t;};
  const blocks=(rx,ry)=>tex(256,256,c=>{c.fillStyle='#55595c';c.fillRect(0,0,256,256);for(let r=0;r<8;r++)for(let k=-1;k<4;k++){const v=118+((r*7+k*13+40)%5)*9;c.fillStyle=`rgb(${v},${v+3},${v+4})`;c.fillRect(k*64+(r%2)*32+2,r*32+2,60,28);}},rx,ry);
  const map=(t,k)=>new T.MeshStandardMaterial({map:t,roughness:.9,emissive:'#ffffff',emissiveMap:t,emissiveIntensity:k});
  const stone=Tex.tiled(Tex.use(M('#bdb6a8'),'concrete'),4),dark=Tex.tiled(Tex.use(M('#4b4a4c'),'concrete'),5),apron=Tex.tiled(Tex.use(M('#77797b'),'concrete'),6);
  const inner=map(blocks(5,2),.3),sideIn=map(blocks(4,2),.22),brick=map(blocks(6,3),.05);
  const glass=M('#1d2b36',{metalness:.85,roughness:.12}),frame=M('#20242a',{metalness:.5}),door=M('#e4e6e8',{roughness:.45,metalness:.3}),yellow=lit('#f4c20d'),black=M('#111214'),red=lit('#b3271e',.25),lamp=new T.MeshBasicMaterial({color:'#fff6d8'}),box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,14);
  const signTex=canvasTex(768,192,c=>{c.fillStyle='#101113';c.fillRect(0,0,768,192);c.fillStyle='#f4c20d';c.fillRect(24,24,350,144);c.font='italic 900 112px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#101113';c.fillText('CAR',199,102,320);c.fillStyle='#f4c20d';c.fillText('GARAGE',565,102,350);});
  const flagTex=canvasTex(128,384,c=>{c.fillStyle='#f4c20d';c.fillRect(0,0,128,384);c.fillStyle='#111';c.beginPath();c.moveTo(0,150);c.lineTo(128,250);c.lineTo(128,305);c.lineTo(0,205);c.fill();c.fillStyle='#fff';c.beginPath();c.moveTo(0,205);c.lineTo(128,305);c.lineTo(128,325);c.lineTo(0,225);c.fill();
    c.fillStyle='#111';c.beginPath();c.moveTo(30,95);c.lineTo(44,62);c.lineTo(86,62);c.lineTo(100,95);c.lineTo(108,100);c.lineTo(108,122);c.lineTo(22,122);c.lineTo(22,100);c.fill();c.fillRect(28,120,18,14);c.fillRect(84,120,18,14);});
  const leaf=new T.Shape();leaf.moveTo(0,0);leaf.lineTo(0,5);leaf.quadraticCurveTo(.1,6.1,.9,5.3);leaf.quadraticCurveTo(1.7,4,1.2,2.4);leaf.lineTo(0,0);
  const flagGeo=new T.ShapeGeometry(leaf,16),fp=flagGeo.attributes.position,fu=flagGeo.attributes.uv;for(let i=0;i<fp.count;i++)fu.setXY(i,fp.getX(i)/1.4,fp.getY(i)/5.8);
  const LOOK={'Westfield Homes':['#d8c3a5','#a9563f',false],'Ironworks Tuning':['#7d848c','#c8642b',false],'Drift Works':['#3b3f46','#d62f45',false],'Southfield Motors':['#e8e6e0','#1f6fd1',true],'Lakeside Retreat':['#9a6b45','#3f7a4f',false],'Serpent Base':['#8a6a4d','#e0a526',false],'Apex Paddock':['#d5d8dc','#d62f45',true]};
  for(const g of garages){const [wallC,accentC,tall]=LOOK[g.name]||['#bdb6a8','#f4c20d',true],stone=Tex.tiled(Tex.use(M(wallC),'concrete'),4),yellow=lit(accentC),G0=new T.Group();G0.position.set(g.x,g.y,g.z);G0.rotation.y=g.yaw;scene.add(G0);
    const add=(geo,m,x,y,z,sx,sy,sz)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;G0.add(o);return o;};
    const b=(x,y,z,sx,sy,sz,m)=>add(box,m,x,y,z,sx,sy,sz);
    // floor, apron and interior shell
    b(0,-1,0,17,2,15,dark);b(0,-1,10,17,1.98,5,apron);b(0,3,-7,17,6,.5,inner);for(const s of[-1,1])b(s*8.25,3,0,.5,6,14.5,sideIn);
    b(0,6.2,0,17,.4,14.6,dark);
    for(const z of[-3.5,1,5]){b(0,5.9,z,7,.08,.35,lamp);b(0,5.75,z-1.6,16,.16,.16,red);}
    // ramp at the back, pillars and pipes
    const ramp=b(-1.5,.55,-5.3,6,.2,3.6,apron);ramp.rotation.x=.3;for(const s of[-1,1]){b(-1.5+s*3.2,3,-5.2,.5,6,3.4,sideIn);b(s*4.6,3,-.5,.7,6,.7,stone);b(s*4.6,.6,-.5,.76,1.2,.76,yellow);add(cyl,red,s*7.85,4.6,0,.18,14,.18).rotation.x=Math.PI/2;}
    // floor markings: chevrons on the way in, a yellow bay with a parked car
    for(let k=0;k<4;k++)for(const s of[-1,1]){const m=b(s*.62,.03,9-k*1.5,1.6,.04,.38,yellow);m.rotation.y=s*.6;}
    b(-6.4,.025,-2.6,3.2,.03,6,yellow);b(-6.4,.12,-5.9,3.2,.24,.3,black);
    const ids=Object.keys(CARS).filter(k=>!CARS[k].gone),car=CarModel.build(CARS[ids[(garages.indexOf(g)+2)%ids.length]],CarModel.defaults(CARS[ids[(garages.indexOf(g)+2)%ids.length]]));car.position.set(-6.4,0,-2.6);car.rotation.y=.25;G0.add(car);
    for(let k=0;k<3;k++)add(cyl,black,7.3,.22+k*.42,-5.6,1.2,.38,1.2);b(7.4,.8,-2,1,1.6,2.6,red);b(7.4,1.65,-2,1.1,.1,2.7,door);
    const extra=(x,z,y,i)=>{const c=CARS[Object.keys(CARS).filter(k=>!CARS[k].gone)[i%Object.keys(CARS).filter(k=>!CARS[k].gone).length]],m=CarModel.build(c,CarModel.defaults(c));m.position.set(x,y,z);G0.add(m);};
    if(/Tuning|Works|Serpent|Ember/.test(g.name)){for(const x of[4.6,7.2])for(const z of[-5,-2])b(x,1.5,z,.25,3,.25,yellow);b(5.9,1.9,-3.5,2.6,.15,4.4,frame);extra(5.9,-3.5,2,1);b(-7.5,.9,2.5,1,1.8,4,red);}
    if(/Motors|Paddock|Central/.test(g.name)){extra(6,-3.6,0,3);extra(-2.6,-5,.9,4);b(6,.04,-3.6,3,.05,5.4,door);}
    // front wings: tall glazing between stone columns
    for(const s of[-1,1]){b(s*6.6,2.9,7,3.8,5.8,.3,glass);b(s*6.6,.35,7.2,3.9,.7,.3,stone);
      for(const x of[5.4,6.6,7.8])b(s*x,2.9,7.18,.1,5.8,.1,frame);b(s*6.6,3.9,7.18,3.9,.12,.1,frame);
      for(const x of[4.75,8.55]){b(s*x,.45,7.3,.95,.9,.95,stone);add(cyl,stone,s*x,3.2,7.3,.62,4.8,.62);b(s*x,5.75,7.3,.95,.4,.95,stone);}}
    // header, rolled-up sectional door and upper floors
    b(0,6.45,7.15,18,1.1,.7,stone);b(0,5.75,7.45,9,.35,.2,yellow);
    for(let k=0;k<4;k++){const y=5.45+k*.04,z=7.9+k*.55;b(0,y,z,8.6,.14,.5,door);b(0,y-.09,z,8.6,.04,.06,frame);}
    if(tall){b(0,11,-.2,17.6,8,14.8,brick);b(0,15.2,-.2,18.4,.5,15.6,stone);b(0,7.15,7.35,18.2,.3,.6,stone);
    for(const y of[10.3,13.3])for(let x=-7;x<=7;x+=2.8){b(x,y,7.25,1.7,2,.14,glass);b(x,y-1.1,7.35,2,.18,.3,stone);b(x,y,7.34,.08,2,.06,frame);}
    for(const x of[-8.7,-4.3,4.3,8.7])b(x,11,7.3,.5,8,.3,stone);}else b(0,7.6,-.2,18,1.4,15.2,yellow);
    const sign=new T.Mesh(new T.PlaneGeometry(9,2.25),new T.MeshBasicMaterial({map:signTex}));sign.position.set(0,8.4,7.6);G0.add(sign);
    for(const s of[-1,1]){add(cyl,frame,s*5.6,3,9.6,.1,6,.1);const f=new T.Mesh(flagGeo,new T.MeshBasicMaterial({map:flagTex,side:T.DoubleSide}));f.position.set(s*5.6,.8,9.6);f.scale.x=s;G0.add(f);add(cyl,black,s*5.6,.1,9.6,.8,.2,.8);}
    const sn=Math.sin(g.yaw),cs=Math.cos(g.yaw),solid=(lx,lz,r=.7)=>{const x=g.x+lx*cs+lz*sn,z=g.z-lx*sn+lz*cs;put(colliders.circles,x,z,{x,z,r});};
    for(let z=-7;z<=7;z+=1.4){solid(-8.25,z);solid(8.25,z);}for(let x=-7;x<=7;x+=1.4)solid(x,-7);
    for(const s of[-1,1]){for(const x of[5,6.2,7.4,8.4])solid(s*x,7.1,.6);solid(s*5.6,9.6,.3);solid(s*4.6,-.5,.5);}
    solid(-6.4,-1.6,1.2);solid(-6.4,-3.8,1.2);
    // driveway to the road
    const sx=g.x+sn*12.4,sz=g.z+cs*12.4,L=Math.hypot(g.road.x-sx,g.road.z-sz),k=Math.max(0,1-g.road.w/2/L),path=[];
    for(let i=0;i<=8;i++){const t=i/8,x=sx+(g.road.x-sx)*k*t,z=sz+(g.road.z-sz)*k*t;path.push({x,z,y:Math.max(g.y*(1-t)+g.road.y*t,meshY(x,z))});}
    if(L>5){const d=new T.Mesh(ribbon(path,false,0,9,.05,8),Tex.use(M('#777b83',{side:T.DoubleSide}),'concrete'));d.receiveShadow=true;scene.add(d);}}
}
/* ---------- new destinations ---------- */
const places=[{n:'Westfield Town',x:-680,z:420,r:120},{n:'Ironworks',x:-700,z:-360,r:90},{n:'Drift Park',x:-750,z:1250,r:100},{n:'Southfield Motors',x:1150,z:1520,r:120},{n:'Mirror Lake',x:570,z:360,r:80},{n:'Pine Village',x:-470,z:-800,r:0}];
const meshY0=(x,z)=>rawH(x,z)+relief(x,z);
function buildExtras(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8},o)),box=new T.BoxGeometry(1,1,1),parts=[],stone=[],cables=[];
  // viewpoints: stone terrace, railing, bench and telescope
  for(const v of viewpoints.filter(v=>v.pad)){const y=meshY(v.x,v.z);
    stone.push({x:v.x,y:y-2,z:v.z,sx:16,sy:4.4,sz:12});
    for(let k=-8;k<=8;k+=2)for(const s of[-6,6])parts.push({x:v.x+k,y:y+.8,z:v.z+s,sx:.15,sy:1.2,sz:.15,c:'#3a3f47'});
    for(const s of[-6,6])parts.push({x:v.x,y:y+1.4,z:v.z+s,sx:16,sy:.15,sz:.2,c:'#c9ced6'});
    parts.push({x:v.x-3,y:y+.7,z:v.z,sx:3,sy:.2,sz:.9,c:'#8a6238'},{x:v.x+4,y:y+1,z:v.z-3,sx:.2,sy:1.6,sz:.2,c:'#222222'},{x:v.x+4,y:y+1.9,z:v.z-3.2,sx:.45,sy:.45,sz:1.3,c:'#c0392b'});}
  // arched bridge over Mirror Lake and suspension towers on the coast bridge
  const red=Night.wear(M('#b8301f',{metalness:.35,roughness:.5,side:T.DoubleSide}),'WEAR_PAINT');
  const span=roads.find(r=>r.lake).pts.filter(p=>p.x>538&&p.x<642);
  for(const s of[-1,1]){for(const lift of[1.3,.7])scene.add(new T.Mesh(ribbon(span,false,s*5,.25,lift,6),red));
    span.forEach((p,i)=>{if(i%2)return;const z=p.z+s*5;parts.push({x:p.x,y:p.y+.6,z,sx:.3,sy:1.4,sz:.3,c:'#c8472f'});put(colliders.circles,p.x,z,{x:p.x,z,r:1});
      if(i%6===0){stone.push({x:p.x,y:p.y/2-1,z,sx:1.4,sy:p.y+1.6,sz:1.4});}});}
  for(const p of span)stone.push({x:p.x,y:p.y-.6,z:p.z,sx:6.4,sy:.9,sz:11});
  suspension(scene);
  // stone parapet and timber posts along the mountain drops
  for(const r of roads)r.pts.forEach((p,i)=>{if(p.z>-700||i%2||!r.pts[i+1])return;const q=r.pts[i+1],L=Math.hypot(q.x-p.x,q.z-p.z)||1,a=Math.atan2(q.x-p.x,q.z-p.z);
    for(const s of[-1,1]){const x=p.x+(q.z-p.z)/L*s*(r.w/2+1.9),z=p.z-(q.x-p.x)/L*s*(r.w/2+1.9);let hit=false;near(x,z,(g,d)=>{if(d<g.w/2+1.6)hit=true;});
      if(!hit&&meshY(x+(x-p.x),z+(z-p.z))<p.y-2.5){const base=meshY(x,z)-.6,h=p.y+.55-base;stone.push({x,y:base+h/2,z,ry:a,sx:.7,sy:h,sz:5});}}});
  // dirt off-road trails that follow the ground
  const dirt=Tex.tiled(Tex.use(M('#9a7448',{side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),'concrete'),3);
  for(const t of trails){const pts=spline(t,false).map(p=>({x:p.x,z:p.z,y:meshY(p.x,p.z)+.12}));scene.add(new T.Mesh(ribbon(pts,false,0,5,.05,6),dirt));
    pts.forEach((p,i)=>{if(i%8===0)parts.push({x:p.x+3.5,y:p.y+.6,z:p.z,sx:.25,sy:1.3,sz:.25,c:'#ff8a1f'});});}
  inst(scene,box,M('#ffffff'),parts,true);inst(scene,box,Tex.tiled(Tex.use(M('#aaa69c'),'concrete'),2),stone,true);inst(scene,box,M('#d8dde3',{metalness:.7}),cables,true);
}
const trails=[[[-420,120],[-500,200],[-470,330],[-540,440],[-470,540],[-520,660]],[[430,-240],[540,-330],[500,-470],[610,-520],[560,-600],[420,-590]],[[-960,200],[-1080,330],[-1020,480],[-1120,620],[-1050,760]]];
function buildSites(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.85},o)),box=new T.BoxGeometry(1,1,1),roofG=new T.ConeGeometry(.75,1,4);roofG.rotateY(Math.PI/4);
  const walls=[],roofs=[],wins=[],trims=[],cones=[],parked=[],rocks=[];
  const free=(x,z,m)=>{let ok=!garages.some(g=>Math.hypot(x-g.x,z-g.z)<24);near(x,z,(s,d)=>{if(d<s.w/2+m)ok=false;});return ok;};
  const solid=(x,z,r)=>put(colliders.circles,x,z,{x,z,r});
  const house=(x,z,w,h,d,wall,roof,pitched)=>{if(!free(x,z,Math.max(w,d)*.7))return false;const y=meshY(x,z);
    walls.push({x,y:y+h/2-.3,z,sx:w,sy:h+.6,sz:d,c:wall});
    roofs.push(pitched?{x,y:y+h+1.6,z,sx:w*1.05,sy:3.2,sz:d*1.05,c:roof}:null);if(!pitched)trims.push({x,y:y+h+.3,z,sx:w+.8,sy:.6,sz:d+.8,c:roof});
    for(const s of[-1,1]){for(let k=-w/2+2.2;k<w/2-1;k+=3.4)wins.push({x:x+k,y:y+2.1,z:z+s*(d/2+.06),sx:1.5,sy:1.5,sz:.1});trims.push({x:x+w*.3*s,y:y+1.2,z:z+d/2+.1,sx:1.3,sy:2.4,sz:.1,c:'#5b3a24'});}
    for(let i=-w/2+1;i<=w/2-1;i+=2.5)for(let j=-d/2+1;j<=d/2-1;j+=2.5)solid(x+i,z+j,1.6);return true;};
  const pad=(x,z,sx,sz,c,y=.07)=>{const m=new T.Mesh(new T.PlaneGeometry(sx,sz),Tex.tiled(Tex.use(M(c,{polygonOffset:true,polygonOffsetFactor:-1}),'concrete'),12));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.receiveShadow=true;scene.add(m);};
  const pick=a=>a[rnd()*a.length|0];
  // Westfield: homes and a shopping street
  for(let x=-770;x<=-590;x+=30)for(const z of[345,385,455,495])house(x,z,12,6,10,pick(['#e8d8b8','#c9d8e0','#e6b8a2','#cfe0c4']),pick(['#8c3b2e','#3f4a5a','#6b4a32']),true);
  // Ironworks: warehouses, tanks
  pad(-700,-360,170,130,'#6f7175');const sheds=[];for(const x of[-750,-700,-650])for(const z of[-398,-322])if(house(x,z,32,9,22,pick(['#8d99a3','#a8603f','#6f8579']),'#4a4f57',false))sheds.push([x,z]);
  const tank=new T.CylinderGeometry(6,6,14,20);for(const x of[-775,-622]){const t=new T.Mesh(tank,M('#d5d8da',{metalness:.5}));t.position.set(x,7,-360);t.castShadow=true;scene.add(t);solid(x,-360,6.2);}
  // Southfield: showroom, mart, fuel station, car park
  pad(1150,1530,230,110,'#77797d');house(1085,1560,44,7,20,'#27394d','#d7dbe0',false);house(1150,1562,28,5,16,'#e9e4d6','#c0392b',false);
  trims.push({x:1215,y:5.4,z:1545,sx:30,sy:.8,sz:16,c:'#d62f45'});for(const x of[1203,1227]){trims.push({x,y:2.6,z:1545,sx:.6,sy:5.2,sz:.6,c:'#dfe3e8'});solid(x,1545,.6);trims.push({x,y:.9,z:1551,sx:1,sy:1.8,sz:.7,c:'#d62f45'});solid(x,1551,.8);}
  for(let x=1080;x<=1224;x+=12){trims.push({x:x-6,y:.09,z:1505,sx:.3,sy:.04,sz:9,c:'#f2f2f2'});if(rnd()<.5)parked.push([x,1505]);}
  // Drift Park: asphalt pad, cone slalom and tyre walls
  pad(-750,1250,190,140,'#44464b');for(let i=0;i<10;i++)cones.push({x:-825+i*16,y:.5,z:1250+(i%2?9:-9)});for(let a=0;a<6.28;a+=.33)cones.push({x:-700+Math.cos(a)*24,y:.5,z:1260+Math.sin(a)*24});
  for(let x=-840;x<=-660;x+=4){trims.push({x,y:.6,z:1320,sx:3.6,sy:1.2,sz:1.4,c:x%8?'#1b1c1f':'#d62f45'});solid(x,1320,2);}
  // Mirror Lake with a jetty and picnic tables
  const lake=new T.Mesh(new T.CircleGeometry(50,64),mats.seaMat);lake.rotation.x=-Math.PI/2;lake.position.set(590,.05,370);scene.add(lake);
  for(let a=0;a<6.28;a+=.1){const x=590+Math.cos(a)*49,z=370+Math.sin(a)*49;if(Math.abs(z-370)>9)solid(x,z,2.6);}
  shoreline(scene);industry(scene,sheds);
  trims.push({x:545,y:.4,z:370,sx:18,sy:.3,sz:4,c:'#8a6238'});for(const z of[320,420])for(const x of[560,575])trims.push({x,y:.8,z,sx:3,sy:.25,sz:1.6,c:'#8a6238'});
  // Pine Village cabins beside Serpent Pass, plus rock outcrops on the slopes
  const pass=tracks.pass.pts;for(let i=2;i<60;i+=6){const a=pass[i],b=pass[i+1],L=Math.hypot(b.x-a.x,b.z-a.z)||1,x=a.x+(b.z-a.z)/L*22,z=a.z-(b.x-a.x)/L*22;if(Math.abs(meshY(x+5,z)-meshY(x-5,z))<3)house(x,z,9,4.5,8,'#8a5a36','#3b4a3c',true);}
  for(let i=0;i<5000&&rocks.length<750;i++){const x=(rnd()-.5)*2200,z=-760-rnd()*850,s=Math.hypot(meshY(x+6,z)-meshY(x-6,z),meshY(x,z+6)-meshY(x,z-6));if(s<4.5||!free(x,z,9))continue;const k=2+rnd()*5,y=meshY(x,z);
    rocks.push({x,y,z,sx:k,sy:k*(.5+rnd()),sz:k*.8,ry:rnd()*6,rx:rnd()*.5,c:pick(['#77716a','#8a8279','#625e59'])});if(k>3)solid(x,z,k*.7);}
  inst(scene,box,M('#ffffff'),walls,true);inst(scene,roofG,M('#ffffff',{flatShading:true}),roofs.filter(Boolean),true);inst(scene,box,M('#ffffff'),trims,true);
  inst(scene,box,M('#22384a',{metalness:.7,roughness:.15,emissive:'#14202c'}),wins);inst(scene,new T.ConeGeometry(.45,1,10),M('#ff6a13'),cones,true);
  inst(scene,rockGeo(),M('#ffffff',{flatShading:true}),rocks,true);
  const ids=Object.keys(CARS).filter(k=>!CARS[k].gone);parked.forEach(([x,z],i)=>{const c=CARS[ids[i%ids.length]],car=CarModel.build(c,CarModel.defaults(c));car.position.set(x,.07,z);scene.add(car);solid(x,z,1.8);});
}
/* armco barrier and catch fence around Apex circuit */
function buildBoundary(scene){
  const r=tracks.apex&&roads.find(q=>q.pts===tracks.apex.pts);if(!r)return;const steel=new T.MeshStandardMaterial({color:'#d8dde3',metalness:.7,roughness:.35,side:T.DoubleSide}),posts=[];
  for(const side of[-1,1]){let run=[];const off=side*(r.w/2+7),flush=()=>{if(run.length>1)for(const [lift,w] of[[.9,.35],[.45,.35],[3.2,.08],[2.2,.08]])scene.add(new T.Mesh(ribbon(run,false,off,w,lift,6),steel));run=[];};
    r.pts.forEach((p,i)=>{const a=r.pts[Math.max(0,i-1)],b=r.pts[Math.min(r.pts.length-1,i+1)],L=Math.hypot(b.x-a.x,b.z-a.z)||1,x=p.x+(b.z-a.z)/L*off,z=p.z-(b.x-a.x)/L*off;
      let no=z>840&&z<990&&x>-280&&x<150;near(x,z,(s,d)=>{if(d<s.w/2+2)no=true;});if(no){flush();return;}
      run.push(p);posts.push({x,y:p.y+1.65,z,sx:.14,sy:3.3,sz:.14});solid(x,z);});flush();}
  function solid(x,z){put(colliders.circles,x,z,{x,z,r:2});}
  inst(scene,new T.BoxGeometry(1,1,1),steel,posts,true);
  const wall=[];for(let x=-165;x<=55;x+=4){wall.push({x,y:.55,z:910.5,sx:4,sy:1.1,sz:.6,c:x%8?'#e8e8e8':'#d62f45'});put(colliders.circles,x,910.5,{x,z:910.5,r:1});}
  inst(scene,new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial(),wall,true);
}
/* ---------- road lighting outside the city grid ---------- */
function lightRoads(scene,cityHeads){
  const M=(c,m,r)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:r}),box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.72,1,10);
  const steel=[],dark=[],wood=[],steelBox=[],darkBox=[],heads=[],lens=[],lights=[],placed=[];
  for(const h of cityHeads){const small=h.y<6;lights.push({x:h.x,y:h.y,z:h.z,r:small?11:24,c:'#ffd6a0'});if(!small){darkBox.push({x:h.x,y:h.y+.2,z:h.z,sx:h.sx+.3,sy:.16,sz:h.sz+.3});}}
  for(const r of roads){if(r.kind==='city'||r.w>30)continue;let dist=99,side=1;
    const type=r.kind==='circuit'?'circuit':r.pts[0]&&r.w>=15?'highway':'local';
    for(let i=1;i<r.pts.length;i++){const p=r.pts[i],q=r.pts[i-1];dist+=Math.hypot(p.x-q.x,p.z-q.z);
      const mountain=p.z<-660&&Math.abs(p.x)<1150,gap=type==='circuit'?44:mountain?28:34;if(dist<gap)continue;
      if(Math.abs(p.x)<372&&Math.abs(p.z)<372)continue;
      const L=Math.hypot(p.x-q.x,p.z-q.z)||1,nx=(p.z-q.z)/L,nz=-(p.x-q.x)/L;let ok=null;
      for(const s of[side,-side]){const o=r.w/2+(type==='circuit'?9:2.8),x=p.x+nx*o*s,z=p.z+nz*o*s;let hit=false;near(x,z,(g,d)=>{if(d<g.w/2+1.2)hit=true;});
        if(!hit&&!garages.some(g=>Math.hypot(x-g.x,z-g.z)<16)){ok={x,z,s};break;}}
      if(!ok||placed.some(o=>Math.hypot(o.x-ok.x,o.z-ok.z)<18))continue;
      dist=0;side=-side;placed.push(ok);const {x,z,s}=ok,y=p.y,dx=-nx*s,dz=-nz*s,ry=Math.atan2(dx,dz);
      const H=type==='circuit'?16:type==='highway'?10:mountain?6:8,arm=type==='circuit'?1:type==='highway'?3:mountain?1.3:2,col=type==='circuit'?'#e4edff':mountain?'#ffbf70':type==='highway'?'#ffd08a':'#ffd9a8';
      (mountain?wood:steel).push({x,y:y+H/2,z,sx:mountain?.3:.26,sy:H,sz:mountain?.3:.26});
      darkBox.push({x,y:y+.3,z,sx:.6,sy:.6,sz:.6,ry});
      steelBox.push({x:x+dx*arm/2,y:y+H,z:z+dz*arm/2,sx:.14,sy:.14,sz:arm,ry},{x:x+dx*arm*.22,y:y+H-.35,z:z+dz*arm*.22,sx:.08,sy:.08,sz:arm*.55,ry,rx:0});
      const hx=x+dx*arm,hz=z+dz*arm;
      if(type==='circuit'){darkBox.push({x:hx,y:y+H,z:hz,sx:3,sy:1.1,sz:.4,ry});for(const k of[-1,0,1])heads.push({x:hx+Math.cos(ry)*k+dx*.25,y:y+H,z:hz-Math.sin(ry)*k+dz*.25,sx:.75,sy:.75,sz:.1,ry});}
      else{darkBox.push({x:hx,y:y+H+.04,z:hz,sx:mountain?.7:.55,sy:.24,sz:mountain?.7:1.25,ry});heads.push({x:hx,y:y+H-.12,z:hz,sx:mountain?.45:.4,sy:.1,sz:mountain?.45:.85,ry});}
      lights.push({x:x+dx*(arm+2),y:y+H,z:z+dz*(arm+2),r:type==='circuit'?40:type==='highway'?30:mountain?22:25,c:col});
      put(colliders.circles,x,z,{x,z,r:.35});}}
  inst(scene,cyl,M('#8d949e',.75,.38),steel,true);inst(scene,cyl,M('#5d422c',0,.9),wood,true);
  inst(scene,box,M('#9aa1ab',.75,.35),steelBox,true);inst(scene,box,M('#2b3038',.6,.45),darkBox,true);
  mats.roadLamp=new T.MeshBasicMaterial({color:'#777'});inst(scene,box,mats.roadLamp,heads);
  Night.bake(lights);
}
function buildCity(scene){
  const box=new T.BoxGeometry(1,1,1);box.translate(0,.5,0);
  const lit=canvasTex(64,128,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);for(let y=4;y<h-4;y+=8)for(let x=4;x<w-4;x+=10)if(rnd()<.5){g.fillStyle=rnd()<.8?'#ffd58a':'#9ed3ff';g.fillRect(x,y,6,4);}});
  mats.building=Tex.tiled(Tex.use(new T.MeshStandardMaterial({emissiveMap:lit,emissive:'#ffffff',emissiveIntensity:0,roughness:.35,metalness:.35}),'facade'),24,54);
  lit.wrapS=lit.wrapT=T.RepeatWrapping;
  const roof=Tex.tiled(Tex.use(new T.MeshStandardMaterial({color:'#8d9096',roughness:.95}),'gravel'),8);
  const list=[],signs=[],lamps=[],poles=[],walks=[];
  for(let bx=-300;bx<=300;bx+=120)for(let bz=-300;bz<=300;bz+=120){
    walks.push({x:bx,y:-.1,z:bz,sx:104,sy:.3,sz:104,c:'#8b8e93'});
    const park=(bx===60&&bz===60);
    if(!park)for(const ox of[-24,24])for(const oz of[-24,24]){
      if(!clearOfRoad(bx+ox,bz+oz,28))continue;
      const h=18+rnd()*rnd()*130+(Math.hypot(bx,bz)<200?35:0),w=28+rnd()*10,d=28+rnd()*10;
      list.push({x:bx+ox,y:0,z:bz+oz,sx:w,sy:h,sz:d,c:['#ffffff','#b9d0e8','#e8d6c0','#aab4c4','#cfe0dc'][rnd()*5|0]});
      put(colliders.boxes,bx+ox,bz+oz,{x:bx+ox,z:bz+oz,hx:w/2,hz:d/2});
      if(rnd()<.3)signs.push({x:bx+ox,y:8+rnd()*8,z:bz+oz+(d/2+.3)*(rnd()<.5?-1:1),n:rnd()*6|0});
    }
  }
  for(let v=-360;v<=360;v+=120)for(let s=-330;s<=330;s+=40)for(const [x,z] of [[v+9,s],[s,v+9]]){
    if(!clearOfRoad(x,z,.8))continue;const ax=x===v+9&&z===s,dx=ax?-1:0,dz=ax?0:-1;
    poles.push({x,y:4,z,sx:.24,sy:8,sz:.24},{x,y:.5,z,sx:.6,sy:1,sz:.6},{x:x+dx,y:7.95,z:z+dz,sx:ax?2.2:.16,sy:.16,sz:ax?.16:2.2});
    lamps.push({x:x+dx*2,y:7.85,z:z+dz*2,sx:ax?1.1:.55,sy:.28,sz:ax?.55:1.1});}
  inst(scene,box,[mats.building,mats.building,roof,roof,mats.building,mats.building],list,true);
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8},o));
  const at=(o,y,sx,sy,sz,dx=0,dz=0)=>({x:o.x+dx,y,z:o.z+dz,sx,sy,sz});
  mats.shop=M('#232a35',{metalness:.6,roughness:.2,emissive:'#ffc98a',emissiveIntensity:0});
  inst(scene,box,mats.shop,list.map(o=>at(o,0,o.sx+.5,4.6,o.sz+.5)),true); // shopfronts
  inst(scene,box,M('#d6d2ca'),list.map(o=>at(o,4.6,o.sx+1.4,.5,o.sz+1.4)),true);
  inst(scene,box,M('#b9b6b0'),list.map(o=>at(o,o.sy,o.sx+.9,.9,o.sz+.9)),true); // roof edge
  inst(scene,box,M('#767d86',{metalness:.4}),list.flatMap(o=>[at(o,o.sy+.9,5,2.4,4,-o.sx/5,o.sz/6),at(o,o.sy+.9,3,1.6,3,o.sx/4,-o.sz/5)]),true);
  const tall=list.filter((o,i)=>o.sy>30);
  inst(scene,box,M('#c4c7cc'),tall.filter((o,i)=>i%2===0).map(o=>at(o,o.sy+4,o.sx*.62,8,o.sz*.62)),true); // setback crowns
  inst(scene,box,M('#8a9099',{metalness:.6}),tall.filter((o,i)=>i%9===0).map(o=>at(o,o.sy+11,.5,7,.5)));
  inst(scene,box,M('#d9d5cc'),tall.filter((o,i)=>i%2===1).flatMap(o=>[...Array(Math.floor((o.sy-10)/7))].flatMap((_,k)=>[-1,1].map(q=>at(o,9+k*7,o.sx*.55,.35,1.1,0,q*(o.sz/2+.5))))));
  inst(scene,box,M('#59606b',{metalness:.3}),tall.filter((o,i)=>i%2===0).flatMap(o=>[-1,1].flatMap(a=>[-1,1].map(b=>at(o,o.sy/2,.9,o.sy,.9,a*o.sx/2,b*o.sz/2)))),true);
  const curbs=walks.flatMap(o=>[-1,1].flatMap(s=>[{x:o.x+s*52,y:-.1,z:o.z,sx:.6,sy:.33,sz:104.6},{x:o.x,y:-.1,z:o.z+s*52,sx:104.6,sy:.33,sz:.6}]));
  inst(scene,box,M('#c9c7c0'),curbs);
  // the empty block becomes a park
  inst(scene,box,Tex.tiled(Tex.use(M('#5d9148'),'leaf'),6),[{x:60,y:0,z:60,sx:88,sy:.23,sz:88}]);
  const park=[];for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){if(!i&&!j)continue;const x=60+i*18,z=60+j*18;if(garages.some(g=>Math.hypot(x-g.x,z-g.z)<18))continue;park.push({x,z});put(colliders.circles,x,z,{x,z,r:.7});}
  inst(scene,box,M('#5a3d28'),park.map(o=>at(o,0,.7,3,.7)),true);
  for(const [y,r,c] of[[4.2,2.8,'#356b34'],[5.8,2,'#417d3b']])inst(scene,new T.IcosahedronGeometry(r,1),M(c,{flatShading:true}),park.map(o=>({x:o.x,y,z:o.z})),true);
  inst(scene,box,Tex.tiled(Tex.use(new T.MeshStandardMaterial({roughness:.9}),'paving'),8),walks);
  const cb=new T.BoxGeometry(1,1,1);inst(scene,cb,Tex.use(new T.MeshStandardMaterial({metalness:.4,roughness:.6}),'concrete',1,4),poles);
  lightRoads(scene,lamps);
  mats.lamp=new T.MeshBasicMaterial({color:'#666'});inst(scene,new T.BoxGeometry(1,1,1),mats.lamp,lamps);
  const ads=['VELOCITY X','NITRO COLA','APEX TYRES','KAZE MOTORS','NEON//FM','ISAR'];
  const adM=ads.map((s,i)=>new T.MeshBasicMaterial({map:canvasTex(256,96,(g)=>{g.fillStyle='#0b0d18';g.fillRect(0,0,256,96);const c=['#00e5ff','#ff2bd6','#ffe600','#39ff88','#ff6a2b','#7aa2ff'][i];g.strokeStyle=c;g.lineWidth=6;g.strokeRect(6,6,244,84);g.fillStyle=c;g.shadowColor=c;g.shadowBlur=14;g.font='bold 34px sans-serif';g.textAlign='center';g.fillText(s,128,60);}),side:T.DoubleSide}));
  for(const s of signs){const m=new T.Mesh(new T.PlaneGeometry(16,6),adM[s.n]);m.position.set(s.x,s.y,s.z);scene.add(m);}
}
function tunnel(scene,road,from,to,color){
  const pts=road.pts.slice(from,to),wall=[],lights=[],roof=[];
  pts.forEach((p,i)=>{const q=pts[Math.min(i+1,pts.length-1)],o=pts[Math.max(0,i-1)],a=Math.atan2(q.x-o.x,q.z-o.z),r=road.w/2+1;
    for(const s of[-1,1]){const x=p.x+Math.cos(a)*s*r,z=p.z-Math.sin(a)*s*r;wall.push({x,y:p.y+3,z,ry:a,sx:1,sy:6,sz:6.6});put(colliders.circles,x,z,{x,z,r:1});}
    roof.push({x:p.x,y:p.y+6.4,z:p.z,ry:a,sx:road.w+3,sy:.8,sz:6.6});
    if(i%3==0)lights.push({x:p.x,y:p.y+5.9,z:p.z,ry:a,sx:2,sy:.15,sz:.6});});
  const b=new T.BoxGeometry(1,1,1),m=Tex.tiled(Tex.use(new T.MeshStandardMaterial({color,roughness:.95}),'concrete',1,1,1.3),6);m.color.multiplyScalar(1.3);m.emissive.set('#6a5c48');m.emissiveIntensity=.35;
  tunnelKit(scene,pts,road.w);
  inst(scene,b,m,wall);inst(scene,b,m,roof,true);inst(scene,b,new T.MeshBasicMaterial({color:'#ffd27a'}),lights);
}
/* ---------- terrain integration: everything takes its height from the road and the drawn ground ---------- */
function offsetPt(pts,i,off){const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],L=Math.hypot(b.x-a.x,b.z-a.z)||1;return{x:p.x+(b.z-a.z)/L*off,z:p.z-(b.x-a.x)/L*off,y:p.y};}
function meshFrom(scene,pos,idx,mat){if(!idx.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));const uv=[];for(let i=0;i<pos.length;i+=3)uv.push(pos[i]/4,pos[i+2]/4);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,mat);m.receiveShadow=true;scene.add(m);}
function railRun(scene,run,off,mat,posts){ // upright beam, posts sunk into the ground
  if(run.length<2)return;const pts=run.map((p,i)=>offsetPt(run,i,off));
  for(const [lo,hi] of[[.5,.72],[.8,.98]]){const pos=[],idx=[];pts.forEach((p,i)=>{pos.push(p.x,p.y+lo,p.z,p.x,p.y+hi,p.z);if(i){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k);}});meshFrom(scene,pos,idx,mat);}
  for(const p of pts){const base=Math.min(meshY(p.x,p.z),p.y)-.4,h=p.y+1.04-base;posts.push({x:p.x,y:base+h/2,z:p.z,sx:.16,sy:h,sz:.16});}
}
function buildShoulders(scene){
  const gravel=Tex.tiled(Tex.use(new T.MeshStandardMaterial({color:'#77705f',roughness:1,side:T.DoubleSide}),'concrete'),2);
  for(const r of roads){if(r.kind==='city'||r.lake)continue;
    for(const s of[-1,1]){const pos=[],idx=[];let prev=false;
      r.pts.forEach((p,i)=>{const e=offsetPt(r.pts,i,s*(r.w/2-.1)),m=offsetPt(r.pts,i,s*(r.w/2+1.3)),o=offsetPt(r.pts,i,s*(r.w/2+3.6));
        let ok=!inInlet(p.x,p.z)&&!(Math.abs(p.x)<372&&Math.abs(p.z)<372);near(m.x,m.z,(g,d)=>{if(g.r!==r&&d<g.w/2+.6)ok=false;});
        pos.push(e.x,p.y+.03,e.z,m.x,Math.max(p.y-.04,meshY(m.x,m.z)+.04),m.z,o.x,meshY(o.x,o.z)-.12,o.z);
        if(ok&&prev){const k=i*3;idx.push(k-3,k,k-2,k,k+1,k-2,k-2,k+1,k-1,k+1,k+2,k-1);}prev=ok;});
      meshFrom(scene,pos,idx,gravel);}}
}
function buildFillets(scene){
  const m=Tex.use(new T.MeshStandardMaterial({roughness:.88,side:T.DoubleSide}),'plain',1,1,.35),done=[];
  for(const r of roads){if(r.lake)continue;r.pts.forEach((p,i)=>{if(i%2||done.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<22))return;const q=r.pts[i+1]||r.pts[i-1],ux=q.x-p.x,uz=q.z-p.z,L=Math.hypot(ux,uz)||1;let w=0;
      near(p.x,p.z,(g,d,y,dx,dz)=>{if(g.r!==r&&d<4&&Math.abs(y-p.y)<.6&&Math.abs(dx*ux+dz*uz)/L<.85)w=Math.max(w,g.w);});if(!w)return;done.push(p);
      const g=new T.CircleGeometry(Math.max(w,r.w)*.78,32);g.rotateX(-Math.PI/2);const v=g.attributes.position,uv=g.attributes.uv;for(let k=0;k<v.count;k++)uv.setXY(k,v.getX(k)/r.w,v.getZ(k)/12);
      const d=new T.Mesh(g,m);d.position.set(p.x,p.y+.045,p.z);d.receiveShadow=true;scene.add(d);});}
}
function buildRange(scene){ // jagged ridge line beyond the playable area
  const pos=[],col=[],idx=[],N=260,c=new T.Color();
  for(let i=0;i<=N;i++){const a=i/N*6.2832,h=130+70*Math.sin(a*7)+45*Math.sin(a*17+1)+25*Math.abs(Math.sin(a*41))+(i%2)*14;
    for(const [r,y,t] of[[2250,-12,'#4f6650'],[2450,i===N?130:h*.55,'#6b7468'],[2600,i===N?170:h,'#a7adb4']]){pos.push(Math.cos(a)*r,y,Math.sin(a)*r);c.set(t);col.push(c.r,c.g,c.b);}
    if(i&&Math.cos(a)>-.75){const k=i*3;for(const o of[0,1])idx.push(k-3+o,k+o,k-2+o,k+o,k+1+o,k-2+o);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
  scene.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})));
}
function buildRoadside(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.9},o)),box=new T.BoxGeometry(1,1,1),white=[],amber=[],poles=[],bush=[],tuft=[];
  for(const r of roads){if(r.kind==='city')continue;r.pts.forEach((p,i)=>{if(i%3)return;for(const s of[-1,1]){const q=offsetPt(r.pts,i,s*(r.w/2+.45));let ok=true;near(q.x,q.z,(g,d)=>{if(g.r!==r&&d<g.w/2+.5)ok=false;});
    if(ok)(s<0?amber:white).push({x:q.x,y:p.y+.12,z:q.z,sx:.16,sy:.14,sz:.16});}});}
  for(let i=0;i<9000&&bush.length+tuft.length<2600;i++){const x=-1350+rnd()*2450,z=-1450+rnd()*2950;if((Math.abs(x)<420&&Math.abs(z)<420)||(x>640&&Math.abs(z)<950)||!clearOfRoad(x,z,5)||inInlet(x,z))continue;
    const y=meshY(x,z),k=.5+rnd()*.9;if(y<-.3||Math.abs(meshY(x+4,z)-y)>2.5)continue;
    if(rnd()<.3)bush.push({x,y:y+k*.35,z,sx:k*1.3,sy:k,sz:k*1.1,ry:rnd()*6,c:['#3f6b32','#557a35','#2f5a30','#6b7a3a'][rnd()*4|0]});
    else for(let j=0;j<3;j++)tuft.push({x:x+rnd()*2-1,y:y+k*.2,z:z+rnd()*2-1,sx:k*.5,sy:k*.7,sz:k*.5,ry:rnd()*6,c:['#5f8a3a','#7a8f45','#49732f'][j]});}
  mats.reflW=new T.MeshBasicMaterial({color:'#bbb'});mats.reflA=new T.MeshBasicMaterial({color:'#b8862a'});
  inst(scene,box,mats.reflW,white);inst(scene,box,mats.reflA,amber);
  inst(scene,new T.IcosahedronGeometry(.8,1),M('#ffffff',{flatShading:true}),bush,true);inst(scene,new T.ConeGeometry(.5,1,5),M('#ffffff',{flatShading:true}),tuft);
  // direction boards, facing traffic on both sides
  for(const [x,z,text] of[[-1180,-740,'SERPENT MTNS ↑'],[-960,230,'WESTFIELD →'],[-500,-700,'VELOCITY CITY ↓'],[380,900,'APEX CIRCUIT →'],[720,120,'DUNE RUN →'],[-1300,120,'AZURE BRIDGE ↑']]){
    let best=null,bd=1e9;for(const r of roads)r.pts.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.z-z);if(d<bd){bd=d;best={r,i};}});const {r,i}=best,p=r.pts[i],q=offsetPt(r.pts,i,r.w/2+4),n=r.pts[Math.min(i+1,r.pts.length-1)],base=meshY(q.x,q.z)-.4;
    const m=new T.Mesh(new T.PlaneGeometry(6,1.6),new T.MeshStandardMaterial({side:T.DoubleSide,map:canvasTex(512,136,c=>{c.fillStyle='#0f5a3c';c.fillRect(0,0,512,136);c.strokeStyle='#fff';c.lineWidth=6;c.strokeRect(8,8,496,120);c.fillStyle='#fff';c.font='bold 48px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,70,470);})}));
    m.position.set(q.x,p.y+3.4,q.z);m.rotation.y=Math.atan2(p.x-n.x,p.z-n.z);scene.add(m);poles.push({x:q.x,y:(base+p.y+2.7)/2,z:q.z,sx:.22,sy:p.y+2.7-base,sz:.22});put(colliders.circles,q.x,q.z,{x:q.x,z:q.z,r:.4});}
  inst(scene,box,M('#8d949e',{metalness:.7,roughness:.4}),poles,true);
}
function bar(scene,list,rad,mat){const m=new T.InstancedMesh(new T.CylinderGeometry(rad,rad,1,8),mat,list.length),d=new T.Object3D(),up=new T.Vector3(0,1,0),v=new T.Vector3();
  list.forEach(([a,b],i)=>{v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const L=v.length();d.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);d.quaternion.setFromUnitVectors(up,v.normalize());d.scale.set(1,L,1);d.updateMatrix();m.setMatrixAt(i,d.matrix);});m.castShadow=true;scene.add(m);}
function suspension(scene){ // main cables run anchor > tower > tower > anchor; every hanger ends on the cable and the deck
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,metalness:.45,roughness:.42},o)),red=M('#b8321f'),steel=M('#5b2018'),stone=Tex.tiled(Tex.use(M('#a5a29a',{metalness:0,roughness:.9}),'concrete'),3);
  for(const r of roads){if(r.w<=15)continue;const span=r.pts.filter(p=>inInlet(p.x,p.z));if(span.length<20)continue;
    const n=span.length-1,ti=Math.round(n*.24),tj=n-ti,H=24,box=new T.BoxGeometry(1,1,1),parts=[],piers=[],joints=[],cab=[],hang=[];
    for(const s of[-1,1]){const at=i=>offsetPt(span,i,s*(r.w/2+1.3)),top=i=>[at(i).x,span[i].y+H,at(i).z],pts=[];
      for(let i=0;i<=n;i++){const q=at(i);let y;
        if(i<=ti)y=q.y+.4+(H-.4)*Math.pow(i/ti,1.5);else if(i>=tj)y=q.y+.4+(H-.4)*Math.pow((n-i)/ti,1.5);
        else{const u=(i-ti)/(tj-ti),base=span[ti].y+H+(span[tj].y-span[ti].y)*u;y=base-(H-4)*4*u*(1-u);}
        pts.push([q.x,y,q.z]);if(i&&i<n&&i%2===0&&i!==ti&&i!==tj)hang.push([[q.x,y,q.z],[q.x,q.y-.2,q.z]]);}
      for(let i=1;i<=n;i++)cab.push([pts[i-1],pts[i]]);
      for(const i of[ti,tj]){const q=at(i),t=top(i);parts.push({x:q.x,y:(t[1]-7)/2,z:q.z,sx:1.5,sy:t[1]+7,sz:2},{x:q.x,y:t[1]+.5,z:q.z,sx:2.1,sy:1,sz:2.6});piers.push({x:q.x,y:-5,z:q.z,sx:3.6,sy:7,sz:5});put(colliders.circles,q.x,q.z,{x:q.x,z:q.z,r:1.1});}
      for(const i of[0,n]){const q=at(i);piers.push({x:q.x,y:q.y-.7,z:q.z,sx:2.6,sy:2.2,sz:4});}}
    for(const i of[ti,tj]){const p=span[i],a=Math.atan2(span[i+1].x-span[i-1].x,span[i+1].z-span[i-1].z);for(const h of[10,17,H-1])parts.push({x:p.x,y:p.y+h,z:p.z,ry:a,sx:r.w+4,sy:h>20?1.4:.8,sz:1.2});}
    for(const i of[0,ti,tj,n]){const p=span[i];joints.push({x:p.x,y:p.y+.08,z:p.z,ry:Math.atan2(span[Math.min(n,i+1)].x-span[Math.max(0,i-1)].x,span[Math.min(n,i+1)].z-span[Math.max(0,i-1)].z),sx:r.w,sy:.04,sz:.5});}
    inst(scene,box,red,parts,true);inst(scene,box,stone,piers,true);inst(scene,box,M('#22252a'),joints);bar(scene,cab,.22,red);bar(scene,hang,.06,steel);}
}
function shoreline(scene){ // lake bank slopes from the grass down under the water
  const sand=Tex.tiled(Tex.use(new T.MeshStandardMaterial({color:'#8d7b56',roughness:1,side:T.DoubleSide}),'concrete'),3),pos=[],idx=[],rocks=[],reeds=[],N=96;
  for(let i=0;i<=N;i++){const a=i/N*6.2832,w=1+Math.sin(a*5)*.03+Math.sin(a*11)*.02;
    for(const [rad,y] of[[58*w,null],[50*w,.2],[43*w,-.6]]){const x=590+Math.cos(a)*rad,z=370+Math.sin(a)*rad;pos.push(x,y===null?meshY(x,z)-.1:y,z);}
    const k=i*3,x=590+Math.cos(a)*(48+rnd()*4)*w,z=370+Math.sin(a)*(48+rnd()*4)*w,road=Math.abs(z-370)<11;
    if(i&&!road)idx.push(k-3,k,k-2,k,k+1,k-2,k-2,k+1,k-1,k+1,k+2,k-1);
    if(road)continue;if(i%3===0){const s=.6+rnd()*1.8;rocks.push({x,y:meshY(x,z)-s*.15,z,sx:s,sy:s*.6,sz:s*.8,ry:rnd()*6,rx:rnd()*.3,c:['#6f6a61','#807a6d','#5c5a52'][rnd()*3|0]});}
    else for(let j=0;j<4;j++)reeds.push({x:x+rnd()*2-1,y:.6,z:z+rnd()*2-1,sx:.1,sy:.9+rnd()*.8,sz:.1,c:'#6d8240'});}
  meshFrom(scene,pos,idx,sand);
  inst(scene,rockGeo(),new T.MeshStandardMaterial({roughness:.95,flatShading:true}),rocks,true);inst(scene,new T.ConeGeometry(1,1,4),new T.MeshStandardMaterial({roughness:1}),reeds);
}
function tunnelKit(scene,pts,w){
  const box=new T.BoxGeometry(1,1,1),ribs=[],drain=[],exit=[],lamp=[],cab=[],lit=[],portal=[];
  pts.forEach((p,i)=>{const q=pts[Math.min(i+1,pts.length-1)],o=pts[Math.max(0,i-1)],a=Math.atan2(q.x-o.x,q.z-o.z),at=(s,off,y,sx,sy,sz)=>({x:p.x+Math.cos(a)*s*off,y:p.y+y,z:p.z-Math.sin(a)*s*off,ry:a,sx,sy,sz});
    for(const s of[-1,1]){const r=w/2+.45;drain.push(at(s,r-.25,.1,.5,.16,6.4));
      if(i%2===0){ribs.push(at(s,r,3,.35,6,.7));const h=at(s,r-.35,5.55,1.1,.35,.7);h.rz=0;ribs.push(h);lamp.push(at(s,r-.12,3.6,.12,.18,1.4));lit.push({x:h.x,y:p.y+4,z:h.z,r:13,c:'#ffd9a0'});}
      if(i%7===3)exit.push(at(s,r-.1,2.1,.06,.5,1));if(i%9===5&&s>0)cab.push(at(s,r-.35,.9,.45,1.6,1.2));}
    if(i%2===0)ribs.push(at(0,0,5.9,w+1.6,.3,.7));
    if(i===0||i===pts.length-1){for(const s of[-1,1])portal.push(at(s,w/2+2.4,3.6,2.6,7.6,1.6));portal.push(at(0,0,7.5,w+7.4,1.6,1.6),at(0,0,8.45,w+8.2,.35,2));}});
  const M=c=>new T.MeshStandardMaterial({color:c,roughness:.9});
  inst(scene,box,Tex.tiled(Tex.use(M('#85827b'),'concrete'),3),ribs);inst(scene,box,M('#33353a'),drain);inst(scene,box,new T.MeshBasicMaterial({color:'#ffe2ae'}),lamp);
  inst(scene,box,new T.MeshBasicMaterial({color:'#17c266'}),exit);inst(scene,box,M('#8a2a22'),cab);inst(scene,box,Tex.tiled(Tex.use(M('#a19d94'),'concrete'),3),portal,true);
}
function industry(scene,sheds){
  const box=new T.BoxGeometry(1,1,1),door=[],frame=[],vent=[],pipe=[],dock=[],fence=[],mark=[];
  for(const [x,z] of sheds){const y=meshY(x,z),f=z<-360?1:-1,face=z+f*11.15;
    dock.push({x,y:y+.3,z,sx:33,sy:.6,sz:23});for(const dx of[-9,0,9]){frame.push({x:x+dx,y:y+2.6,z:face,sx:5.6,sy:4.6,sz:.15});for(let k=0;k<7;k++)door.push({x:x+dx,y:y+.75+k*.6,z:face+f*.1,sx:5,sy:.52,sz:.1});dock.push({x:x+dx,y:y+.5,z:face+f*1.2,sx:6,sy:1,sz:2});}
    for(const dx of[-10,0,10]){vent.push({x:x+dx,y:y+10.2,z,sx:3.4,sy:1.5,sz:3});vent.push({x:x+dx,y:y+11.1,z,sx:2,sy:.3,sz:2});}
    for(const s of[-1,1]){pipe.push({x:x+s*16.25,y:y+4.5,z:z+5,sx:.45,sy:9,sz:.45},{x:x+s*16.25,y:y+8.2,z,sx:.3,sy:.3,sz:14});frame.push({x:x+s*16.05,y:y+5.6,z:z-4,sx:.12,sy:1.8,sz:7});}
    for(let dx=-12;dx<=12;dx+=6)mark.push({x:x+dx,y:.1,z:face+f*9,sx:.18,sy:.03,sz:5});}
  for(let x=-785;x<=-615;x+=3)for(const z of[-426,-295]){if(Math.abs(x+700)<9)continue;fence.push({x,y:meshY(x,z)+1,z,sx:.14,sy:2.4,sz:.14},{x,y:meshY(x,z)+1.9,z,sx:3,sy:.1,sz:.08},{x,y:meshY(x,z)+.9,z,sx:3,sy:.1,sz:.08});put(colliders.circles,x,z,{x,z,r:1.6});}
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.7},o));
  inst(scene,box,M('#b9bec4',{metalness:.6}),door);inst(scene,box,M('#2b3037'),frame);inst(scene,box,M('#8b939c',{metalness:.6}),vent,true);inst(scene,box,M('#c2791f',{metalness:.4}),pipe,true);inst(scene,box,Tex.tiled(Tex.use(M('#8f8d87'),'concrete'),3),dock,true);inst(scene,box,M('#555b63',{metalness:.7}),fence);inst(scene,box,M('#e8c21c'),mark);
}
/* ---------- Part 1: noise, fractal trees, instanced ground cover, Japanese structures ---------- */
const hash2=(x,z)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);};
function vnoise(x,z){const i=Math.floor(x),j=Math.floor(z);let u=x-i,v=z-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const a=hash2(i,j),b=hash2(i+1,j),c=hash2(i,j+1),d=hash2(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
const fbm2=(x,z)=>vnoise(x,z)*.55+vnoise(x*2.13,z*2.13)*.3+vnoise(x*4.7,z*4.7)*.15;
function hills(x,z){ // open-country undulation, fading to nothing near anything built
  if((Math.abs(x)<430&&Math.abs(z)<430)||x<-1180||(x>-440&&x<540&&z>740)||inInlet(x,z))return 0;
  let k=smooth((Math.hypot(x-590,z-370)-95)/60);for(const p of places)k*=smooth((Math.hypot(x-p.x,z-p.z)-p.r-45)/60);if(k<=0)return 0;
  let d=99;near(x,z,(g,q)=>{d=Math.min(d,q-g.w/2);});return k*smooth((d-16)/34)*(fbm2(x/95,z/95)-.35)*7.5;
}
function rockGeo(){const g=new T.IcosahedronGeometry(1,2),p=g.attributes.position,v=new T.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=.68+.62*fbm2(v.x*1.9+v.y*3.1,v.z*1.9-v.y*1.7)+.12*(vnoise(v.x*6+v.z,v.y*6)-.5);v.multiplyScalar(n);v.y*=.9;p.setXYZ(i,v.x,v.y,v.z);}
  g.computeVertexNormals();return g;}
function geoFrom(pos){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();const uv=[];for(let i=0;i<pos.length;i+=3)uv.push(pos[i]*.6+pos[i+2]*.6,pos[i+1]*.6);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;}
function fractalTree(){ // recursive branching: each limb splits into thinner, shorter limbs
  const wood=[],leaf=[],up=new T.Vector3(0,1,0);
  const limb=(a,dir,len,rad,depth)=>{const b=a.clone().addScaledVector(dir,len),g=new T.CylinderGeometry(rad*.66,rad,len,depth>1?7:4,1,true).toNonIndexed();
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir));const m=a.clone().add(b).multiplyScalar(.5);g.translate(m.x,m.y,m.z);wood.push(...g.attributes.position.array);
    if(!depth){for(let i=0;i<34;i++){const c=b.clone().add(new T.Vector3(rnd()-.5,rnd()*.7-.3,rnd()-.5).multiplyScalar(2.1)),s=.17+rnd()*.14,t=rnd()*6,dx=Math.cos(t)*s,dz=Math.sin(t)*s,h=(rnd()-.5)*s*1.4;
        leaf.push(c.x-dx,c.y,c.z-dz,c.x+dz*.6,c.y+h,c.z-dx*.6,c.x+dx,c.y,c.z+dz,c.x+dx,c.y,c.z+dz,c.x-dz*.6,c.y-h,c.z+dx*.6,c.x-dx,c.y,c.z-dz);}return;}
    const n=depth===3?3:2+(rnd()<.5?1:0),spin=rnd()*6.28;
    for(let i=0;i<n;i++){const a2=spin+i*6.283/n+(rnd()-.5)*.6,d=dir.clone().multiplyScalar(.75).add(new T.Vector3(Math.cos(a2),.25+rnd()*.3,Math.sin(a2)).multiplyScalar(.7)).normalize();limb(b,d,len*(.68+rnd()*.14),rad*.62,depth-1);}};
  limb(new T.Vector3(0,-.3,0),up.clone(),2.9,.34,3);return{wood:geoFrom(wood),leaf:geoFrom(leaf)};
}
function chunked(scene,geo,mat,list,shadow){const cells=new Map();for(const o of list){const k=Math.floor(o.x/420)+','+Math.floor(o.z/420);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o);}
  for(const l of cells.values())inst(scene,geo,mat,l,shadow);}
function buildFlora(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.95},o));
  const bark=Night.wear(M('#5a4334'),'WEAR_WOOD'),green=M('#ffffff',{side:T.DoubleSide}),pink=M('#ffffff',{side:T.DoubleSide,emissive:'#3a1822',roughness:.8});
  const free=(x,z,m)=>clearOfRoad(x,z,m)&&!inInlet(x,z)&&!garages.some(g=>Math.hypot(x-g.x,z-g.z)<20)&&Math.hypot(x-590,z-370)>62;
  const protos=[0,1,2,3,4].map(fractalTree),trees=[[],[],[],[],[]],petals=[],grass=[],flowers=[],pebbles=[];
  const plant=(x,z,sakura)=>{const k=sakura?3+(rnd()*2|0):rnd()*3|0,s=.75+rnd()*.55,y=meshY(x,z);
    trees[k].push({x,y,z,sx:s,sy:s,sz:s,ry:rnd()*6.28,c:sakura?['#f4a9c4','#f8c3d6','#ee8fb4'][rnd()*3|0]:['#4f7d32','#6b9138','#3d6b31','#8a8f34'][rnd()*4|0]});
    put(colliders.circles,x,z,{x,z,r:.55*s});
    if(sakura)for(let i=0;i<60;i++){const a=rnd()*6.28,d=Math.sqrt(rnd())*7*s,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;petals.push({x:px,y:meshY(px,pz)+.04,z:pz,sx:.13,sy:.02,sz:.09,ry:rnd()*6,c:'#f6b6cd'});}};
  // cherry blossom ring round Mirror Lake and at Pine Village, broadleaf woods in open country
  for(let i=0;i<26;i++){const a=i/26*6.283+rnd()*.15,d=68+rnd()*14,x=590+Math.cos(a)*d,z=370+Math.sin(a)*d;if(clearOfRoad2(x,z,7))plant(x,z,true);}
  for(let i=0,n=0;i<500&&n<18;i++){const x=-560+rnd()*200,z=-850+rnd()*130;if(free(x,z,8)){plant(x,z,true);n++;}}
  for(let i=0,n=0;i<9000&&n<330;i++){const x=-1150+rnd()*1800,z=-620+rnd()*2150;if((Math.abs(x)<440&&Math.abs(z)<440)||(x>-440&&x<540&&z>740)||!free(x,z,9))continue;plant(x,z,false);n++;}
  protos.forEach((p,k)=>{chunked(scene,p.wood,bark,trees[k].map(o=>Object.assign({},o,{c:undefined})),true);chunked(scene,p.leaf,k>2?pink:green,trees[k],true);});
  // grass, flowers and pebbles along the verges
  const blades=[];for(let i=0;i<7;i++){const a=i*.9,x=Math.cos(a)*.16*(i%3),z=Math.sin(a)*.16*(i%3),h=.28+(i%4)*.07;blades.push(x-.035,0,z,x+.035,0,z,x+Math.cos(a)*.12,h,z+Math.sin(a)*.12);}
  for(const r of roads){if(r.kind==='city'||r.kind==='circuit'||r.lake)continue;r.pts.forEach((p,i)=>{if((Math.abs(p.x)<400&&Math.abs(p.z)<400)||inInlet(p.x,p.z)||(p.x>660&&Math.abs(p.z)<900))return;
    for(const s of[-1,1]){const at=d=>{const q=offsetPt(r.pts,i,s*(r.w/2+d));q.x+=rnd()*3-1.5;q.z+=rnd()*3-1.5;let ok=true;near(q.x,q.z,(g,dd)=>{if(dd<g.w/2+2.2)ok=false;});return ok?q:null;};
      for(let n=0;n<(matchMedia('(pointer: coarse)').matches?1:3);n++){const q=at(3.4+rnd()*11);if(q){const k=.7+rnd()*.9;grass.push({x:q.x,y:meshY(q.x,q.z)-.03,z:q.z,sx:k,sy:k,sz:k,ry:rnd()*6,c:['#5d8c34','#78983f','#4b7a2c','#8d9448'][rnd()*4|0]});}}
      if(i%4===0){const q=at(4+rnd()*7);if(q)for(let n=0;n<5;n++){const x=q.x+rnd()*2-1,z=q.z+rnd()*2-1;flowers.push({x,y:meshY(x,z)+.22,z,sx:.09,sy:.07,sz:.09,c:['#ffffff','#ffd83d','#e2577a','#9b6fe0'][(i/4|0)%4]});}}
      if(i%3===0){const q=at(2.6+rnd()*2);if(q){const k=.08+rnd()*.2;pebbles.push({x:q.x,y:meshY(q.x,q.z)+k*.2,z:q.z,sx:k,sy:k*.6,sz:k,ry:rnd()*6,c:'#8d877c'});}}}});}
  chunked(scene,geoFrom(blades),M('#ffffff',{side:T.DoubleSide}),grass);
  const bud=new T.OctahedronGeometry(1,0);chunked(scene,bud,M('#ffffff'),flowers);chunked(scene,bud,M('#ffffff'),petals);chunked(scene,rockGeo(),M('#ffffff',{flatShading:true}),pebbles);
}
function clearOfRoad2(x,z,m){let ok=true;near(x,z,(g,d)=>{if(d<g.w/2+m)ok=false;});return ok;}
function buildJapan(scene){
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.75},o)),box=new T.BoxGeometry(1,1,1);
  const red=Night.wear(M('#b8301f',{roughness:.55,metalness:.15}),'WEAR_PAINT'),black=M('#1c1c20',{roughness:.5}),gold=M('#c9a13b',{metalness:.8,roughness:.35}),stone=Night.wear(Tex.tiled(Tex.use(M('#9c998f'),'concrete'),2),'WEAR_STONE'),wall=Night.wear(M('#e9e1cf'),'WEAR_STONE'),tile=Night.wear(M('#2f3b45',{metalness:.25,roughness:.6}),'WEAR_STONE');
  const reds=[],blacks=[],golds=[],stones=[],walls=[],glow=[],beams=[],struts=[];
  const solid=(x,z,r)=>put(colliders.circles,x,z,{x,z,r});
  // arched bridge: timber arches under the deck, struts up to it, gold caps on the rail posts
  const span=roads.find(r=>r.lake).pts.filter(p=>p.x>536&&p.x<644);
  for(const s of[-1,1]){const z=370+s*4.6;let prev=null;span.forEach((p,i)=>{const u=(p.x-536)/108,y=-.9+Math.sin(Math.PI*u)*2.6,cur=[p.x,Math.min(y,p.y-.7),z];if(prev)beams.push([prev,cur]);prev=cur;
      if(i%3===0&&p.y-.8>cur[1])struts.push([cur,[p.x,p.y-.6,z]]);if(i%2===0){golds.push({x:p.x,y:p.y+1.45,z:370+s*5,sx:.42,sy:.34,sz:.42});blacks.push({x:p.x,y:p.y+1.24,z:370+s*5,sx:.4,sy:.12,sz:.4});}});}
  const torii=(x,z,ry,w,base)=>{const c=Math.cos(ry),s=Math.sin(ry),at=(o,y,sx,sy,sz)=>({x:x+c*o,y:base+y,z:z-s*o,ry,sx,sy,sz});
    for(const k of[-1,1]){reds.push(at(k*w/2,3.4,.65,7.4,.65));stones.push(at(k*w/2,.25,1.2,.9,1.2));solid(x+c*k*w/2,z-s*k*w/2,.6);}
    reds.push(at(0,5.7,w+1.6,.42,.4),at(0,6.95,w+2.4,.5,.6),at(0,6.35,.45,.8,.35));blacks.push(at(0,7.35,w+3.4,.35,.85));for(const k of[-1,1]){const e=at(k*(w/2+1.75),7.55,.9,.3,.85);e.rz=k*.28;blacks.push(e);}};
  torii(535,370,Math.PI/2,12,0);torii(645,370,Math.PI/2,12,0);
  const lantern=(x,z)=>{const y=meshY(x,z);stones.push({x,y:y+.15,z,sx:.9,sy:.4,sz:.9},{x,y:y+.9,z,sx:.3,sy:1.2,sz:.3},{x,y:y+1.55,z,sx:.85,sy:.16,sz:.85},{x,y:y+2.25,z,sx:1.15,sy:.18,sz:1.15},{x,y:y+2.45,z,sx:.45,sy:.25,sz:.45});glow.push({x,y:y+1.9,z,sx:.45,sy:.5,sz:.45});
    for(const a of[-1,1])for(const b of[-1,1])stones.push({x:x+a*.28,y:y+1.9,z:z+b*.28,sx:.1,sy:.55,sz:.1});solid(x,z,.5);};
  for(let a=.45;a<6.28;a+=.52){const x=590+Math.cos(a)*61,z=370+Math.sin(a)*61;if(clearOfRoad2(x,z,2.5))lantern(x,z);}
  // tiered pagoda and tea house beside the lake
  const roof=(x,y,z,w,d,h)=>{const g=new T.CylinderGeometry(.18,1,1,4,4,true).toNonIndexed(),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const t=p.getY(i)+.5,k=1-Math.pow(t,.55)*.82,r=Math.hypot(p.getX(i),p.getZ(i))||1;p.setXYZ(i,p.getX(i)/r*k,(p.getY(i)+.5)+Math.pow(1-t,3)*.2,p.getZ(i)/r*k);}
    g.rotateY(Math.PI/4);g.computeVertexNormals();const m=new T.Mesh(g,tile);m.material.side=T.DoubleSide;m.position.set(x,y,z);m.scale.set(w*.71,h,d*.71);m.castShadow=true;scene.add(m);};
  const house=(x,z,w,tiers)=>{if(!clearOfRoad2(x,z,w*.8))return;const b=meshY(x,z);stones.push({x,y:b+.1,z,sx:w+2.4,sy:1,sz:w+2.4});let y=b+.6,s=w;
    for(let i=0;i<tiers;i++){walls.push({x,y:y+1.5,z,sx:s,sy:3,sz:s});for(const a of[-1,0,1])for(const e of[-1,1]){reds.push({x:x+a*s/2,y:y+1.5,z:z+e*s/2,sx:.26,sy:3,sz:.26},{x:x+e*s/2,y:y+1.5,z:z+a*s/2,sx:.26,sy:3,sz:.26});}
      for(const e of[-1,1])glow.push({x,y:y+1.5,z:z+e*(s/2+.02),sx:s*.3,sy:1.5,sz:.05});reds.push({x,y:y+2.9,z,sx:s+.5,sy:.3,sz:s+.5});roof(x,y+3,z,s*1.75,s*1.75,1.7);y+=4.1;s*=.8;}
    golds.push({x,y:y+.5,z,sx:.18,sy:2.4,sz:.18},{x,y:y+.3,z,sx:.6,sy:.18,sz:.6},{x,y:y+.8,z,sx:.45,sy:.14,sz:.45});for(let i=-w/2;i<=w/2;i+=2)for(let j=-w/2;j<=w/2;j+=2)solid(x+i,z+j,1.5);};
  house(668,448,8,3);house(512,452,7,1);
  inst(scene,box,red,reds,true);inst(scene,box,black,blacks,true);inst(scene,box,gold,golds);inst(scene,box,stone,stones,true);inst(scene,box,wall,walls,true);inst(scene,box,new T.MeshBasicMaterial({color:'#ffd9a0'}),glow);
  bar(scene,beams,.3,red);bar(scene,struts,.18,red);
}
function buildNature(scene){
  const trunk=[],pine=[],palm=[],frond=[],rocks=[],cactus=[],houses=[],roofs=[];
  const tree=(x,z,r)=>put(colliders.circles,x,z,{x,z,r});
  for(let i=0;i<5200;i++){const x=-1100+rnd()*2150,z=-1500+rnd()*3050;
    if(Math.abs(x)<470&&Math.abs(z)<470)continue;if(x>640&&Math.abs(z)<1000)continue;if(z>830&&z<1460&&x>-500&&x<520)continue;
    if(!clearOfRoad(x,z,6))continue;const y=ground(x,z).y,s=.7+rnd()*.8,mount=z<-650;
    if(!mount&&rnd()<.55)continue;
    trunk.push({x,y:y+1.5*s,z,sx:s,sy:s,sz:s});pine.push({x,y:y+5.5*s,z,sx:s,sy:s,sz:s,c:['#1f4d2b','#2c5e31','#35652f'][rnd()*3|0]});tree(x,z,.7*s);
    if(mount&&rnd()<.2){const rx=x+8,rz=z+5;if(clearOfRoad(rx,rz,8)){const k=2+rnd()*6;rocks.push({x:rx,y:ground(rx,rz).y+k*.3,z:rz,sx:k,sy:k*.8,sz:k,ry:rnd()*6,c:'#6f6a63'});tree(rx,rz,k*.8);}}}
  for(let i=0;i<900;i++){const x=650+rnd()*1150,z=-950+rnd()*1900;if(!clearOfRoad(x,z,9)||(x>880&&x<1020&&z>740))continue;const y=ground(x,z).y;
    if(rnd()<.45){const big=rnd()<.06,k=big?18+rnd()*20:1+rnd()*4;if(big&&!clearOfRoad(x,z,45))continue;rocks.push({x,y:y+k*.2,z,sx:k,sy:k*(big?1.3:.7),sz:k,ry:rnd()*6,c:'#a9673f'});tree(x,z,k*.85);}
    else{const s=.7+rnd();cactus.push({x,y:y+2*s,z,sx:s,sy:s,sz:s});tree(x,z,.6*s);}}
  for(let z=-800;z<900;z+=17){for(const x of[-1440-rnd()*40,-1260+rnd()*30]){if(inInlet(x,z)||!clearOfRoad(x,z,5))continue;const y=ground(x,z).y;
    trunk.push({x,y:y+4,z,sx:.7,sy:2.7,sz:.7});tree(x,z,.6);
    const t=trunk[trunk.length-1],hs=.75+rnd()*.55,n=6+(rnd()*4|0),lean=(rnd()-.5)*.12;t.y=y+4*hs;t.sy*=hs;t.rz=lean;const tx=x-Math.sin(lean)*4*hs,top=y+8*hs;
    for(let k=0;k<n;k++)frond.push({x:tx,y:top-(k%2)*.25,z,ry:k*6.283/n+rnd()*.4,sx:1.2+rnd()*.6,sz:3.6+rnd()*1.6,c:['#2f7d3a','#3f8a34','#256b3d','#5b8a2e'][rnd()*4|0]});}}
  for(let i=0;i<46;i++){const x=-1180+(rnd()-.5)*90,z=200+rnd()*520;if(!clearOfRoad(x,z,12))continue;const y=ground(x,z).y;
    houses.push({x,y:y+3,z,sx:10,sy:6,sz:9,c:['#f3ead8','#e7b7a0','#bcd9e6','#f6d27a'][rnd()*4|0]});roofs.push({x,y:y+8,z,ry:Math.PI/4,sx:8,sy:4,sz:8});put(colliders.boxes,x,z,{x,z,hx:5,hz:4.5});}
  const std=(c,n,rx,ry,k)=>Tex.use(new T.MeshStandardMaterial({color:c,roughness:1}),n,rx,ry,k);const b=new T.BoxGeometry(1,1,1);
  const wall=std('#ffffff','house',1,1),plaster=std('#ffffff','concrete',1,1,.5);
  inst(scene,new T.CylinderGeometry(.35,.5,3,10),std('#a07a58','bark',2,1.5),trunk,true);
  const pineM=std('#ffffff','needles',4,2);pineM.color.setScalar(1.45);
  for(const o of pine){const k=.75+rnd()*.45;o.sx*=k;o.sz*=k;o.c=['#1f4d2b','#2c5e31','#35652f','#4a6b2c','#234a3a'][rnd()*5|0];}
  const tier=new T.ConeGeometry(2.6,4.2,14);
  for(const [dy,k] of[[-1.5,1.08],[.6,.84],[2.5,.58]])inst(scene,tier,pineM,pine.map(o=>Object.assign({},o,{y:o.y+dy*o.sy,sx:o.sx*k,sy:o.sy*k,sz:o.sz*k})),true);
  const leaf=new T.PlaneGeometry(1,1,2,12);leaf.rotateX(-Math.PI/2);leaf.translate(0,0,.5);
  const lp=leaf.attributes.position;for(let i=0;i<lp.count;i++){const t=lp.getZ(i),x=lp.getX(i);lp.setXYZ(i,x*Math.sin(Math.PI*(t*.92+.04))*(Math.round(t*12)%2?.65:1),Math.sin(t*2.6)*1.3-t*t*1.6-Math.abs(x)*.5,t);}
  leaf.computeVertexNormals();const leafM=std('#ffffff','leaf');leafM.side=T.DoubleSide;inst(scene,leaf,leafM,frond,true);
  const rockM=std('#ffffff','rock',1.5,1.5,1.4);rockM.flatShading=true;rockM.color.setScalar(1.25);
  inst(scene,rockGeo(),rockM,rocks,true);
  inst(scene,new T.CylinderGeometry(.45,.55,4,14),std('#5a9a5c','cactus',1,1),cactus,true);
  inst(scene,b,[wall,wall,plaster,plaster,wall,wall],houses,true);inst(scene,new T.ConeGeometry(1,1,4),std('#c25a42','roofTiles',3,1.5),roofs,true);
}
function buildCircuit(scene){
  const b=new T.BoxGeometry(1,1,1),std=(c,o)=>Tex.tiled(Tex.use(new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8},o)),'concrete',1,1,.8),5);
  const blk=(x,y,z,sx,sy,sz,c,solid)=>{const m=new T.Mesh(b,std(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=m.receiveShadow=true;scene.add(m);if(solid)for(let k=-sx/2;k<=sx/2;k+=6)put(colliders.boxes,x+k,z,{x:x+k,z,hx:3,hz:sz/2});return m;};
  const fans=[];
  for(let row=0;row<6;row++){blk(-30,(1.5+row*1.3)/2,866-row*2.4,250,1.5+row*1.3,2.4,row%2?'#8c9199':'#a3a8b0',row===0);
    for(let x=-150;x<92;x+=1.6)if(rnd()<.7)fans.push({x,y:2+row*1.3,z:866-row*2.4,sx:.6,sy:1,sz:.6,c:['#e33','#27d','#fd2','#2b6','#fff','#f80'][rnd()*6|0]});}
  blk(-30,6,849.8,252,12,.6,'#6b7078',true);for(const x of[-155.4,95.4])blk(x,4,858.6,.8,8,18,'#6b7078',true);
  blk(-30,12,855,256,.6,18,'#c0262c');for(let x=-150;x<=90;x+=40)blk(x,6,849,1,12,1,'#666');
  inst(scene,b,std('#ffffff'),fans);
  for(let i=0;i<9;i++){const x=-170+i*28;blk(x,4,940,26,8,16,'#d8dbe0',true);blk(x,2.6,931.8,20,5,.4,'#202329');blk(x,8.4,937,27,.8,22,i%2?'#c0262c':'#1b4db3');}
  blk(-40,.9,918,260,1.4,.8,'#e8e8e8',true);
  // start gantry and timing board
  for(const z of[889,911])blk(-60,4,z,1,8,1,'#333',false);blk(-60,8.4,900,1.2,1.6,23,'#15171c');
  const board=new T.Mesh(new T.PlaneGeometry(18,4),new T.MeshBasicMaterial({map:canvasTex(512,112,(g)=>{g.fillStyle='#07080c';g.fillRect(0,0,512,112);g.fillStyle='#ffd400';g.font='bold 52px monospace';g.textAlign='center';g.fillText('APEX  INTERNATIONAL',256,74,484);}),side:T.DoubleSide}));
  board.position.set(-60.7,11,900);board.rotation.y=-Math.PI/2;scene.add(board);
  for(let i=0;i<12;i++){const x=-240+i*55;blk(x,4,882,.2,8,.2,'#ddd');blk(x+1.6,7.2,882,3,1.8,.1,['#e33','#fd2','#2b6','#27d'][i%4]);}
  for(let i=0;i<3;i++)blk(-260+i*34,3,975,24,6,14,['#1b4db3','#c0262c','#2b2f36'][i],true); // paddock trucks
}
const peds=[],traffic=[];
function buildLife(scene){
  const P=[],N=[],C=[];
  const part=(g,x,y,z,c)=>{g=g.toNonIndexed();g.translate(x,y,z);P.push(...g.attributes.position.array);N.push(...g.attributes.normal.array);for(let i=0;i<g.attributes.position.count;i++)C.push(...c);};
  for(const s of[-1,1]){part(new T.BoxGeometry(.17,.8,.2),s*.12,.4,0,[.18,.18,.22]);part(new T.BoxGeometry(.11,.65,.14),s*.33,1.12,0,[.8,.8,.8]);}
  part(new T.BoxGeometry(.48,.68,.26),0,1.13,0,[1,1,1]);part(new T.SphereGeometry(.17,10,8),0,1.66,0,[1.5,1.1,.8]);
  const body=new T.BufferGeometry();for(const [n,a] of[['position',P],['normal',N],['color',C]])body.setAttribute(n,new T.Float32BufferAttribute(a,3));
  const m=new T.InstancedMesh(body,new T.MeshStandardMaterial({vertexColors:true}),140);m.castShadow=true;
  for(let i=0;i<140;i++){const bx=-300+120*(rnd()*6|0),bz=-300+120*(rnd()*6|0);peds.push({bx,bz,t:rnd()*4,v:.008+rnd()*.008});m.setColorAt(i,col.setHSL(rnd(),.6,.5));}
  m.frustumCulled=false;scene.add(m);peds.mesh=m;
  const lanes=roads.filter(r=>r.kind==='city'&&r!==roads[1]||r.closed&&r.w===16);
  for(let i=0;i<34;i++){const r=lanes[rnd()*lanes.length|0];const car=CarModel.simple(['#c33','#36c','#ddd','#333','#eb2','#4a6'][rnd()*6|0]);scene.add(car);traffic.push({r,i:rnd()*r.pts.length,dir:rnd()<.5?1:-1,mesh:car,v:9+rnd()*6,x:0,z:0,bump:0});}
}
function update(dt,px,pz,night){
  if(mats.seaTime)mats.seaTime.value+=dt;
  if(peds.mesh){peds.forEach((p,i)=>{p.t=(p.t+p.v*dt*8/4)%4;const s=p.t|0,f=p.t-s,E=50;
      const c=[[-E+f*2*E,-E],[E,-E+f*2*E],[E-f*2*E,E],[-E,E-f*2*E]][s];
      dummy.position.set(p.bx+c[0],.2+Math.abs(Math.sin(p.t*220))*.06,p.bz+c[1]);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();peds.mesh.setMatrixAt(i,dummy.matrix);});
    peds.mesh.instanceMatrix.needsUpdate=true;}
  for(const t of traffic){if(!t.mesh.visible)continue;const n=t.r.pts.length;const near=Math.hypot(t.x-px,t.z-pz)<9;
    t.bump=Math.max(0,t.bump-dt);const v=(near||t.bump)?0:t.v;t.i+=t.dir*v*dt/6;
    if(t.r.closed)t.i=(t.i+n)%n;else if(t.i>=n-1){t.i=n-1.001;t.dir=-1;}else if(t.i<0){t.i=0;t.dir=1;}
    const k=t.i|0,f=t.i-k,a=t.r.pts[k],b=t.r.pts[(k+1)%n];const h=Math.atan2((b.x-a.x)*t.dir,(b.z-a.z)*t.dir);
    t.x=a.x+(b.x-a.x)*f-Math.cos(h)*3.4;t.z=a.z+(b.z-a.z)*f+Math.sin(h)*3.4;
    t.mesh.position.set(t.x,a.y+(b.y-a.y)*f,t.z);t.mesh.rotation.y=h;}
}
function collide(o,rad){ // push a {x,z,vx,vz} body out of static geometry; returns impact speed
  let impact=0;const cx=Math.floor(o.x/CELL),cz=Math.floor(o.z/CELL);
  const bounce=(nx,nz,pen)=>{o.x+=nx*pen;o.z+=nz*pen;const vn=o.vx*nx+o.vz*nz;if(vn<0){o.vx-=nx*vn*1.3;o.vz-=nz*vn*1.3;o.vx*=.93;o.vz*=.93;impact=Math.max(impact,-vn);}};
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const k=(cx+i)+','+(cz+j);
    for(const c of colliders.circles.get(k)||[]){const dx=o.x-c.x,dz=o.z-c.z,d=Math.hypot(dx,dz);if(d<c.r+rad&&d>0)bounce(dx/d,dz/d,c.r+rad-d);}
    for(const b of colliders.boxes.get(k)||[]){const dx=o.x-b.x,dz=o.z-b.z,px=b.hx+rad-Math.abs(dx),pz=b.hz+rad-Math.abs(dz);
      if(px>0&&pz>0){if(px<pz)bounce(Math.sign(dx)||1,0,px);else bounce(0,Math.sign(dz)||1,pz);}}}
  if(Math.abs(o.x)>1850){o.x=Math.sign(o.x)*1850;o.vx*=-.3;} if(Math.abs(o.z)>1850){o.z=Math.sign(o.z)*1850;o.vz*=-.3;}
  return impact;
}
function build(scene){
  defineRoads();buildTerrain(scene);buildRoads(scene);findGarages();buildGarages(scene);buildCity(scene);buildNature(scene);buildCircuit(scene);
  tunnel(scene,roads[2],Math.floor(tracks.pass.pts.length*.42),Math.floor(tracks.pass.pts.length*.50),'#5d5a55');
  tunnel(scene,roads.find(r=>r.kind==='city'&&r.pts[0].x===120&&r.pts[0].z===-360),28,56,'#40444c');
  buildSea(scene);buildShoulders(scene);buildRoadside(scene);buildFillets(scene);buildRange(scene);buildSites(scene);buildExtras(scene);buildFlora(scene);buildJapan(scene);buildBoundary(scene);
  buildLife(scene);
}
const viewpoints=[{n:'Eagle Ridge',x:-640,z:-1150,pad:1},{n:'Falcon Point',x:420,z:-1050,pad:1},{n:'Lake Terrace',x:590,z:450,pad:1},{n:'Summit Lookout',x:-100,z:-1300},{n:'Lighthouse Bend',x:-1420,z:480},{n:'Red Mesa',x:1420,z:360},{n:'Skyline Park',x:0,z:0},{n:'Apex Paddock',x:-200,z:945},{n:'Coast Bridge',x:-1370,z:60}];
return {get blocked(){const out=[],seen=new Set();for(const l of colliders.circles.values())for(const c of l){if(seen.has(c))continue;seen.add(c);let hit=false;near(c.x,c.z,(g,d)=>{if(d<g.w/2-.8&&!inInlet(c.x,c.z))hit=true;});if(hit)out.push([Math.round(c.x),Math.round(c.z),+c.r.toFixed(1)]);}return out;},audit,trails,places,garages,garageAt,build,update,ground,nearestRoad,collide,region,tracks,roads,traffic,mats,viewpoints,canvasTex,clamp,smooth};
})();
