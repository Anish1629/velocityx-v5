'use strict';
/* Detailed surface textures, generated in code so the game still opens by double-click.
   Uses its own random generator, so the map layout (World's rnd) is not affected. */
const Tex = (()=>{
const T=THREE;
let seed=12345;const R=()=>(seed=(seed*48271)%2147483647)/2147483647;
const cl=v=>v<0?0:v>1?1:v, mix=(a,b,t)=>a+(b-a)*t, step=(a,b,v)=>{const t=cl((v-a)/(b-a));return t*t*(3-2*t);};

// tileable value noise, coordinates in 0..1
function lattice(n){const g=Float32Array.from({length:n*n},R);
  return (u,v)=>{const x=u*n,y=v*n,x0=Math.floor(x),y0=Math.floor(y);let fx=x-x0,fy=y-y0;fx*=fx*(3-2*fx);fy*=fy*(3-2*fy);
    const a=((x0%n)+n)%n,b=(a+1)%n,c=((y0%n)+n)%n,d=(c+1)%n;return mix(mix(g[c*n+a],g[c*n+b],fx),mix(g[d*n+a],g[d*n+b],fx),fy);};}
function fbm(base,octaves){const l=[];for(let i=0;i<octaves;i++)l.push(lattice(base<<i));
  return (u,v)=>{let s=0,a=.5,t=0;for(const f of l){s+=f(u,v)*a;t+=a;a*=.55;}return s/t;};}

function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function texture(c,srgb){const t=new T.CanvasTexture(c);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;return t;}
function normalFrom(height,w,h,k){
  const c=canvas(w,h),g=c.getContext('2d'),img=g.createImageData(w,h),at=(x,y)=>height[((y+h)%h)*w+(x+w)%w];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(at(x-1,y)-at(x+1,y))*k,dy=(at(x,y+1)-at(x,y-1))*k,l=Math.hypot(dx,dy,1),i=(y*w+x)*4;
    img.data.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],i);}
  g.putImageData(img,0,0);return texture(c,false);
}
/* fn(u,v,x,y) returns [r,g,b,height] with r,g,b in 0..255 */
function make(w,h,bump,fn,over){
  const c=canvas(w,h),g=c.getContext('2d'),img=g.createImageData(w,h),ht=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=fn(x/w,y/h,x,y),i=(y*w+x)*4;img.data[i]=p[0];img.data[i+1]=p[1];img.data[i+2]=p[2];img.data[i+3]=255;ht[y*w+x]=p[3];}
  g.putImageData(img,0,0);if(over)over(g,w,h,ht);
  return {map:texture(c,true),normalMap:normalFrom(ht,w,h,bump)};
}
const grey=(v,h,tr=1,tg=1,tb=1)=>[v*tr,v*tg,v*tb,h];
// short random strokes, wrapped at the edges
function strokes(g,w,h,n,len,width,colour,angle,spread){
  g.lineWidth=width;g.lineCap='round';
  for(let i=0;i<n;i++){const x=R()*w,y=R()*h,a=angle+(R()-.5)*spread,l=len*(.5+R()),dx=Math.cos(a)*l,dy=Math.sin(a)*l;g.strokeStyle=colour(R());
    for(const ox of x<l?[0,w]:x>w-l?[0,-w]:[0])for(const oy of y<l?[0,h]:y>h-l?[0,-h]:[0]){g.beginPath();g.moveTo(x+ox,y+oy);g.lineTo(x+ox+dx,y+oy+dy);g.stroke();}}
}

/* ground: near-white tints, multiplied by the terrain's own colours */
function grass(){const big=fbm(4,4),mid=fbm(24,3),fine=fbm(128,2),dry=fbm(6,3);
  return make(512,512,3,(u,v)=>{const b=big(u,v),m=mid(u,v),f=fine(u,v),d=step(.52,.7,dry(u,v));
    const l=160+(b-.5)*45+(m-.5)*115+(f-.5)*120;return [l*mix(1,1.22,d),l*mix(1.06,1.09,d),l*mix(.86,.78,d),m*1.5+f];},
    (g,w,h)=>strokes(g,w,h,9000,7,1.2,r=>r<.5?`rgba(30,55,10,${r*.8})`:`rgba(225,245,150,${(r-.5)*.8})`,-Math.PI/2,1.6));}
function sand(){const big=fbm(4,4),warp=fbm(5,3),fine=fbm(256,1),mid=fbm(32,3);
  return make(512,512,2.5,(u,v)=>{const r=Math.sin((v*14+u*3+warp(u,v)*2.5)*Math.PI*2),f=fine(u,v),m=mid(u,v);
    const l=215+r*14+(big(u,v)-.5)*60+(f-.5)*75+(m-.5)*40,p=f>.82?-55:0;return [l+p,(l+p)*.98,(l+p)*.93,r*.8+f*.9+m];});}
function rock(){const big=fbm(4,5),crack=fbm(6,4),fine=fbm(96,2);
  return make(512,512,5,(u,v)=>{const b=big(u,v),k=1-Math.abs(crack(u,v)*2-1),c=step(.9,.99,k),f=fine(u,v);
    const strata=Math.sin((v*9+b*2)*Math.PI*2);const l=205+(b-.5)*170+(f-.5)*80+strata*10-c*95;
    return [l*1.03,l,l*.95,b*5+f-c*2];});}
function paving(){const big=fbm(4,4),mid=fbm(32,3),fine=fbm(256,1);
  return make(512,512,1.3,(u,v)=>{const jx=(u*4)%1,jy=(v*4)%1,j=Math.min(jx,1-jx,jy,1-jy)<.012,tone=((Math.floor(u*4)*7+Math.floor(v*4)*13)%5-2)*6;
    const f=fine(u,v),m=mid(u,v),l=205+tone+(big(u,v)-.5)*70+(m-.5)*45+(f-.5)*20-(j?38:0);return grey(l,(j?-.8:0)+f*.2+m*.4);});}

/* asphalt road: u runs across the road, v along 12 m of it */
function asphalt(kind){const patch=fbm(4,4),agg=fbm(512,1),agg2=fbm(256,1),stain=fbm(10,4),crack=fbm(7,4),wear=fbm(16,3);
  const race=kind==='race';
  return make(1024,1024,.7,(u,v,x)=>{const a=agg(u,v),a2=agg2(u,v),p=patch(u,v),s=step(.6,.75,stain(u,v));
    const track=Math.exp(-(((u-.27)/.055)**2))+Math.exp(-(((u-.73)/.055)**2));
    let l=(race?52:66)+(p-.5)*38+(a-.5)*24+(a2-.5)*11-s*10-track*(race?17:9);if(a>.82)l+=11;
    const k=race?0:step(.955,.995,1-Math.abs(crack(u,v)*2-1))*step(.45,.6,p);l-=k*11;
    let r=l,g=l*1.01,b=l*1.06,h=a*1.2+a2-k*2;
    const w=wear(u,v),px=u*1024,edge=kind!=='plain'&&((px>30&&px<50)||(px>974&&px<994)),centre=!race&&kind!=='plain'&&Math.abs(px-512)<11&&v<.55;
    if(edge||centre){const q=cl(1.25-step(.45,.75,w)*.6-(a<.35?.4:0));
      const col=centre?[226,184,56]:[218,222,224];r=mix(r,col[0],q);g=mix(g,col[1],q);b=mix(b,col[2],q);h+=q*.6;}
    return [r,g,b,h];});}
function concrete(){const big=fbm(3,5),fine=fbm(128,2),drip=fbm(32,3),mask=fbm(5,3);
  return make(512,512,2.5,(u,v)=>{const jx=(u*2)%1,jy=(v*2)%1,j=Math.min(jx,1-jx,jy,1-jy)<.006;
    const hole=Math.hypot(Math.min(Math.abs(jx-.12),Math.abs(jx-.88)),Math.min(Math.abs(jy-.12),Math.abs(jy-.88)))<.02;
    const f=fine(u,v),st=step(.5,.75,drip(u,v*.12))*mask(u,v),l=218+(big(u,v)-.5)*75+(f-.5)*55-st*70-(j?60:0)-(hole?75:0);
    return [l,l*.99,l*.96,f*.6-(j?1.5:0)-(hole?2:0)];});}
function curb(){const n=fbm(8,4),f=fbm(64,2);
  return make(64,256,2,(u,v)=>{const d=(n(u,v*.999)-.5)*70+(f(u,v)-.5)*60,c=v<.5?[212,40,34]:[232,232,226];return [c[0]+d,c[1]+d,c[2]+d,f(u,v)];});}
function bark(){const a=fbm(24,3),b=fbm(8,4),f=fbm(96,2);
  return make(256,256,4,(u,v)=>{const ridge=Math.abs(a(u,v*.12)*2-1),l=110+ridge*190+(b(u,v)-.5)*60+(f(u,v)-.5)*70;return grey(l,ridge*3+f(u,v),1.05,1,.92);});}
function needles(){const n=fbm(8,4);
  return make(512,512,0,(u,v)=>grey(120+(n(u,v)-.5)*120,0),(g,w,h,ht)=>{
    strokes(g,w,h,9000,14,2,r=>`rgb(${60+r*190|0},${75+r*180|0},${50+r*150|0})`,Math.PI/2,1.5);
    const d=g.getImageData(0,0,w,h).data;for(let i=0;i<ht.length;i++)ht[i]=d[i*4+1]/90;});}
function leaf(){const n=fbm(12,3),f=fbm(96,2);
  return make(256,512,3,(u,v)=>{const rib=Math.abs(u-.5)<.025,s=(v*22+Math.abs(u-.5)*7)%1,cut=s<.22;
    const l=205+(n(u,v)-.5)*90+(f(u,v)-.5)*50-(cut?75:0)+(rib?50:0);return grey(l,(rib?2:0)+(cut?-1:s),rib?1.15:1,1,.85);});}
function cactus(){const n=fbm(8,4),f=fbm(128,1);
  return make(256,256,4,(u,v)=>{const rib=Math.abs(Math.sin(u*Math.PI*12)),spine=((u*12+.5)%1<.12)&&((v*14)%1<.18);
    const l=150+rib*80+(n(u,v)-.5)*70+(f(u,v)-.5)*30;return spine?[250,240,205,rib*3+1]:grey(l,rib*3,.97,1,.9);});}
function roofTiles(){const n=fbm(6,4),f=fbm(64,2);
  return make(256,256,4,(u,v)=>{const row=Math.floor(v*10),x=(u*10+(row%2)*.5)%1,y=(v*10)%1,round=Math.sin(x*Math.PI);
    const tone=((row*7+Math.floor(u*10+(row%2)*.5)*13)%7-3)*9,l=130+y*75+round*40+tone+(n(u,v)-.5)*55+(f(u,v)-.5)*40;return grey(l,y*2.5+round);});}
function gravel(){const a=fbm(64,2),b=fbm(4,4);
  return make(256,256,3,(u,v)=>{const g=a(u,v),l=150+(g-.5)*170+(b(u,v)-.5)*70;return grey(l,g*2);});}
function water(){const a=fbm(8,4);return make(256,256,5,(u,v)=>grey(255,a(u,v)*3));}
/* one face of a house: plaster, two windows each side of a door */
function house(){const n=fbm(5,4),f=fbm(128,2);
  return make(512,512,2,(u,v)=>{const x=f(u,v),l=232+(n(u,v)-.5)*50+(x-.5)*45-step(.88,1,v)*55;return grey(l,x);},
    (g)=>{const win=(x,y)=>{g.fillStyle='#8a7563';g.fillRect(x-8,y-8,96,116);g.fillStyle='#2b4256';g.fillRect(x,y,80,100);
        g.fillStyle='rgba(190,220,245,.35)';g.fillRect(x+4,y+4,30,44);g.fillStyle='#eee8da';g.fillRect(x+37,y,6,100);g.fillRect(x,y+47,80,6);g.fillStyle='#6d5c4e';g.fillRect(x-14,y+108,108,10);};
      for(const x of[50,382]){win(x,90);win(x,300);}win(216,90);
      g.fillStyle='#8a7563';g.fillRect(208,292,96,220);g.fillStyle='#5a3c2a';g.fillRect(218,302,76,210);g.fillStyle='#3f2a1d';g.fillRect(232,322,48,70);g.fillRect(232,412,48,80);g.fillStyle='#d9b45a';g.fillRect(278,405,9,9);});}
/* building face: 6 windows x 15 floors, same grid as the night-time lit windows */
function facade(){const n=fbm(4,5),f=fbm(128,2),S=8;
  const c=canvas(64*S,128*S),g=c.getContext('2d'),hc=canvas(64*S,128*S),hg=hc.getContext('2d');
  const base=make(64*S,128*S,0,(u,v)=>grey(206+(n(u,v)-.5)*60+(f(u,v)-.5)*40,0)).map.image;g.drawImage(base,0,0);
  hg.fillStyle='#888';hg.fillRect(0,0,c.width,c.height);
  for(let y=0;y<128;y+=8){g.fillStyle='rgba(0,0,0,.22)';g.fillRect(0,(y+1)*S,c.width,S);g.fillStyle='rgba(255,255,255,.35)';g.fillRect(0,(y+2)*S,c.width,3);
    hg.fillStyle='#ccc';hg.fillRect(0,(y+1)*S,c.width,2*S);}
  for(let y=4;y<124;y+=8)for(let x=4;x<60;x+=10){const X=x*S,Y=y*S,w=7*S,h=5*S;
    g.fillStyle='#3c424c';g.fillRect(X-4,Y-4,w+8,h+8);
    const gr=g.createLinearGradient(X,Y,X+w*.4,Y+h);const t=R()*30;gr.addColorStop(0,`rgb(${110+t},${140+t},${175+t})`);gr.addColorStop(1,`rgb(${40+t},${58+t},${80+t})`);g.fillStyle=gr;g.fillRect(X,Y,w,h);
    if(R()<.3){g.fillStyle='rgba(225,215,195,.7)';g.fillRect(X,Y,w,h*R()*.7);}
    g.fillStyle='#565d69';g.fillRect(X+w/2-2,Y,4,h);g.fillStyle='#e6e8ec';g.fillRect(X-5,Y+h+3,w+10,5);
    hg.fillStyle='#222';hg.fillRect(X-2,Y-2,w+4,h+4);hg.fillStyle='#eee';hg.fillRect(X-5,Y+h+2,w+10,8);}
  const d=hg.getImageData(0,0,c.width,c.height).data,ht=new Float32Array(c.width*c.height);for(let i=0;i<ht.length;i++)ht[i]=d[i*4]/80;
  return {map:texture(c,true),normalMap:normalFrom(ht,c.width,c.height,1.5)};}
function carbon(){return make(128,128,2,(u,v,x,y)=>{const a=((x>>3)+(y>>3))&1,s=Math.sin(((a?x:y)%8)/8*Math.PI);return grey(a?150+s*105:100+s*70,s);});}
function tread(){const f=fbm(64,2);return make(256,64,3,(u,v)=>{const groove=Math.abs((v*4)%1-.5)<.09||((u*48+Math.abs(v-.5)*6)%1)<.14,l=(groove?120:235)+(f(u,v)-.5)*50;return grey(l,groove?-1.5:f(u,v));});}

const cache={};
const all={grass,sand,rock,paving,concrete,curb,bark,needles,leaf,cactus,roofTiles,gravel,water,house,facade,carbon,tread,road:()=>asphalt('road'),race:()=>asphalt('race'),plain:()=>asphalt('plain')};
const get=name=>cache[name]||(cache[name]=all[name]());

/* apply a named surface to a material. rx, ry: repeats over the geometry's UVs */
function use(mat,name,rx=1,ry=rx,strength=1){
  const s=get(name),a=s.map.clone(),b=s.normalMap.clone();a.repeat.set(rx,ry);b.repeat.set(rx,ry);
  mat.map=a;mat.normalMap=b;mat.normalScale.set(strength,strength);return mat;
}
/* for scaled boxes: repeat by real size (tu x tv metres per tile) instead of stretching */
function tiled(mat,tu,tv=tu){
  mat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
  {
    #ifdef USE_INSTANCING
      mat4 sm=modelMatrix*instanceMatrix;
    #else
      mat4 sm=modelMatrix;
    #endif
    vec3 sc=vec3(length(sm[0].xyz),length(sm[1].xyz),length(sm[2].xyz));
    vec2 sz=abs(normal.x)>.5?sc.zy:abs(normal.y)>.5?sc.xz:sc.xy;
    vec2 k=sz/vec2(${tu.toFixed(2)},${tv.toFixed(2)});
    #ifdef USE_MAP
      vMapUv*=k;
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv*=k;
    #endif
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv*=k;
    #endif
  }`);};
  mat.customProgramCacheKey=()=>'tiled'+tu+'x'+tv;return mat;
}
return {get,use,tiled,fbm};
})();
