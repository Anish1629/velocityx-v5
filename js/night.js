/* Night lighting: every street lamp and the headlights light surfaces inside the material shader.
   Lamps are baked into one top-down map, so hundreds of them cost the same as one. */
const Night=(()=>{
  const N=1024,S=3800,data=new Uint8Array(N*N*4),map=new THREE.DataTexture(data,N,N);
  map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
  const u={nMap:{value:map},nLamp:{value:0},nHead:{value:new THREE.Vector4()},nDir:{value:new THREE.Vector3(0,1,0)},nNeon:{value:new THREE.Vector4()},nNeonC:{value:new THREE.Vector3()},nNeonF:{value:new THREE.Vector2(0,1)}};
  const NEON={Red:'#ff1f2d',Blue:'#1f4dff',Green:'#1dff5a',Purple:'#8a2bff',Pink:'#ff2fa8',Cyan:'#14e8ff',White:'#e8f0ff',Orange:'#ff7a12',Yellow:'#ffe11a'};
  function neon(x,y,z,h,c){if(!c||c.neon!=='On'){u.nNeon.value.w=0;return;}u.nNeon.value.set(x,y,z,{Tight:.55,Normal:.9,Wide:1.4}[c.neonSpread]);u.nNeonF.value.set(Math.sin(h),Math.cos(h));
    const k=new THREE.Color(NEON[c.neonColor]).multiplyScalar({Low:.5,Medium:1,High:1.8}[c.neonBright]);u.nNeonC.value.set(k.r,k.g,k.b);}
  const acc=new Float32Array(N*N*3),top=new Float32Array(N*N),best=new Float32Array(N*N);
  function bake(list){
    for(const l of list){const col=new THREE.Color(l.c),R=l.r/S*N,cx=(l.x+S/2)/S*N,cz=(l.z+S/2)/S*N;
      for(let j=Math.floor(cz-R);j<=cz+R;j++)for(let i=Math.floor(cx-R);i<=cx+R;i++){if(i<0||j<0||i>=N||j>=N)continue;
        const d=Math.hypot(i+.5-cx,j+.5-cz)/R;if(d>=1)continue;const f=(1-d*d)**2,k=j*N+i;
        acc[k*3]+=col.r*f;acc[k*3+1]+=col.g*f;acc[k*3+2]+=col.b*f;if(f>best[k]){best[k]=f;top[k]=l.y;}}}
    // lamp height spreads to empty neighbours so filtering never mixes in zero
    for(let k=0;k<N*N;k++){const y=top[k]||top[k-1]||top[k+1]||top[k-N]||top[k+N]||0;
      for(let c=0;c<3;c++)data[k*4+c]=Math.min(255,acc[k*3+c]*200);data[k*4+3]=Math.max(0,Math.min(255,(y+10)*1.25));}
    map.needsUpdate=true;
  }
  const frag=`
  {vec3 gn=inverseTransformDirection(normal,viewMatrix);if(gn.y>.75&&vNW.y>-2.){vec2 q=vNW.xz*.045,i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
    #define NH(v) fract(sin(dot(v,vec2(41.3,289.1)))*4375.85)
    float n=mix(mix(NH(i),NH(i+vec2(1,0)),f.x),mix(NH(i+vec2(0,1)),NH(i+1.),f.x),f.y);outgoingLight*=.87+.26*n;}}
  if(nNeon.w>0.){vec2 q=vNW.xz-nNeon.xz;float al=dot(q,nNeonF),ac=dot(q,vec2(nNeonF.y,-nNeonF.x));
    float d=length(vec2(max(abs(ac)-.75,0.),max(abs(al)-1.7,0.)));float g=exp(-d*d/(nNeon.w*nNeon.w))*(1.-smoothstep(.24,.4,vNW.y-nNeon.y));
    outgoingLight+=nNeonC*g*(diffuseColor.rgb*1.6+.12);}
  if(nLamp>0.||nHead.w>0.){
    vec3 nw=inverseTransformDirection(normal,viewMatrix),add=vec3(0.);
    vec4 L=texture2D(nMap,(vNW.xz+1900.)/3800.);float dh=vNW.y-(L.a*204.-10.);
    add+=L.rgb*nLamp*2.6*(1.-smoothstep(-.5,1.5,dh))*smoothstep(-22.,-11.,dh)*(.65+.35*max(nw.y,0.));
    if(nHead.w>0.){
      float hi=nDir.z;vec2 rel=vNW.xz-nHead.xz,f=nDir.xy;float a=dot(rel,f),s=dot(rel,vec2(f.y,-f.x)),h=vNW.y-nHead.y;
      if(a>0.){float reach=mix(30.,75.,hi),w=.55+a*mix(.2,.15,hi);
        float beam=exp(-pow((s-.62)/w,2.))+exp(-pow((s+.62)/w,2.));
        beam*=smoothstep(.3,3.,a)/(1.+pow(a/reach,2.))*(1.-smoothstep(reach*1.4,reach*2.4,a));
        beam*=1.-smoothstep(0.,mix(.6,4.,hi),h-mix(.85,2.5,hi));
        float face=clamp(dot(nw,normalize(vec3(-rel.x,1.6,-rel.y))),0.,1.);
        add+=vec3(.86,.91,1.)*beam*(.45+face)*nHead.w;}}
    outgoingLight+=diffuseColor.rgb*add+add*.012;
  }
  `;
  const P=THREE.MeshStandardMaterial.prototype;
  P.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);
    sh.vertexShader='varying vec3 vNW;\n'+sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 nwp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      nwp=instanceMatrix*nwp;
      #endif
      vNW=(modelMatrix*nwp).xyz;`);
    sh.fragmentShader='varying vec3 vNW;uniform sampler2D nMap;uniform float nLamp;uniform vec4 nHead;uniform vec4 nNeon;uniform vec3 nNeonC;uniform vec2 nNeonF;uniform vec3 nDir;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',frag+'#include <opaque_fragment>')
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      {
      #define WH(v) fract(sin(dot(v,vec2(27.6,57.3)))*5143.7)
      float w1,w2;vec2 q,i,f;
      q=(vNW.xz+vNW.y*.7)*.31;i=floor(q);f=fract(q);f=f*f*(3.-2.*f);w1=mix(mix(WH(i),WH(i+vec2(1,0)),f.x),mix(WH(i+vec2(0,1)),WH(i+1.),f.x),f.y);
      q=vec2(vNW.x+vNW.z,vNW.y*.25)*2.1;i=floor(q);f=fract(q);f=f*f*(3.-2.*f);w2=mix(mix(WH(i),WH(i+vec2(1,0)),f.x),mix(WH(i+vec2(0,1)),WH(i+1.),f.x),f.y);
      #ifdef WEAR_ROAD
        float patchy=smoothstep(.62,.85,w1);diffuseColor.rgb=mix(diffuseColor.rgb*(.9+.2*w1),vec3(.09,.075,.055),patchy*.22);roughnessFactor=clamp(roughnessFactor-.25*smoothstep(.55,.9,1.-w1),.05,1.);
      #endif
      #ifdef WEAR_STONE
        float moss=smoothstep(.55,.8,w1)*(1.-smoothstep(1.,7.,vNW.y));diffuseColor.rgb*=.82+.28*w2;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.12,.03),moss*.65);roughnessFactor=min(1.,roughnessFactor+moss*.2);
      #endif
      #ifdef WEAR_PAINT
        diffuseColor.rgb*=.8+.3*w1;float chip=smoothstep(.78,.92,w2*w1+.22);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.05,.025),chip*.7);roughnessFactor=min(1.,roughnessFactor+chip*.35);
      #endif
      #ifdef WEAR_WOOD
        diffuseColor.rgb*=.65+.7*w2;
      #endif
      }`);};
  P.customProgramCacheKey=()=>'night4';
  let high=false;
  addEventListener('keydown',e=>{if(e.code==='KeyH'&&!e.repeat)high=!high;});
  addEventListener('click',e=>{if(e.target.id==='dial')high=!high;});
  const wear=(m,k)=>{m.defines=Object.assign({},m.defines,{[k]:''});return m;};
  return{u,bake,neon,wear,get high(){return high;}};
})();
