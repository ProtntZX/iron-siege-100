/* Iron Siege 100 — lightweight optimized build */
"use strict";
const $=id=>document.getElementById(id);
if(!window.THREE){$('menu').innerHTML='<h2>Could not load the 3D engine</h2><p>Check your internet connection and reload the page.</p>';throw new Error('three.js missing');}

/* ---------- saved progress ---------- */
const KEY='ironSiege.v1';
let save={unlocked:1,score:0,all:false,low:false};
try{Object.assign(save,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const persist0=1;
const OLD_UNLOCK=[1,5,15,25];
if(!save.owned){save.owned=OLD_UNLOCK.map((u,i)=>save.unlocked>=u?i:-1).filter(i=>i>=0);save.cash=Math.round((save.score||0)/10)}
save.cash=save.cash||0;save.frags=save.frags??3;save.plates=save.plates||0;save.up=Object.assign({dmg:0,hp:0,reload:0},save.up);save.weapon=save.weapon||0;
save.career=Object.assign({kills:0,heads:0,wins:0,matches:0,deaths:0,best:0},save.career);
save.set=Object.assign({sens:1,ads:1,touch:1,invert:false,master:.8,guns:1,fxv:1,mute:false,fixedStick:false,opacity:1},save.set);
save.layout=save.layout||{};
if(!save.gfx)save.gfx='medium';
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch(e){}if(window.onGameSave)window.onGameSave()};
if(!save.perfLight){save.perfLight=1;if(save.gfx==='high')save.gfx='medium';persist()}

/* multiplayer state (the code is near the end) */
const net={room:null,status:'wait',transport:'none',wsUrl:'',game:null,host:false,mode:null,wr:'all',live:false,match:0,lv:1,df:'normal',down:0,prot:0,eid:0};
const WR_INFO={all:{lbl:'ALL GUNS',w:-1},sn:{lbl:'SNIPER ONLY',w:2},sg:{lbl:'SHOTGUN RUSH',w:1}};
const ruleGun=()=>net.live&&WR_INFO[net.wr]&&WR_INFO[net.wr].w>=0?WR_INFO[net.wr].w:-1;
const pvp=()=>net.live&&(net.mode==='dm'||net.mode==='tdm'), coopHost=()=>net.live&&net.mode==='co'&&net.host, coopGuest=()=>net.live&&net.mode==='co'&&!net.host;
const isDmMode=m=>m==='dm'||m==='tdm';
const teamOf=peer=>{if(net.mode!=='tdm')return -1;const me=myPeer(),ids=[...(me?[me]:[]),...members().map(p=>p.peer)].sort();const idx=ids.indexOf(peer);return idx<0?-1:(idx%2)};

/* ---------- helpers ---------- */
const rand=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
function seeded(s){return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646}}

/* ---------- renderer ---------- */
const renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.autoClear=false;
const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(0x8899aa,.012);
const camera=new THREE.PerspectiveCamera(75,1,.1,600);
camera.rotation.order='YXZ';
const gunScene=new THREE.Scene(), gunCam=new THREE.PerspectiveCamera(55,1,.01,10);

/* ---------- procedural textures ---------- */
function canvasTex(size,draw,rx=1,ry=1,color=true){
  const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
  if(color)t.encoding=THREE.sRGBEncoding;
  t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;
}
function noise(g,s,n,a,dot=2){for(let i=0;i<n;i++){const v=Math.random()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${Math.random()*a})`;g.fillRect(Math.random()*s,Math.random()*s,rand(1,dot),rand(1,dot))}}
function blotch(g,s,n,col,r){for(let i=0;i<n;i++){const x=Math.random()*s,y=Math.random()*s,R=rand(r*.3,r),gr=g.createRadialGradient(x,y,0,x,y,R);gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-R,y-R,R*2,R*2)}}
const groundDraw=(g,s)=>{
  g.fillStyle='#b8c0c8';g.fillRect(0,0,s,s);
  const t=s/4;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const v=180+((x*7+y*13)%9)-4;
    const gr=g.createLinearGradient(x*t,y*t,(x+1)*t,(y+1)*t);
    gr.addColorStop(0,`rgb(${v+4},${v+6},${v+10})`);gr.addColorStop(1,`rgb(${v-5},${v-3},${v+1})`);
    g.fillStyle=gr;g.fillRect(x*t+2,y*t+2,t-4,t-4);
    g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=1.5;g.strokeRect(x*t+3,y*t+3,t-6,t-6);
  }
  g.strokeStyle='rgba(40,48,58,.24)';g.lineWidth=3;
  for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*t,0);g.lineTo(i*t,s);g.moveTo(0,i*t);g.lineTo(s,i*t);g.stroke()}
};
const brickDraw=(g,s)=>{
  g.fillStyle='#8c96a0';g.fillRect(0,0,s,s);
  const cols=4,rows=4,cw=s/cols,rh=s/rows;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const gr=g.createLinearGradient(c*cw,r*rh,c*cw,(r+1)*rh);
    const v=134+((r*11+c*7)%10)-4;
    gr.addColorStop(0,`rgb(${v+12},${v+15},${v+20})`);gr.addColorStop(1,`rgb(${v-8},${v-6},${v-2})`);
    g.fillStyle=gr;g.fillRect(c*cw+3,r*rh+3,cw-6,rh-6);
    g.strokeStyle='rgba(255,255,255,.14)';g.lineWidth=1.5;g.strokeRect(c*cw+5,r*rh+5,cw-10,rh-10);
  }
  g.fillStyle='rgba(22,28,36,.32)';g.fillRect(0,s*.78,s,s*.035);
  g.fillStyle='rgba(255,165,65,.38)';g.fillRect(0,s*.765,s,s*.015);
};
const crateDraw=(g,s)=>{
  const gr=g.createLinearGradient(0,0,0,s);gr.addColorStop(0,'#9e815c');gr.addColorStop(1,'#755d3e');g.fillStyle=gr;g.fillRect(0,0,s,s);
  g.strokeStyle='rgba(36,28,20,.55)';g.lineWidth=s*.09;g.strokeRect(s*.045,s*.045,s*.91,s*.91);
  g.strokeStyle='rgba(255,255,255,.12)';g.lineWidth=2;g.strokeRect(s*.11,s*.11,s*.78,s*.78);
  g.fillStyle='rgba(255,166,56,.7)';g.fillRect(s*.14,s*.46,s*.72,s*.06);
  g.fillStyle='#242a32';for(const x of[.07,.93])for(const y of[.07,.93]){g.beginPath();g.arc(x*s,y*s,4,0,7);g.fill()}
};
const metalDraw=(g,s)=>{
  g.fillStyle='#c5ccd4';g.fillRect(0,0,s,s);
  for(let i=0;i<s;i+=s/12){const gr=g.createLinearGradient(i,0,i+s/12,0);gr.addColorStop(0,'rgba(0,0,0,.2)');gr.addColorStop(.45,'rgba(255,255,255,.2)');gr.addColorStop(1,'rgba(0,0,0,.2)');g.fillStyle=gr;g.fillRect(i,0,s/12,s)}
  g.fillStyle='rgba(255,255,255,.12)';g.fillRect(0,s*.08,s,s*.04);g.fillRect(0,s*.88,s,s*.04);
};
const camoDraw=(g,s)=>{
  const gr=g.createLinearGradient(0,0,s,s);gr.addColorStop(0,'#cfd5dc');gr.addColorStop(1,'#aeb6bf');g.fillStyle=gr;g.fillRect(0,0,s,s);
  g.strokeStyle='rgba(255,255,255,.12)';g.lineWidth=1.5;for(let i=0;i<s;i+=16){g.beginPath();g.moveTo(i,0);g.lineTo(i,s);g.moveTo(0,i);g.lineTo(s,i);g.stroke()}
};

const groundTex=canvasTex(512,groundDraw,18,18), groundBump=canvasTex(512,groundDraw,18,18,false);
const brickTex=canvasTex(512,brickDraw), crateTex=canvasTex(256,crateDraw), metalTex=canvasTex(256,metalDraw), camoTex=canvasTex(128,camoDraw);
const std=o=>new THREE.MeshStandardMaterial(o);
function normalTex(tex,strength){const src=tex.image,w=src.width,d=src.getContext('2d').getImageData(0,0,w,w).data,c=document.createElement('canvas');c.width=c.height=w;const g=c.getContext('2d'),o=g.createImageData(w,w);
  const h=(x,y)=>{const i=(((y+w)%w)*w+((x+w)%w))*4;return(d[i]+d[i+1]+d[i+2])/765};
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){const nx=(h(x-1,y)-h(x+1,y))*strength,ny=(h(x,y+1)-h(x,y-1))*strength,l=Math.hypot(nx,ny,1),i=(y*w+x)*4;o.data[i]=(nx/l*.5+.5)*255;o.data[i+1]=(ny/l*.5+.5)*255;o.data[i+2]=(1/l*.5+.5)*255;o.data[i+3]=255}
  g.putImageData(o,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.copy(tex.repeat);t.anisotropy=tex.anisotropy;return t}
let bgTex=null,groundArt=null;const groundProc=groundTex;
/* ---------- PBR maps ----------
   Built from each colour texture: a normal map for relief, and one packed map holding
   cavity shadow (red), roughness (green) and metalness (blue). */
function blurWrap(a,w,r){const t=new Float32Array(a.length),o=new Float32Array(a.length),n=r*2+1;
  for(const[src,dst,step,line]of[[a,t,1,w],[t,o,w,1]])for(let j=0;j<w;j++){const at=i=>src[j*line+((i+w)%w)*step];let sum=0;for(let i=-r;i<=r;i++)sum+=at(i);
    for(let i=0;i<w;i++){dst[j*line+i*step]=sum/n;sum+=at(i+r+1)-at(i-r)}}
  return o}
// o: n relief strength, r base roughness, v how much dark areas differ, ao cavity depth, metal (0-1), rust true if brown patches are dull rust
function pbr(m,o){
  const w=m.map.image.width,d=m.map.image.getContext('2d').getImageData(0,0,w,w).data,lum=new Float32Array(w*w);let mean=0;
  for(let i=0;i<w*w;i++){lum[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255;mean+=lum[i]}mean/=w*w;
  const soft=o.ao?blurWrap(lum,w,Math.max(2,w>>6)):null,c=document.createElement('canvas');c.width=c.height=w;const g=c.getContext('2d'),out=g.createImageData(w,w);
  for(let i=0;i<w*w;i++){const rust=o.rust?clamp((d[i*4]-d[i*4+2]-12)/50,0,1):0;
    out.data[i*4]=soft?clamp(1-(soft[i]-lum[i])*o.ao,.35,1)*255:255;
    out.data[i*4+1]=clamp(o.r+(mean-lum[i])*o.v+rust*.4,.08,1)*255;
    out.data[i*4+2]=clamp((o.metal||0)*(1-rust),0,1)*255;out.data[i*4+3]=255}
  g.putImageData(out,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.copy(m.map.repeat);t.anisotropy=m.map.anisotropy;
  if(m.userData.orm)m.userData.orm.dispose();m.userData.orm=t;
  m.roughnessMap=t;m.roughness=1;if(o.ao)m.aoMap=t;if(o.metal!==undefined){m.metalnessMap=t;m.metalness=1}
  if(o.n){if(m.normalMap)m.normalMap.dispose();m.normalMap=normalTex(m.map,o.n);m.bumpMap=null}
  m.needsUpdate=true;
}
const SURF={ground:{n:.9,r:.82,v:.22,ao:1.4},wall:{n:1.1,r:.68,v:.24,ao:1.4},concrete:{n:.8,r:.74,v:.24,ao:1.2},wood:{n:.9,r:.52,v:.3,ao:1.3},
  paintedMetal:{n:1.1,r:.34,v:.22,ao:1.0,metal:.78,rust:false},sack:{n:1.2,r:.86,v:.16,ao:1.5},cloth:{n:.7,r:.68,v:.2,ao:1.0}};
const GS={}; // the two ground looks: painted (from the photo) and plain (snow)
const M={
  ground:std({map:groundTex,bumpMap:groundBump,bumpScale:.09,roughness:.95}),
  brick:std({map:brickTex,bumpMap:brickTex,bumpScale:.12,roughness:.9}),
  crate:std({map:crateTex,bumpMap:crateTex,bumpScale:.05,roughness:.8}),
  cont:[0x9a3b2c,0x2f5f7a,0x56703c,0x9a7b2f].map(c=>std({map:metalTex,bumpMap:metalTex,bumpScale:.08,color:c,metalness:.55,roughness:.55})),
  concrete:std({map:groundTex.clone(),color:0xb9b9b9,roughness:.95}),
    barrel:std({map:metalTex,color:0xc2331f,metalness:.6,roughness:.45}),
  steel:std({color:0x3b4148,metalness:.85,roughness:.35}),
  black:std({color:0x15171a,metalness:.6,roughness:.5}),
  skin:std({color:0xb98266,roughness:.8}),
  soldier:std({map:camoTex,color:0x66704a,roughness:.9}),
  rusher:std({map:camoTex,color:0x7a3a30,roughness:.85}),
  heavy:std({map:camoTex,color:0x56616c,metalness:.5,roughness:.55}),
  sniper:std({map:camoTex,color:0x8a7a58,roughness:.95}),
  drone:std({color:0x2b3038,metalness:.8,roughness:.3}),
  gunBody:std({color:0x30343a,metalness:.8,roughness:.38}),
  gunGrip:std({color:0x17181a,roughness:.75}),
  wood:std({map:crateTex,color:0xb07a50,roughness:.6}),
  glove:std({color:0x2a261f,roughness:.9}),
  sleeve:std({map:camoTex,color:0x55603e,roughness:.95}),
};
M.concrete.map.repeat.set(1,1);M.concrete.map.needsUpdate=true;
for(const[m,k]of[[M.ground,2.2],[M.brick,3.5],[M.crate,2],[M.concrete,1.6]]){m.normalMap=normalTex(m.map,k);m.bumpMap=null}
const contN=normalTex(metalTex,3);M.cont.forEach(m=>{m.normalMap=contN;m.bumpMap=null});
const bag=std({map:camoTex,color:0xa8946a,roughness:1}),rust=std({map:metalTex,color:0x6a4634,metalness:.6,roughness:.65}),rubber=std({color:0x141416,roughness:.92}),paintY=std({color:0xc89a1e,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2}),puddle=std({color:0x15181c,metalness:.95,roughness:.04,transparent:true,opacity:.75,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
const bagGeo=new THREE.SphereGeometry(1,10,8);
const winDraw=lit=>(g,s)=>{const rn=seeded(lit?5:5);g.fillStyle=lit?'#000':'#8b8f96';g.fillRect(0,0,s,s);if(!lit){noise(g,s,7000,.18);blotch(g,s,12,'rgba(20,20,24,.3)',70)}
  for(let y=0;y<6;y++)for(let x=0;x<5;x++){const X=x*s/5+9,Y=y*s/6+10,on=rn()<.16;g.fillStyle=lit?(on?'#ffd08a':'#000'):'#1b222c';g.fillRect(X,Y,s/5-18,s/6-18);if(!lit){g.fillStyle='rgba(170,200,230,.22)';g.fillRect(X,Y,s/5-18,5);g.fillStyle='#565a62';g.fillRect(X-3,Y+s/6-18,s/5-12,4)}}};
M.city=std({map:canvasTex(256,winDraw(false)),emissiveMap:canvasTex(256,winDraw(true)),emissive:0xffffff,roughness:.75,metalness:.2});
pbr(M.ground,SURF.ground);GS.proc={map:M.ground.map,n:M.ground.normalMap,orm:M.ground.userData.orm};
pbr(M.brick,SURF.wall);pbr(M.concrete,SURF.concrete);pbr(M.crate,SURF.wood);pbr(M.barrel,SURF.paintedMetal);pbr(rust,{n:2.5,r:.55,v:.6,ao:2,metal:.7,rust:true});pbr(bag,SURF.sack);
pbr(M.cont[0],SURF.paintedMetal);for(const m of M.cont.slice(1)){const a=M.cont[0];for(const k of['roughnessMap','metalnessMap','aoMap','normalMap'])m[k]=a[k];m.roughness=m.metalness=1;m.bumpMap=null}
// bare metal gets scratches and worn patches that catch the light
const wearTex=canvasTex(128,(g,w)=>{const gr=g.createLinearGradient(0,0,w,w);gr.addColorStop(0,'#989ea6');gr.addColorStop(.5,'#b8c0c8');gr.addColorStop(1,'#8c929a');g.fillStyle=gr;g.fillRect(0,0,w,w);
  g.strokeStyle='rgba(255,255,255,.06)';g.lineWidth=1;for(let y=0;y<w;y+=4){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}});
const wearMap=r=>{const m={map:wearTex,userData:{}};pbr(m,{r,v:.25});return m.roughnessMap};
for(const[m,r]of[[M.steel,.24],[M.black,.36],[M.drone,.22]]){m.roughnessMap=wearMap(r);m.roughness=1}
for(const m of[M.ground,M.brick,M.crate,M.concrete,M.city,M.wood])m.envMapIntensity=.35;
for(const m of[M.soldier,M.rusher,M.heavy,M.sniper,M.sleeve,M.glove])m.envMapIntensity=.82;
/* ---------- futuristic PBR tactical armor & enemy skins ---------- */
function drawHexGrid(g,w,step,stroke){
  const r=step*.5,h=r*Math.sqrt(3);
  g.strokeStyle=stroke;g.lineWidth=1.6;
  for(let row=-1;row<w/h+2;row++)for(let col=-1;col<w/(step*1.5)+2;col++){
    const cx=col*step*1.5,cy=row*h+(col%2?h*.5:0);
    g.beginPath();for(let k=0;k<6;k++){const a=k*Math.PI/3;const x=cx+Math.cos(a)*r*.9,y=cy+Math.sin(a)*r*.9;k?g.lineTo(x,y):g.moveTo(x,y)}g.closePath();g.stroke();
  }
}
function drawCarbonTwill(g,w){
  g.fillStyle='rgba(0,0,0,.22)';
  for(let y=0;y<w;y+=12)for(let x=0;x<w;x+=12){
    const phase=((x+y)/12)%2;
    g.fillStyle=phase?'rgba(255,255,255,.09)':'rgba(0,0,0,.26)';
    g.fillRect(x,y,10,5);
    g.fillStyle=phase?'rgba(0,0,0,.22)':'rgba(255,255,255,.07)';
    g.fillRect(x+2,y+6,10,5);
  }
}
function smoothSuitTex(a,b,acc,style='satin'){return canvasTex(256,(g,w)=>{
  const gr=g.createLinearGradient(0,0,w,w);gr.addColorStop(0,a);gr.addColorStop(.5,b);gr.addColorStop(1,a);
  g.fillStyle=gr;g.fillRect(0,0,w,w);
  // Subtle diagonal lighting sheen
  const sh=g.createLinearGradient(0,0,0,w);sh.addColorStop(0,'rgba(255,255,255,.14)');sh.addColorStop(.35,'rgba(255,255,255,.02)');sh.addColorStop(.68,'rgba(0,0,0,.16)');sh.addColorStop(1,'rgba(255,255,255,.08)');
  g.fillStyle=sh;g.fillRect(0,0,w,w);
  if(style==='carbon')drawCarbonTwill(g,w);
  else if(style==='hex')drawHexGrid(g,w,26,'rgba(255,255,255,.13)');
  else{
    // Clean aerospace satin micro-lines + angled beveled armor plates
    g.strokeStyle='rgba(255,255,255,.05)';g.lineWidth=1;for(let y=0;y<w;y+=3){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
    g.strokeStyle='rgba(0,0,0,.34)';g.lineWidth=4;
    g.beginPath();g.moveTo(0,w*.26);g.lineTo(w*.34,w*.18);g.lineTo(w*.66,w*.18);g.lineTo(w,w*.26);g.stroke();
    g.beginPath();g.moveTo(0,w*.74);g.lineTo(w*.34,w*.82);g.lineTo(w*.66,w*.82);g.lineTo(w,w*.74);g.stroke();
    g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=1.5;
    g.beginPath();g.moveTo(0,w*.26+3);g.lineTo(w*.34,w*.18+3);g.lineTo(w*.66,w*.18+3);g.lineTo(w,w*.26+3);g.stroke();
  }
  // Crisp tactical panel seams & recessed border bolts
  g.strokeStyle='rgba(0,0,0,.42)';g.lineWidth=3;
  g.strokeRect(4,4,w-8,w-8);
  g.beginPath();g.moveTo(w*.5,0);g.lineTo(w*.5,w);g.stroke();
  g.fillStyle='rgba(255,255,255,.22)';
  for(const [rx,ry] of [[14,14],[w-14,14],[14,w-14],[w-14,w-14],[w*.5-10,w*.5-14],[w*.5+10,w*.5-14]]){g.beginPath();g.arc(rx,ry,2.4,0,7);g.fill()}
  // Sharp glowing energy accent stripe
  g.fillStyle=acc;g.globalAlpha=.9;g.fillRect(0,w*.485,w,3.5);
  g.globalAlpha=.25;g.fillRect(0,w*.485-4,w,11);g.globalAlpha=1;
})}
function dress(mat,cols,digital,metal=0,style='hex'){
  const t=smoothSuitTex(cols[0],cols[1],cols[3]||'#38e2ff',style);
  mat.map=t;mat.color.set(0xffffff);mat.normalMap=normalTex(t,1.9);mat.normalScale.set(.68,.68);
  mat.metalness=Math.max(.38,metal);mat.roughness=metal>.5?.26:.34;mat.envMapIntensity=.82;mat.needsUpdate=true;
}
const gripTex=canvasTex(128,(g,w)=>{g.fillStyle='#141a22';g.fillRect(0,0,w,w);drawCarbonTwill(g,w)});
M.gunGrip.map=gripTex;M.gunGrip.normalMap=normalTex(gripTex,1.35);M.gunGrip.roughness=.38;M.gunGrip.metalness=.48;M.gunGrip.color.set(0xffffff);M.gunGrip.needsUpdate=true;
M.steel.color.set(0xa4b2c2);M.steel.metalness=.94;M.steel.roughness=.22;M.steel.needsUpdate=true;
dress(M.soldier,['#2c3844','#171e26','#0d1218','#ff5e4d'],true,.52,'carbon');
dress(M.sleeve,['#2c3844','#171e26','#0d1218','#38e2ff'],true,.55,'carbon');
dress(M.rusher,['#4a1418','#1c070a','#0f0406','#ff3d36'],true,.58,'hex');
dress(M.heavy,['#354250','#18202a','#4c5c6e','#ffae2c'],true,.74,'hex');
dress(M.sniper,['#54606c','#273038','#181e24','#38e2ff'],false,.46,'satin');
function faceDraw(tone,hair){return(g,w,hh)=>{}}
function faceTex([base,shade,lip],hair){
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,512,256);
  const soft=(x,y,rx,ry,col)=>{g.save();g.translate(x,y);g.scale(rx,ry);const q=g.createRadialGradient(0,0,0,0,0,1);q.addColorStop(0,col);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore()};
  for(let i=0;i<9000;i++){g.fillStyle=Math.random()<.5?'rgba(120,50,30,.07)':'rgba(255,220,190,.07)';g.fillRect(Math.random()*512,Math.random()*256,2,2)}
  for(const s of[-1,1]){const x=128+s*27;soft(x,122,24,15,shade);g.fillStyle='#e6ddd4';g.beginPath();g.ellipse(x,123,10,4.5,0,0,7);g.fill();g.fillStyle='#2a1a10';g.beginPath();g.arc(x,123,4.2,0,7);g.fill();g.fillStyle='#fff';g.fillRect(x-2,121,2,2);
    g.strokeStyle=hair;g.lineCap='round';g.lineWidth=5;g.beginPath();g.moveTo(x-s*13,111);g.quadraticCurveTo(x,105,x+s*14,112);g.stroke();g.strokeStyle=shade;g.lineWidth=2.5;g.beginPath();g.ellipse(x,122,11,6,0,3.3,6.1);g.stroke();soft(128+s*44,150,26,30,shade)}
  soft(128,146,9,8,shade);g.fillStyle=shade;g.fillRect(126,120,3,24);
  g.fillStyle=lip;g.beginPath();g.ellipse(128,168,17,4.5,0,0,7);g.fill();g.strokeStyle='rgba(50,15,10,.8)';g.lineWidth=2;g.beginPath();g.moveTo(111,168);g.lineTo(145,168);g.stroke();
  for(let i=0;i<1600;i++){const a=Math.random()*6.283,d=Math.sqrt(Math.random()),x=128+Math.cos(a)*d*58,y=182+Math.sin(a)*d*30;if(y>160&&Math.hypot((x-128)/1.4,y-168)>9){g.fillStyle=hair;g.globalAlpha=.35;g.fillRect(x,y,1.5,1.5);g.globalAlpha=1}}
  g.fillStyle=hair;g.fillRect(0,0,512,66);g.fillRect(256,0,200,150);for(let i=0;i<900;i++){const x=Math.random()*512,y=60+Math.random()*18;g.fillRect(x,y,2,4)}
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t}
const TONES=[['#e0ac86','rgba(150,80,55,.55)','#b0605a'],['#c68a62','rgba(115,60,38,.55)','#9a524a'],['#9a6644','rgba(75,38,22,.6)','#7a3f38'],['#6e452e','rgba(40,20,12,.6)','#5c2f2a']];
const FACES=TONES.map((t,i)=>{const map=faceTex(t,['#4a3018','#1e140c','#120c08','#0a0806'][i]);return{face:std({map,roughness:.62,envMapIntensity:.25}),plain:std({color:t[0],roughness:.65,envMapIntensity:.25})}});
M.face=FACES[0].face;M.skin=FACES[0].plain;
const glow=c=>{const m=new THREE.MeshBasicMaterial({color:c});m.userData.glow=true;return m};
const EYE=glow(0xff3020), EYE2=glow(0x40e0ff), LAMP=glow(0xfff0c0);

const G={box:new THREE.BoxGeometry(1,1,1),sph:new THREE.SphereGeometry(1,16,12),cyl:new THREE.CylinderGeometry(1,1,1,14),cone:new THREE.ConeGeometry(1,1,10)};
function mesh(geo,mat,sx,sy,sz,x=0,y=0,z=0,parent,shadow=true){const m=new THREE.Mesh(geo,mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=m.receiveShadow=shadow;if(parent)parent.add(m);return m}

/* ---------- lights & sky ---------- */
const hemi=new THREE.HemisphereLight(0xbfd4ff,0x40362a,.6);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:1,far:200});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;scene.add(sun);
const lamps=[];for(let i=0;i<4;i++){const l=new THREE.PointLight(0xffb060,0,28,2);scene.add(l);lamps.push(l)}
const boomLight=new THREE.PointLight(0xff8830,0,30,2);scene.add(boomLight);
const flashLight=new THREE.PointLight(0xffb050,0,14,2);scene.add(flashLight);
const skyU={top:{value:new THREE.Color()},hor:{value:new THREE.Color()},sunDir:{value:V(0,1,0)},sunCol:{value:new THREE.Color()},night:{value:0},time:{value:0}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,16,10),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`uniform vec3 top,hor,sunDir,sunCol;uniform float night,time;varying vec3 d;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*n(p);p*=2.1;a*=.5;}return v;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(max(y,1e-4),.5));
float haze=pow(max(1.-y,1e-4),5.5);c=mix(c,mix(hor,sunCol,.38),haze*.58);
float s=max(dot(v,sunDir),0.);c+=sunCol*(pow(max(s,1e-4),1100.)*3.6+pow(max(s,1e-4),18.)*.34+pow(max(s,1e-4),4.)*.1);
vec2 uv=v.xz/(y+.11);float cl=smoothstep(.42,.86,fbm(uv*1.25+time*.007));
float rim=smoothstep(.42,.68,cl)*pow(max(s,1e-4),2.);
c=mix(c,mix(hor,sunCol,.45)*(1.-night*.62)+sunCol*rim*.45,cl*.72*smoothstep(0.,.17,y));
if(night>.5){vec2 q=floor(v.xz/(y+.24)*240.);float st=step(.9962,h(q))*(.55+.45*sin(time*2.2+h(q+7.)*30.));c+=vec3(st)*(1.-cl)*smoothstep(.04,.28,y);c+=vec3(.65,.8,1.)*pow(max(s,1e-4),260.)*.9;}
gl_FragColor=vec4(c,1.);}`}));
scene.add(sky);

const SECTORS=[
 ['SOLAR BAZAAR',0x4682cc,0xf2c288,0xffdca8,1.55,.65,[18,16,28],0xf5e2c4,null],
 ['CARGO TERMINAL',0x6c8eb2,0xd8b282,0xffe4b8,1.65,.62,[28,30,12],0xe0c49a,'dust'],
 ['CYBER FOUNDRY',0x364a60,0x8ea0b2,0xd8e8f8,1.25,.72,[-22,28,16],0xbccad6,null],
 ['MONSOON PIER',0x182536,0x4a5e72,0xa6c4e2,.95,.72,[-16,26,-20],0x8598ac,'rain'],
 ['CRIMSON CANYON',0x2c1c52,0xeb6238,0xff9452,1.6,.52,[34,12,-14],0xe2a898,null],
 ['GLACIER BASE',0x6a96c6,0xd6e6f4,0xf4faff,1.35,.78,[14,26,28],0xe8f4ff,'snow'],
 ['NEON ALLEY',0x040714,0x142648,0x8ec0ff,.88,.6,[-22,30,12],0x8fa4c2,null],
 ['BIO LAB 09',0x10281c,0x6e9a4c,0xcbf590,1.1,.64,[18,22,-25],0xa8c28c,'dust'],
 ['EMBER RUINS',0x221414,0x805246,0xffad7c,1.05,.58,[-28,18,-12],0x9e847c,'ash'],
 ['OMEGA CITADEL',0x0a000a,0x5a0f1d,0xff6254,1.15,.58,[12,26,-30],0xb08a8c,'ash'],
];
const NIGHT=[0,0,0,0,0,0,1,0,0,1];

/* ---------- reflections ---------- */
const pmrem=new THREE.PMREMGenerator(renderer);
let envRT=null;
function makeEnv(S){
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  const t=canvasTex(256,(g,w)=>{const gr=g.createLinearGradient(0,0,0,w);gr.addColorStop(0,hex(S[1]));gr.addColorStop(.49,hex(S[2]));gr.addColorStop(.52,'#4a433b');gr.addColorStop(1,'#1c1916');g.fillStyle=gr;g.fillRect(0,0,w,w);
    const r=g.createRadialGradient(w*.3,w*.3,0,w*.3,w*.3,w*.14);r.addColorStop(0,'#ffffff');r.addColorStop(.3,hex(S[3]));r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
  if(envRT)envRT.dispose();envRT=pmrem.fromEquirectangular(t);t.dispose();scene.environment=gunScene.environment=envRT.texture;
}

/* ---------- post processing: bloom, grade, grain ---------- */
const quadCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quadScene=new THREE.Scene(),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quadScene.add(quad);
const vs='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const shader=(fs,un)=>new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:'varying vec2 u;'+fs,uniforms:un,depthTest:false,depthWrite:false});
const brightM=shader('uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.8,1.,l),1.);}',{t:{value:null}});
const blurM=shader('uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,u)*.227;c+=(texture2D(t,u+d*1.385)+texture2D(t,u-d*1.385))*.316;c+=(texture2D(t,u+d*3.231)+texture2D(t,u-d*3.231))*.070;gl_FragColor=c;}',{t:{value:null},d:{value:new THREE.Vector2()}});
const finalM=shader(`uniform sampler2D t,b,b2,e,g,w;uniform float time,hurt,volOn,sat,con,gam;uniform vec3 shade,light;uniform sampler2D vol;void main(){vec2 q=u-.5;float r2=dot(q,q);vec2 o=q*r2*(.0025+hurt*.03);
vec3 c=vec3(texture2D(t,u+o).r,texture2D(t,u).g,texture2D(t,u-o).b);if(volOn>.5){vec4 f=texture2D(vol,u);c=c*(1.-f.a)+f.rgb;}c+=texture2D(b,u).rgb*.45+texture2D(b2,u).rgb*.5;c+=texture2D(e,u).rgb*.25+texture2D(g,u).rgb*1.5+texture2D(w,u).rgb*1.6;c=clamp(c,0.,1.);
float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat-hurt*.7);c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),con);c*=mix(shade,light,smoothstep(.15,.85,l));c=pow(max(c,0.),vec3(gam));
c*=1.-r2*.55;c+=(fract(sin(dot(u*vec2(917.,531.)+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.028;gl_FragColor=vec4(c,1.);}`,{t:{value:null},b:{value:null},b2:{value:null},e:{value:null},g:{value:null},w:{value:null},vol:{value:null},volOn:{value:0},sat:{value:1.18},con:{value:.3},gam:{value:1},shade:{value:new THREE.Vector3(1,1,1)},light:{value:new THREE.Vector3(1,1,1)},time:{value:0},hurt:{value:0}});
let RT=null;
function makeTargets(w,h){if(RT)Object.values(RT).forEach(t=>t.dispose());
  const mk=(W,H,depth)=>{const o={depthBuffer:depth,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
    const t=new THREE.WebGLRenderTarget(W,H,o);t.texture.generateMipmaps=false;return t};
  const hi=save.gfx==='high';
  const hw=hi?Math.max(2,w>>2):2,hh=hi?Math.max(2,h>>2):2,qw=hi?Math.max(2,w>>3):2,qh=hi?Math.max(2,h>>3):2;
  const refl=mk(2,2),e=mk(2,2);
  RT={refl,e,v:mk(2,2),v2:mk(2,2),g:mk(2,2),g2:mk(2,2),w:mk(2,2),w2:mk(2,2),main:mk(hi?w:2,hi?h:2,hi),a:mk(hw,hh),a2:mk(hw,hh),c:mk(qw,qh),c2:mk(qw,qh)};RT.main.texture.encoding=THREE.sRGBEncoding}
function pass(mat,target){quad.material=mat;renderer.setRenderTarget(target);renderer.render(quadScene,quadCam)}
function blur(a,b){blurM.uniforms.t.value=a.texture;blurM.uniforms.d.value.set(1/a.width,0);pass(blurM,b);blurM.uniforms.t.value=b.texture;blurM.uniforms.d.value.set(0,1/a.height);pass(blurM,a)}
/* ---------- planar reflections ----------
   The arena is drawn a second time from a camera mirrored under the floor; puddles and wet
   ground look that picture up. Medium and High graphics only. */
let mirrors=[];
const mirrorCam=new THREE.PerspectiveCamera(),mirrorU={refl:{value:null},texMat:{value:new THREE.Matrix4()},time:skyU.time,rain:{value:0}};
const mirrorMat=wet=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:wet?-1:-2,
  uniforms:Object.assign({wet:{value:wet}},mirrorU),
  vertexShader:`uniform mat4 texMat;varying vec4 vProj;varying vec3 vW;varying vec2 u;
    void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vProj=texMat*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform sampler2D refl;uniform float time,rain,wet;varying vec4 vProj;varying vec3 vW;varying vec2 u;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
    void main(){
      vec2 wob=vec2(noise(vW.xz*3.+time*.6),noise(vW.xz*3.+7.-time*.5))-.5;
      if(rain>0.){vec2 c=fract(vW.xz*1.3)-.5;float ph=fract(time*1.4+hash(floor(vW.xz*1.3)));float d=length(c);wob+=c*sin((d-ph*.5)*60.)*smoothstep(.06,0.,abs(d-ph*.5))*(1.-ph)*1.6;}
      vec2 q=vProj.xy/vProj.w+wob*mix(.008,.02,wet);
      vec3 r=texture2D(refl,q).rgb;
      vec3 e=normalize(cameraPosition-vW);float f=pow(1.-clamp(e.y,0.,1.),3.);
      if(wet>.5){float cov=smoothstep(.34,.72,noise(vW.xz*.22)*.65+noise(vW.xz*.9)*.35);
        gl_FragColor=vec4(r,clamp((.2+f*.75)*cov,0.,.82));}
      else{vec2 c=u-.5;float a=atan(c.y,c.x);
        float edge=smoothstep(.5,.36,length(c)+sin(a*3.+vW.x)*.035+sin(a*7.+vW.z)*.022);
        gl_FragColor=vec4(mix(vec3(.05,.06,.07),r,.45+.5*f),edge*.93);}
    }`});
const puddleMirror=mirrorMat(0),wetMirror=mirrorMat(1);
const signOf=v=>v>0?1:v<0?-1:0;
function renderReflection(){
  camera.updateMatrixWorld();
  const c=camera.position,f=V(0,0,-1).applyQuaternion(camera.quaternion),up=V(0,1,0).applyQuaternion(camera.quaternion);
  mirrorCam.position.set(c.x,-c.y,c.z);mirrorCam.up.set(up.x,-up.y,up.z);mirrorCam.lookAt(c.x+f.x,-(c.y+f.y),c.z+f.z);
  mirrorCam.far=camera.far;mirrorCam.updateMatrixWorld();mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
  mirrorU.texMat.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
  // tilt the near plane onto the floor, so nothing below it shows in the reflection
  const pl=new THREE.Plane(V(0,1,0),-.012).applyMatrix4(mirrorCam.matrixWorldInverse),clip=new THREE.Vector4(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant),e=mirrorCam.projectionMatrix.elements;
  const q=new THREE.Vector4((signOf(clip.x)+e[8])/e[0],(signOf(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
  clip.multiplyScalar(2/clip.dot(q));e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
  mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
  for(const m of mirrors)m.visible=false;
  const auto=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
  renderer.setRenderTarget(RT.refl);renderer.clear();renderer.render(scene,mirrorCam);
  renderer.shadowMap.autoUpdate=auto;mirrorU.refl.value=RT.refl.texture;
}
function updateMirrors(){
  const on=save.gfx!=='low'&&world.visible&&mirrors.length>0;
  if(on){renderReflection();mirrorU.rain.value=weatherType==='rain'?1:0}
  for(const m of mirrors){const wet=m.userData.wet;m.visible=on||!wet;if(!wet)m.material=on?puddleMirror:puddle}
}

/* ---------- emissive bloom ----------
   A second, smaller picture holds only the things that give off light (everything else is painted
   black so it still hides them). It is blurred and added back, so lamps, eyes, plasma, tracers and
   lit windows get a halo while sunlit ground does not. */
const blackM=new THREE.MeshBasicMaterial({color:0x000000,fog:false}),blackSide=new THREE.MeshBasicMaterial({color:0x000000,fog:false,side:THREE.DoubleSide}),lit=new Map(),swapped=[],hidden=[];
function glowMat(m){
  if(!m||!m.visible)return null;
  if(m.blending===THREE.AdditiveBlending||(m.userData&&m.userData.glow))return m;
  const e=m.emissive;if(!e)return null;
  const k=m.emissiveIntensity*Math.max(e.r,e.g,e.b);if(k<.2)return null;
  let g=lit.get(m);if(!g)lit.set(m,g=new THREE.MeshBasicMaterial({fog:false}));
  if(g.map!==m.emissiveMap){g.map=m.emissiveMap;g.needsUpdate=true}
  g.color.copy(e).multiplyScalar(Math.min(1.5,m.emissiveIntensity));return g}
function hideDim(o){
  if(!o.visible)return;
  if(o===sky){hidden.push(o);return}
  if(o.isMesh||o.isPoints||o.isSprite||o.isLine){
    const m=o.material,g=Array.isArray(m)?null:glowMat(m);
    if(g){if(g!==m){swapped.push(o,m);o.material=g}}
    else if(!o.isMesh||Array.isArray(m)||m.transparent||m.alphaTest>0)hidden.push(o);
    else{swapped.push(o,m);o.material=m.side===THREE.DoubleSide?blackSide:blackM}}
  for(const c of o.children)hideDim(c)}
function renderGlow(){
  hideDim(scene);if(state!=='menu')hideDim(gunScene);
  for(const o of hidden)o.visible=false;
  const bg=scene.background,auto=renderer.shadowMap.autoUpdate,col=renderer.getClearColor(new THREE.Color()),al=renderer.getClearAlpha();
  scene.background=null;renderer.shadowMap.autoUpdate=false;renderer.setClearColor(0x000000,1);
  renderer.setRenderTarget(RT.e);renderer.clear();renderer.render(scene,camera);
  if(state!=='menu'){const gl=renderer.getContext();gl.depthRange(0,.002);renderer.render(gunScene,gunCam);gl.depthRange(0,1)}
  scene.background=bg;renderer.shadowMap.autoUpdate=auto;renderer.setClearColor(col,al);
  for(const o of hidden)o.visible=true;for(let i=0;i<swapped.length;i+=2)swapped[i].material=swapped[i+1];
  hidden.length=swapped.length=0;
  // tight halo at quarter size, wide halo at eighth size
  blurM.uniforms.t.value=RT.e.texture;blurM.uniforms.d.value.set(0,0);pass(blurM,RT.g);blur(RT.g,RT.g2);
  blurM.uniforms.t.value=RT.g.texture;blurM.uniforms.d.value.set(0,0);pass(blurM,RT.w);blur(RT.w,RT.w2);blur(RT.w,RT.w2);
}

/* ---------- volumetric fog ----------
   Drifting mist read from a 3D noise texture. Each pixel walks along its line of sight until it
   meets the scene (depth comes from the glow pass), picking up sunlight and lamp light on the way.
   Medium and High graphics, WebGL2 only. */
const volOK=renderer.capabilities.isWebGL2;
function noise3D(N){
  const rnd=seeded(9001),data=new Uint8Array(N*N*N),layers=[[8,.6],[16,.28],[32,.12]].map(([g,a])=>({g,a,v:Float32Array.from({length:g*g*g},()=>rnd())}));
  const sm=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
  for(let z=0,i=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++,i++){let sum=0;
    for(const{g,a,v}of layers){const px=x*g/N,py=y*g/N,pz=z*g/N,x0=px|0,y0=py|0,z0=pz|0,x1=(x0+1)%g,y1=(y0+1)%g,z1=(z0+1)%g,fx=sm(px-x0),fy=sm(py-y0),fz=sm(pz-z0),at=(X,Y,Z)=>v[(Z*g+Y)*g+X];
      sum+=a*mix(mix(mix(at(x0,y0,z0),at(x1,y0,z0),fx),mix(at(x0,y1,z0),at(x1,y1,z0),fx),fy),mix(mix(at(x0,y0,z1),at(x1,y0,z1),fx),mix(at(x0,y1,z1),at(x1,y1,z1),fx),fy),fz)}
    data[i]=sum*255}
  const t=new THREE.DataTexture3D(data,N,N,N);t.format=THREE.RedFormat;t.type=THREE.UnsignedByteType;t.minFilter=t.magFilter=THREE.LinearFilter;
  t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.unpackAlignment=1;t.needsUpdate=true;return t}
const volLights=[...lamps,boomLight,flashLight];
const volU={depth:{value:null},noise:{value:null},invProj:{value:new THREE.Matrix4()},camW:{value:new THREE.Matrix4()},time:skyU.time,
  dens:{value:.012},high:{value:3},steps:{value:24},fogCol:{value:new THREE.Color()},sunCol:{value:new THREE.Color()},sunDir:{value:V(0,1,0)},
  lp:{value:volLights.map(()=>V(0,0,0))},lc:{value:volLights.map(()=>new THREE.Color())},lr:{value:volLights.map(()=>1)}};
const volM=volOK?new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,uniforms:volU,vertexShader:'out vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`precision highp sampler3D;
in vec2 u;out highp vec4 o;
uniform sampler2D depth;uniform sampler3D noise;uniform mat4 invProj,camW;uniform float time,dens,high,steps;
uniform vec3 fogCol,sunCol,sunDir,lp[6],lc[6];uniform float lr[6];
void main(){
  vec4 v=invProj*vec4(u*2.-1.,texture(depth,u).r*2.-1.,1.);v/=v.w;
  vec3 ro=camW[3].xyz,hit=(camW*v).xyz,rd=normalize(hit-ro);
  float len=min(length(hit-ro),55.),dt=len/steps;
  float t=dt*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float sunAmt=pow(max(dot(rd,sunDir),0.),6.),T=1.;vec3 sum=vec3(0.),base=fogCol+sunCol*sunAmt*.5;
  for(int i=0;i<24;i++){
    if(float(i)>=steps||t>len)break;
    vec3 p=ro+rd*t;
    float n=texture(noise,p*.028+vec3(time*.012,-time*.004,time*.007)).r*.68+texture(noise,p*.085-vec3(time*.02,time*.006,0.)).r*.32;
    float d=dens*smoothstep(.34,.7,n)*2.4*exp(-max(p.y,0.)/high);
    vec3 glow=vec3(0.);
    for(int k=0;k<6;k++){float a=clamp(1.-distance(p,lp[k])/lr[k],0.,1.);glow+=lc[k]*a*a*a;}
    // lamp light shows even in thin air, so each lamp gets a soft cone of light
    float a=1.-exp(-d*dt);sum+=T*(a*base+glow*(d+.022*(.4+n))*dt*1.8);T*=1.-a;
    t+=dt;
  }
  o=vec4(sum,min(1.-T,.8));
}`}):null;
const volNoise=null;
function setVolume(S,night){
  const w=S[8];
  volU.dens.value=w==='rain'?.034:w==='snow'?.036:w==='dust'?.036:w==='ash'?.042:night?.028:.018;
  volU.high.value=w==='snow'||w==='ash'?5:w==='rain'||w==='dust'?4:3;
  volU.fogCol.value.set(S[2]).lerp(new THREE.Color(S[1]),.3).multiplyScalar(night?.9:.95);
  volU.sunCol.value.set(S[3]).multiplyScalar(night?.25:.7);volU.sunDir.value.set(...S[6]).normalize();
}
function renderVolume(){
  const on=volOK&&world.visible;
  if(on){volU.depth.value=RT.e.depthTexture;volU.noise.value=volNoise;volU.steps.value=save.gfx==='high'?24:14;
    volU.invProj.value.copy(camera.projectionMatrix).invert();volU.camW.value.copy(camera.matrixWorld);
    volLights.forEach((l,i)=>{l.getWorldPosition(volU.lp.value[i]);volU.lc.value[i].copy(l.color).multiplyScalar(l.visible?Math.min(l.intensity,3):0);volU.lr.value[i]=(l.distance||20)*.7});
    pass(volM,RT.v);blur(RT.v,RT.v2)}
  finalM.uniforms.vol.value=RT.v.texture;finalM.uniforms.volOn.value=on?1:0;
}

/* ---------- colour grading: one look per area ----------
   [saturation, contrast, shadow tint, highlight tint, gamma] */
const MENU_GRADE=[1.18,.3,[.95,.99,1.07],[1.05,1,.94],1];
const GRADES=[
 [1.2,.32,[.92,.97,1.12],[1.1,1.01,.88],.98],   // dawn outpost: warm gold over blue shade
 [1.05,.28,[1.04,.96,.86],[1.1,1.02,.84],1],    // dust bowl: bleached amber
 [.82,.42,[.9,1,1.08],[.98,1.01,1.03],1.02],    // steel yard: cold, hard steel
 [.9,.4,[.82,1.02,1.14],[.96,1.02,1.08],1],     // rain docks: teal and wet
 [1.25,.4,[1.02,.88,1.08],[1.14,.95,.82],1],    // blood sunset: orange and violet
 [.85,.24,[.93,1,1.14],[.98,1.01,1.06],.94],    // frozen front: pale blue
 [.88,.36,[.82,.94,1.24],[1,1.02,1.05],.92],    // midnight raid: moonlit blue, lifted so enemies stay visible
 [1.08,.38,[.9,1.07,.86],[1.02,1.1,.82],1],     // toxic zone: sick green
 [.7,.44,[1.04,.95,.93],[1.1,.97,.86],.98],     // ash storm: drained, ember highlights
 [1.15,.48,[1.1,.86,.9],[1.14,.94,.88],.97],    // citadel: crimson
];
let areaGrade=MENU_GRADE;
function applyGrade(){const g=state==='menu'?MENU_GRADE:areaGrade,U=finalM.uniforms;U.sat.value=g[0];U.con.value=g[1];U.shade.value.set(...g[2]);U.light.value.set(...g[3]);U.gam.value=g[4]}

function draw(){
  const post=save.gfx==='high';
  for(const m of mirrors){const wet=m.userData.wet;m.visible=!wet;if(!wet)m.material=puddle}
  renderer.setRenderTarget(post?RT.main:null);renderer.clear();renderer.render(scene,camera);
  if(state!=='menu'){renderer.clearDepth();renderer.render(gunScene,gunCam)}
  if(!post)return;
  brightM.uniforms.t.value=RT.main.texture;pass(brightM,RT.a);blur(RT.a,RT.a2);
  applyGrade();
  const U=finalM.uniforms;U.e.value=RT.e.texture;U.g.value=RT.g.texture;U.w.value=RT.w.texture;U.t.value=RT.main.texture;U.b.value=RT.a.texture;U.b2.value=RT.a.texture;U.volOn.value=0;U.time.value=time%10;U.hurt.value=state==='play'?clamp(1-player.hp/(player.max*.45),0,1):0;pass(finalM,null);
}

/* ---------- shell casings, scorch marks ---------- */
const brass=std({color:0xd9a441,metalness:.9,roughness:.3}),shells=[];let shi=0;
for(let i=0;i<40;i++){const m=mesh(G.cyl,brass,.008,.035,.008,0,0,0,scene,false);m.visible=false;shells.push({m,v:V(),life:0})}
function eject(){const q=shells[shi=(shi+1)%shells.length];q.m.position.set(.24,-.16,-.62).applyQuaternion(camera.quaternion).add(camera.position);
  q.v.set(rand(1.4,2.4),rand(1,2),rand(-.3,.3)).applyQuaternion(camera.quaternion);q.life=2;q.m.visible=true}
const scorchMat=new THREE.MeshBasicMaterial({map:softTex0(),color:0x000000,transparent:true,opacity:.75,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}),scorch=[];let sci=0;
function softTex0(){return canvasTex(64,(g,s)=>{const r=g.createRadialGradient(32,32,4,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,s,s);noise(g,s,200,.5,4)})}

/* ---------- weather ---------- */
const WN=360, wPos=new Float32Array(WN*3);for(let i=0;i<WN;i++){wPos[i*3]=rand(-30,30);wPos[i*3+1]=rand(0,18);wPos[i*3+2]=rand(-30,30)}
const wGeo=new THREE.BufferGeometry();wGeo.setAttribute('position',new THREE.BufferAttribute(wPos,3));
const weather=new THREE.Points(wGeo,new THREE.PointsMaterial({size:.08,transparent:true,opacity:.7,depthWrite:false}));weather.frustumCulled=false;scene.add(weather);
let weatherType=null;
function updateWeather(dt){
  weather.visible=!!weatherType;if(!weatherType)return;
  const vy={rain:-22,snow:-2,dust:-.2,ash:-1}[weatherType], vx={rain:1,snow:.7,dust:5,ash:1.5}[weatherType];
  for(let i=0;i<WN;i++){const k=i*3;wPos[k]+=vx*dt;wPos[k+1]+=vy*dt;
    if(wPos[k+1]<0)wPos[k+1]+=18;if(wPos[k+1]>18)wPos[k+1]-=18;if(wPos[k]>30)wPos[k]-=60}
  wGeo.attributes.position.needsUpdate=true;weather.position.set(player.pos.x,0,player.pos.z);
}

/* ---------- arena ---------- */
const HALF=36;
let world=new THREE.Group(), solids=[], barrels=[], fires=[], plumes=[];scene.add(world);
function addSolid(x,z,w,d,h){solids.push({x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2,h})}
const geoCache={};
function boxGeo(w,h,d,tile){ // box with world-scaled UVs
  const k=[w,h,d,tile].join();if(geoCache[k])return geoCache[k];
  const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  if(tile)for(let f=0;f<6;f++)for(let i=0;i<4;i++){const n=f*4+i;uv.setXY(n,uv.getX(n)*dims[f][0]/tile,uv.getY(n)*dims[f][1]/tile)}
  return geoCache[k]=g;
}
function block(x,z,w,h,d,mat,tile,solid=true,y=h/2){const m=mesh(boxGeo(w,h,d,tile),mat,1,1,1,x,y,z,world);if(solid)addSolid(x,z,w,d,h);return m}

/* ---------- procedural instancing ---------- */
// tufts: a few bent blades fanned around one root
const tuftGeo=(()=>{const pos=[],nor=[];for(let i=0;i<7;i++){const a=i*2.4,c=Math.cos(a),s=Math.sin(a),h=.55+(i%3)*.22,lean=.16+(i%2)*.14,w=.028,x=c*.05,z=s*.05;
  pos.push(x-s*w,0,z+c*w, x+s*w,0,z-c*w, x+c*lean,h,z+s*lean);for(let k=0;k<3;k++)nor.push(c*.3,.9,s*.3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));return g})();
const tuftMat=std({color:0xffffff,roughness:1,side:THREE.DoubleSide});
tuftMat.onBeforeCompile=sh=>{sh.uniforms.wind=skyU.time;sh.vertexShader='uniform float wind;\n'+sh.vertexShader.replace('#include <begin_vertex>',
  '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.5;transformed.x+=sin(wind*1.8+ph)*.12*position.y*position.y;\n#endif')};
const scatterGeo={rock:new THREE.DodecahedronGeometry(1,0),chip:new THREE.IcosahedronGeometry(1,0),case:new THREE.CylinderGeometry(1,1,1,6)};
const sharedGeo=new Set([tuftGeo,...Object.values(scatterGeo)]);
const scatterMat={rock:std({color:0xffffff,roughness:.95}),brick:std({color:0xffffff,roughness:.9}),plank:std({color:0xffffff,roughness:.85}),case:std({color:0xffffff,metalness:.85,roughness:.35})};
function scatter(geo,mat,count,rnd,place,colors,shadow){
  const m=new THREE.InstancedMesh(geo,mat,count),o=new THREE.Object3D(),col=new THREE.Color();let n=0;
  for(let i=0;i<count*3&&n<count;i++){if(!place(o,rnd))continue;o.updateMatrix();m.setMatrixAt(n,o.matrix);
    m.setColorAt(n,col.set(colors[rnd()*colors.length|0]).multiplyScalar(.8+rnd()*.4).convertSRGBToLinear());n++}
  m.count=n;m.castShadow=!!shadow;m.receiveShadow=true;m.frustumCulled=false;world.add(m);return m;
}
function scatterArena(level){
  const r=seeded(level*104729+7), rr=(a,b)=>a+r()*(b-a), si=Math.floor((level-1)/10), weather=SECTORS[si][8];
  const q={low:.12,medium:.28,high:.5}[save.gfx], N=n=>Math.round(n*q);
  const open=(x,z)=>!blocked(x,z,.15);
  // clumps gather along the walls and around cover
  const spots=[];for(let i=0;i<60;i++){const e=(r()<.5?-1:1)*(HALF-rr(.3,2.5)),u=rr(-HALF+1,HALF-1);spots.push(i%2?[e,u]:[u,e])}
  for(const c of solids){if(c.x2-c.x1<12&&c.z2-c.z1<12)spots.push([r()<.5?c.x1-.4:c.x2+.4,rr(c.z1,c.z2)],[rr(c.x1,c.x2),r()<.5?c.z1-.4:c.z2+.4])}
  const near=spread=>(o)=>{const p=spots[r()*spots.length|0],x=p[0]+(r()-r())*spread,z=p[1]+(r()-r())*spread;if(!open(x,z))return false;o.position.set(x,0,z);return true};
  const anywhere=o=>{const x=rr(-HALF+.5,HALF-.5),z=rr(-HALF+.5,HALF-.5);if(!open(x,z))return false;o.position.set(x,0,z);return true};
  if(weather!=='snow'&&weather!=='ash'){const near1=near(1.4);
    scatter(tuftGeo,tuftMat,N(1400),r,o=>{if(!(r()<.85?near1(o):anywhere(o)))return false;o.rotation.set(0,rr(0,6.3),0);const k=rr(.35,.85);o.scale.set(k,k*rr(.7,1.3),k);return true},
      si===7?['#8fae3a','#667d28','#a9b94a']:['#a8925a','#8a7a44','#6f7040','#b5a06a']);}
  const pale=weather==='snow';
  const pile=near(1.1);
  scatter(scatterGeo.rock,scatterMat.rock,N(650),r,o=>{if(!(r()<.7?pile(o):anywhere(o)))return false;const k=rr(.03,.15)*(r()<.05?2:1);o.position.y=k*.3;o.rotation.set(rr(0,3),rr(0,3),rr(0,3));o.scale.set(k,k*.65,k*rr(.7,1.4));return true},
    pale?['#dfe8ef','#b9c4cd','#8d969e']:['#8c8378','#6d655c','#a59a8a','#5a524a'],true);
  scatter(G.box,scatterMat.brick,N(240),r,o=>{if(!near(1.3)(o))return false;o.position.y=.04;o.rotation.set(rr(-.15,.15),rr(0,6.3),rr(-.15,.15));o.scale.set(rr(.14,.24),.07,.11);return true},['#9a4a32','#7d3a28','#a85c3c'],true);
  scatter(G.box,scatterMat.plank,N(110),r,o=>{if(!near(2)(o))return false;o.position.y=.025;o.rotation.set(0,rr(0,6.3),rr(-.04,.04));o.scale.set(rr(.5,1.3),.035,rr(.07,.13));return true},['#6e5032','#8a6a44','#4e3a26'],true);
  scatter(scatterGeo.case,scatterMat.case,N(420),r,o=>{if(!anywhere(o))return false;o.position.y=.014;o.rotation.set(Math.PI/2,0,rr(0,6.3));o.scale.set(.013,.075,.013);return true},['#d9a441','#b8862f','#c99a4a']);
}
// turn repeated map objects (same shape and material) into one draw call each
function instanceStatic(){
  world.updateMatrixWorld(true);const keep=new Set(barrels.map(b=>b.mesh)),groups=new Map();
  const walk=o=>{if(keep.has(o))return;if(o.isMesh&&!o.isInstancedMesh&&!o.children.length&&!Array.isArray(o.material)&&!o.material.transparent){
      const k=o.geometry.uuid+o.material.uuid+(+o.castShadow)+(+o.receiveShadow);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)}o.children.forEach(walk)};
  walk(world);
  for(const list of groups.values()){if(list.length<3)continue;const a=list[0],m=new THREE.InstancedMesh(a.geometry,a.material,list.length);
    list.forEach((o,i)=>{m.setMatrixAt(i,o.matrixWorld);o.parent.remove(o)});m.castShadow=a.castShadow;m.receiveShadow=a.receiveShadow;m.frustumCulled=false;world.add(m)}
}

function buildArena(level){
  const shared=new Set([...Object.values(G),...Object.values(geoCache),bagGeo,...sharedGeo]);world.traverse(o=>{if(o.isInstancedMesh&&o.dispose)o.dispose();if(o.isMesh&&!shared.has(o.geometry))o.geometry.dispose()});
  mirrors=[];scene.remove(world);world=new THREE.Group();scene.add(world);solids=[];barrels=[];
  const si=Math.floor((level-1)/10), S=SECTORS[si], night=NIGHT[si];
  skyU.top.value.set(S[1]);skyU.hor.value.set(S[2]);skyU.sunCol.value.set(S[3]);skyU.night.value=night;
  skyU.sunDir.value.set(...S[6]).normalize();
  sun.color.set(S[3]);sun.intensity=S[4]*1.02;sun.position.set(...S[6]).normalize().multiplyScalar(80);
  hemi.intensity=Math.max(.68,S[5]*.95);hemi.color.set(S[2]).lerp(new THREE.Color(0xffffff),.52);
  scene.fog.color.set(S[2]).convertSRGBToLinear();scene.fog.density=(S[8]?.013:.0075);
  renderer.toneMappingExposure=night?1.24:1.05;
  {const g=S[8]!=='snow'&&GS.art||GS.proc;M.ground.map=g.map;M.ground.normalMap=g.n;M.ground.roughnessMap=M.ground.aoMap=g.orm}M.ground.color.set(S[7]).lerp(new THREE.Color(0xffffff),.32);M.ground.needsUpdate=true;makeEnv(S);M.city.emissiveIntensity=night?1.6:.3;
  weatherType=S[8];setVolume(S,night);areaGrade=GRADES[SECTORS.indexOf(S)]||MENU_GRADE;
  if(weatherType){weather.material.color.set({rain:0x9fc0e8,snow:0xffffff,dust:0xd8b880,ash:0xff9a60}[weatherType]);weather.material.size={rain:.065,snow:.11,dust:.055,ash:.08}[weatherType]}
  M.ground.roughness=weatherType==='rain'?.38:.82;

  const floor=new THREE.Mesh(new THREE.PlaneGeometry(HALF*5,HALF*5),M.ground);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;world.add(floor);
  for(const s of[-1,1]){block(0,s*(HALF+1),HALF*2+4,6,2,M.brick,4);block(s*(HALF+1),0,2,6,HALF*2,M.brick,4);
    block(0,s*(HALF+.9),HALF*2+4,.5,2.4,M.concrete,3,false,6.2);block(s*(HALF+.9),0,2.4,.5,HALF*2,M.concrete,3,false,6.2)}
  const r=seeded(level*7919+13), rr=(a,b)=>a+r()*(b-a);
  const debris=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.4,1),M.concrete,24),dm=new THREE.Object3D();
  for(let i=0;i<24;i++){const k=rr(.06,.16);const e=(i%2?-1:1)*(HALF-rr(.5,2.0));dm.position.set(i<12?e:rr(-HALF,HALF),k*.2,i<12?rr(-HALF,HALF):e);
    dm.rotation.set(0,rand(0,3),0);dm.scale.set(k*1.6,k,k);dm.updateMatrix();debris.setMatrixAt(i,dm.matrix)}
  debris.castShadow=false;debris.receiveShadow=true;world.add(debris);
  // skyline beyond the walls
  for(let i=0;i<20;i++){const a=i/20*Math.PI*2, R=rr(58,85), w=rr(7,15), h=rr(9,30), b=block(Math.cos(a)*R,Math.sin(a)*R,w,h,w,M.city,9,false);b.castShadow=false;
    if(0)for(let j=0;j<6;j++){const win=mesh(G.box,LAMP,.5,.8,.1,0,0,0,world,false);const ang=Math.atan2(-b.position.z,-b.position.x);
      win.position.set(b.position.x+Math.cos(ang)*(w/2+.1)+rr(-w/3,w/3)*Math.sin(ang),rr(7,h),b.position.z+Math.sin(ang)*(w/2+.1)-rr(-w/3,w/3)*Math.cos(ang));win.rotation.y=Math.PI/2-ang}}
  // ---- 10 handcrafted multiplayer & campaign map layouts ----
  const boss=level%10===0;
  const barrelAt=(bx,bz)=>{const b=mesh(G.cyl,M.barrel,.48,1.3,.48,bx,.65,bz,world);for(const y of[-.3,.3])mesh(G.cyl,M.black,1.05,.04,1.05,0,y,0,b);const s={x1:bx-.45,x2:bx+.45,z1:bz-.45,z2:bz+.45,h:1.3};solids.push(s);barrels.push({mesh:b,solid:s,hp:30,x:bx,z:bz,dead:false})};
  const truckAt=(x,z,turn)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=turn?Math.PI/2:0;world.add(g);
    mesh(G.box,rust,2.6,.35,2.1,.9,.85,0,g);mesh(G.box,rust,.15,.85,2.1,2.15,1.35,0,g);for(const s of[-1,1])mesh(G.box,rust,2.6,.7,.12,.9,1.3,s*1,g);
    mesh(G.box,rust,1.7,1.2,2.1,-1.35,1.45,0,g);mesh(G.box,M.black,.08,.55,1.8,-2.22,1.75,0,g);for(const s of[-1,1])mesh(G.box,M.black,.9,.5,.04,-1.3,1.75,s*1.06,g);mesh(G.box,M.black,.25,.3,2.2,-2.3,.85,0,g);
    for(const a of[-1.45,1.3])for(const s of[-1,1]){const w=mesh(G.cyl,rubber,.55,.4,.55,a,.55,s*1.05,g);w.rotation.x=Math.PI/2;mesh(G.cyl,M.steel,.6,1.05,.6,0,0,0,w)}
    addSolid(x,z,turn?2.3:4.8,turn?4.8:2.3,2.05)};
  const bagsAt=(x,z,turn)=>{for(let row=0;row<4;row++)for(let k=0;k<6-(row&1);k++){const u=-1.75+k*.68+(row&1)*.34;const b=mesh(bagGeo,bag,turn?.27:.38,.17,turn?.38:.27,x+(turn?0:u),.15+row*.29,z+(turn?u:0),world);b.rotation.y=rand(-.12,.12)}addSolid(x,z,turn?.6:4.1,turn?4.1:.6,1.2)};
  const crates=(x,z,h2=false)=>{block(x,z,2,2,2,M.crate);block(x+2.05,z+.15,1.4,1.4,1.4,M.crate);if(h2)block(x,z,1.2,1.2,1.2,M.crate,0,false,2.6)};
  const cont=(x,z,w,d,cIdx,dbl=false)=>{block(x,z,w,2.8,d,M.cont[cIdx&3],2.8);if(dbl)block(x,z,w*.88,2.5,d*.88,M.cont[(cIdx+1)&3],2.5,false,4.05)};
  if(si===0){ // 1. SOLAR BAZAAR: market courtyard + 4 corner bastions + twin stalls
    if(!boss){block(0,0,4.2,1.35,4.2,M.concrete,2);mesh(G.cyl,M.brick,1.1,4.8,1.1,0,2.4,0,world);addSolid(0,0,2.2,2.2,4.8);mesh(G.sph,glow(0xffb84d),.45,.45,.45,0,5.0,0,world,false)}
    for(const sx of[-1,1])for(const sz of[-1,1]){
      block(sx*18,sz*18,6,3.2,1.1,M.brick,3);block(sx*18,sz*15.2,1.1,3.2,5,M.brick,3);
      bagsAt(sx*10,sz*7,false);crates(sx*25,sz*4,true);barrelAt(sx*12,sz*12);
    }
    cont(-13,0,2.6,7,3,false);cont(13,0,2.6,7,0,false);
  }else if(si===1){ // 2. CARGO TERMINAL: classic 3-lane shipping yard
    for(const sx of[-1,1]){
      cont(sx*12,-14,2.8,8,0,true);cont(sx*12,4,2.8,8,1,false);
      cont(sx*24,-4,2.8,9,2,true);cont(sx*24,14,2.8,7,3,false);
      truckAt(sx*18,22,true);barrelAt(sx*7,-6);barrelAt(sx*18,-20);
    }
    if(!boss){cont(0,-4,8,2.8,3,false);crates(-4,12,false);crates(4,12,false)}
    bagsAt(0,-20,false);
  }else if(si===2){ // 3. CYBER FOUNDRY: twin turbine halls + blast shields + center core
    for(const sx of[-1,1]){
      block(sx*14,-10,2.2,4.2,10,M.concrete,2);block(sx*14,10,2.2,4.2,10,M.concrete,2);
      block(sx*24,0,4,2.4,12,M.brick,3);
      mesh(G.cyl,M.steel,1.6,5.5,1.6,sx*8,2.75,-18,world);addSolid(sx*8,-18,3.2,3.2,5.5);
      mesh(G.cyl,EYE2,.45,1.2,1.65,sx*8,3.2,-18,world,false);
      barrelAt(sx*6,0);barrelAt(sx*20,-16);
    }
    if(!boss){block(0,0,5,1.2,5,M.steel,2);block(0,0,1.8,4.6,1.8,M.black,2);mesh(G.sph,EYE2,.55,.55,.55,0,5.0,0,world,false)}
    crates(-22,18,true);crates(22,-18,true);
  }else if(si===3){ // 4. MONSOON PIER: wet harbor docks + twin warehouses + beacons
    for(const sx of[-1,1]){
      cont(sx*17,-14,10,3.2,1,true);cont(sx*17,6,10,3.2,2,false);
      block(sx*6,-20,1.4,2.2,6,M.concrete,2);bagsAt(sx*10,14,false);
      crates(sx*26,-2,true);barrelAt(sx*9,-8);barrelAt(sx*22,18);
    }
    if(!boss){truckAt(0,-2,false);block(0,12,6,1.3,1.2,M.concrete,2)}
    mesh(G.cyl,M.steel,.9,11,.9,0,5.5,-30,world);mesh(G.sph,glow(0x88e8ff),.8,.8,.8,0,11.4,-30,world,false);addSolid(0,-30,1.8,1.8,11);
  }else if(si===4){ // 5. CRIMSON CANYON: sniper mesas + crossroads bunker + convoy trucks
    for(const sx of[-1,1])for(const sz of[-1,1]){
      block(sx*20,sz*16,5.5,3.8,5.5,M.brick,3);
      bagsAt(sx*9,sz*11,sx*sz>0);
    }
    truckAt(-11,-2,false);truckAt(11,2,false);
    if(!boss){block(0,0,6,1.4,1.2,M.concrete,2);block(0,0,1.2,1.4,6,M.concrete,2)}
    barrelAt(-15,10);barrelAt(15,-10);barrelAt(0,-20);crates(0,16,false);
  }else if(si===5){ // 6. GLACIER BASE: arctic hex radar station + concrete bunkers
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2,px=Math.cos(a)*16,pz=Math.sin(a)*16;
      block(px,pz,Math.abs(Math.cos(a))>.5?1.5:5,1.8,Math.abs(Math.cos(a))>.5?5:1.5,M.concrete,2);
      if(i%2===0)barrelAt(Math.cos(a)*11,Math.sin(a)*11);
    }
    if(!boss){mesh(G.cyl,M.steel,2.4,2.8,2.4,0,1.4,0,world);addSolid(0,0,4.8,4.8,2.8);mesh(G.cone,M.concrete,3.4,1.4,3.4,0,3.5,0,world,false);mesh(G.sph,EYE2,.45,.45,.45,0,4.6,0,world,false)}
    for(const sx of[-1,1]){cont(sx*25,-12,3,8,1,false);cont(sx*25,12,3,8,2,false);bagsAt(sx*10,21,false)}
  }else if(si===6){ // 7. NEON ALLEY: midnight urban cross-streets + glowing towers
    for(const sx of[-1,1])for(const sz of[-1,1]){
      block(sx*15,sz*13,7,5.2,6,M.city,5);
      mesh(G.box,sx>0?EYE2:glow(0xff4db8),7.2,.22,.22,sx*15,3.2,sz*13+(sz>0?-3.05:3.05),world,false);
      barrelAt(sx*7,sz*7);crates(sx*24,sz*2,true);
    }
    if(!boss){block(0,0,3.4,1.3,3.4,M.concrete,2);bagsAt(-7,0,true);bagsAt(7,0,true)}
    truckAt(0,-21,false);
  }else if(si===7){ // 8. BIO LAB 09: quarantine containment rings + toxic barrels
    for(const sx of[-1,1]){
      block(sx*13,-12,8,2.6,1.4,M.concrete,2);block(sx*13,12,8,2.6,1.4,M.concrete,2);
      cont(sx*23,0,3.2,9,2,true);
      barrelAt(sx*8,-5);barrelAt(sx*8,5);barrelAt(sx*19,-18);barrelAt(sx*19,18);
    }
    if(!boss){mesh(G.cyl,glow(0x4eff7a),1.4,3.8,1.4,0,1.9,0,world,false);mesh(G.cyl,M.steel,1.7,.45,1.7,0,.22,0,world);mesh(G.cyl,M.steel,1.7,.45,1.7,0,3.85,0,world,false);addSolid(0,0,3.2,3.2,4.0)}
    bagsAt(-18,-10,true);bagsAt(18,10,true);crates(0,18,false);
  }else if(si===8){ // 9. EMBER RUINS: volcanic archway fortress + diagonal trenches
    for(const sx of[-1,1]){
      block(sx*11,-4,2.8,5.8,2.8,M.brick,3);block(sx*11,10,2.8,3.6,2.8,M.brick,3);
      bagsAt(sx*16,-14,sx>0);bagsAt(sx*16,14,sx<0);
      truckAt(sx*22,0,true);barrelAt(sx*6,12);barrelAt(sx*20,-20);
    }
    block(0,-4,24,1.6,2.8,M.brick,3,false,6.2); // broken stone archway
    if(!boss){crates(-6,-18,true);crates(6,-18,true);block(0,-14,4,1.2,4,M.concrete,2)}
  }else{ // 10. OMEGA CITADEL: grand crimson boss colosseum + 4 monolith pillars
    for(const sx of[-1,1])for(const sz of[-1,1]){
      block(sx*17,sz*17,3.2,8.5,3.2,M.black,3);
      mesh(G.box,EYE,.35,6.5,.35,sx*15.3,4.2,sz*15.3,world,false);
      bagsAt(sx*11,sz*22,false);barrelAt(sx*22,sz*10);
    }
    if(!boss){block(0,0,4.5,1.3,4.5,M.black,2);mesh(G.sph,EYE,.8,.8,.8,0,2.6,0,world,false)}
    crates(-25,0,true);crates(25,0,true);
  }
  // painted lines, puddles, wire, watchtowers, mountains
  for(const s of[-1,1]){for(let k=-32;k<32;k+=4){mesh(G.box,paintY,.18,.012,2,s*4,.004,k+1,world,false).receiveShadow=true}mesh(G.box,paintY,60,.012,.14,0,.004,s*31,world,false).receiveShadow=true}
  if(!['dust','snow','ash'].includes(weatherType))for(let i=0;i<(weatherType==='rain'?22:8);i++){const m=new THREE.Mesh(new THREE.CircleGeometry(1,28),puddle);mirrors.push(m);m.rotation.x=-Math.PI/2;m.rotation.z=rr(0,6);m.position.set(rr(-30,30),.006+i*.0001,rr(-30,30));m.scale.set(rr(.6,2.8),rr(.4,1.6),1);world.add(m)}
  if(weatherType==='rain'){const m=new THREE.Mesh(new THREE.PlaneGeometry(HALF*2,HALF*2),wetMirror);m.rotation.x=-Math.PI/2;m.position.y=.003;m.userData.wet=true;m.visible=false;world.add(m);mirrors.push(m)}
  const coil=new THREE.TorusGeometry(.42,.014,3,8),wire=new THREE.InstancedMesh(coil,M.steel,4*44),od=new THREE.Object3D();let wi=0;
  for(const s of[-1,1])for(const ax of[0,1])for(let k=0;k<44;k++){const u=-HALF+k*(HALF*2/44);od.position.set(ax?s*(HALF+.6):u,6.85,ax?u:s*(HALF+.6));od.rotation.set(0,(ax?0:Math.PI/2)+rand(-.3,.3),rand(-.3,.3));od.updateMatrix();wire.setMatrixAt(wi++,od.matrix)}
  world.add(wire);
  for(const a of[-1,1])for(const b of[-1,1]){const X=a*(HALF+4.5),Z=b*(HALF+4.5);for(const i of[-1,1])for(const j of[-1,1])mesh(G.box,M.steel,.22,10,.22,X+i*1.4,5,Z+j*1.4,world,false);
    mesh(G.box,M.crate,3.6,.25,3.6,X,9.2,Z,world,false);mesh(G.box,M.cont[2],3.4,1.1,3.4,X,9.9,Z,world,false);for(const i of[-1,1])for(const j of[-1,1])mesh(G.box,M.steel,.14,1.6,.14,X+i*1.5,11.2,Z+j*1.5,world,false);
    mesh(G.cone,M.cont[0],3,1.3,3,X,12.6,Z,world,false);mesh(G.sph,LAMP,.25,.25,.25,X-a*1.8,10.6,Z-b*1.8,world,false)}
  const mtn=new THREE.MeshBasicMaterial({color:new THREE.Color(S[2]).lerp(new THREE.Color(S[1]),.55).multiplyScalar(night?.6:.72).convertSRGBToLinear(),fog:false});
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2+rr(0,.2),R=rr(190,240),h=rr(28,70),m=mesh(new THREE.ConeGeometry(rr(35,60),h,6),mtn,1,1,1,Math.cos(a)*R,h/2-4,Math.sin(a)*R,world,false);m.rotation.y=rr(0,6)}
  // burning drums and smoke plumes
  fires=[];for(const[fx,fz]of[[-HALF+1.8,rr(-20,20)],[HALF-1.8,rr(-20,20)],[rr(-20,20),-HALF+1.8]]){mesh(G.cyl,rust,.48,1.1,.48,fx,.55,fz,world);addSolid(fx,fz,.9,.9,1.1);fires.push(V(fx,1.15,fz))}
  plumes=[0,1,2].map(i=>{const a=rr(0,6.28);return V(Math.cos(a)*50,6,Math.sin(a)*50)});
  // floodlights + atmospheric glow halos
  [[-31,-31],[31,-31],[-31,31],[31,31]].forEach((p,i)=>{
    mesh(G.cyl,M.steel,.15,8,.15,p[0],4,p[1],world);mesh(G.box,M.black,1.1,.45,.5,p[0],8.1,p[1],world);mesh(G.box,LAMP,.9,.3,.1,p[0],8.1,p[1]+(p[1]<0?.28:-.28),world,false);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:softTex,color:night?0xffcf88:0xfff0d0,transparent:true,opacity:night?.52:.22,blending:THREE.AdditiveBlending,depthWrite:false}));
    halo.position.set(p[0],8.1,p[1]+(p[1]<0?.4:-.4));halo.scale.setScalar(night?7.5:4.2);world.add(halo);
    lamps[i].position.set(p[0]*.85,7,p[1]*.85);lamps[i].intensity=night?2.8:.7;addSolid(p[0],p[1],.4,.4,8)});
  scatterArena(level);instanceStatic();
  world.traverse(o=>{if(o.isMesh){const a=o.geometry.attributes;if(a.uv&&!a.uv2)o.geometry.setAttribute('uv2',a.uv)}}); // cavity shadows read a second UV set
}

/* ---------- particles, tracers, decals ---------- */
const softTex=canvasTex(64,(g,s)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.6)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,s,s)});
weather.material.map=softTex;weather.material.needsUpdate=true;
const parts=[];let pi=0;
for(let i=0;i<180;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:softTex,transparent:true,depthWrite:false}));s.visible=false;scene.add(s);parts.push({s,v:V(),life:0,max:1,g:0,grow:0,size:1,op:1})}
for(let i=0;i<20;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),scorchMat);m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);scorch.push(m)}
function puff(p,color,size,life,vel,g=0,add=true,grow=0,op=1){
  const q=parts[pi=(pi+1)%parts.length];q.s.position.copy(p);q.s.material.color.set(color);q.s.material.blending=add?THREE.AdditiveBlending:THREE.NormalBlending;
  q.v.copy(vel);q.life=q.max=life;q.g=g;q.grow=grow;q.size=size;q.op=op;q.s.scale.setScalar(size);q.s.visible=true;
}
const spray=(p,color,n,spd,size,life,g=9,add=true)=>{for(let i=0;i<n;i++)puff(p,color,size*rand(.5,1.3),life*rand(.5,1.2),V(rand(-1,1),rand(-.3,1),rand(-1,1)).multiplyScalar(spd),g,add)};
function updateParts(dt){for(const q of parts)if(q.life>0){q.life-=dt;if(q.life<=0){q.s.visible=false;continue}q.v.y-=q.g*dt;q.s.position.addScaledVector(q.v,dt);if(q.s.position.y<.03){q.s.position.y=.03;q.v.set(0,0,0)}q.s.material.opacity=q.op*Math.min(1,q.life/q.max*1.5);q.s.scale.setScalar(q.size+q.grow*(q.max-q.life))}}
const tracers=[];let ti=0;
for(let i=0;i<30;i++){const m=new THREE.Mesh(G.box,new THREE.MeshBasicMaterial({color:0xffd080,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));m.visible=false;scene.add(m);tracers.push({m,life:0})}
function tracer(a,b,col=0xffd080,th=.018){const t=tracers[ti=(ti+1)%tracers.length],len=a.distanceTo(b);t.m.material.color.set(col);t.m.position.lerpVectors(a,b,.5);t.m.lookAt(b);t.m.scale.set(th,th,len);t.life=.07;t.m.visible=true}
const holeMat=new THREE.MeshBasicMaterial({map:softTex,color:0x000000,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
const holes=[];let hi=0;const planeGeo=new THREE.PlaneGeometry(1,1);
for(let i=0;i<50;i++){const m=new THREE.Mesh(planeGeo,holeMat);m.visible=false;scene.add(m);holes.push(m)}
function hole(p,n,s=.16){const m=holes[hi=(hi+1)%holes.length];m.position.copy(p).addScaledVector(n,.012);m.lookAt(p.clone().add(n));m.scale.set(s,s,1);m.visible=true}

/* ---------- blood ---------- */
const splatTex=[0,1,2].map(()=>canvasTex(128,(g,w)=>{g.clearRect(0,0,w,w);const dot=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,7);g.fill()};g.fillStyle='#fff';
  for(let i=0;i<14;i++)dot(64+rand(-15,15),64+rand(-15,15),rand(7,18));
  for(let i=0;i<26;i++){const a=rand(0,7),d=rand(22,58),rr=rand(1,5)*(1-d/75);dot(64+Math.cos(a)*d,64+Math.sin(a)*d,rr);if(i<9){g.strokeStyle='#fff';g.lineWidth=rr*.9;g.beginPath();g.moveTo(64,64);g.lineTo(64+Math.cos(a)*d,64+Math.sin(a)*d);g.stroke()}}}));
const splatMats=splatTex.map(t=>new THREE.MeshStandardMaterial({map:t,color:0x6e0303,transparent:true,opacity:.92,roughness:.18,metalness:.1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5}));
const splats=[],splatGeo=new THREE.PlaneGeometry(1,1);let spi=0;
for(let i=0;i<50;i++){const m=new THREE.Mesh(splatGeo,splatMats[i%3]);m.visible=false;m.receiveShadow=true;scene.add(m);splats.push({m,size:1,grow:0})}
function splat(p,n,size,grow=0){const q=splats[spi=(spi+1)%splats.length],m=q.m;m.position.copy(p).addScaledVector(n,.014+(spi%20)*.0004);m.lookAt(m.position.clone().add(n));m.rotateZ(rand(0,6.28));q.size=size;q.grow=grow;m.scale.setScalar(grow?size*.25:size);m.visible=true}
const drops=[],dropMat=new THREE.MeshStandardMaterial({color:0x7a0404,roughness:.2,metalness:.15});let dri=0;
for(let i=0;i<45;i++){const m=new THREE.Mesh(G.sph,dropMat);m.visible=false;scene.add(m);drops.push({m,v:V(),life:0})}
function bleed(point,head){
  if(save.gore===false){spray(point,0xd8c8a8,5,2.5,.09,.35);return}
  const away=point.clone().sub(camera.position).normalize();
  for(let i=0;i<(head?22:11);i++){const q=drops[dri=(dri+1)%drops.length];q.m.position.copy(point);q.v.copy(away).multiplyScalar(rand(.5,4)).add(V(rand(-2,2),rand(0,3.2),rand(-2,2)));q.life=2;const k=rand(.015,.04);q.m.scale.set(k,k,k);q.m.visible=true}
  for(let i=0;i<(head?5:3);i++)puff(point,0x8c0505,rand(.18,.4)*(head?1.4:1),rand(.2,.4),away.clone().multiplyScalar(rand(.5,2)).add(V(rand(-1,1),rand(-.3,1),rand(-1,1))),4,false,1.3,.85);
  const w=rayWorld(point,away,4);if(w.hit&&w.solid)splat(point.clone().addScaledVector(away,w.t),w.n,rand(.6,1.2)*(head?1.3:1));
}
function updateBlood(dt){
  for(const q of drops)if(q.life>0){q.life-=dt;q.v.y-=13*dt;q.m.position.addScaledVector(q.v,dt);
    if(q.m.position.y<=.02){q.m.position.y=0;if(Math.random()<.45)splat(q.m.position,V(0,1,0),rand(.12,.45));q.life=0}if(q.life<=0)q.m.visible=false}
  for(const q of splats)if(q.grow>0&&q.m.visible){q.grow-=dt;q.m.scale.setScalar(q.size*(1-.75*Math.pow(clamp(q.grow/2.5,0,1),2)))}
}
function clearBlood(){splats.forEach(q=>q.m.visible=false);drops.forEach(q=>{q.life=0;q.m.visible=false});$('gore').style.opacity=0}
function screenBlood(a){if(save.gore===false)return;const c=$('gore'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  for(let i=0;i<9;i++){const side=Math.random()<.5,x=side?(Math.random()<.5?rand(0,90):rand(550,640)):rand(0,640),y=side?rand(0,360):(Math.random()<.5?rand(0,60):rand(300,360));
    g.fillStyle=`rgba(${rand(90,140)|0},0,0,${rand(.45,.8)})`;for(let j=0;j<14;j++){g.beginPath();g.arc(x+rand(-30,30)*Math.random(),y+rand(-30,30)*Math.random(),rand(1,13)*Math.random()+1,0,7);g.fill()}}
  c.style.opacity=Math.min(1,.4+a/30)}

/* ---------- heavy effects ---------- */
const addMat=(color,o={})=>new THREE.MeshBasicMaterial(Object.assign({color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false},o));
const sparks=[];let ski=0;
for(let i=0;i<80;i++){const m=new THREE.Mesh(G.box,addMat(0xffc060));m.visible=false;scene.add(m);sparks.push({m,v:V(),life:0,max:1})}
function streaks(p,n,spd,color=0xffc060,dir=null){for(let i=0;i<n;i++){const q=sparks[ski=(ski+1)%sparks.length];q.m.position.copy(p);q.m.material.color.set(color);
  q.v.set(rand(-1,1),rand(-.4,1),rand(-1,1)).normalize();if(dir)q.v.addScaledVector(dir,1.2);q.v.multiplyScalar(spd*rand(.4,1.3));q.life=q.max=rand(.15,.55);q.m.visible=true}}
const chunks=[],chunkMat=std({color:0x2a2622,roughness:.9});let chi=0;
for(let i=0;i<28;i++){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),chunkMat);m.visible=false;m.castShadow=false;scene.add(m);chunks.push({m,v:V(),life:0})}
const balls=[],ballGeo=new THREE.SphereGeometry(1,12,8),flatRing=new THREE.RingGeometry(.8,1,32);
for(let i=0;i<8;i++){const core=new THREE.Mesh(ballGeo,addMat(0xffb040)),ring=new THREE.Mesh(flatRing,addMat(0xffd090,{side:THREE.DoubleSide}));core.visible=ring.visible=false;ring.rotation.x=-Math.PI/2;scene.add(core,ring);balls.push({core,ring,t:1,r:1})}
let bli=0;
function blast(p,radius,color=0xffb040){const b=balls[bli=(bli+1)%balls.length];b.t=0;b.r=radius;b.core.position.copy(p);b.core.material.color.set(color);b.ring.position.set(p.x,.08,p.z);b.core.visible=true;b.ring.visible=p.y<3.5}
function fireball(p,radius){
  blast(p,radius);streaks(p,Math.round(radius*9),radius*4.5);
  for(let i=0;i<Math.round(radius*3);i++){const q=chunks[chi=(chi+1)%chunks.length];q.m.position.copy(p);q.v.set(rand(-1,1),rand(.4,1.8),rand(-1,1)).multiplyScalar(radius*1.7);q.life=rand(1,2.2);const k=rand(.04,.14);q.m.scale.set(k,k*.7,k);q.m.visible=true}
  for(let i=0;i<14;i++)puff(p,i%2?0xff9a30:0xffd060,.09,rand(.8,1.8),V(rand(-3,3),rand(2,7),rand(-3,3)),7,true);
  if(save.fx!==false){const near=clamp(1-p.distanceTo(camera.position)/28,0,1);const f=$('flash');f.style.opacity=Math.max(+f.style.opacity||0,near*.55)}
}
const dmgPool=[];let dmgIdx=0;
for(let i=0;i<10;i++){const d=document.createElement('div');d.className='dmg';d.style.cssText='left:0;top:0;display:none;will-change:transform,opacity';document.body.appendChild(d);dmgPool.push({el:d,t:0})}
function damageNumber(point,amt,head){
  const p=point.clone().project(camera);if(p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1)return;
  const q=dmgPool[dmgIdx=(dmgIdx+1)%dmgPool.length],el=q.el;
  el.className='dmg'+(head?' head':'');el.textContent=Math.round(amt);
  const x=(p.x*.5+.5)*innerWidth+rand(-16,16),y=(-p.y*.5+.5)*innerHeight+rand(-10,10);
  el.style.transform=`translate3d(${x|0}px,${y|0}px,0)`;el.style.display='block';
  clearTimeout(q.t);q.t=setTimeout(()=>{el.style.display='none'},580);
}
function updateFx(dt){
  for(const q of sparks)if(q.life>0){q.life-=dt;if(q.life<=0){q.m.visible=false;continue}q.v.y-=11*dt;q.v.multiplyScalar(1-dt*2);q.m.position.addScaledVector(q.v,dt);if(q.m.position.y<.02){q.m.position.y=.02;q.v.y*=-.5}
    q.m.lookAt(q.m.position.x+q.v.x,q.m.position.y+q.v.y,q.m.position.z+q.v.z);q.m.scale.set(.014,.014,.03+q.v.length()*.035);q.m.material.opacity=q.life/q.max}
  for(const q of chunks)if(q.life>0){q.life-=dt;q.v.y-=16*dt;q.m.position.addScaledVector(q.v,dt);q.m.rotation.x+=dt*9;q.m.rotation.z+=dt*7;if(q.m.position.y<.05){q.m.position.y=.05;q.v.y*=-.35;q.v.x*=.7;q.v.z*=.7}if(q.life<=0)q.m.visible=false}
  for(const b of balls)if(b.core.visible||b.ring.visible){b.t+=dt;const k=b.t/.38;if(k>=1){b.core.visible=b.ring.visible=false;continue}const e=1-Math.pow(1-k,3);
    b.core.scale.setScalar(b.r*.5*e+.1);b.core.material.opacity=Math.pow(1-k,1.6)*.7;b.ring.scale.setScalar(b.r*1.7*e+.1);b.ring.material.opacity=(1-k)*.7}
  const f=$('flash');if(+f.style.opacity>0)f.style.opacity=Math.max(0,+f.style.opacity-dt*3.2);
}
function clearFx(){for(const q of[...sparks,...chunks]){q.life=0;q.m.visible=false}balls.forEach(b=>b.core.visible=b.ring.visible=false);$('flash').style.opacity=0;dmgPool.forEach(q=>{clearTimeout(q.t);q.el.style.display='none'})}

/* ---------- audio ---------- */
let ac=null,noiseBuf=null,master=null,gunBus=null,fxBus=null;
function applyVolume(){if(!ac)return;const S=save.set;master.gain.value=S.mute?0:.69*S.master;gunBus.gain.value=S.guns;fxBus.gain.value=S.fxv}
function initAudio(){try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=.55;const comp=ac.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=5;comp.attack.value=.002;comp.release.value=.18;master.connect(comp);gunBus=ac.createGain();gunBus.connect(master);fxBus=ac.createGain();fxBus.connect(master);applyVolume();comp.connect(ac.destination);
  const verb=ac.createConvolver(),ir=ac.createBuffer(2,ac.sampleRate*1.4,ac.sampleRate);for(let c=0;c<2;c++){const q=ir.getChannelData(c);for(let i=0;i<q.length;i++)q[i]=(Math.random()*2-1)*Math.pow(1-i/q.length,3.2)}verb.buffer=ir;verbIn=ac.createGain();verbIn.connect(verb);verb.connect(master);
  noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;buildBank()}if(ac.state==='suspended')ac.resume()}catch(e){ac=null}}
function sNoise(dur,freq,vol,type='lowpass'){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;f.type=type;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(Math.max(60,freq*.15),t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(fxBus);s.start(t,Math.random()*.5,dur)}
function sTone(f1,f2,dur,vol,type='sine'){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(fxBus);o.start(t);o.stop(t+dur)}
/* ---------- real recorded CC0 firearm sound pack (sfx/*.mp3) ---------- */
const REAL_SFX=['gun0','gun1','gun2','gun3','gun4','gun5','gun6','boom','dry','rel_ar','rel_sg','rel_sr','rel_rl'];
const uiClickEl=new Audio('sfx/ui_click.mp3?v=20');uiClickEl.preload='auto';
function playUiClick(){
  if(save.set&&save.set.mute)return;
  const vol=clamp((save.set?save.set.fxv:1)*.85,0,1);
  if(ac&&bank.ui_click&&bank.ui_click.length){
    const src=ac.createBufferSource(),g=ac.createGain();
    src.buffer=bank.ui_click[0];g.gain.value=.85;src.connect(g);g.connect(fxBus);src.start(ac.currentTime);
    return;
  }
  try{const a=uiClickEl.cloneNode();a.volume=vol;a.play().catch(()=>{})}catch{}
}
const sfxRaw={};
const bank={};let verbIn=null,sfxLoading=false;
// Preload raw MP3s once (single fetch per file, zero duplicate ui_click download!)
const sfxUrl=k=>`sfx/${k}.mp3?v=${k==='ui_click'?20:18}`;
Promise.all([...REAL_SFX,'ui_click'].map(k=>fetch(sfxUrl(k)).then(r=>r.ok?r.arrayBuffer():null).then(b=>{if(b){sfxRaw[k]=b;if(ac)decodeRealSfx(k,b)}}).catch(()=>{})));
function decodeRealSfx(k,buf){if(!ac||!buf)return;ac.decodeAudioData(buf.slice(0),ab=>{bank[k]=[ab]},()=>{})}
function synth(dur,fn){const sr=ac.sampleRate,n=Math.floor(dur*sr),b=ac.createBuffer(1,n,sr),d=b.getChannelData(0);fn(d,sr,n);
  let pk=0;for(let i=0;i<n;i++)pk=Math.max(pk,Math.abs(d[i]));const g=pk?.95/pk:1,fade=Math.min(n,sr*.02);for(let i=0;i<n;i++)d[i]*=g*Math.min(1,(n-i)/fade);return b}
function metal(d,sr,at,amp,freqs=[2100,3400,5200],dec=.012){const s0=Math.floor(at*sr);for(let i=s0;i<Math.min(d.length,s0+sr*.09);i++){const t=(i-s0)/sr;let v=(Math.random()*2-1)*Math.exp(-t/.0025);for(const f of freqs)v+=Math.sin(6.283*f*t)*Math.exp(-t/dec)*.35;d[i]+=v*amp}}
function buildBank(){
  // Decode preloaded real firearm MP3s (AK-47, Layered CC0 Shotgun, AWP Sniper, RPG, MP5, Tommy, Deagle/Minigun, Explosion, Click & Reloads)
  if(!sfxLoading){sfxLoading=true;for(const k of[...REAL_SFX,'ui_click']){if(sfxRaw[k])decodeRealSfx(k,sfxRaw[k]);else fetch(sfxUrl(k)).then(r=>r.ok?r.arrayBuffer():null).then(b=>{if(b){sfxRaw[k]=b;decodeRealSfx(k,b)}}).catch(()=>{})}}
  // Sci-fi Plasma Cannon (gun7) + brass shell casing bounce foley
  bank.gun7=[0,1,2].map(()=>synth(.8,(d,sr,n)=>{let a=0,b=0,lp=0;for(let i=0;i<n;i++){const t=i/sr,w=Math.random()*2-1;a+=6.283*(140+1500*Math.exp(-t/.07))/sr;b+=6.283*(70+60*Math.exp(-t/.1))/sr;lp+=(w-lp)*.3;
    d[i]=Math.sin(a+2.5*Math.sin(a*.51))*Math.exp(-t/.16)+Math.sin(b)*Math.exp(-t/.2)*.9+(w-lp)*Math.exp(-t/.05)*.5+lp*Math.exp(-t/.28)*.4}}));
  bank.shell=[4300,5100,6200].map(f=>synth(.3,(d,sr)=>{metal(d,sr,0,.7,[f,f*1.52],.03);metal(d,sr,.09,.4,[f*1.04,f*1.6],.025);metal(d,sr,.15,.2,[f*.97],.02)}));
}
function play(name,vol=1,{rate=1,delay=0,cut=0,pan=0,wet=0}={}){if(!ac||!bank[name]||!bank[name].length)return;const src=ac.createBufferSource(),g=ac.createGain();
  src.buffer=bank[name][Math.random()*bank[name].length|0];
  const rBoost=name==='gun6'?1.18:name==='gun5'?.94:1;
  src.playbackRate.value=rate*rBoost*rand(.96,1.04);g.gain.value=vol;let out=src;
  if(cut){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=cut;out.connect(f);out=f}
  out.connect(g);let tail=g;if(pan&&ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);tail=p}
  const isGun=/^(gun|rel_|mag|rack|dry|shell)/.test(name);tail.connect(isGun?gunBus:fxBus);if(wet){const s=ac.createGain();s.gain.value=wet*(isGun?save.set.guns:save.set.fxv);tail.connect(s);s.connect(verbIn)}src.start(ac.currentTime+delay)}
// a shot fired somewhere in the arena: quieter, duller, later and panned toward where it came from
function farShot(i,pos,vol=1){const dx=pos.x-player.pos.x,dz=pos.z-player.pos.z,d=Math.hypot(dx,dz)||1;
  play('gun'+i,vol*.6*distVol(pos),{cut:clamp(9500-d*170,900,8500),delay:Math.min(.18,d/340),pan:(dx*Math.cos(player.yaw)-dz*Math.sin(player.yaw))/d*.8,wet:.28})}
function reloadSounds(i,time){
  if(i===7){sTone(120,900,time*.9,.08,'sawtooth');return}
  const key=i===1?'rel_sg':i===2?'rel_sr':i===3?'rel_rl':'rel_ar';
  if(bank[key]){const rate=bank[key][0].duration/Math.max(.6,time);play(key,.85,{rate:clamp(rate,.75,1.45)})}
  else play('dry',.5);
}
const distVol=p=>clamp(1-p.distanceTo(player.pos)/60,.08,1);

/* ---------- weapons ---------- */
const WEAPONS=[
 {name:'ASSAULT RIFLE',price:0,mag:30,dmg:24,rate:.1,reload:1.6,pellets:1,spread:.018,kick:.012,auto:true,zoom:52,desc:'Reliable all-rounder.'},
 {name:'COMBAT SHOTGUN',price:400,mag:8,dmg:17,rate:.72,reload:2,pellets:10,spread:.075,kick:.055,auto:false,zoom:62,desc:'Devastating up close.'},
 {name:'MARKSMAN RIFLE',price:1600,mag:6,dmg:150,rate:.85,reload:2.2,pellets:1,spread:.002,kick:.06,auto:false,zoom:24,pierce:true,desc:'Scoped. Shots pass through enemies.'},
 {name:'ROCKET LAUNCHER',price:4500,mag:3,dmg:260,rate:1,reload:2.6,pellets:1,spread:.004,kick:.09,auto:false,zoom:55,rocket:true,desc:'Explosive splash damage.'},
 {name:'VECTOR SMG',price:900,mag:45,dmg:17,rate:.062,reload:1.3,pellets:1,spread:.03,kick:.007,auto:true,zoom:58,desc:'Very fast fire, fast reload.'},
 {name:'HEAVY MACHINE GUN',price:2800,mag:80,dmg:34,rate:.11,reload:3,pellets:1,spread:.024,kick:.016,auto:true,zoom:54,slow:.85,desc:'Big magazine, hard hitting.'},
 {name:'MINIGUN',price:8500,mag:200,dmg:22,rate:.045,reload:3.8,pellets:1,spread:.036,kick:.004,auto:true,zoom:65,slow:.7,desc:'A wall of lead. Slows you down.'},
 {name:'PLASMA CANNON',price:14000,mag:20,dmg:170,rate:.28,reload:2.3,pellets:1,spread:.006,kick:.03,auto:true,zoom:45,pierce:true,plasma:true,desc:'Piercing bolts that burst on impact.'},
];
const owns=i=>{const rg=ruleGun();if(rg>=0)return i===rg;return pvp()||save.all||save.owned.includes(i)};
// bevelled side profile (points are [z,y], muzzle toward -z)
function prof(g,mat,w,pts,x=0){const sh=new THREE.Shape();pts.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));
  const b=Math.min(.008,w*.2),geo=new THREE.ExtrudeGeometry(sh,{depth:w-b*2,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2});
  const m=new THREE.Mesh(geo,mat);m.rotation.y=-Math.PI/2;m.position.x=x+w/2-b;g.add(m);return m}
const plasmaGlow=glow(0x6ff6ff);
const guns=WEAPONS.map((w,i)=>{
  const g=new THREE.Group();const b=(mat,sx,sy,sz,x,y,z,rx=0)=>{const m=mesh(G.box,mat,sx,sy,sz,x,y,z,g,false);m.rotation.x=rx;return m};
  const c=(mat,r,len,x,y,z)=>{const m=mesh(G.cyl,mat,r,len,r,x,y,z,g,false);m.rotation.x=Math.PI/2;return m};
  const ring=(mat,r0,z,y=.012,x=0,l=.012)=>c(mat,r0,l,x,y,z);
  const rail=(z0,n,y)=>{b(M.black,.036,.012,n*.028,0,y,z0+n*.014);for(let k=0;k<n;k++)b(M.black,.042,.01,.014,0,y+.01,z0+k*.028+.007)};
  const grip=(z,mat=M.gunGrip)=>{prof(g,mat,.048,[[z-.04,-.045],[z+.035,-.045],[z+.075,-.2],[z+.005,-.21]]);b(M.black,.012,.008,.1,0,-.095,z-.07);b(M.black,.012,.05,.008,0,-.07,z-.12);b(M.steel,.008,.03,.008,0,-.064,z-.055,.3)};
  const sights=(zf,zr,y)=>{b(M.black,.012,.05,.014,0,y,zf);b(M.black,.05,.035,.022,0,y-.006,zr);b(EYE,.006,.006,.006,0,y+.028,zf)};
  if(i===0){prof(g,M.gunBody,.072,[[-.22,-.04],[.2,-.045],[.22,.01],[.18,.055],[-.22,.055]]);
    prof(g,M.gunBody,.078,[[-.48,-.035],[-.22,-.045],[-.22,.05],[-.47,.045]]);for(let k=0;k<6;k++){b(M.black,.082,.012,.018,0,.008,-.45+k*.038)}
    c(M.black,.016,.22,0,.012,-.58);ring(M.gunBody,.026,-.69,.012,0,.07);ring(M.steel,.02,-.49);
    prof(g,M.black,.046,[[-.13,-.04],[-.05,-.04],[-.08,-.15],[-.12,-.23],[-.2,-.21],[-.16,-.13]]);grip(.13);
    prof(g,M.gunBody,.052,[[.2,.035],[.44,.02],[.45,-.13],[.4,-.13],[.3,-.04],[.2,-.03]]);rail(-.44,21,.062);sights(-.42,.14,.1);b(M.steel,.008,.02,.06,.04,.02,.02);g.userData.muzzle=-.74}
  if(i===1){c(M.black,.026,.62,0,.03,-.36);c(M.gunBody,.022,.5,0,-.027,-.3);c(M.wood,.043,.2,0,-.028,-.4);for(let k=0;k<6;k++)ring(M.gunGrip,.046,-.47+k*.03,-.028);
    prof(g,M.gunBody,.08,[[-.12,-.055],[.19,-.055],[.21,0],[.15,.062],[-.12,.062]]);grip(.15);prof(g,M.wood,.06,[[.19,.02],[.46,-.02],[.47,-.15],[.4,-.155],[.27,-.065],[.19,-.055]]);
    ring(M.steel,.031,-.66,.03,0,.03);b(EYE,.01,.014,.01,0,.064,-.65);b(M.black,.004,.04,.09,.042,.01,.02);g.userData.muzzle=-.69}
  if(i===2){prof(g,M.gunBody,.068,[[-.3,-.035],[.17,-.045],[.19,.04],[-.3,.04]]);c(M.black,.016,.55,0,.012,-.56);ring(M.black,.028,-.85,.012,0,.1);for(let k=0;k<5;k++)ring(M.steel,.021,-.66+k*.05);
    c(M.gunGrip,.031,.3,0,.11,-.02);c(M.black,.048,.09,0,.11,-.19);c(M.black,.042,.06,0,.11,.14);ring(M.steel,.049,-.235,.11);ring(plasmaGlow,.035,-.236,.11,0,.008);c(M.black,.017,.03,0,.15,-.02);
    b(M.black,.02,.05,.03,0,.065,-.08);b(M.black,.02,.05,.03,0,.065,.07);prof(g,M.black,.046,[[-.08,-.04],[.01,-.04],[0,-.14],[-.08,-.14]]);grip(.13);
    prof(g,M.wood,.062,[[.17,.035],[.48,.02],[.49,-.13],[.43,-.13],[.3,-.05],[.17,-.045]]);for(const x of[-.028,.028]){const l=c(M.steel,.007,.26,x,-.055,-.42)}g.userData.muzzle=-.9}
  if(i===3){c(M.sleeve,.085,.85,0,.02,-.12);ring(M.black,.102,-.55,.02,0,.09);ring(M.black,.098,.3,.02,0,.07);for(const z of[-.38,-.1,.12])ring(M.steel,.089,z,.02,0,.02);c(M.black,.065,.01,0,.02,-.6);
    grip(-.02);grip(-.28);b(M.black,.045,.08,.13,-.095,.11,-.1);ring(plasmaGlow,.014,-.17,.115,-.095,.008);sights(-.45,.1,.12);g.userData.muzzle=-.62}
  if(i===4){prof(g,M.gunBody,.066,[[-.28,-.02],[-.14,-.09],[.14,-.09],[.18,.0],[.16,.06],[-.28,.06]]);c(M.black,.014,.14,0,.018,-.34);c(M.black,.028,.12,0,.018,-.43);
    prof(g,M.black,.04,[[-.09,-.08],[-.03,-.08],[-.04,-.27],[-.1,-.27]]);grip(.1);rail(-.26,15,.066);sights(-.24,.12,.1);b(M.steel,.008,.012,.3,0,.04,.3);b(M.steel,.04,.12,.012,0,0,.45);ring(EYE,.008,-.05,.03,.036,.004);g.userData.muzzle=-.51}
  if(i===5){prof(g,M.gunBody,.1,[[-.22,-.07],[.22,-.07],[.24,.03],[.18,.07],[-.22,.07]]);c(M.black,.024,.5,0,.015,-.48);for(let k=0;k<8;k++)ring(M.steel,.033,-.3-k*.028);ring(M.black,.034,-.74,.015,0,.08);
    prof(g,M.soldier,.11,[[-.16,-.08],[.02,-.08],[.02,-.23],[-.16,-.23]],-.06);for(let k=0;k<7;k++)c(M.wood,.008,.05,-.05+k*.004,.055-k*.018,-.04);grip(.16);prof(g,M.black,.05,[[.23,.03],[.45,.02],[.46,-.14],[.4,-.14],[.3,-.05],[.23,-.05]]);
    b(M.black,.012,.07,.012,0,.12,-.2);b(M.black,.012,.07,.012,0,.12,.04);b(M.black,.014,.012,.25,0,.155,-.08);for(const x of[-.04,.04])c(M.steel,.008,.3,x,-.05,-.45);g.userData.muzzle=-.8}
  if(i===6){const spin=new THREE.Group();spin.position.set(0,-.01,0);g.add(spin);g.userData.spin=spin;
    for(let k=0;k<6;k++){const a=k/6*Math.PI*2,m=mesh(G.cyl,M.steel,.014,.62,.014,Math.cos(a)*.048,Math.sin(a)*.048,-.47,spin,false);m.rotation.x=Math.PI/2}
    for(const z of[-.74,-.52,-.25])ring(M.black,.069,z,-.01,0,.028);c(M.gunBody,.098,.34,0,-.01,.04);ring(M.steel,.103,-.12,-.01,0,.02);ring(M.steel,.103,.19,-.01,0,.02);
    b(M.black,.02,.06,.2,0,.12,.02);b(M.black,.02,.06,.02,0,.09,-.08);b(M.gunGrip,.11,.13,.18,-.1,-.11,.06);grip(.18);g.userData.muzzle=-.8}
  if(i===7){prof(g,M.gunBody,.11,[[-.3,-.06],[.2,-.08],[.3,0],[.2,.09],[-.2,.08],[-.36,.02]]);for(let k=0;k<5;k++){ring(plasmaGlow,.042,-.4-k*.055,.012,0,.014);ring(M.black,.05,-.428-k*.055,.012,0,.024)}c(M.steel,.02,.34,0,.012,-.5);
    for(const x of[-.057,.057]){b(plasmaGlow,.004,.014,.26,x,.02,-.05);b(M.steel,.014,.012,.36,x*1.1,-.035,-.1)}grip(.14);prof(g,M.black,.07,[[-.12,-.07],[0,-.07],[-.02,-.16],[-.11,-.16]]);rail(-.18,10,.1);g.userData.muzzle=-.69}
  // gloved hands and sleeves
  const arm=(x,y,z,rx,ry)=>{const a=new THREE.Group();a.position.set(x,y,z);a.rotation.set(rx,ry,0);mesh(G.box,M.glove,.085,.085,.12,0,0,0,a,false);mesh(G.cyl,M.sleeve,.043,.42,.043,0,0,.26,a,false).rotation.x=Math.PI/2;g.add(a)};
  arm(.015,-.12,.16,.75,.35);arm(-.04,-.085,i===3?-.3:-.33,.75,-.65);
  g.children.slice(-2).forEach(a=>a.userData.arm=true);g.visible=false;gunScene.add(g);return g;
});
const renderIcons=()=>{const rd=new THREE.WebGLRenderer({antialias:true,alpha:true});rd.setSize(440,190,false);rd.outputEncoding=THREE.sRGBEncoding;
  return guns.map(g=>{const sc=new THREE.Scene(),c=g.clone(true);c.visible=true;[...c.children].forEach(o=>{if(o.userData.arm)c.remove(o)});sc.add(c);
    sc.add(new THREE.HemisphereLight(0xffffff,0x555560,1.6));const d=new THREE.DirectionalLight(0xffffff,1.6);d.position.set(2,2,1);sc.add(d);
    const bx=new THREE.Box3().setFromObject(c),m=bx.getCenter(V()),sz=bx.getSize(V()),hw=Math.max(sz.z/2,sz.y/2*440/190)*1.08;
    const cam=new THREE.OrthographicCamera(-hw,hw,hw*190/440,-hw*190/440,.01,10);cam.position.set(3,m.y,m.z);cam.lookAt(0,m.y,m.z);rd.render(sc,cam);return rd.domElement.toDataURL()}).concat((rd.dispose(),rd.forceContextLoss(),[]))};
const furn=std({roughness:.6});guns.forEach(g=>g.traverse(o=>{if(o.material===M.wood)o.material=furn}));
function smoothGunTex(cols,style){return(g,w)=>{
  const gr=g.createLinearGradient(0,0,w,w);gr.addColorStop(0,cols[0]);gr.addColorStop(.52,cols[1]||cols[0]);gr.addColorStop(1,cols[2]||cols[0]);
  g.fillStyle=gr;g.fillRect(0,0,w,w);
  if(style==='carbon'){
    for(let y=0;y<w;y+=16)for(let x=0;x<w;x+=16){
      g.fillStyle=((x+y)/16)%2?'rgba(255,255,255,.065)':'rgba(0,0,0,.18)';g.fillRect(x,y,14,14);
    }
    g.fillStyle=cols[2]||'#38e2ff';g.fillRect(0,w*.46,w,w*.055);
  }else if(style==='neon'){
    g.strokeStyle=cols[2]||'#38e2ff';g.lineWidth=5;g.beginPath();g.moveTo(0,w*.22);g.lineTo(w,w*.55);g.stroke();
    g.strokeStyle='#ff9e2c';g.lineWidth=4;g.beginPath();g.moveTo(0,w*.76);g.lineTo(w,w*.4);g.stroke();
    g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=1.5;for(let y=0;y<w;y+=24){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
  }else if(style==='gold'){
    for(let y=0;y<w;y+=3){g.fillStyle=y%6?'rgba(255,255,255,.07)':'rgba(80,50,0,.05)';g.fillRect(0,y,w,2)}
    g.fillStyle='rgba(18,22,28,.72)';g.fillRect(0,w*.42,w,w*.09);
    g.fillStyle='rgba(255,244,180,.55)';g.fillRect(0,w*.40,w,w*.022);
  }else if(style==='stripe'){
    g.fillStyle=cols[2]||'#38e2ff';g.beginPath();g.moveTo(0,w*.32);g.lineTo(w,w*.08);g.lineTo(w,w*.24);g.lineTo(0,w*.48);g.closePath();g.fill();
    g.fillStyle='rgba(255,255,255,.16)';g.beginPath();g.moveTo(0,w*.54);g.lineTo(w,w*.30);g.lineTo(w,w*.34);g.lineTo(0,w*.58);g.closePath();g.fill();
  }else{
    for(let y=0;y<w;y+=4){g.fillStyle=y%8?'rgba(255,255,255,.035)':'rgba(0,0,0,.035)';g.fillRect(0,y,w,2)}
    g.strokeStyle='rgba(255,255,255,.14)';g.lineWidth=3;g.strokeRect(10,10,w-20,w-20);
  }
}}
const SKINS=[
 {name:'CHROME SLATE',price:0,cols:['#4a5562','#2a323c','#6e7f91'],style:'brushed',metal:.86,rough:.22},
 {name:'ARCTIC PEARL',price:0,cols:['#f2f6fa','#cfd9e4','#38b6ff'],style:'stripe',metal:.52,rough:.2},
 {name:'OBSIDIAN CARBON',price:0,cols:['#1e232a','#12161b','#38e2ff'],style:'carbon',metal:.68,rough:.24},
 {name:'CRIMSON FADE',price:0,cols:['#e02b35','#6e1022','#18121a'],style:'stripe',metal:.78,rough:.2},
 {name:'CYBER NEON',price:0,cols:['#1b2438','#0e1422','#38e2ff'],style:'neon',metal:.72,rough:.22},
 {name:'EMERALD TITAN',price:0,cols:['#2ca87e','#165445','#e2f7ec'],style:'stripe',metal:.8,rough:.22},
 {name:'ROYAL GOLD',price:0,cols:['#f7d060','#d9a02b','#ffe694'],style:'gold',metal:.94,rough:.14},
 {name:'APEX AMBER',price:0,cols:['#303844','#1a2029','#ff9e2c'],style:'stripe',metal:.82,rough:.2},
];
for(const k of SKINS){
  k.tex=canvasTex(256,smoothGunTex(k.cols,k.style),2,2);k.swatch=k.tex.image.toDataURL('image/jpeg',.88);
}
function applySkin(){const k=SKINS[save.skin]||SKINS[0];
  for(const[m,base]of[[M.gunBody,{color:0x30343a,map:null,metal:.84,rough:.22}],[furn,{color:0x1f252e,map:null,metal:.55,rough:.28}]]){
    m.map=k.tex||base.map;m.color.set(k.tex?0xffffff:base.color);m.metalness=k.tex?k.metal:base.metal;
    m.normalMap=null;m.roughnessMap=null;m.roughness=k.tex?k.rough:base.rough;m.envMapIntensity=.75;m.needsUpdate=true}}
save.skins=save.skins||[0];save.skin=save.skin||0;
if(!save.artSkin){save.artSkin=1;save.skins.push(SKINS.length-1);save.skin=SKINS.length-1;persist()}
applySkin();const ICONS=renderIcons();
gunScene.add(new THREE.HemisphereLight(0xdde8ff,0x30261c,.9));
const gunSun=new THREE.DirectionalLight(0xffffff,.8);gunSun.position.set(1,2,1);gunScene.add(gunSun);
const flash=new THREE.Group();
for(let i=0;i<2;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:softTex,color:i?0xfff2c0:0xff8a20,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));s.scale.setScalar(i?.09:.24);flash.add(s)}
const starTex=canvasTex(128,(g,w)=>{g.translate(64,64);for(let i=0;i<9;i++){const a=i/9*6.283+rand(-.2,.2),l=rand(30,63),gr=g.createLinearGradient(0,0,Math.cos(a)*l,Math.sin(a)*l);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,140,30,0)');g.fillStyle=gr;g.beginPath();g.moveTo(Math.cos(a+1.6)*7,Math.sin(a+1.6)*7);g.lineTo(Math.cos(a)*l,Math.sin(a)*l);g.lineTo(Math.cos(a-1.6)*7,Math.sin(a-1.6)*7);g.fill()}});
const star=new THREE.Sprite(new THREE.SpriteMaterial({map:starTex,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));star.scale.setScalar(.3);flash.add(star);
flash.visible=false;gunScene.add(flash);

/* ---------- state ---------- */
const player={pos:V(0,0,26),vy:0,vx:0,vz:0,y:0,yaw:0,pitch:0,tilt:0,bobAmt:0,coyote:0,jumpBuf:0,hp:100,max:100,armor:0,weapon:save.weapon,ammo:WEAPONS.map(w=>w.mag),frags:3,throwT:0,inspectT:0,spin:0,reloading:0,cool:0,recoil:0,bob:0,hurtT:9,aim:0,crouch:0,crouchTog:false,slideT:0,slideCd:0,slideDX:0,slideDZ:0};
const angLerp=(cur,tgt,k)=>{let d=tgt-cur;d=Math.atan2(Math.sin(d),Math.cos(d));return cur+d*k};
const WSHORT=['AR','SG','SR','RL','SMG','LMG','MINI','PLAS'];
let level=1,cfg=null,enemies=[],bullets=[],pickups=[],rockets=[],waves=[],state='menu',toSpawn=0,spawnT=0,score=save.score,levelScore=0,endT=0,time=0,bossE=null,shake=0;
const DIFF={ // [at level 1, gain per level] unless noted
 easy:  {hp:[.65,.016],dmg:[.4,.006], speed:[.85,.002], lead:0,  count:[4,.2], alive:[3,18,8], spread:[.11,.05], fire:[1.8,1.15],bspeed:[19,.11],boss:[1200,.4], rest:[4.8,3.2], aim:1.8, regen:[2.5,1,12], dodge:.05},
 normal:{hp:[.88,.024],dmg:[.65,.012],speed:[.95,.003], lead:.3, count:[5,.28],alive:[3,12,10],spread:[.09,.033],fire:[1.45,.85],bspeed:[22,.16],boss:[1800,.5], rest:[3.9,2.5], aim:1.35,regen:[3.5,.8,9], dodge:.1},
 hard:  {hp:[1.3,.043],dmg:[1.1,.02], speed:[1.08,.0045],lead:.8,count:[5,.34],alive:[5,9,15], spread:[.062,.019],fire:[1,.57],  bspeed:[28,.21],boss:[2900,.6],rest:[3.4,2],  aim:1.1, regen:[4,.6,6],   dodge:.2},
};
function config(L,d){const t=L-1,D=DIFF[d||save.diff]||DIFF.normal,up=p=>p[0]+t*p[1],mix=p=>lerp(p[0],p[1],t/99);return{
  hp:up(D.hp), dmg:up(D.dmg), speed:up(D.speed), lead:D.lead*clamp((L-10)/60,0,1), pdmg:1+t*.018,
  count:L%10===0?0:Math.round(up(D.count)), alive:Math.min(D.alive[2],D.alive[0]+Math.floor(L/D.alive[1])),
  spread:mix(D.spread), fire:mix(D.fire), bspeed:up(D.bspeed), boss:D.boss, rest:D.rest, aim:D.aim, regen:D.regen, dodge:D.dodge }}

/* ---------- enemies ---------- */
const TYPES={
 soldier:{hp:70,spd:3.2,dmg:7,range:18,mat:'soldier',s:1,pts:100,rate:1.7},
 rusher:{hp:55,spd:5.6,dmg:13,range:1.8,mat:'rusher',s:.95,pts:120,rate:.9},
 heavy:{hp:230,spd:2.1,dmg:6,range:14,mat:'heavy',s:1.28,pts:300,rate:2.4,burst:4},
 sniper:{hp:60,spd:2.6,dmg:24,range:34,mat:'sniper',s:1,pts:220,rate:3.4},
 drone:{hp:45,spd:4.6,dmg:5,range:13,mat:'drone',s:1,pts:180,rate:1.4},
};
function mergeGroup(g){ // one mesh per material, to keep draw calls low
  const by=new Map();for(const m of[...g.children])if(m.isMesh){m.updateMatrix();let q=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();q.applyMatrix4(m.matrix);(by.get(m.material)||by.set(m.material,[]).get(m.material)).push(q);g.remove(m)}
  for(const[mat,list]of by){const out=new THREE.BufferGeometry();for(const[n,sz]of[['position',3],['normal',3],['uv',2]]){const arr=new Float32Array(list.reduce((a,q)=>a+q.attributes[n].count*sz,0));let o=0;for(const q of list){arr.set(q.attributes[n].array,o);o+=q.attributes[n].count*sz}out.setAttribute(n,new THREE.BufferAttribute(arr,sz))}
    const m=new THREE.Mesh(out,mat);m.castShadow=m.receiveShadow=true;g.add(m);list.forEach(q=>q.dispose())}
}
const lathe=pts=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),14);
const TORSO=lathe([[0,0],[.16,.02],[.17,.12],[.19,.24],[.24,.4],[.22,.5],[.1,.57],[0,.58]]);
const limbGeo=(a,b,l)=>lathe([[0,-l-b*.7],[b*.8,-l-b*.4],[b,-l],[(a+b)*.55,-l*.6],[a*1.05,-l*.25],[a,0],[a*.7,a*.6],[0,a*.75]]);
const THIGH=limbGeo(.115,.08,.42),SHIN=limbGeo(.085,.06,.4),UPPER=limbGeo(.08,.06,.28),FORE=limbGeo(.066,.045,.27);
const VEST_TEX=smoothSuitTex('#202934','#10161e','#ff5e4d','carbon');
const VEST=std({map:VEST_TEX,normalMap:normalTex(VEST_TEX,1.8),metalness:.58,roughness:.3,envMapIntensity:.85}),LENS=std({color:0x0b121a,metalness:1,roughness:.05,envMapIntensity:1.2}),BOOT=std({color:0x141920,metalness:.42,roughness:.38,envMapIntensity:.7});
const templates={};
function buildHumanoid(mat,type){
  const root=new THREE.Group();const grp=(name,x,y,z,parent=root)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g};
  const M1=(geo,m,g,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const o=mesh(geo,m,sx,sy,sz,x,y,z,g);o.rotation.set(rx,ry,rz);return o};
  const box=(m,g,sx,sy,sz,x,y,z,rx,ry,rz)=>M1(G.box,m,g,x,y,z,sx,sy,sz,rx,ry,rz);
  const heavy=type==='heavy',sniper=type==='sniper',rusher=type==='rusher',plate=heavy?M.heavy:VEST;
  for(const s of[-1,1]){const hip=grp('leg'+(s>0?1:0),s*.13,.93,0);M1(THIGH,mat,hip);box(VEST,hip,.1,.16,.07,s*.1,-.18,0);
    const knee=grp('knee'+(s>0?1:0),0,-.43,0,hip);M1(SHIN,mat,knee);box(plate,knee,.13,.13,.06,0,-.02,.085);
    box(BOOT,knee,.15,.17,.17,0,-.39,0);box(BOOT,knee,.145,.09,.3,0,-.455,.06);box(M.black,knee,.155,.025,.31,0,-.5,.06)}
  const body=grp('body',0,0,0);
  box(mat,body,.34,.18,.23,0,.98,0);box(BOOT,body,.37,.07,.25,0,1.07,0);for(const x of[-.14,0,.14])box(VEST,body,.09,.11,.06,x,1.05,.15);box(M.steel,body,.07,.05,.02,0,1.07,.13);
  M1(TORSO,mat,body,0,1.04,0,1.08,1,.72);
  box(plate,body,.36,.34,.09,0,1.36,.14,-.04);box(plate,body,.36,.38,.09,0,1.37,-.14);for(const s of[-1,1]){box(plate,body,.08,.06,.34,s*.13,1.59,0);box(plate,body,.07,.2,.26,s*.2,1.26,0)}
  for(const x of[-.11,0,.11]){box(VEST,body,.09,.15,.075,x,1.23,.2);box(M.black,body,.09,.03,.08,x,1.31,.2)}
  box(M.black,body,.07,.12,.05,-.13,1.47,.2);M1(G.cyl,M.black,body,-.16,1.6,.17,.007,.16,.007);
  if(!rusher){box(VEST,body,.3,.34,.16,0,1.37,-.26);box(mat,body,.24,.12,.06,0,1.3,-.36);M1(G.cyl,mat,body,0,1.58,-.25,.08,.34,.08,0,0,Math.PI/2)}
  M1(G.cyl,M.skin,body,0,1.66,0,.072,.11,.072);
  const head=grp('head',0,1.77,0);
  M1(G.sph,M.face,head,0,0,0,.118,.142,.125);box(M.skin,head,.03,.05,.04,0,-.02,.125);for(const s of[-1,1])M1(G.sph,M.skin,head,s*.12,-.01,0,.022,.038,.025);
  if(rusher)box(mat,head,.19,.085,.07,0,-.085,.085);else box(M.black,head,.012,.13,.012,.105,-.06,.06,0,0,-.35),box(M.black,head,.012,.13,.012,-.105,-.06,.06,0,0,.35);
  if(rusher){M1(new THREE.SphereGeometry(1,16,10,0,6.29,0,1.75),M.black,head,0,.015,-.005,.135,.15,.14);box(EYE,head,.05,.018,.01,-.045,.022,.122);box(EYE,head,.05,.018,.01,.045,.022,.122);box(M.black,head,.2,.1,.05,0,-.075,.105)}
  else{const dome=new THREE.SphereGeometry(1,18,10,0,6.29,0,1.72);M1(dome,plate,head,0,.078,-.012,.156,.14,.17);M1(G.cyl,plate,head,0,.06,-.012,.161,.022,.174);
    box(M.black,head,.25,.03,.02,0,.11,.15);for(const s of[-1,1]){M1(G.cyl,LENS,head,s*.052,.115,.162,.037,.016,.029,Math.PI/2-.3);M1(G.cyl,M.black,head,s*.15,-.02,0,.045,.04,.055,0,0,Math.PI/2)}
    box(M.black,head,.04,.035,.035,0,.185,.12)}
  if(heavy){box(M.heavy,head,.24,.15,.03,0,-.02,.165);box(EYE,head,.17,.022,.01,0,.015,.184)}
  if(sniper)for(let i=0;i<70;i++){const a=rand(0,6.29),h=rand(-.05,.17);box(i%2?mat:M.soldier,head,.018,.1,.012,Math.cos(a)*.16,h,Math.sin(a)*.17-.02,rand(-.5,.5),a,rand(-.5,.5))}
  const arms=grp('arms',0,1.52,0);
  const seg=(geo,m,ax,ay,az,bx,by,bz,len)=>{const o=M1(geo,m,arms,ax,ay,az);o.quaternion.setFromUnitVectors(V(0,-1,0),V(bx-ax,by-ay,bz-az).normalize());o.scale.y=Math.hypot(bx-ax,by-ay,bz-az)/len;return o};
  for(const s of[-1,1]){const sh=[s*.27,0,0],el=s<0?[-.27,-.25,.19]:[.29,-.28,.05],ha=rusher?(s>0?[.2,-.24,.4]:[-.2,-.2,.34]):(s>0?[.09,-.27,.27]:[-.01,-.24,.55]);
    M1(G.sph,plate,arms,s*.28,.015,0,heavy?.15:.1,heavy?.12:.095,heavy?.15:.11);seg(UPPER,mat,...sh,...el,.28);seg(FORE,mat,...el,...ha,.27);box(plate,arms,.09,.09,.09,...el);box(M.glove,arms,.085,.085,.11,...ha)}
  if(rusher){box(M.gunGrip,arms,.04,.05,.14,.2,-.24,.43);box(M.steel,arms,.018,.075,.46,.2,-.23,.72,-.1);box(M.black,arms,.09,.02,.03,.2,-.24,.5)}
  else{const len=sniper?.62:heavy?.42:.28,w=heavy?.11:.065;box(M.black,arms,w,.11,.4,.05,-.22,.38);box(M.black,arms,w*.8,.075,.22,.05,-.21,.66);M1(G.cyl,M.steel,arms,.05,-.2,.76+len/2,.017,len,.017,Math.PI/2);
    box(M.black,arms,.05,.17,.085,.05,-.33,.46,.25);box(sniper?M.wood:M.black,arms,.05,.11,.22,.07,-.23,.1,.1);box(M.black,arms,.015,.04,.3,.05,-.155,.42);
    if(sniper)M1(G.cyl,M.black,arms,.05,-.12,.45,.035,.3,.035,Math.PI/2);if(heavy){M1(G.cyl,M.black,arms,.05,-.34,.42,.1,.09,.1,0,0,Math.PI/2);M1(G.cyl,M.steel,arms,.05,-.2,.85,.035,.22,.035,Math.PI/2)}}
  root.traverse(o=>{if(o.isGroup)mergeGroup(o)});return root;
}
const rogueTexAbs=canvasTex(256,(g,w)=>{
  const gr=g.createLinearGradient(0,0,w,0);gr.addColorStop(0,'#8d684d');gr.addColorStop(.5,'#c79a78');gr.addColorStop(1,'#8d684d');g.fillStyle=gr;g.fillRect(0,0,w,w);
  g.fillStyle='rgba(58,32,20,.42)';for(let y=40;y<212;y+=42){g.fillRect(68,y,52,11);g.fillRect(136,y,52,11)}
  g.fillRect(122,20,12,210);
  g.fillStyle='rgba(255,224,195,.2)';for(let y=54;y<200;y+=42){g.fillRect(72,y,44,18);g.fillRect(140,y,44,18)}
  g.strokeStyle='rgba(28,20,16,.78)';g.lineWidth=3;
  g.beginPath();g.moveTo(88,16);g.lineTo(106,96);g.lineTo(94,174);g.lineTo(124,240);g.stroke();
  g.beginPath();g.moveTo(168,22);g.lineTo(148,112);g.lineTo(162,182);g.stroke();
  noise(g,w,1200,.08);
});
const rogueTexTat=canvasTex(256,(g,w)=>{
  g.fillStyle='#bd906e';g.fillRect(0,0,w,w);
  g.fillStyle='rgba(55,34,22,.16)';g.fillRect(0,0,w,w);
  g.strokeStyle='rgba(18,22,22,.85)';g.lineWidth=11;g.lineCap='round';
  for(const [x1,y1,x2,y2,cx,cy] of [[10,28,246,72,128,4],[8,88,248,124,116,44],[18,148,236,174,126,104],[32,202,224,230,124,172]]){
    g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();
  }
  g.lineWidth=6;g.strokeStyle='rgba(24,28,26,.7)';
  g.beginPath();g.moveTo(82,12);g.quadraticCurveTo(138,118,84,242);g.stroke();
  g.beginPath();g.moveTo(174,22);g.quadraticCurveTo(122,136,178,236);g.stroke();
  noise(g,w,900,.08);
});
const rogueTexSlv=canvasTex(128,(g,w)=>{
  g.fillStyle='#14191e';g.fillRect(0,0,w,w);
  for(let y=0;y<w;y+=10){g.fillStyle='rgba(255,255,255,.085)';g.fillRect(0,y,w,3);g.fillStyle='rgba(0,0,0,.42)';g.fillRect(0,y+4,w,3)}
  g.strokeStyle='rgba(130,165,190,.16)';g.lineWidth=2;for(let i=-w;i<w*2;i+=18){g.beginPath();g.moveTo(i,0);g.lineTo(i+w,w);g.stroke()}
});
const rogueTexArmor=canvasTex(256,(g,w)=>{
  g.fillStyle='#31404c';g.fillRect(0,0,w,w);blotch(g,w,32,'rgba(14,20,26,.5)',44);blotch(g,w,18,'rgba(140,168,186,.2)',28);
  g.strokeStyle='rgba(12,16,20,.55)';g.lineWidth=3;for(let y=0;y<w;y+=48)g.strokeRect(8,y+4,w-16,38);noise(g,w,2200,.14);
});
const ROGUE_MAT={
  abs:std({map:rogueTexAbs,roughness:.58,metalness:.06,envMapIntensity:.28}),
  tat:std({map:rogueTexTat,roughness:.62,metalness:.05,envMapIntensity:.28}),
  slv:std({map:rogueTexSlv,normalMap:normalTex(rogueTexSlv,2.3),roughness:.34,metalness:.52}),
  arm:std({map:rogueTexArmor,normalMap:normalTex(rogueTexArmor,2.0),roughness:.34,metalness:.6}),
  rig:std({color:0x362319,roughness:.72,metalness:.18,envMapIntensity:.22}),
  pod:std({color:0x22384f,roughness:.32,metalness:.72}),
  hair:std({color:0x1a100b,roughness:.95,metalness:.02,envMapIntensity:.12}),
  mask:std({color:0x15191e,roughness:.4,metalness:.64}),
  collar:std({color:0x3b271c,roughness:.78,metalness:.12,envMapIntensity:.2}),
  skin:std({color:0xbd906e,roughness:.62,envMapIntensity:.24}),
  eye:std({color:0x0f0c0a,roughness:.25,metalness:.1}),
};
function buildRogueHero(){
  const root=new THREE.Group();
  const grp=(name,x,y,z,parent=root)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g};
  const M1=(geo,m,g,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const o=mesh(geo,m,sx,sy,sz,x,y,z,g);o.rotation.set(rx,ry,rz);return o};
  const box=(m,g,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0)=>M1(G.box,m,g,x,y,z,sx,sy,sz,rx,ry,rz);
  // Sleek slate-blue armored combat pants, contoured thigh guards & tall shin boots
  for(const s of[-1,1]){
    const hip=grp('leg'+(s>0?1:0),s*.115,.95,0);
    M1(THIGH,ROGUE_MAT.arm,hip,0,0,0,.97,1.01,.98);
    // Sleek ribbed armored thigh plate
    box(ROGUE_MAT.arm,hip,.13,.24,.038,s*.022,-.19,.076,0,s*-.12,0);
    for(const dx of[-.036,0,.036])box(ROGUE_MAT.mask,hip,.013,.21,.014,s*.022+dx,-.19,.096);
    box(ROGUE_MAT.rig,hip,.05,.15,.07,s*.098,-.18,-.01);
    const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);
    // Segmented knee cap
    M1(G.sph,ROGUE_MAT.arm,knee,0,.01,.064,.082,.08,.066);
    box(ROGUE_MAT.mask,knee,.1,.034,.055,0,.065,.064);
    // Tall sleek armored shin boots
    M1(SHIN,ROGUE_MAT.arm,knee,0,0,0,1.04,1.03,1.04);
    box(ROGUE_MAT.arm,knee,.115,.31,.052,0,-.22,.068);
    M1(G.cyl,ROGUE_MAT.mask,knee,0,-.06,0,.084,.032,.084);
    box(ROGUE_MAT.arm,knee,.13,.13,.15,0,-.41,0);
    box(ROGUE_MAT.arm,knee,.13,.08,.29,0,-.46,.065);
    box(ROGUE_MAT.mask,knee,.14,.028,.3,0,-.505,.065);
  }
  const body=grp('body',0,0,0);
  // Lean pelvis & angled tactical belt with buckle
  box(ROGUE_MAT.arm,body,.3,.18,.21,0,.97,0);
  box(ROGUE_MAT.rig,body,.33,.06,.23,0,1.075,0,0,0,-.08);
  box(M.steel,body,.072,.052,.028,0,1.075,.124,0,0,-.08);
  box(ROGUE_MAT.mask,body,.056,.05,.11,-.165,1.08,-.03);
  box(ROGUE_MAT.mask,body,.056,.05,.11,.165,1.06,-.03);
  // Sculpted bare muscular abs torso below cropped vest
  M1(TORSO,ROGUE_MAT.abs,body,0,1.03,0,.96,1.02,.7);
  // Broad cropped dark brown/gunmetal tactical chest rig (athletic V-taper)
  box(ROGUE_MAT.rig,body,.41,.28,.28,0,1.435,0);
  box(ROGUE_MAT.mask,body,.42,.042,.295,0,1.298,0);
  for(const x of[-.145,-.072,0,.072,.145]){box(ROGUE_MAT.mask,body,.052,.11,.052,x,1.355,.15);box(ROGUE_MAT.collar,body,.052,.024,.056,x,1.415,.15)}
  // Compact twin slate-blue optical/grenade canisters tucked on upper chest
  for(const x of[-.056,.056]){M1(G.cyl,ROGUE_MAT.pod,body,x,1.495,.148,.026,.092,.026,0,0,Math.PI/2);M1(G.cyl,M.steel,body,x+(x<0?.044:-.044),1.495,.148,.017,.018,.017,0,0,Math.PI/2)}
  // X-harness straps & shoulder clasps
  for(const s of[-1,1]){box(ROGUE_MAT.rig,body,.078,.062,.3,s*.155,1.585,0);box(ROGUE_MAT.mask,body,.028,.16,.018,s*.095,1.47,.145,0,0,s*.45)}
  // Back pack module
  box(ROGUE_MAT.mask,body,.27,.24,.13,0,1.43,-.185);
  M1(G.cyl,M.steel,body,.12,1.62,-.165,.007,.18,.007,0,0,-.22);
  // Tapered armored high collar & lean neck
  M1(G.cyl,ROGUE_MAT.collar,body,0,1.608,.005,.138,.075,.13);
  M1(G.cyl,ROGUE_MAT.mask,body,0,1.628,.005,.108,.055,.102);
  M1(G.cyl,ROGUE_MAT.skin,body,0,1.68,0,.058,.1,.058);
  // Head: face + fierce eyes/brows + half-face respirator + wild dark spiky hair
  const head=grp('head',0,1.78,0);
  M1(G.sph,M.face,head,0,0,0,.108,.138,.116);
  for(const s of[-1,1])M1(G.sph,ROGUE_MAT.skin,head,s*.108,-.008,0,.018,.032,.02);
  // Half-face respirator mask + outward-flared twin filter canisters
  M1(G.sph,ROGUE_MAT.mask,head,0,-.044,.068,.084,.06,.072);
  M1(G.cyl,M.steel,head,0,-.048,.138,.024,.04,.024,Math.PI/2);
  for(const s of[-1,1]){
    M1(G.cyl,ROGUE_MAT.mask,head,s*.064,-.054,.106,.025,.058,.025,Math.PI/2,0,s*-.55);
    box(ROGUE_MAT.mask,head,.012,.018,.11,s*.098,-.018,.05,0,s*.18,0);
    // Sharp eyes & angled dark eyebrows above respirator
    box(ROGUE_MAT.eye,head,.028,.014,.016,s*.036,.022,.108);
    box(ROGUE_MAT.hair,head,.046,.017,.018,s*.038,.042,.11,0,0,s*-.18);
  }
  // Wild layered spiky dark-espresso hair framing forehead & sides
  M1(G.sph,ROGUE_MAT.hair,head,0,.068,-.018,.128,.102,.138);
  const spikes=[
    [0,.172,-.01,.056,.145,.12,0,0],[-.078,.145,-.018,.052,.135,.12,0,.64],[.078,.145,-.018,.052,.135,.12,0,-.64],
    [-.118,.092,-.025,.046,.125,-.06,0,1.08],[.118,.092,-.025,.046,.125,-.06,0,-1.08],
    [-.116,.048,.01,.036,.095,.25,0,1.25],[.116,.048,.01,.036,.095,.25,0,-1.25],
    [-.05,.15,-.08,.052,.145,-.58,0,.35],[.05,.15,-.08,.052,.145,-.58,0,-.35],
    [0,.12,-.12,.06,.14,-.95,0,0],[-.09,.07,-.11,.048,.13,-.9,0,.55],[.09,.07,-.11,.048,.13,-.9,0,-.55],
    [0,.135,.068,.046,.105,.62,0,0],[-.068,.12,.062,.042,.1,.52,0,.48],[.068,.12,.062,.042,.1,.52,0,-.48],
  ];
  for(const[x,y,z,r,h,rx,ry,rz]of spikes)M1(G.cone,ROGUE_MAT.hair,head,x,y,z,r,h,r,rx,ry,rz);
  // Asymmetrical arms facing +Z: viewer's LEFT (-X, character's RIGHT) = cyber sleeve, viewer's RIGHT (+X, character's LEFT) = bare tattooed arm
  const arms=grp('arms',0,1.52,0);
  const seg=(geo,m,ax,ay,az,bx,by,bz,len)=>{const o=M1(geo,m,arms,ax,ay,az);o.quaternion.setFromUnitVectors(V(0,-1,0),V(bx-ax,by-ay,bz-az).normalize());o.scale.y=Math.hypot(bx-ax,by-ay,bz-az)/len;return o};
  for(const s of[-1,1]){
    const mArm=s<0?ROGUE_MAT.slv:ROGUE_MAT.tat;
    const sh=[s*.255,0,0],el=s<0?[-.265,-.28,.16]:[.28,-.3,.08],ha=s>0?[.08,-.33,.28]:[-.02,-.3,.52];
    M1(G.sph,mArm,arms,s*.26,.01,0,.096,.102,.098);
    seg(UPPER,mArm,...sh,...el,.28);seg(FORE,mArm,...el,...ha,.27);
    if(s<0)M1(G.sph,ROGUE_MAT.mask,arms,...el,.058,.056,.058);
    box(ROGUE_MAT.mask,arms,.078,.078,.105,...ha);
  }
  // Weapon attached dynamically via attachLobbyGun() so equipped smooth gun + skin shows live
  root.traverse(o=>{if(o.isGroup)mergeGroup(o)});return root;
}
/* ---------- smooth high-craft anatomical operators (8 ultra-smooth skins) ---------- */
const SG={
  sph:new THREE.SphereGeometry(1,16,12),
  cyl:new THREE.CylinderGeometry(1,1,1,14),
  cone:new THREE.ConeGeometry(1,1,12),
  torso:new THREE.LatheGeometry([[0,0],[.15,.02],[.148,.12],[.168,.26],[.215,.42],[.22,.5],[.145,.56],[.08,.58],[0,.58]].map(p=>new THREE.Vector2(p[0],p[1])),14),
  thigh:new THREE.LatheGeometry([[0,-.46],[.065,-.45],[.078,-.36],[.095,-.2],[.11,-.05],[.106,.02],[.06,.065],[0,.075]].map(p=>new THREE.Vector2(p[0],p[1])),14),
  shin:new THREE.LatheGeometry([[0,-.42],[.046,-.4],[.056,-.32],[.074,-.16],[.078,-.04],[.072,.02],[0,.05]].map(p=>new THREE.Vector2(p[0],p[1])),14),
  upper:new THREE.LatheGeometry([[0,-.32],[.055,-.3],[.064,-.18],[.074,-.04],[.07,.02],[0,.05]].map(p=>new THREE.Vector2(p[0],p[1])),12),
  fore:new THREE.LatheGeometry([[0,-.29],[.044,-.27],[.052,-.16],[.062,-.04],[.056,.02],[0,.04]].map(p=>new THREE.Vector2(p[0],p[1])),12),
};
function smoothArmorMats(o){
  if(o._sm)return o._sm;
  const sc=o.smooth||{a:'#252d36',b:'#151a22',acc:'#38e2ff',metal:.55,rough:.28,style:'satin',vis:0x38e2ff};
  const suitTex=smoothSuitTex(sc.a,sc.b,sc.acc,sc.style);
  o._sm={
    main:std({map:suitTex,normalMap:normalTex(suitTex,1.65),normalScale:new THREE.Vector2(.6,.6),roughness:Math.min(.34,sc.rough),metalness:Math.max(.45,sc.metal),envMapIntensity:.92}),
    trim:std({color:sc.trim||0x161b22,roughness:.24,metalness:.75,envMapIntensity:.9}),
    acc:new THREE.MeshBasicMaterial({color:sc.vis}),
    gloss:std({color:0x081018,roughness:.05,metalness:.98,envMapIntensity:1.25}),
    glove:std({color:o.glove||0x161b22,roughness:.32,metalness:.45,envMapIntensity:.75}),
  };
  return o._sm;
}
function attachLobbyGun(root,wIdx){
  if(!guns||!guns.length)return;
  const arms=root.getObjectByName('arms');if(!arms)return;
  const old=arms.getObjectByName('lobbyGun');if(old)arms.remove(old);
  const src=guns[clamp(wIdx|0,0,guns.length-1)];
  const g=src.clone(true);g.name='lobbyGun';g.visible=true;
  [...g.children].forEach(c=>{if(c.userData&&c.userData.arm)g.remove(c)});
  // Collapse 40-60 cloned weapon sub-meshes into ~3 merged draw calls for zero multiplayer lag!
  const flat=new THREE.Group();flat.name='lobbyGun';
  g.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(g.matrixWorld).invert();
  g.traverse(q=>{
    if(!q.isMesh)return;
    const m=new THREE.Mesh(q.geometry,q.material);
    m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,q.matrixWorld));
    m.castShadow=m.receiveShadow=false;flat.add(m);
  });
  mergeGroup(flat);
  flat.traverse(q=>{if(q.isMesh)q.castShadow=q.receiveShadow=false});
  flat.rotation.set(0,Math.PI,0);flat.scale.setScalar(.84);
  flat.position.set(.045,-.27,.36);
  arms.add(flat);
}
const SPEC_FACE_CACHE={};
function makeSpecialFace(opts){
  const ck=JSON.stringify(opts);if(SPEC_FACE_CACHE[ck])return SPEC_FACE_CACHE[ck];
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');
  g.fillStyle=opts.base||'#d6a582';g.fillRect(0,0,512,256);
  const soft=(x,y,rx,ry,col)=>{g.save();g.translate(x,y);g.scale(rx,ry);const q=g.createRadialGradient(0,0,0,0,0,1);q.addColorStop(0,col);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore()};
  // Strong natural face contouring so faces never wash out in lobby light
  soft(128,144,58,56,opts.shade||'rgba(110,55,35,.32)');
  for(const s of[-1,1]){
    const x=128+s*25;
    soft(x,120,24,15,'rgba(70,32,22,.36)');
    if(opts.glowEye){
      soft(x,121,17,11,'rgba(255,180,35,.7)');g.fillStyle=opts.glowEye;g.beginPath();g.ellipse(x,121,11,5.2,0,0,7);g.fill();
      g.fillStyle='#fff6b8';g.beginPath();g.ellipse(x,121,5,2.5,0,0,7);g.fill();
    }else{
      // Upper dark lash line for crisp readability
      g.fillStyle='#1b1412';g.beginPath();g.ellipse(x,119,13,opts.bigEye?8.5:6.5,0,0,7);g.fill();
      g.fillStyle='#ffffff';g.beginPath();g.ellipse(x,121,11.5,opts.bigEye?7.2:5.2,0,0,7);g.fill();
      g.fillStyle=opts.iris||'#261812';g.beginPath();g.arc(x,121,opts.bigEye?6.2:4.8,0,7);g.fill();
      g.fillStyle='#0a0808';g.beginPath();g.arc(x,121,opts.bigEye?3.2:2.5,0,7);g.fill();
      g.fillStyle='#ffffff';g.beginPath();g.arc(x-2.4,118.5,2.1,0,7);g.fill();
    }
    g.strokeStyle=opts.brow||opts.hair||'#1c1410';g.lineCap='round';g.lineWidth=opts.browW||6.5;
    g.beginPath();g.moveTo(x-s*14,107+(opts.fierce?2:0));g.quadraticCurveTo(x,99+(opts.fierce?-1:0),x+s*15,107+(opts.fierce?-2:0));g.stroke();
    if(opts.blush)soft(128+s*34,142,18,10,'rgba(225,100,110,.36)');
  }
  // Crisp nose bridge & nostril shadow
  g.fillStyle=opts.shade||'rgba(95,48,32,.48)';g.fillRect(125,122,6,26);
  soft(128,150,11,6,'rgba(85,38,26,.55)');
  // Expressive mouth
  g.fillStyle=opts.lip||'#8d4642';g.beginPath();g.ellipse(128,170,18,opts.bigEye?5.5:5,0,0,7);g.fill();
  g.strokeStyle='rgba(42,18,14,.78)';g.lineWidth=2.8;g.beginPath();g.moveTo(111,170);g.quadraticCurveTo(128,173,145,170);g.stroke();
  if(opts.beard){
    g.fillStyle=opts.beard;g.beginPath();g.ellipse(128,200,56,34,0,0,7);g.fill();
    g.fillStyle=opts.base||'#d6a582';g.beginPath();g.ellipse(128,169,19,8,0,0,7);g.fill();
    g.strokeStyle=opts.beard;g.lineWidth=9;g.beginPath();g.moveTo(102,160);g.quadraticCurveTo(128,153,154,160);g.stroke();
  }
  if(opts.cyber){
    g.strokeStyle='rgba(12,16,22,.86)';g.lineWidth=3;
    for(const s of[-1,1]){
      g.beginPath();g.moveTo(128+s*36,128);g.lineTo(128+s*30,158);g.lineTo(128+s*16,188);g.stroke();
      g.beginPath();g.moveTo(128+s*48,142);g.lineTo(128+s*36,174);g.stroke();
    }
  }
  if(opts.hair){g.fillStyle=opts.hair;g.fillRect(0,0,512,62);g.fillRect(256,0,220,165)}
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return SPEC_FACE_CACHE[ck]=std({map:t,roughness:.66,envMapIntensity:.18});
}
const SPEC_MAT_CACHE={};
function getSpecMats(t,fn){return SPEC_MAT_CACHE[t]||(SPEC_MAT_CACHE[t]=fn())}
function buildSpecialOp(o,includeGun=false){
  const t=o.type,root=new THREE.Group();
  const grp=(name,x,y,z,parent=root)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g};
  const P=(geo,mat,g,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const q=mesh(geo,mat,sx,sy,sz,x,y,z,g);q.rotation.set(rx,ry,rz);return q};
  const M_=(c,r=.58,m=.15)=>std({color:c,roughness:r,metalness:m,envMapIntensity:.4});
  const skin=M_(o.skin||0xd2a482,.64,.02);
  const foot=(knee,topM,soleM,y=-.43)=>{
    P(G.box,topM,knee,.0,.02+y,.02,.125,.095,.15);
    P(SG.sph,topM,knee,0,y-.012,.095,.065,.046,.085);
    P(G.box,soleM,knee,0,y-.052,.048,.134,.028,.245);
  };
  const stdArms=(mUp,mFore,mHand,w=.215,cuffMat=null,extraFn=null)=>{
    const arms=grp('arms',0,1.5,0);
    const seg=(geo,mat,ax,ay,az,bx,by,bz,len)=>{const q=P(geo,mat,arms,ax,ay,az);q.quaternion.setFromUnitVectors(V(0,-1,0),V(bx-ax,by-ay,bz-az).normalize());q.scale.y=Math.hypot(bx-ax,by-ay,bz-az)/len;return q};
    for(const s of[-1,1]){
      const sh=[s*w,0,0],el=s<0?[-w-.01,-.26,.16]:[w+.015,-.28,.08],ha=s>0?[.08,-.3,.28]:[-.02,-.27,.49];
      P(SG.sph,mUp,arms,s*(w-.01),.012,0,.095,.092,.095);seg(SG.upper,mUp,...sh,...el,.31);
      P(SG.sph,mFore,arms,...el,.054,.054,.054);seg(SG.fore,mFore,...el,...ha,.28);
      if(cuffMat)P(SG.cyl,cuffMat,arms,ha[0],ha[1],ha[2],.045,.036,.045,Math.PI/2,0,0);
      P(SG.sph,mHand,arms,ha[0],ha[1],ha[2]+(cuffMat?.022:0),.044,.044,.056);
      if(extraFn)extraFn(s,arms,sh,el,ha);
    }
    return arms;
  };
  if(t==='suit'){ // DIRECTOR: sharp matte wool suit, overlapping jacket skirt, white shirt + lapels + tie, painted silver-beard face + glasses
    const suitTex=canvasTex(256,(g,w)=>{
      const gr=g.createLinearGradient(0,0,w,w);gr.addColorStop(0,'#22262e');gr.addColorStop(.5,'#14171c');gr.addColorStop(1,'#1c2026');g.fillStyle=gr;g.fillRect(0,0,w,w);
      g.strokeStyle='rgba(255,255,255,.04)';g.lineWidth=1;for(let i=0;i<w;i+=4){g.beginPath();g.moveTo(i,0);g.lineTo(i,w);g.stroke()}
    });
    const hairTex=canvasTex(128,(g,w)=>{g.fillStyle='#c8cdd6';g.fillRect(0,0,w,w);for(let i=0;i<w;i+=5){g.fillStyle=i%10?'#eef1f5':'#9ea5b0';g.fillRect(i,0,2,w)}});
    const suit=std({map:suitTex,roughness:.66,metalness:.1,envMapIntensity:.32});
    const shirt=M_(0xf2f4f7,.65,.04),tie=M_(0x3b424c,.4,.18),shoe=M_(0x0d0f12,.2,.62),silv=std({map:hairTex,roughness:.76,metalness:.06}),wire=M_(0x2c323b,.2,.9);
    const faceM=makeSpecialFace({base:'#d6a788',shade:'rgba(115,62,46,.38)',hair:'#c2c8d2',brow:'#8d949e',beard:'#b8bec8',iris:'#2f251e',lip:'#9a554e'});
    for(const s of[-1,1]){
      const hip=grp('leg'+(s>0?1:0),s*.098,.94,0);P(SG.thigh,suit,hip,0,0,0,1.02,1.03,1.02);
      const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);P(SG.shin,suit,knee,0,0,0,.98,1.02,.98);
      foot(knee,shoe,shoe,-.44);
    }
    const body=grp('body',0,0,0);
    const coatHem=new THREE.LatheGeometry([[0,0],[.195,.02],[.175,.12],[.152,.22],[0,.24]].map(p=>new THREE.Vector2(p[0],p[1])),16);
    P(coatHem,suit,body,0,.84,0,1.04,1,.74); // flared tailored jacket skirt!
    P(SG.torso,suit,body,0,1.02,0,1.08,1.04,.8);
    P(G.box,shirt,body,0,1.44,.128,.12,.22,.05);
    P(G.box,tie,body,0,1.37,.154,.04,.24,.014);P(SG.sph,tie,body,0,1.49,.152,.028,.024,.018);
    for(const s of[-1,1])P(G.box,suit,body,s*.078,1.43,.142,.055,.26,.032,0,0,s*-.24);
    P(SG.cyl,shirt,body,0,1.61,0,.072,.052,.072);P(SG.cyl,skin,body,0,1.67,0,.054,.088,.054);
    P(G.box,shirt,body,-.09,1.49,.152,.038,.014,.012);
    const head=grp('head',0,1.79,0);
    P(SG.sph,faceM,head,0,0,0,.104,.134,.112);
    P(SG.sph,silv,head,0,.068,-.014,.114,.076,.12);
    P(SG.sph,silv,head,0,.085,.04,.092,.036,.065);
    P(SG.sph,silv,head,0,-.084,.036,.086,.046,.07);
    for(const s of[-1,1])P(new THREE.TorusGeometry(.024,.0035,8,20),wire,head,s*.035,.022,.108);
    P(SG.cyl,wire,head,0,.024,.11,.003,.02,.003,0,0,Math.PI/2);
    stdArms(suit,suit,skin,.225,shirt);
  }else if(t==='hood'){ // CIPHER: solid tactical black zip hoodie + seamless hood + cargo pants + flat combat boots + cyber shades
    const hoodTex=canvasTex(256,(g,w)=>{
      const gr=g.createLinearGradient(0,0,0,w);gr.addColorStop(0,'#262b33');gr.addColorStop(.5,'#191d23');gr.addColorStop(1,'#22262d');g.fillStyle=gr;g.fillRect(0,0,w,w);
      g.strokeStyle='rgba(255,255,255,.05)';g.lineWidth=2;for(let y=0;y<w;y+=28){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
    });
    const holoTex=canvasTex(128,(g,w)=>{
      g.fillStyle='#08284d';g.fillRect(0,0,w,w);g.strokeStyle='#38d6ff';g.lineWidth=4;g.strokeRect(6,6,w-12,w-12);
      g.fillStyle='rgba(56,214,255,.72)';for(let y=22;y<100;y+=16)g.fillRect(16,y,w-32-(y%32),8);
    });
    const hd=std({map:hoodTex,roughness:.76,metalness:.08,envMapIntensity:.3}),strap=M_(0x101318,.52,.35),shd=M_(0x0b0e12,.08,.92);
    const pad=new THREE.MeshBasicMaterial({map:holoTex}),red=M_(0xb02228,.45,.2);
    const faceM=makeSpecialFace({base:'#c29272',shade:'rgba(85,46,30,.42)',cyber:true,brow:'#1c1410',iris:'#1a1412',lip:'#824b42'});
    for(const s of[-1,1]){
      const hip=grp('leg'+(s>0?1:0),s*.102,.94,0);P(SG.thigh,hd,hip,0,0,0,1.06,1.03,1.06);
      P(G.box,strap,hip,s*.098,-.18,0,.048,.14,.1);
      if(s<0)P(new THREE.TorusGeometry(.032,.008,8,16),red,hip,-.125,-.11,.045,1,1,1,0,Math.PI/2,0);
      const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);P(SG.shin,hd,knee,0,0,0,1.03,1.02,1.03);
      foot(knee,strap,M_(0x090b0f,.65,.2),-.44);
    }
    const body=grp('body',0,0,0);
    P(SG.cyl,hd,body,0,.97,0,.192,.22,.14); // hoodie hem & belt cleanly covering hips!
    P(G.box,strap,body,0,1.02,0,.38,.055,.26);
    P(SG.torso,hd,body,0,1.02,0,1.08,1.04,.84);
    P(G.box,M_(0x5e6672,.28,.8),body,0,1.32,.142,.01,.44,.012); // flush zipper seam!
    for(const s of[-1,1]){
      P(G.box,strap,body,s*.11,1.38,.125,.036,.36,.024,0,0,s*.08);
      P(G.box,strap,body,s*.11,1.3,.138,.048,.032,.018);
    }
    P(G.box,strap,body,.105,1.46,.142,.064,.096,.022);P(G.box,pad,body,.105,1.46,.155,.05,.078,.006);
    P(SG.cyl,hd,body,0,1.605,-.01,.145,.07,.14); // hoodie collar base
    P(SG.cyl,skin,body,0,1.67,0,.058,.088,.058);
    const head=grp('head',0,1.79,0);
    P(SG.sph,faceM,head,0,0,.008,.104,.134,.112);
    // Clean sculpted hood hugging crown, sides & back (NO side bonnet flaps!)
    P(SG.sph,hd,head,0,.025,-.03,.132,.152,.138);
    P(SG.sph,hd,head,0,.115,.018,.112,.058,.102);
    for(const s of[-1,1]){
      P(SG.sph,hd,head,s*.112,.01,-.008,.032,.12,.085);
      P(SG.sph,shd,head,s*.036,.022,.108,.031,.028,.018);
    }
    P(SG.cyl,strap,head,0,.024,.112,.004,.028,.004,0,0,Math.PI/2);
    stdArms(hd,hd,strap,.222,null,(s,arms)=>{if(s>0){P(G.box,strap,arms,.195,-.28,.175,.042,.072,.02);P(G.box,pad,arms,.195,-.28,.188,.03,.054,.006)}});
  }else if(t==='striker'){ // CAPTAIN 7: rich golden-yellow jersey, orange collar/shoulders/cuffs, athletic face, clean sneakers
    const jerTex=canvasTex(256,(g,w)=>{
      const gr=g.createLinearGradient(0,0,0,w);gr.addColorStop(0,'#ffe133');gr.addColorStop(.65,'#f7c20c');gr.addColorStop(1,'#ea9c12');g.fillStyle=gr;g.fillRect(0,0,w,w);
      g.fillStyle='#f26816';g.fillRect(0,0,w,16);g.fillRect(0,w-14,w,14);
      g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=2;for(let x=0;x<w;x+=28){g.beginPath();g.moveTo(x,0);g.lineTo(x,w);g.stroke()}
    });
    const crestTex=canvasTex(128,(g,w)=>{
      g.clearRect(0,0,w,w);g.fillStyle='#e85c0d';g.beginPath();g.arc(64,64,46,0,7);g.fill();
      g.strokeStyle='#fff09e';g.lineWidth=6;g.beginPath();g.arc(64,64,40,0,7);g.stroke();
      g.fillStyle='#fff4b8';g.font='bold 56px Rajdhani,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('7',64,68);
    });
    const pantTex=canvasTex(128,(g,w)=>{
      g.fillStyle='#f5c410';g.fillRect(0,0,w,w);g.fillStyle='#ee6a18';g.fillRect(0,0,14,w);g.fillRect(w-14,0,14,w);
    });
    const yel=std({map:jerTex,roughness:.58,metalness:.04,envMapIntensity:.28}),pant=std({map:pantTex,roughness:.62,metalness:.04,envMapIntensity:.28});
    const org=M_(0xf26816,.52,.08),wht=M_(0xf5f7fa,.38,.1),red=M_(0xd9262e,.4,.1),hair=M_(0x191310,.9,.02);
    const faceM=makeSpecialFace({base:'#c2855e',shade:'rgba(92,48,28,.45)',hair:'#191310',brow:'#140f0c',iris:'#1f140d',lip:'#8a4840',fierce:true,browW:7});
    for(const s of[-1,1]){
      const hip=grp('leg'+(s>0?1:0),s*.102,.94,0);P(SG.thigh,pant,hip,0,0,0,1.02,1.03,1.02);
      const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);P(SG.shin,pant,knee,0,0,0,.98,1.02,.98);
      foot(knee,wht,red,-.44);
    }
    const body=grp('body',0,0,0);
    P(SG.cyl,pant,body,0,.96,0,.178,.2,.128);P(SG.torso,yel,body,0,1.02,0,1.04,1.03,.8);
    const crestM=new THREE.MeshBasicMaterial({map:crestTex,transparent:true});
    P(new THREE.PlaneGeometry(.11,.11),crestM,body,.072,1.42,.152);
    P(SG.cyl,org,body,0,1.6,.005,.12,.042,.11);P(SG.cyl,skin,body,0,1.67,0,.056,.088,.056);
    const head=grp('head',0,1.79,0);
    P(SG.sph,faceM,head,0,0,0,.108,.138,.116);
    P(SG.sph,hair,head,0,.07,-.014,.118,.082,.124);P(SG.sph,hair,head,0,.095,.052,.094,.044,.064);
    stdArms(yel,skin,skin,.218,null,(s,arms)=>{P(SG.cyl,org,arms,s*.228,-.13,.06,.068,.03,.068)});
  }else if(t==='frost'){ // FROSTBLADE: royal white/navy/gold tunic skirt overlapping hips, fur mantle, flowing embroidered cape, bold sapphire anime eyes
    const armTex=canvasTex(256,(g,w)=>{
      g.fillStyle='#edf2f8';g.fillRect(0,0,w,w);g.fillStyle='#1d2a45';g.fillRect(w*.32,0,w*.36,w);
      g.strokeStyle='#e5bc54';g.lineWidth=6;g.strokeRect(12,12,w-24,w-24);g.beginPath();g.moveTo(w*.32,0);g.lineTo(w*.32,w);g.moveTo(w*.68,0);g.lineTo(w*.68,w);g.stroke();
    });
    const capeTex=canvasTex(256,(g,w)=>{
      const gr=g.createLinearGradient(0,0,0,w);gr.addColorStop(0,'#f2f6fb');gr.addColorStop(.7,'#1e3a73');gr.addColorStop(1,'#0f2042');g.fillStyle=gr;g.fillRect(0,0,w,w);
      g.strokeStyle='#e5bc54';g.lineWidth=8;g.strokeRect(10,10,w-20,w-20);
      g.fillStyle='#4aa3ff';g.beginPath();g.moveTo(128,60);g.lineTo(156,120);g.lineTo(128,180);g.lineTo(100,120);g.closePath();g.fill();
    });
    const wht=std({map:armTex,roughness:.38,metalness:.28,envMapIntensity:.45}),obs=M_(0x1a2130,.28,.68),sap=new THREE.MeshBasicMaterial({color:0x4aa3ff});
    const gold=M_(0xe8c05a,.24,.88),ice=M_(0x8ec0ee,.56,.12),fur=M_(0xe6eef6,.92,.02);
    const capeM=std({map:capeTex,roughness:.52,metalness:.14,side:THREE.DoubleSide});
    const faceM=makeSpecialFace({base:'#ecd0c0',shade:'rgba(185,118,118,.3)',hair:'#8ec0ee',brow:'#3a68a0',iris:'#2468d4',bigEye:true,blush:true,lip:'#c4626e',browW:5.5});
    for(const s of[-1,1]){
      const hip=grp('leg'+(s>0?1:0),s*.094,.95,0);P(SG.thigh,obs,hip,0,0,0,.92,1.03,.92);
      P(SG.cyl,gold,hip,0,-.12,0,.086,.018,.086);
      const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);P(SG.shin,obs,knee,0,0,0,.88,1.03,.88);
      // Sleek sculpted diamond knee guard instead of round ball!
      P(SG.sph,gold,knee,0,.01,.052,.036,.058,.024);
      P(SG.sph,sap,knee,0,.01,.072,.014,.024,.01);
      foot(knee,obs,gold,-.44);
    }
    const body=grp('body',0,0,0);
    // Flared royal A-line skirt with gold hem trim!
    const skirtG=new THREE.LatheGeometry([[0,0],[.245,.01],[.21,.1],[.17,.22],[.13,.3],[0,.3]].map(p=>new THREE.Vector2(p[0],p[1])),18);
    P(skirtG,wht,body,0,.76,0,1.02,1,.78);
    P(SG.cyl,gold,body,0,1.04,0,.145,.028,.112);
    P(SG.sph,sap,body,0,1.04,.114,.024,.026,.012);
    P(SG.torso,wht,body,0,1.03,0,.9,1.04,.72);
    P(SG.sph,obs,body,0,1.38,.09,.15,.12,.068);
    P(SG.sph,gold,body,0,1.42,.152,.034,.044,.012);
    P(SG.sph,sap,body,0,1.42,.162,.018,.026,.01);
    P(SG.sph,fur,body,0,1.56,-.01,.215,.064,.16);
    const cape=new THREE.Mesh(new THREE.PlaneGeometry(.48,1.12),capeM);cape.position.set(0,1.0,-.17);cape.rotation.x=.16;body.add(cape);
    P(SG.cyl,skin,body,0,1.66,0,.048,.092,.048);
    const head=grp('head',0,1.79,0);
    P(SG.sph,faceM,head,0,0,0,.098,.128,.104);
    // Sleek layered ice-blue bob hugging face + swept bangs + royal sapphire tiara!
    P(SG.sph,ice,head,0,.052,-.02,.122,.106,.126);
    P(SG.sph,ice,head,0,.076,.042,.102,.042,.068);
    for(const s of[-1,1]){
      P(SG.cone,ice,head,s*.098,-.038,.012,.038,.165,.046,Math.PI,0,s*.16);
      P(SG.sph,ice,head,s*.086,.018,.062,.028,.062,.028,0,0,s*-.24);
    }
    P(SG.sph,ice,head,0,-.038,-.072,.106,.098,.056);
    P(SG.cyl,obs,head,0,.074,0,.114,.018,.118);
    P(SG.cyl,gold,head,0,.082,0,.116,.008,.12);
    P(SG.sph,sap,head,0,.088,.112,.02,.024,.012);
    stdArms(wht,obs,obs,.198,gold,(s,arms)=>{P(SG.sph,wht,arms,s*.21,.025,0,.078,.058,.082,0,0,s*-.3);P(SG.sph,gold,arms,s*.23,.038,0,.052,.03,.058,0,0,s*-.35)});
  }else{ // RUNELORD: stocky dwarf warlord, riveted steel helmet, glowing amber eyes, full braided beard + iron-framed emerald lantern!
    const dwTex=canvasTex(256,(g,w)=>{
      g.fillStyle='#4a5652';g.fillRect(0,0,w,w);g.strokeStyle='#d4ad48';g.lineWidth=6;g.strokeRect(10,10,w-20,w-20);
      g.strokeStyle='rgba(20,24,22,.45)';g.lineWidth=3;for(let y=28;y<w;y+=36){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
    });
    const brdTex=canvasTex(128,(g,w)=>{
      g.fillStyle='#a88e60';g.fillRect(0,0,w,w);g.strokeStyle='#68522d';g.lineWidth=6;
      for(let y=0;y<w;y+=24){g.beginPath();g.moveTo(0,y);g.lineTo(w,y+12);g.moveTo(w,y);g.lineTo(0,y+12);g.stroke()}
    });
    const stl=std({map:dwTex,roughness:.36,metalness:.72,envMapIntensity:.55}),olv=M_(0x3c4a38,.52,.4),gold=M_(0xe6be54,.24,.9);
    const brd=std({map:brdTex,roughness:.84,metalness:.04}),grn=new THREE.MeshBasicMaterial({color:0x4eff7a});
    const faceM=makeSpecialFace({base:'#be645c',shade:'rgba(80,28,28,.5)',glowEye:'#ffbe2e',brow:'#9c8256',browW:7,fierce:true,beard:'#a88e60'});
    for(const s of[-1,1]){
      const hip=grp('leg'+(s>0?1:0),s*.135,.82,0);P(SG.thigh,olv,hip,0,0,0,1.26,.9,1.24);
      const knee=grp('knee'+(s>0?1:0),0,-.36,0,hip);P(SG.shin,stl,knee,0,0,0,1.24,.9,1.22);
      foot(knee,stl,M_(0x242826,.6,.4),-.36);
    }
    const body=grp('body',0,0,0);
    P(SG.cyl,olv,body,0,.84,0,.25,.24,.18);P(G.box,gold,body,0,.92,.175,.11,.08,.03);
    P(SG.torso,olv,body,0,.88,0,1.34,.92,1.02);
    P(SG.sph,stl,body,0,1.26,.11,.22,.16,.11);P(SG.sph,gold,body,0,1.27,.22,.052,.06,.04);
    P(SG.cyl,M_(0x5a3e28,.78,.06),body,-.28,1.34,-.14,.022,.68,.022);
    P(SG.cyl,grn,body,-.28,1.68,-.14,.052,.13,.052);
    P(SG.cyl,stl,body,-.28,1.76,-.14,.082,.028,.082);P(SG.cyl,stl,body,-.28,1.6,-.14,.076,.024,.076);
    for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5])P(SG.cyl,stl,body,-.28+Math.cos(a)*.062,1.68,-.14+Math.sin(a)*.062,.008,.16,.008);
    const head=grp('head',0,1.62,0);
    P(SG.sph,faceM,head,0,0,0,.13,.138,.13);
    const helm=new THREE.Mesh(new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI*.56),stl);helm.scale.set(.15,.135,.152);helm.position.set(0,.035,-.004);head.add(helm);
    P(SG.cyl,gold,head,0,.048,-.004,.152,.024,.154);P(SG.cyl,stl,head,0,.008,.138,.016,.09,.022);
    for(const bx of[-.08,0,.08]){
      P(SG.cone,brd,head,bx,-.24,.108,.048,.32,.048,Math.PI,0,bx*.9);
      P(SG.cyl,gold,head,bx,-.21,.11,.036,.022,.036);
    }
    stdArms(skin,stl,stl,.29,null,(s,arms)=>{P(SG.sph,stl,arms,s*.29,.02,0,.14,.12,.14);P(SG.sph,gold,arms,s*.38,.04,.02,.048,.055,.045)});
  }
  root.traverse(q=>{if(q.isGroup)mergeGroup(q)});
  const n=k=>root.getObjectByName(k);
  root.userData={legs:[n('leg0'),n('leg1')],knees:[n('knee0'),n('knee1')],arms:n('arms'),head:n('head'),body:n('body')};
  if(includeGun)attachLobbyGun(root,save.weapon);
  return root;
}
function buildSmoothOp(o,includeGun=false){
  if(['suit','hood','striker','frost','dwarf'].includes(o.type))return buildSpecialOp(o,includeGun);
  if(o.type==='rogue'){const r=buildRogueHero();if(includeGun)attachLobbyGun(r,save.weapon);return r}
  const m=smoothArmorMats(o),root=new THREE.Group();
  const grp=(name,x,y,z,parent=root)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g};
  const P=(geo,mat,g,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const q=mesh(geo,mat,sx,sy,sz,x,y,z,g);q.rotation.set(rx,ry,rz);return q};
  // Smooth sculpted legs, contoured knee pads & sleek curved combat boots
  for(const s of[-1,1]){
    const hip=grp('leg'+(s>0?1:0),s*.115,.95,0);
    P(SG.thigh,m.main,hip,0,0,0,1.02,1.02,1.04);
    P(SG.sph,m.trim,hip,s*.032,-.2,.072,.055,.11,.028);
    P(SG.sph,m.acc,hip,s*.08,-.18,.04,.008,.09,.01);
    const knee=grp('knee'+(s>0?1:0),0,-.44,0,hip);
    P(SG.sph,m.trim,knee,0,.01,.058,.076,.078,.055);
    P(SG.sph,m.acc,knee,0,.01,.108,.025,.012,.008);
    P(SG.shin,m.main,knee,0,0,0,1.04,1.02,1.04);
    P(SG.sph,m.trim,knee,0,-.22,.052,.058,.14,.034);
    // Sleek rounded tactical boot
    P(SG.cyl,m.trim,knee,0,-.39,0,.068,.12,.068);
    P(SG.sph,m.trim,knee,0,-.455,.045,.074,.055,.145);
    P(SG.sph,m.gloss,knee,0,-.488,.045,.078,.02,.152);
  }
  const body=grp('body',0,0,0);
  // Smooth athletic waist, pelvis & sculpted V-taper armored chestplate
  P(SG.sph,m.trim,body,0,.97,0,.15,.11,.114);
  P(SG.cyl,m.trim,body,0,1.06,0,.148,.048,.112);
  P(SG.sph,m.acc,body,0,1.06,.116,.048,.014,.012);
  P(SG.torso,m.main,body,0,1.02,0,1.05,1.04,.78);
  // Layered sculpted breastplate + angled chest fins + glowing energy core
  P(SG.sph,m.trim,body,0,1.4,.082,.21,.165,.098);
  P(SG.sph,m.main,body,0,1.425,.115,.162,.115,.074);
  P(SG.sph,m.acc,body,0,1.425,.186,.062,.015,.01);
  for(const s of[-1,1])P(G.box,m.trim,body,s*.12,1.38,.128,.062,.16,.04,0,s*-.24,s*.2);
  // Sleek aerodynamic back module + glowing spine strip
  P(SG.sph,m.trim,body,0,1.42,-.12,.145,.175,.088);
  P(SG.sph,m.acc,body,0,1.44,-.204,.022,.09,.01);
  // Armored high collar & tapered neck
  P(SG.cyl,m.trim,body,0,1.6,.005,.124,.068,.114);
  P(SG.cyl,m.gloss,body,0,1.66,0,.06,.095,.06);
  // Sleek futuristic angular cyber-helmet + curved glowing panoramic visor
  const head=grp('head',0,1.79,0);
  P(SG.sph,m.main,head,0,.015,-.008,.122,.142,.138);
  P(SG.sph,m.trim,head,0,-.048,.048,.102,.072,.088);
  P(SG.sph,m.gloss,head,0,.022,.068,.108,.046,.08);
  P(SG.sph,m.acc,head,0,.024,.132,.082,.014,.022);
  for(const s of[-1,1]){
    P(SG.cyl,m.trim,head,s*.122,.005,0,.038,.032,.038,0,0,Math.PI/2);
    P(SG.sph,m.acc,head,s*.139,.005,0,.012,.012,.008);
    P(G.box,m.trim,head,s*.07,-.055,.102,.028,.012,.03,0,s*.3,0);
  }
  P(SG.sph,m.trim,head,0,.118,-.01,.03,.048,.13);
  // Sculpted angular shoulder pauldrons, arms & tactical gloves
  const arms=grp('arms',0,1.51,0);
  const seg=(geo,mat,ax,ay,az,bx,by,bz,len)=>{const q=P(geo,mat,arms,ax,ay,az);q.quaternion.setFromUnitVectors(V(0,-1,0),V(bx-ax,by-ay,bz-az).normalize());q.scale.y=Math.hypot(bx-ax,by-ay,bz-az)/len;return q};
  for(const s of[-1,1]){
    const sh=[s*.25,0,0],el=s<0?[-.255,-.27,.16]:[.265,-.29,.08],ha=s>0?[.085,-.31,.28]:[-.02,-.28,.5];
    P(SG.sph,m.trim,arms,s*.255,.028,0,.122,.09,.116,0,0,s*-.28);
    P(SG.sph,m.main,arms,s*.278,.042,0,.095,.065,.094,0,0,s*-.32);
    P(SG.sph,m.acc,arms,s*.338,.032,0,.012,.052,.056);
    seg(SG.upper,m.main,...sh,...el,.32);
    P(SG.sph,m.trim,arms,...el,.056,.056,.056);
    seg(SG.fore,m.main,...el,...ha,.29);
    P(SG.sph,m.glove,arms,...ha,.048,.048,.062);
  }
  root.traverse(q=>{if(q.isGroup)mergeGroup(q)});
  const n=k=>root.getObjectByName(k);
  root.userData={legs:[n('leg0'),n('leg1')],knees:[n('knee0'),n('knee1')],arms:n('arms'),head:n('head'),body:n('body')};
  if(includeGun)attachLobbyGun(root,save.weapon);
  return root;
}
/* ---------- real rigged 3D GLB loaders (12 distinct CC0 heroes + 3 cyberpunk enemy bots + Mixamo Soldier) ---------- */
const MODEL_DEFS={
  // 12 genuinely distinct HERO COSMETICS (NO Xbot, NO enemy Soldier.glb reuse!)
  swat:      {url:'./models/c_swat.glb?v=40',      rotY:0,       h:1.84},
  spacesuit: {url:'./models/c_spacesuit.glb?v=40', rotY:0,       h:1.86},
  cyber:     {url:'./models/c_cyber.glb?v=40',     rotY:0,       h:1.84, yAdj:-0.24},
  scifi:     {url:'./models/c_scifi.glb?v=40',     rotY:0,       h:1.78},
  specops:   {url:'./models/c_specops.glb?v=40',   rotY:0,       h:1.78},
  knight:    {url:'./models/c_medieval.glb?v=40',  rotY:0,       h:1.80},
  punk:      {url:'./models/c_punk.glb?v=40',      rotY:0,       h:1.82},
  rebel:     {url:'./models/c_rebel.glb?v=40',     rotY:0,       h:1.76},
  director:  {url:'./models/c_director.glb?v=40',  rotY:0,       h:1.84},
  adventurer:{url:'./models/c_adventurer.glb?v=40',rotY:0,       h:1.84},
  king:      {url:'./models/c_king.glb?v=40',      rotY:0,       h:1.92},
  witch:     {url:'./models/c_witch.glb?v=40',     rotY:0,       h:1.82},
  // 4 distinct ENEMY figures (separate from hero Cosmetics!)
  soldier:   {url:'./models/Soldier.glb?v=40',     rotY:Math.PI, h:1.84},
  e_rusher:  {url:'./models/e_rusher.glb?v=40',    rotY:0,       h:1.68},
  e_heavy:   {url:'./models/e_heavy.glb?v=40',     rotY:0,       h:1.86},
  e_drone:   {url:'./models/e_drone.glb?v=40',     rotY:0,       h:1.05, centerY:true},
};
const GLB_MODELS={};
const GLB_PENDING={};
let soldierGltf=null;
function prepareGlbMeta(key,gltf){
  const def=MODEL_DEFS[key]||{rotY:0,h:1.84};
  const root=gltf.scene;
  root.updateMatrixWorld(true);
  const wBox=new THREE.Box3().setFromObject(root);
  const size=wBox.getSize(new THREE.Vector3());
  const center=wBox.getCenter(new THREE.Vector3());
  const rawH=isFinite(size.y)&&size.y>.05?size.y:1.8;
  const sc=def.h/rawH;
  gltf._normScale=sc;
  gltf._xOff=-center.x*sc;
  gltf._zOff=-center.z*sc;
  gltf._yOff=(def.centerY?-center.y:-wBox.min.y)*sc+(def.yAdj||0);
  gltf._rotY=def.rotY||0;
  gltf._hasAnims=!!(gltf.animations&&gltf.animations.length);
  return gltf;
}
function loadGlbModel(key,onDone){
  if(GLB_MODELS[key]){if(onDone)onDone(GLB_MODELS[key]);return}
  const def=MODEL_DEFS[key];
  if(!def||!THREE.GLTFLoader||!THREE.SkeletonUtils){if(onDone)onDone(null);return}
  if(GLB_PENDING[key]){if(onDone)GLB_PENDING[key].push(onDone);return}
  GLB_PENDING[key]=onDone?[onDone]:[];
  new THREE.GLTFLoader().load(def.url,gltf=>{
    prepareGlbMeta(key,gltf);
    GLB_MODELS[key]=gltf;
    if(key==='soldier')soldierGltf=gltf;
    const cbs=GLB_PENDING[key]||[];delete GLB_PENDING[key];
    cbs.forEach(fn=>{try{fn(gltf)}catch{}});
    if(state==='menu'){
      const eq=myOp();
      if(eq&&eq.glb===key)makeHero();
      else syncLobbySquad(true);
    }
    if($('shop')&&$('shop').classList.contains('on')&&shopTab==='COSMETICS')updatePortraitCard(key);
  },undefined,()=>{
    const cbs=GLB_PENDING[key]||[];delete GLB_PENDING[key];
    cbs.forEach(fn=>{try{fn(null)}catch{}});
  });
}
function loadDefaultSoldier(){
  // Load equipped hero FIRST for instant lobby feel, then enemy figures in background
  const heroKey=(myOp()&&myOp().glb)||'swat';
  loadGlbModel(heroKey,()=>{
    loadGlbModel('soldier');
    loadGlbModel('e_rusher');
    loadGlbModel('e_heavy');
    loadGlbModel('e_drone');
  });
}
function findBone(root,name){
  let b=root.getObjectByName(name)||root.getObjectByName(name.replace('.',''))||root.getObjectByName(name.replace('.','_'));
  if(b)return b;
  const target=name.replace(/[^a-z0-9]/gi,'').toLowerCase();
  root.traverse(q=>{if(!b&&q.isBone&&q.name.replace(/[^a-z0-9]/gi,'').toLowerCase()===target)b=q});
  return b;
}
function applyGentleArmPose(inner){
  // Quaternius CharacterArmature rest bones: UpperArm.L worldX=+Z, worldY=+X; UpperArm.R worldX=-Z, worldY=-X.
  // Rotating local X by -1.18 rad drops BOTH left & right arms naturally down into a heroic A-pose (zero T-pose!).
  const uL=findBone(inner,'UpperArm.L'),uR=findBone(inner,'UpperArm.R');
  const lL=findBone(inner,'LowerArm.L'),lR=findBone(inner,'LowerArm.R');
  const sL=findBone(inner,'Shoulder.L'),sR=findBone(inner,'Shoulder.R');
  if(sL)sL.rotateX(-.08);
  if(sR)sR.rotateX(-.08);
  if(uL){uL.rotateX(-1.18);uL.rotateZ(-.08)}
  if(uR){uR.rotateX(-1.18);uR.rotateZ(.08)}
  if(lL){lL.rotateZ(.24);lL.rotateX(-.12)}
  if(lR){lR.rotateZ(-.24);lR.rotateX(-.12)}
  const chest=findBone(inner,'Chest')||findBone(inner,'Spine');
  const head=findBone(inner,'Head');
  return {chest,head,chestBaseX:chest?chest.rotation.x:0,headBaseY:head?head.rotation.y:0};
}
function cloneRealModel(modelKey,opts={}){
  const gltf=GLB_MODELS[modelKey];
  if(!gltf||!THREE.SkeletonUtils)return null;
  const {tint=0xffffff,tintAmt=0,emissive=0x000000,emiAmt=0,holo=false,clipName='Idle',metal=null,rough=null,sx=1,sy=1,sz=1,relaxStatic=true}=opts;
  const inner=THREE.SkeletonUtils.clone(gltf.scene);
  const sc=gltf._normScale||1;
  inner.scale.set(sc*sx,sc*sy,sc*sz);
  inner.position.set((gltf._xOff||0)*sx,(gltf._yOff||0)*sy,(gltf._zOff||0)*sz);
  inner.rotation.y=gltf._rotY||0;
  const wrap=new THREE.Group();wrap.add(inner);
  const tc=new THREE.Color(tint),ec=new THREE.Color(emissive);
  const clonedMats=[];
  inner.traverse(q=>{
    // Strip embedded KHR_lights_punctual lights (e.g. e_drone.glb) so they don't bloat scene lighting
    if(q.isLight){q.visible=false;q.intensity=0;return}
    if(!q.isMesh)return;
    q.castShadow=!holo;q.receiveShadow=true;q.frustumCulled=false;q.userData.sharedGeo=true;
    if(q.material){
      const applyMat=orig=>{
        const cm=orig.clone();
        if(holo){
          cm.color.copy(cm.color).lerp(new THREE.Color(0x38e2ff),.68);
          cm.transparent=true;cm.opacity=.46;
          if(cm.emissive){cm.emissive.set(0x165a78);cm.emissiveIntensity=.55}
        }else{
          if(tintAmt>0&&cm.color)cm.color.copy(cm.color).lerp(tc,tintAmt);
          if(rough!==null&&cm.roughness!==undefined)cm.roughness=clamp(rough,.12,.92);
          if(metal!==null&&cm.metalness!==undefined)cm.metalness=clamp(metal,.0,1);
          if(cm.emissive&&emiAmt>0){cm.emissive.copy(ec);cm.emissiveIntensity=emiAmt}
        }
        clonedMats.push(cm);
        return cm;
      };
      q.material=Array.isArray(q.material)?q.material.map(applyMat):applyMat(q.material);
      q.userData.tintMat=true;q.userData.holoMat=holo;
    }
  });
  let mixer=null,actions={},start=null,pose=null;
  if(gltf._hasAnims){
    mixer=new THREE.AnimationMixer(inner);
    for(const clip of (gltf.animations||[])){
      const raw=clip.name.toLowerCase();
      const short=raw.includes('|')?raw.split('|').pop():raw;
      const act=mixer.clipAction(clip);
      actions[raw]=act;
      actions[short]=act;
      actions[clip.name]=act;
    }
    start=findGlbClip(actions,clipName);
    if(start)start.play();
  }else if(relaxStatic){
    pose=applyGentleArmPose(inner);
  }
  wrap.userData={isGlb:true,modelKey,mixer,actions,active:start,pose,breathT:Math.random()*6.28,baseY:inner.position.y,inner,clonedMats,legs:[],knees:[],arms:new THREE.Object3D(),head:new THREE.Object3D(),body:new THREE.Object3D()};
  return wrap;
}
function findGlbClip(actions,want){
  if(!actions)return null;
  const w=String(want||'idle').toLowerCase();
  const alias=w==='idle'?['idle','idle_neutral','idle_gun_pointing','idle_gun_shoot','walk','walking']:
    w==='walk'?['walk','walking','run','idle']:
    w==='run'?['run','run_shoot','walk','walking','idle']:
    w==='shoot'?['shoot','gun_shoot','attack','idle_gun_shoot','idle']:
    w==='death'?['death','dead']:[w,'idle'];
  for(const k of alias)if(actions[k])return actions[k];
  const keys=Object.keys(actions);
  for(const k of alias){const f=keys.find(n=>n.includes(k));if(f)return actions[f]}
  return Object.values(actions)[0]||null;
}
function cloneRealSoldier(tintHex=0xffffff,holo=false,clipName='Idle'){
  return cloneRealModel('soldier',{tint:tintHex,tintAmt:.62,holo,clipName});
}
function setGlbAnim(obj,name,dt){
  const u=obj&&obj.userData;if(!u||!u.isGlb)return;
  if(u.mixer){
    const next=findGlbClip(u.actions,name);
    if(next&&next!==u.active){
      if(u.active)u.active.fadeOut(.18);
      next.reset().fadeIn(.18).play();
      u.active=next;
    }
    u.mixer.update(dt);
  }else if(u.inner){
    u.breathT=(u.breathT||0)+dt*(name==='Run'?8:name==='Walk'?5.2:1.9);
    const b=Math.sin(u.breathT);
    u.inner.position.y=(u.baseY||0)+(name==='Idle'?b*.012:Math.abs(b)*.035);
    if(u.pose&&u.pose.chest)u.pose.chest.rotation.x=u.pose.chestBaseX+b*.025;
    if(u.pose&&u.pose.head)u.pose.head.rotation.y=u.pose.headBaseY+Math.sin(u.breathT*.45)*.06;
  }
}
function disposeGlbWrap(obj){
  if(!obj)return;
  const u=obj.userData;
  if(u&&u.mixer)u.mixer.stopAllAction();
  if(u&&u.clonedMats)u.clonedMats.forEach(m=>{try{m.dispose()}catch{}});
}

const SOLDIER_VARIANTS=[
  {tint:0x607a94,emi:0x102840,emiAmt:.14,sx:1,sy:1,sz:1},
  {tint:0x6b7c54,emi:0x1e2c14,emiAmt:.1,sx:1.03,sy:1,sz:1.03},
  {tint:0x7a5c48,emi:0x321c10,emiAmt:.12,sx:.97,sy:1.02,sz:.97},
  {tint:0x4e5276,emi:0x222048,emiAmt:.18,sx:1,sy:1.01,sz:1},
];
function humanoid(mat,type){
  if(type==='rusher'){
    const r=cloneRealModel('e_rusher',{tintAmt:0,clipName:'Run'});
    if(r)return r;
  }else if(type==='heavy'){
    const h=cloneRealModel('e_heavy',{tintAmt:0,clipName:'Walk'});
    if(h)return h;
  }else if(type==='sniper'){
    const sn=cloneRealModel('soldier',{tint:0x28b8f0,tintAmt:.58,emissive:0x0ea5e9,emiAmt:.28,metal:.54,rough:.34,sx:.92,sy:1.07,sz:.92});
    if(sn)return sn;
  }else{
    const v=SOLDIER_VARIANTS[Math.random()*SOLDIER_VARIANTS.length|0];
    const s=cloneRealModel('soldier',{tint:v.tint,tintAmt:.62,emissive:v.emi,emiAmt:v.emiAmt,metal:.4,rough:.44,sx:v.sx,sy:v.sy,sz:v.sz});
    if(s)return s;
  }
  if(type==='rogue'){const root=buildRogueHero(),n=k=>root.getObjectByName(k);root.userData={legs:[n('leg0'),n('leg1')],knees:[n('knee0'),n('knee1')],arms:n('arms'),head:n('head'),body:n('body')};return root}
  const root=(templates[type]||(templates[type]=buildHumanoid(mat,type))).clone();const n=k=>root.getObjectByName(k);
  const F=FACES[Math.random()*FACES.length|0];root.traverse(o=>{if(o.material===M.face)o.material=F.face;else if(o.material===M.skin)o.material=F.plain});
  root.userData={legs:[n('leg0'),n('leg1')],knees:[n('knee0'),n('knee1')],arms:n('arms'),head:n('head'),body:n('body')};return root;
}
/* ---------- 12 genuinely distinct sculpted 3D COSMETICS (NO Xbot, NO enemy Soldier.glb!) ---------- */
const OPS=[
 {name:'SWAT TACTICAL',   price:0,type:'soldier',glb:'swat',      smooth:{a:'#2c3a48',b:'#161d24',acc:'#38e2ff',trim:0x1b2430,metal:.5,rough:.3,style:'satin',vis:0x38e2ff},glove:0x1b222c,face:0,perk:'Balanced tactical SWAT operator.'},
 {name:'ORBITAL SUIT',    price:0,type:'soldier',glb:'spacesuit', smooth:{a:'#e6e0d8',b:'#8c7e72',acc:'#ff8a28',trim:0x2a241d,metal:.45,rough:.28,style:'satin',vis:0xffaa44},glove:0x2d2926,face:1,perk:'Zero-G suit. +12% movement speed.',speed:1.12},
 {name:'CYBERPUNK',       price:0,type:'soldier',glb:'cyber',     smooth:{a:'#6b7280',b:'#18181b',acc:'#ff8800',trim:0x18181b,metal:.72,rough:.22,style:'carbon',vis:0xff9922},glove:0x18181b,face:2,perk:'Street cyber-merc. Reloads 20% faster.',reload:.8},
 {name:'SCI-FI VALKYRIE', price:0,type:'soldier',glb:'scifi',     smooth:{a:'#0e7490',b:'#082f49',acc:'#38e2ff',trim:0x151e2c,metal:.7,rough:.22,style:'hex',vis:0x38e2ff},glove:0x101c28,face:2,perk:'Armored sci-fi pilot. Health refills faster.',regen:true},
 {name:'SPEC-OPS AGENT',  price:0,type:'soldier',glb:'specops',   smooth:{a:'#334155',b:'#0f172a',acc:'#40e38c',trim:0x101820,metal:.5,rough:.34,style:'carbon',vis:0x40e38c},glove:0x141d24,face:3,perk:'Covert specialist. Enemies aim worse.',stealth:1.4},
 {name:'ROYAL WARDEN',    price:0,type:'heavy',  glb:'knight',    smooth:{a:'#94a3b8',b:'#334155',acc:'#f5c242',trim:0x22252b,metal:.88,rough:.22,style:'hex',vis:0x38e2ff},glove:0x22262c,face:1,perk:'Armored warden. +60 health & +40 armor!',hp:60,armor:40},
 {name:'SHADOW PUNK',     price:0,type:'soldier',glb:'punk',      smooth:{a:'#2a2024',b:'#120e10',acc:'#e11d48',trim:0x141012,metal:.38,rough:.42,style:'satin',vis:0xff4d6d},glove:0x181416,face:0,perk:'Street brawler. +14% sprint speed.',speed:1.14},
 {name:'NEON REBEL',      price:0,type:'soldier',glb:'rebel',     smooth:{a:'#701a75',b:'#1e1b4b',acc:'#f472b6',trim:0x181024,metal:.48,rough:.32,style:'carbon',vis:0xf472b6},glove:0x181220,face:2,perk:'Outlaw gunner. +25% credits & +1 grenade.',cash:1.25,frag:1},
 {name:'DIRECTOR',        price:0,type:'soldier',glb:'director',  smooth:{a:'#1e293b',b:'#0f172a',acc:'#38e2ff',trim:0x0f172a,metal:.3,rough:.46,style:'satin',vis:0x38e2ff},glove:0x1a1e24,face:3,perk:'Executive mastermind. +30% credits!',cash:1.3},
 {name:'PATHFINDER',      price:0,type:'soldier',glb:'adventurer',smooth:{a:'#785432',b:'#3c2818',acc:'#40e38c',trim:0x241a10,metal:.32,rough:.5,style:'satin',vis:0x40e38c},glove:0x281e16,face:0,perk:'Frontier scout. +10% speed & +15% credits.',speed:1.1,cash:1.15},
 {name:'IRON KING',       price:0,type:'heavy',  glb:'king',      smooth:{a:'#475569',b:'#1e293b',acc:'#fbbf24',trim:0x18202c,metal:.78,rough:.26,style:'hex',vis:0xfbbf24},glove:0x1c2026,face:1,perk:'Heavy monarch. +50 health & +50 armor.',hp:50,armor:50},
 {name:'ARCANE WITCH',    price:0,type:'soldier',glb:'witch',     smooth:{a:'#4c1d95',b:'#1e1b4b',acc:'#c084fc',trim:0x1a1030,metal:.34,rough:.44,style:'satin',vis:0xc084fc},glove:0x1c1428,face:2,perk:'Shadow mystic. Faster reload & stealth.',reload:.85,stealth:1.35},
];
const owned_op=i=>save.all||save.ops.includes(i);
const myOp=()=>OPS[owned_op(save.op)?save.op:0];
save.ops=save.ops||[0];save.op=save.op||0;
if(save.cosmeticPack!==2){save.cosmeticPack=2;save.ops=[];for(let i=0;i<OPS.length;i++)save.ops.push(i);for(let i=0;i<SKINS.length;i++)if(!save.skins.includes(i))save.skins.push(i);if(save.op>=OPS.length)save.op=0;persist()}
loadDefaultSoldier();
const opCloth=OPS.map(o=>smoothArmorMats(o).main);
const mySleeve=std({roughness:.28,metalness:.55,envMapIntensity:.75}),myGlove=std({roughness:.35,metalness:.35});
guns.forEach(g=>g.children.filter(c=>c.userData.arm).forEach(a=>a.traverse(o=>{if(o.material===M.sleeve)o.material=mySleeve;else if(o.material===M.glove)o.material=myGlove})));
function applyOp(){const i=OPS.indexOf(myOp()),o=OPS[i],c=opCloth[i];mySleeve.map=c.map;mySleeve.normalMap=c.normalMap;mySleeve.roughness=.24;mySleeve.metalness=.55;mySleeve.needsUpdate=true;myGlove.color.set(o.glove)}
applyOp();
const PORTRAIT_MAP={};
let _portRd=null,_portTimer=null;
function ensurePortraitRd(){
  if(!_portRd){
    _portRd=new THREE.WebGLRenderer({antialias:true,alpha:true});
    _portRd.setSize(280,360,false);
    _portRd.outputEncoding=THREE.sRGBEncoding;
  }
  return _portRd;
}
function releasePortraitRdLater(){
  clearTimeout(_portTimer);
  _portTimer=setTimeout(()=>{if(_portRd){_portRd.dispose();_portRd.forceContextLoss();_portRd=null}},1500);
}
function renderSinglePortrait(key){
  if(PORTRAIT_MAP[key])return PORTRAIT_MAP[key];
  if(!GLB_MODELS[key])return null;
  const rd=ensurePortraitRd();
  const sc=new THREE.Scene();
  const body=cloneRealModel(key,{tintAmt:0,clipName:'Idle'});
  if(!body)return null;
  if(body.userData.mixer)body.userData.mixer.update(.08);
  body.rotation.y=-.28;
  sc.add(body,new THREE.HemisphereLight(0xf0f6ff,0x2a3648,1.5));
  const keyL=new THREE.DirectionalLight(0xfff4e6,1.85);keyL.position.set(2.4,3.2,3.8);
  const rimL=new THREE.DirectionalLight(0x38e2ff,1.25);rimL.position.set(-3,2.2,-2.2);
  const fillL=new THREE.DirectionalLight(0xcce4ff,.75);fillL.position.set(-2.2,.8,2.8);
  sc.add(keyL,rimL,fillL);
  const cam=new THREE.PerspectiveCamera(31,.78,.1,20);
  cam.position.set(0,1.02,4.15);cam.lookAt(0,.96,0);
  rd.render(sc,cam);
  const url=rd.domElement.toDataURL();
  disposeGlbWrap(body);
  PORTRAIT_MAP[key]=url;
  releasePortraitRdLater();
  return url;
}
function updatePortraitCard(key){
  const img=document.querySelector(`#cards img.portrait[data-glb="${key}"]`);
  if(!img)return;
  const url=renderSinglePortrait(key);
  if(url){img.src=url;img.classList.remove('loading')}
}
function renderPortraits(){
  OPS.forEach(o=>{
    if(GLB_MODELS[o.glb]&&!PORTRAIT_MAP[o.glb])renderSinglePortrait(o.glb);
  });
  return OPS.map(o=>PORTRAIT_MAP[o.glb]||'');
}
function droneModel(){const root=new THREE.Group(),rot=[];mesh(G.sph,M.drone,.36,.2,.42,0,0,0,root);mesh(G.sph,EYE,.09,.09,.06,0,-.02,.42,root,false);
  for(const x of[-1,1])for(const z of[-1,1]){mesh(G.box,M.black,.5,.04,.05,x*.34,0,z*.32,root).rotation.y=-x*z*.75;const r=mesh(G.box,M.steel,.5,.012,.045,x*.54,.1,z*.5,root);rot.push(r)}
  root.userData.rot=rot;return root}

const BOSSES=['IRON SENTINEL','DUNE BREAKER','CRANE TITAN','HARBOR REAPER','SUNSCORCH','PERMAFROST','PHANTOM CORE','VENOM MECH','ASH JUGGERNAUT','OMEGA OVERLORD'];
function bossModel(tier){
  const root=new THREE.Group(),legs=[];
  const bCols=[['#465868','#202a34','#38e2ff'],['#b08a50','#4f3a1c','#ffae2c'],['#526478','#1f2936','#38e2ff'],['#2a546c','#102432','#40e3ff'],['#8e2620','#3a0b0a','#ff5e3a'],['#a4c4de','#3f5a72','#7cf4ff'],['#282a3a','#0f1018','#b85cff'],['#486e2a','#1e3010','#7cff4d'],['#7c564a','#321e18','#ff7a3a'],['#962030','#34060e','#ff3a5c']][tier];
  const bTex=smoothSuitTex(bCols[0],bCols[1],bCols[2],'hex');
  const paint=std({map:bTex,normalMap:normalTex(bTex,1.9),metalness:.72,roughness:.26,envMapIntensity:.95});
  paint.emissive.set(bCols[2]).multiplyScalar(.08);
  for(const s of[-1,1]){const h=new THREE.Group();h.position.set(s*.8,2.1,0);root.add(h);
    mesh(G.sph,M.steel,.35,.35,.35,0,0,0,h);mesh(G.box,paint,.42,1.1,.55,s*.12,-.5,.1,h).rotation.x=-.3;mesh(G.cyl,M.steel,.17,1.1,.17,s*.14,-1.45,0,h).rotation.x=.25;mesh(G.box,paint,.75,.28,1.15,s*.14,-1.96,.1,h);legs.push(h)}
  mesh(G.box,M.black,1.3,.45,.9,0,2.2,0,root);mesh(G.box,paint,2.1,1.25,1.5,0,3.05,0,root);mesh(G.box,paint,1.5,.5,1.1,0,3.9,-.1,root);
  mesh(G.box,M.black,1.0,.34,.2,0,3.88,.47,root);const eye=mesh(G.box,EYE,.75,.12,.06,0,3.88,.59,root,false);
  const core=mesh(G.sph,glow(0xff7a18),.3,.3,.18,0,3.05,.77,root,false);
  for(const s of[-1,1]){mesh(G.sph,M.steel,.4,.4,.4,s*1.35,3.35,0,root);mesh(G.box,paint,.65,.65,1.3,s*1.65,3.25,.3,root);
    for(const [a,b] of[[-.14,.14],[.14,.14],[0,-.14]])mesh(G.cyl,M.black,.11,1.1,.11,s*1.65+a,3.25+b,1.45,root).rotation.x=Math.PI/2;
    mesh(G.box,paint,.6,.55,.7,s*.85,4.0,-.45,root);if(tier>=1)for(let i=0;i<4;i++)mesh(G.sph,EYE,.08,.08,.05,s*.85+(i%2?.14:-.14),4.0+(i<2?.11:-.11),-.09,root,false);
    if(tier>=4){const sp=mesh(G.cone,M.steel,.14,.8,.14,s*1.35,3.95,0,root);sp.rotation.z=-s*.4}}
  if(tier>=7)for(let i=-2;i<=2;i++)mesh(G.cone,M.steel,.1,.55,.1,i*.3,4.4,-.2,root);
  root.scale.setScalar(.92+tier*.035);root.userData={legs,core,eye,paint};return root;
}

function makeEnemy(type,x,z){
  const T=TYPES[type], m=type==='drone'?(cloneRealModel('e_drone',{tintAmt:0,clipName:'Idle'})||droneModel()):humanoid(M[T.mat],type);
  m.scale.setScalar(T.s);m.position.set(x,0,z);scene.add(m);
  const e={type,T,m,pos:m.position,hp:T.hp*cfg.hp,max:T.hp*cfg.hp,rad:.45*T.s,cool:rand(.8,2.2),phase:rand(0,6),strafe:Math.random()<.5?1:-1,strafeT:rand(1,3),burst:0,burstT:0,aimT:0,dead:false,deadT:0,y:type==='drone'?3:0,stuck:0,dodge:0,dodgeT:1,flinch:0,kickT:0,fall:Math.random()<.7?-1:1,roll:rand(-.35,.35)};
  if(type==='drone')m.position.y=e.y;
  if(type==='sniper'){e.laser=new THREE.Mesh(G.box,new THREE.MeshBasicMaterial({color:0xff1010,transparent:true,opacity:.6,blending:THREE.AdditiveBlending}));e.laser.visible=false;scene.add(e.laser)}
  e.id=++net.eid;enemies.push(e);for(let i=0;i<14;i++)puff(V(x+rand(-.5,.5),rand(.2,2)+e.y,z+rand(-.5,.5)),0x60c8ff,.5,.5,V(0,1,0));return e;
}
function makeBoss(){
  const tier=level/10-1, m=bossModel(tier);m.position.set(0,0,-12);scene.add(m);
  const hp=cfg.boss[0]*(1+tier*cfg.boss[1]);
  bossE={type:'boss',boss:true,tier,m,pos:m.position,hp,max:hp,rad:1.5*m.scale.x,cool:3,atk:0,charge:0,windup:0,chargeDir:V(),volley:0,volleyT:0,kind:'',phase:0,dead:false,deadT:0,y:0,strafe:1,strafeT:2,stuck:0,
    T:{spd:1.9+tier*.14,dmg:8+tier*.6,pts:2000*(tier+1)}};
  bossE.id=++net.eid;enemies.push(bossE);$('boss').style.display='block';$('bName').textContent=BOSSES[tier];
}
function spawnPoint(){
  for(let i=0;i<60;i++){const x=rand(-32,32),z=rand(-32,32);
    if(targets().every(t=>Math.hypot(x-t.pos.x,z-t.pos.z)>20)&&!blocked(x,z,.8))return[x,z]}
  return[0,-30];
}
function pickType(){const L=level,p=[['soldier',5],['rusher',L>=3?2.5:0],['heavy',L>=11?.6+L/90:0],['sniper',L>=21?.6+L/130:0],['drone',L>=31?1+L/100:0]];
  let t=p.reduce((a,b)=>a+b[1],0)*Math.random();for(const[n,w]of p){t-=w;if(t<=0)return n}return'soldier'}

/* ---------- collision & rays ---------- */
function blocked(x,z,r){if(Math.abs(x)>HALF-r||Math.abs(z)>HALF-r)return true;for(const s of solids)if(x>s.x1-r&&x<s.x2+r&&z>s.z1-r&&z<s.z2+r)return true;return false}
function moveBody(p,dx,dz,r,feet=0){
  const hits=(x,z)=>Math.abs(x)>HALF-r||Math.abs(z)>HALF-r||solids.some(s=>feet<s.h-.08&&x>s.x1-r&&x<s.x2+r&&z>s.z1-r&&z<s.z2+r);
  let ok=true;
  if(!hits(p.x+dx,p.z))p.x+=dx;
  else{ok=false;const sx=Math.sign(dx);if(sx&&!hits(p.x+dx*.35,p.z))p.x+=dx*.35}
  if(!hits(p.x,p.z+dz))p.z+=dz;
  else{ok=false;const sz=Math.sign(dz);if(sz&&!hits(p.x,p.z+dz*.35))p.z+=dz*.35}
  return ok;
}
const floorAt=(x,z,feet)=>{let f=0;for(const s of solids)if(s.h<=feet+.1&&s.h>f&&x>s.x1-.3&&x<s.x2+.3&&z>s.z1-.3&&z<s.z2+.3)f=s.h;return f};
function rayWorld(o,d,max){ // nearest hit on solids / floor
  let best=max,n=V(0,1,0),solid=null;
  for(const s of solids){let t0=0,t1=best,axis=-1,hit=true;
    const mn=[s.x1,0,s.z1],mx=[s.x2,s.h,s.z2],oo=[o.x,o.y,o.z],dd=[d.x,d.y,d.z];
    for(let a=0;a<3;a++){const inv=1/(dd[a]||1e-9);let n1=(mn[a]-oo[a])*inv,n2=(mx[a]-oo[a])*inv;if(n1>n2){const q=n1;n1=n2;n2=q}
      if(n1>t0){t0=n1;axis=a}if(n2<t1)t1=n2;if(t0>t1){hit=false;break}}
    if(hit&&t0<best&&axis>=0){best=t0;solid=s;n=V();n.setComponent(axis,-Math.sign(dd[axis]))}}
  if(d.y<0){const t=-o.y/d.y;if(t<best){best=t;n=V(0,1,0);solid=null}}
  return{t:best,n,solid,hit:best<max};
}
function raySphere(o,d,c,r){const x=c.x-o.x,y=c.y-o.y,z=c.z-o.z,b=x*d.x+y*d.y+z*d.z,q=x*x+y*y+z*z-b*b;if(q>r*r)return-1;const t=b-Math.sqrt(r*r-q);return t>0?t:b>0?0:-1}
const tmpC=V();
function hitZones(e){
  const s=e.m.scale.x,y=e.pos.y;
  if(e.type==='drone')return[[0,0,.55,1]];
  if(e.boss)return[[3.9*s,0,.55*s,2],[3.05*s,0,1.15*s,1],[3.2*s,1.55*s,.6*s,.8],[3.2*s,-1.55*s,.6*s,.8],[2.1*s,0,.8*s,.8],[1.0*s,.8*s,.5*s,.7],[1.0*s,-.8*s,.5*s,.7]];
  return[[1.8*s,0,.19*s,2.2],[1.4*s,0,.34*s,1],[1.05*s,0,.3*s,1],[.65*s,0,.27*s,.75],[.25*s,0,.24*s,.75]];
}
function rayEnemy(o,d,e){
  let best=1e9,mult=0;const cy=Math.cos(e.m.rotation.y),sy=Math.sin(e.m.rotation.y);
  for(const[h,off,r,mu]of hitZones(e)){tmpC.set(e.pos.x+cy*off,(e.type==='drone'?e.pos.y:h+(e.remote?e.pos.y:0)),e.pos.z-sy*off);const t=raySphere(o,d,tmpC,r);if(t>=0&&t<best-(mu>1?-.3:0)){best=t;mult=mu}}
  return mult?{t:best,mult}:null;
}
function canSee(a,b){const d=b.clone().sub(a),len=d.length();d.normalize();return!rayWorld(a,d,len).hit}

/* ---------- combat ---------- */
function playHitSound(head){
  if(head){sNoise(.042,3200,.14,'highpass');sTone(2150,920,.075,.16,'triangle');sTone(1350,620,.06,.1,'square')}
  else{sNoise(.028,1800,.08,'highpass');sTone(1100,560,.045,.1,'square')}
}
function damageEnemy(e,amt,point,head){
  if(e.dead)return;if(e.remote){netHit(e,amt,point,head);return}if(e.ghost){netEnemyDmg(e,amt);e.hp=Math.max(1,e.hp-amt)}else e.hp-=amt;
  if(point){if(e.type==='drone'||e.boss){spray(point,0xffc060,head?14:7,3,e.boss?.16:.11,.45,10);streaks(point,head?12:6,10);puff(point,0xfff0c0,.6,.08,V())}else bleed(point,head);damageNumber(point,amt,head)}
  if(!e.boss&&e.dodgeT<=0&&Math.random()<cfg.dodge+level*.001){e.dodge=.35;e.dodgeT=2.2;e.strafe=Math.random()<.5?1:-1}e.flinch=.12;
  $('hit').style.opacity=1;$('hit').style.filter=head?'sepia(1) saturate(9) hue-rotate(-45deg)':'none';hitT=.12;
  playHitSound(head);
  if(e.hp<=0)kill(e,head);
}
function kill(e,head){
  e.dead=true;e.deadT=0;if(!e.boss){blast(V(e.pos.x,e.type==='drone'?e.pos.y:1.2,e.pos.z),1.1,0xff6040);shake=Math.max(shake,.12)}const pts=Math.round(e.T.pts*(head?1.5:1));levelScore+=pts;
  stat.kills++;if(head)stat.heads++;const cr=Math.round(pts/5);cashRun+=cr;
  save.career.kills=(save.career.kills||0)+1;if(head)save.career.heads=(save.career.heads||0)+1;
  dailyEvent('kills',1);if(head)dailyEvent('heads',1);
  onComboKill();
  killFeed(save.name||'YOU',WSHORT[player.weapon]||'AR',(e.boss?BOSSES[e.tier]:e.type.toUpperCase())+(cr?' +'+cr:''),head,'me');
  if(e.laser){scene.remove(e.laser);e.laser=null}
  if(!e.boss&&e.type!=='drone'&&save.gore!==false)setTimeout(()=>{if(enemies.includes(e))splat(V(e.pos.x-Math.sin(e.m.rotation.y)*-e.fall*.9,0,e.pos.z-Math.cos(e.m.rotation.y)*-e.fall*.9),V(0,1,0),rand(1.7,2.4),2.5)},450);
  if(e.boss){explode(e.pos.clone().setY(3),7,0,false);message('BOSS DESTROYED','#ffb040',3);$('boss').style.display='none';bullets.forEach(b=>scene.remove(b.m));bullets=[];
    for(const o of enemies)if(!o.dead&&o!==e){o.hp=0;kill(o)}}
  else{if(e.type==='drone')explode(e.pos,2.5,0,false);
    if(Math.random()<.2)drop(e.pos.x,e.pos.z,Math.random()<.65?'hp':'armor')}
}
let comboN=0,comboT=0;
function onComboKill(){
  const now=performance.now();
  comboN=(now-comboT<4800)?comboN+1:1;comboT=now;
  if(comboN>(save.career.best||0))save.career.best=comboN;
  const labels={2:'DOUBLE KILL!',3:'TRIPLE KILL!',4:'QUADRA KILL!',5:'RAMPAGE!'};
  const label=comboN>=6?'GODLIKE · '+comboN+'X!':labels[comboN];
  if(label){
    message(label,comboN>=5?'#38e2ff':'#ffbe5c',1.4);
    const f=460+Math.min(comboN,6)*90;sTone(f,f*1.32,.14,.14,'triangle');
  }
}
function feed(t,c){const f=$('feed');if(!f)return;const d=document.createElement('div');d.textContent=t;d.style.color=c;f.appendChild(d);setTimeout(()=>d.remove(),2800);while(f.children.length>5)f.firstChild.remove()}
function killFeed(killer,wep,victim,hs,kind){
  const f=$('feed');if(!f)return;
  const d=document.createElement('div');d.className='kf'+(kind?' '+kind:'');
  const k=document.createElement('span');k.className='kk';k.textContent=String(killer||'PLAYER').slice(0,14);
  const w=document.createElement('span');w.className='kw';w.textContent=wep||'AR';
  d.append(k,w);
  if(hs){const s=document.createElement('span');s.className='khs';s.textContent='✦';d.appendChild(s)}
  const v=document.createElement('span');v.className='kv';v.textContent=String(victim||'TARGET').slice(0,18);
  d.appendChild(v);f.appendChild(d);setTimeout(()=>d.remove(),2800);while(f.children.length>5)f.firstChild.remove();
}
function explode(p,radius,dmg,hurtPlayer){
  if(p.y<3){const m=scorch[sci=(sci+1)%scorch.length];m.position.set(p.x,.02+sci*.0004,p.z);m.scale.set(radius*.9,radius*.9,1);m.visible=true}
  boomLight.position.copy(p).y+=1;boomLight.intensity=8;fireball(p,radius);
  for(let i=0;i<22;i++)puff(p,i%3?0xff7a20:0xffe080,rand(.5,1.4)*radius/3,rand(.2,.45),V(rand(-1,1),rand(-.2,1),rand(-1,1)).multiplyScalar(radius*1.6),0,true,2);
  for(let i=0;i<12;i++)puff(p,0x222222,radius*.35,rand(.8,1.6),V(rand(-1,1),rand(.5,2),rand(-1,1)),-.4,false,1.6,.6);
  spray(p,0xffb050,18,radius*2,.12,.8);
  const v=distVol(p);play('boom',1.1*v,{wet:.3,cut:v<.5?2500:0});
  shake=Math.max(shake,.9*v);
  if(dmg){for(const e of[...enemies])if(!e.dead){tmpC.set(e.pos.x,e.type==='drone'?e.pos.y:1.2,e.pos.z);const d=tmpC.distanceTo(p)-e.rad;if(d<radius)damageEnemy(e,dmg*(1-Math.max(0,d)/radius*.6),null,false)}
    for(const b of barrels)if(!b.dead&&Math.hypot(b.x-p.x,b.z-p.z)<radius)b.fuse=b.fuse||.15;}
  if(hurtPlayer){const d=Math.hypot(p.x-player.pos.x,p.z-player.pos.z);if(d<radius&&Math.abs(p.y-player.y-1)<radius)damagePlayer(hurtPlayer*(1-d/radius*.6),p)}
}
function popBarrel(b,remote){if(b.dead)return;b.dead=true;world.remove(b.mesh);solids.splice(solids.indexOf(b.solid),1);if(!remote)netBarrel(barrels.indexOf(b));explode(V(b.x,.8,b.z),5,remote?0:160*cfg.pdmg,35)}
function damagePlayer(a,from){
  if(state!=='play'||endT>0||net.live&&(net.down>0||net.prot>0))return;
  const ab=Math.min(player.armor,a*.6);player.armor-=ab;player.hp-=a-ab;player.hurtT=0;shake=Math.max(shake,.18);
  $('hurt').style.opacity=.85;screenBlood(a);sTone(160,60,.18,.35,'sawtooth');
  if(from){const ang=Math.atan2(from.x-player.pos.x,-(from.z-player.pos.z))+player.yaw;$('dir').style.transform=`rotate(${ang}rad)`;dirT=.8}
  if(player.hp<=0){player.hp=0;if(net.live)netDown();else finish(false)}
}
function fire(){
  player.inspectT=0;
  const w=WEAPONS[player.weapon],i=player.weapon;
  if(player.throwT>0)return;
  if(player.cool>0||player.reloading>0)return;
  if(player.ammo[i]<=0){play('dry',.4);reload();return}
  player.ammo[i]--;player.cool=w.rate;player.recoil=i===6?.3:i===4?.55:1;if(!w.rocket&&!w.plasma)eject();
  const aimK=1-player.aim*.6, o=camera.position.clone(), fwd=V(0,0,-1).applyQuaternion(camera.quaternion);
  if(touchMode){ // gentle aim assist
    let best=.08,dir=null;for(const e of enemies){if(e.dead)continue;tmpC.set(e.pos.x,e.type==='drone'?e.pos.y:(e.boss?3:1.35),e.pos.z);const d=tmpC.clone().sub(o).normalize(),a=d.angleTo(fwd);if(a<best&&canSee(o,tmpC)){best=a;dir=d}}
    if(dir)fwd.copy(dir)}
  const muzzle=V(.18*(1-player.aim),-.14,-.9).applyQuaternion(camera.quaternion).add(o);
  if(w.rocket){netShot(null);const m=mesh(G.cyl,M.steel,.09,.5,.09,0,0,0,scene,false);m.position.copy(muzzle);m.quaternion.setFromUnitVectors(V(0,1,0),fwd);
    const tgt=o.clone().addScaledVector(fwd,Math.max(4,aimDistance(o,fwd)));rockets.push({m,v:tgt.sub(muzzle).normalize().multiplyScalar(42),life:4});netProj(1,muzzle,rockets[rockets.length-1].v)}
  else for(let p=0;p<w.pellets;p++){
    const s=w.spread*aimK*(1-player.crouch*.32), d=fwd.clone().add(V(rand(-s,s),rand(-s,s),rand(-s,s))).normalize();
    const wh=rayWorld(o,d,150);let hits=[];
    for(const e of enemies){if(e.dead)continue;const h=rayEnemy(o,d,e);if(h&&h.t<wh.t)hits.push({e,h})}
    hits.sort((a,b)=>a.h.t-b.h.t);if(!w.pierce)hits=hits.slice(0,1);
    let end=o.clone().addScaledVector(d,wh.t);
    for(const{e,h}of hits){const pt=o.clone().addScaledVector(d,h.t);const fall=i===1?clamp(1.3-h.t/28,.25,1):1;damageEnemy(e,w.dmg*cfg.pdmg*h.mult*fall,pt,h.mult>1.5)}
    if(hits.length&&!w.pierce)end=o.clone().addScaledVector(d,hits[0].h.t);
    else if(wh.hit){const b=barrels.find(b=>b.solid===wh.solid);if(b){b.hp-=w.dmg;if(b.hp<=0)popBarrel(b)}
      else{hole(end,wh.n)}spray(end,0xffc070,4,3,.09,.25);streaks(end,7,9,0xffc060,wh.n);puff(end,0xfff0c0,.55,.07,V());puff(end,0x999088,.25,.6,V(0,.5,0),0,false,1,.45)}
    if(w.plasma){blast(end,2.6,0x40d8ff);streaks(end,16,12,0x80f4ff);spray(end,0x60f0ff,14,5,.22,.35,0);puff(end,0x40d0ff,1.6,.18,V(),0,true,6);for(const e of enemies){if(e.dead)continue;tmpC.set(e.pos.x,e.type==='drone'?e.pos.y:1.2,e.pos.z);if(tmpC.distanceTo(end)<3+e.rad&&!hits.some(k=>k.e===e))damageEnemy(e,w.dmg*cfg.pdmg*.45,null,false)}}
    if(p===0)netShot(end);if(p<4)tracer(muzzle,end,w.plasma?0x60f0ff:0xffd080,w.plasma?.14:.038);
  }
  player.pitch=clamp(player.pitch+w.kick*aimK,-1.45,1.45);player.yaw+=rand(-.3,.3)*w.kick;
  flashT=.05;flashLight.position.copy(muzzle);flashLight.color.set(w.plasma?0x50e0ff:0xffb050);flashLight.intensity=7;flashLight.distance=22;shake=Math.max(shake,[.07,.3,.34,.35,.05,.1,.06,.16][i]);streaks(muzzle.clone().addScaledVector(fwd,.5),w.pellets>1?10:2,14,w.plasma?0x70f0ff:0xffb040,fwd);if(i<3||i===5)puff(muzzle,0x9a9a9a,.12,.45,fwd.clone().multiplyScalar(1.2),-.5,false,.9,.22);
  play('gun'+i,[.8,1,1,.9,.6,.85,.5,.7][i],{wet:[.18,.3,.4,.3,.12,.22,.08,.25][i]});
  if(!w.rocket&&!w.plasma&&Math.random()<(w.rate<.1?.35:.8))play('shell',.12,{delay:rand(.3,.5),pan:.5});
  if(!player.ammo[i])reload();
}
function throwNade(){
  if(state!=='play'||player.frags<=0||player.throwT>0||endT>0||net.live&&(net.down>0||net.menu))return;player.frags--;player.throwT=.6;
  const g=new THREE.Group();mesh(G.sph,M.soldier,.11,.135,.11,0,0,0,g);mesh(G.cyl,M.steel,.035,.07,.035,0,.15,0,g);mesh(G.box,M.steel,.025,.14,.02,.075,.09,0,g).rotation.z=.5;mesh(G.sph,EYE,.022,.022,.022,0,.19,0,g,false);
  const fwd=V(0,0,-1).applyQuaternion(camera.quaternion);g.position.copy(camera.position).addScaledVector(fwd,.4);
  const v=fwd.multiplyScalar(19);v.y+=4;scene.add(g);nades.push({m:g,v,fuse:1.7});netProj(0,g.position,v);sTone(400,200,.12,.2,'triangle')
}
function stepNades(dt){for(let i=nades.length-1;i>=0;i--){const n=nades[i],p=n.m.position;n.fuse-=dt;n.v.y-=18*dt;
  const sp=n.v.length(),d=n.v.clone().normalize(),h=rayWorld(p,d,sp*dt+.12);
  if(h.hit){n.v.addScaledVector(h.n,-2*n.v.dot(h.n)).multiplyScalar(.45);if(sp>3)sTone(700,300,.05,.12,'square')}else p.addScaledVector(n.v,dt);
  if(p.y<.13){p.y=.13;if(n.v.y<0)n.v.y*=-.35;n.v.x*=.9;n.v.z*=.9}
  n.m.rotation.x+=dt*sp;n.m.rotation.z+=dt*sp*.6;
  if(n.fuse<=0){scene.remove(n.m);nades.splice(i,1);explode(p.clone().setY(Math.max(.6,p.y)),7,n.ghost?0:260*cfg.pdmg,n.ghost?0:45);if(state!=='play')return}}
}
function aimDistance(o,d){let t=rayWorld(o,d,150).t;for(const e of enemies){if(e.dead)continue;const h=rayEnemy(o,d,e);if(h&&h.t<t)t=h.t}return t}
const reloadTime=i=>WEAPONS[i].reload*(ruleGun()===2?.85:1)*(pvp()?1:(1-.1*save.up.reload)*(myOp().reload||1));
function reload(){player.inspectT=0;const i=player.weapon;if(player.reloading>0||player.ammo[i]>=WEAPONS[i].mag)return;player.reloading=reloadTime(i);reloadSounds(i,player.reloading)}
function setWeapon(i){if(i===player.weapon||!owns(i))return;player.weapon=i;if(!pvp()){save.weapon=i;persist()}player.reloading=0;player.cool=.3;player.recoil=0;play('dry',.48,{rate:.85})}

const boltMat=glow(0xff7a30), orbMat=glow(0xff2a50), rocketMat=glow(0xffc040);
function enemyShot(from,dir,speed,dmg,size=.07,mat=boltMat,boom=0){
  const m=mesh(G.sph,mat,size,size,size*(size<.15?6:1),0,0,0,scene,false);m.position.copy(from);m.lookAt(from.clone().add(dir));
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:softTex,color:mat.color,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.85}));halo.scale.set(.55/m.scale.x*(size/.07),.55/m.scale.y*(size/.07),1);m.add(halo);
  bullets.push({m,v:dir.clone().normalize().multiplyScalar(speed),dmg,life:5,boom,size});
  if(coopHost())netEvent([0,from.x,from.y,from.z,dir.x,dir.y,dir.z,speed,dmg,size,[boltMat,orbMat,rocketMat].indexOf(mat),boom]);
}
function aimAtPlayer(from,spread,speed){const lead=speed&&Math.random()<.6?cfg.lead*Math.min(1,from.distanceTo(tgt.pos)/speed):0;
  const t=V(tgt.pos.x+tgt.vel.x*lead,tgt.y+1.3,tgt.pos.z+tgt.vel.z*lead).sub(from).normalize();return t.add(V(rand(-spread,spread),rand(-spread,spread),rand(-spread,spread))).normalize()}

function drop(x,z,kind){const g=new THREE.Group();g.position.set(x,.6,z);
  if(kind==='hp'){mesh(G.box,std({color:0xe8e8e8}),.5,.4,.3,0,0,0,g);mesh(G.box,glow(0x20d060),.28,.09,.32,0,0,0,g,false);mesh(G.box,glow(0x20d060),.09,.28,.32,0,0,0,g,false)}
  else{mesh(G.box,std({color:0x2878c8,metalness:.6,roughness:.3,emissive:0x0a3868}),.45,.55,.2,0,0,0,g)}
  scene.add(g);pickups.push({g,kind,life:25})}

/* who the enemies are after: always you in single player, the nearest squad member in co-op */
const ME={pos:player.pos,get y(){return player.y},get vel(){return pvel},peer:null};let tgt=ME;
/* ---------- enemy AI ---------- */
function stepEnemy(e,dt){
  const dx=tgt.pos.x-e.pos.x,dz=tgt.pos.z-e.pos.z,dist=Math.hypot(dx,dz)||1,nx=dx/dist,nz=dz/dist;
  if(e.boss)return stepBoss(e,dt,dist,nx,nz);
  const T=e.T,eye=V(e.pos.x,e.type==='drone'?e.pos.y:1.55*T.s,e.pos.z),pEye=V(tgt.pos.x,tgt.y+1.5,tgt.pos.z);
  const see=canSee(eye,pEye);
  const turnK=1-Math.exp(-dt*(e.type==='rusher'?11:8.5));
  e.m.rotation.y=angLerp(e.m.rotation.y,Math.atan2(dx,dz),turnK);
  e.strafeT-=dt;if(e.strafeT<0){e.strafeT=rand(1.1,2.8);e.strafe*=-1}
  let mx=0,mz=0;
  if(!see||dist>T.range){
    mx=nx;mz=nz;
    if(e.stuck>0){
      // Active obstacle steering: follow clear probed heading instead of rubbing crate!
      if(e.steerAng===undefined){
        const base=Math.atan2(nx,nz),sgn=e.strafe||1;
        for(const off of [sgn*.78,sgn*1.57,-sgn*.78,-sgn*1.57,sgn*2.35,-sgn*2.35]){
          const tx=Math.sin(base+off),tz=Math.cos(base+off);
          if(!blocked(e.pos.x+tx*1.35,e.pos.z+tz*1.35,.48)){e.steerAng=base+off;break}
        }
        if(e.steerAng===undefined)e.steerAng=base+sgn*1.57;
      }
      mx=Math.sin(e.steerAng);mz=Math.cos(e.steerAng);
    }else e.steerAng=undefined;
  }else if(e.type!=='rusher'){
    mx=-nz*e.strafe*.58;mz=nx*e.strafe*.58;
    if(dist<T.range*.45){mx-=nx*.65;mz-=nz*.65}
    e.steerAng=undefined;
  }
  if(e.type==='sniper'&&e.aimT>0)mx=mz=0;
  e.dodgeT-=dt;if(e.dodge>0){e.dodge-=dt;mx=-nz*e.strafe*1.35;mz=nx*e.strafe*1.35}
  if(e.type==='rusher'&&dist>4){const zig=Math.sin(time*5.2+e.phase*.35)*.38*(level>10?1:0);mx+=-nz*zig;mz+=nx*zig}
  // keep squad spread out without exploding speed
  for(const o of enemies){if(o===e||o.dead)continue;const ox=e.pos.x-o.pos.x,oz=e.pos.z-o.pos.z,d2=ox*ox+oz*oz;if(d2<2.1&&d2>.001){const d=Math.sqrt(d2),f=(1.45-d)*.9;mx+=ox/d*f;mz+=oz/d*f}}
  // Normalize direction so diagonal/strafe/separation never causes speed bursts
  const mlen=Math.hypot(mx,mz);if(mlen>1){mx/=mlen;mz/=mlen}
  const sp=T.spd*cfg.speed*dt;
  const px0=e.pos.x,pz0=e.pos.z;
  if(mlen>.05){
    if(e.type==='drone'){e.pos.x=clamp(e.pos.x+mx*sp,-HALF,HALF);e.pos.z=clamp(e.pos.z+mz*sp,-HALF,HALF)}
    else{
      const ok=moveBody(e.pos,mx*sp,mz*sp,.42);
      if(!ok&&Math.hypot(e.pos.x-px0,e.pos.z-pz0)<sp*.35&&e.stuck<=0){
        e.stuck=rand(.55,1.15);e.strafe=Math.random()<.5?1:-1;e.steerAng=undefined;
      }
    }
  }
  const moved=Math.hypot(e.pos.x-px0,e.pos.z-pz0);
  const actualSpd=dt>0?moved/dt:0;
  e.stuck=Math.max(0,e.stuck-dt);
  if(e.type==='drone'){
    e.pos.y=lerp(e.pos.y,see?2.9:6,1-Math.exp(-dt*2.4))+Math.sin(time*3+e.phase)*.01;
    e.m.rotation.x=lerp(e.m.rotation.x,clamp(mlen*.14,0,.18),1-Math.exp(-dt*8));
    if(e.m.userData&&e.m.userData.isGlb)setGlbAnim(e.m,mlen>.2?'Walk':'Idle',dt);
    else if(e.m.userData&&e.m.userData.rot)for(const r of e.m.userData.rot)r.rotation.y+=dt*42;
  }else if(e.m.userData&&e.m.userData.isGlb){
    const moving=actualSpd>.25;
    setGlbAnim(e.m,moving?(actualSpd>4.1?'Run':'Walk'):'Idle',dt);
  }else{
    const moving=actualSpd>.25,u=e.m.userData;
    if(moving)e.phase+=actualSpd*dt*2.1;
    const lk=1-Math.exp(-dt*13);
    const amp=clamp(actualSpd/(T.spd*cfg.speed+.01),0,1)*.68;
    const sw=moving?Math.sin(e.phase)*amp:0;
    u.legs[0].rotation.x=lerp(u.legs[0].rotation.x,sw,lk);
    u.legs[1].rotation.x=lerp(u.legs[1].rotation.x,-sw,lk);
    u.knees[0].rotation.x=lerp(u.knees[0].rotation.x,moving?Math.max(0,Math.cos(e.phase))*amp*1.4:0,lk);
    u.knees[1].rotation.x=lerp(u.knees[1].rotation.x,moving?Math.max(0,-Math.cos(e.phase))*amp*1.4:0,lk);
    e.pos.y=lerp(e.pos.y,moving?Math.abs(Math.cos(e.phase))*.045*amp/.68:0,lk);
    e.flinch=Math.max(0,e.flinch-dt);e.kickT=Math.max(0,e.kickT-dt);
    u.arms.position.z=-e.kickT*.4;
    u.arms.rotation.x=e.type==='rusher'?(e.cool>T.rate-.25?-.8:Math.sin(e.phase)*.18*amp):-e.kickT*.8-Math.atan2(tgt.y+1.3-1.3*T.s,Math.max(3,dist))+Math.sin(time*2+e.phase)*.015;
    u.body.rotation.x=lerp(u.body.rotation.x,(e.type==='rusher'&&moving?.14:0)-e.flinch*.8,lk);
    u.head.rotation.z=lerp(u.head.rotation.z,e.flinch*1.4,lk);
  }
  e.cool-=dt;
  if(e.type==='rusher'){if(dist<T.range&&Math.abs(tgt.y)<1.2&&e.cool<=0){e.cool=T.rate;hurtTarget(T.dmg*cfg.dmg,e.pos)}return}
  const gunPos=e.type==='drone'?eye.clone().add(V(nx*.5,0,nz*.5)):V(e.pos.x+nx*.95*T.s,1.27*T.s,e.pos.z+nz*.95*T.s);
  const shoot=()=>{const bs=cfg.bspeed*(e.type==='sniper'?2:1);enemyShot(gunPos,aimAtPlayer(gunPos,e.type==='sniper'?cfg.spread*.15:cfg.spread,bs),bs,T.dmg*cfg.dmg);e.kickT=.12;
    puff(gunPos,0xffa040,.5,.08,V());farShot(e.type==='sniper'?2:e.type==='heavy'?5:e.type==='drone'?4:0,e.pos)};
  if(e.type==='sniper'){
    if(e.aimT>0){e.aimT-=dt;const len=gunPos.distanceTo(pEye);e.laser.visible=true;e.laser.position.lerpVectors(gunPos,pEye.clone().add(V(0,-.3,0)),.5);e.laser.lookAt(pEye.x,pEye.y-.3,pEye.z);e.laser.scale.set(.012,.012,len);
      if(!see){e.aimT=0;e.laser.visible=false}else if(e.aimT<=0){shoot();e.laser.visible=false}}
    else if(e.cool<=0&&see){e.cool=T.rate*cfg.fire+1;e.aimT=cfg.aim}
    return}
  if(e.burst>0){e.burstT-=dt;if(e.burstT<=0){e.burst--;e.burstT=.14;shoot()}}
  else if(e.cool<=0&&see&&dist<T.range*1.4){e.cool=T.rate*cfg.fire*rand(.8,1.3);if(T.burst){e.burst=T.burst;e.burstT=0}else shoot()}
}

function stepBoss(e,dt,dist,nx,nz){
  const tier=e.tier,rage=e.hp<e.max*.5,u=e.m.userData,s=e.m.scale.x;
  u.core.scale.setScalar(.3+Math.sin(time*(rage?14:5))*.05+(e.windup>0?.18:0));
  if(rage&&!e.raged){e.raged=true;message(BOSSES[tier]+' IS ENRAGED','#ff5040',2);sTone(80,240,.9,.6,'sawtooth')}
  if(rage&&Math.random()<dt*8)puff(V(e.pos.x+rand(-1,1),rand(3,4.5),e.pos.z+rand(-1,1)),0x202020,.8,1.2,V(0,1.5,0),0,false,1.5,.6);
  let speed=0;const bx0=e.pos.x,bz0=e.pos.z;
  if(e.charge>0){e.charge-=dt;speed=13+tier*.5;const ok=moveBody(e.pos,e.chargeDir.x*speed*dt,e.chargeDir.z*speed*dt,1.3);
    if(dist<e.rad+1){hurtTarget(28*cfg.dmg*.8,e.pos);e.charge=0;shockwave(e)}else if(!ok||e.charge<=0){e.charge=0;shockwave(e)}}
  else{
    e.m.rotation.y=angLerp(e.m.rotation.y,Math.atan2(nx,nz),1-Math.exp(-dt*5.5));
    if(e.windup<=0){let mx=dist>13?nx:dist<7?-nx:-nz*e.strafe, mz=dist>13?nz:dist<7?-nz:nx*e.strafe;const ml=Math.hypot(mx,mz)||1;mx/=ml;mz/=ml;speed=e.T.spd*(rage?1.35:1);
      if(!moveBody(e.pos,mx*speed*dt,mz*speed*dt,1.3))e.strafe*=-1;e.strafeT-=dt;if(e.strafeT<0){e.strafe*=-1;e.strafeT=rand(2,4)}}
  }
  const bSpd=dt>0?Math.hypot(e.pos.x-bx0,e.pos.z-bz0)/dt:0;
  e.phase+=bSpd*dt*1.3;const bk=1-Math.exp(-dt*10),sw=bSpd>.2?Math.sin(e.phase)*.4:0;
  u.legs[0].rotation.x=lerp(u.legs[0].rotation.x,sw,bk);u.legs[1].rotation.x=lerp(u.legs[1].rotation.x,-sw,bk);
  const gun=side=>V(e.pos.x+(nz*side*1.65+nx*2)*s,3.25*s,e.pos.z+(-nx*side*1.65+nz*2)*s);
  const front=()=>V(e.pos.x+nx*1.6*s,3.05*s,e.pos.z+nz*1.6*s);
  e.cool-=dt;
  if(e.windup>0){e.windup-=dt;if(e.windup<=0){
      if(e.kind==='burst'){e.volley=10+tier*2;e.volleyT=0}
      if(e.kind==='fan'){const n=9+tier,base=Math.atan2(nx,nz);for(let i=0;i<n;i++){const a=base+(i-(n-1)/2)*.13;const f=V(e.pos.x+Math.sin(a)*2,1.3,e.pos.z+Math.cos(a)*2);enemyShot(f,V(Math.sin(a),0,Math.cos(a)),cfg.bspeed*.55,10*cfg.dmg*.8,.2,orbMat)}sNoise(.4,1200,.6)}
      if(e.kind==='rocket'){const n=2+Math.floor(tier/3);for(let i=0;i<n;i++){const f=gun(i%2?1:-1);f.y+=1+i*.25;enemyShot(f,aimAtPlayer(f,.05+i*.03),cfg.bspeed*.5,18*cfg.dmg*.75,.24,rocketMat,3.6)}sNoise(.6,600,.7)}
      if(e.kind==='charge'){e.charge=1.3;e.chargeDir.set(nx,0,nz)}
      if(e.kind==='slam')shockwave(e);
      if(e.kind==='summon'){const n=2+Math.floor(tier/3);for(let i=0;i<n&&enemies.filter(o=>!o.dead).length<10;i++){const[x,z]=spawnPoint();makeEnemy(tier>=6&&i%2?'drone':tier>=3&&i%2?'rusher':'soldier',x,z)}}
  }}
  else if(e.volley>0){e.volleyT-=dt;if(e.volleyT<=0){e.volley--;e.volleyT=.11;const f=gun(e.volley%2?1:-1);enemyShot(f,aimAtPlayer(f,cfg.spread*.8),cfg.bspeed,e.T.dmg*cfg.dmg*.55,.09);puff(f,0xffa040,.9,.09,V());farShot(5,e.pos,1.4)}}
  else if(e.cool<=0&&e.charge<=0){
    const pool=['burst','fan'];if(tier>=1)pool.push('rocket');if(tier>=2)pool.push('charge','summon');if(tier>=3)pool.push('slam');
    let k;do{k=pool[Math.floor(Math.random()*pool.length)]}while(k===e.kind&&pool.length>1);
    e.kind=k;e.windup=Math.max(.45,.9-tier*.04);e.cool=lerp(cfg.rest[0],cfg.rest[1],tier/9)*(rage?.8:1)+e.windup;
    sTone(120,520,e.windup,.25,'square');
    if(k==='slam'||k==='charge')message(k==='slam'?'SHOCKWAVE: JUMP!':'CHARGE: MOVE!','#ffd040',1);
  }
}
const ringGeo=new THREE.RingGeometry(.92,1,64);
function shockwave(e){if(coopHost())netEvent([1,e.pos.x,0,e.pos.z]);const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xff8030,transparent:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(e.pos.x,.25,e.pos.z);scene.add(m);waves.push({m,r:1,hit:false});sNoise(.8,400,.9);sTone(90,25,.7,.7);shake=.45}

/* ---------- level flow ---------- */
function clearActors(){for(const e of enemies){scene.remove(e.m);if(e.laser)scene.remove(e.laser);if(e.boss)e.m.userData.paint.dispose()}
  for(const a of[...bullets,...rockets,...waves])scene.remove(a.m);for(const p of pickups)scene.remove(p.g);for(const n of nades)scene.remove(n.m);nades=[];shells.forEach(q=>{q.life=0;q.m.visible=false});scorch.forEach(m=>m.visible=false);clearBlood();clearFx();$('feed').innerHTML='';
  enemies=[];bullets=[];rockets=[];pickups=[];waves=[];bossE=null;parts.forEach(q=>{q.life=0;q.s.visible=false});tracers.forEach(t=>{t.life=0;t.m.visible=false});holes.forEach(h=>h.visible=false)}
function startLevel(L,fromMp=false){
  if(!fromMp&&net.game)netLeave();
  initAudio();removeHero();if(!net.live){net.down=net.prot=0}net.menu=false;level=L;cfg=config(L);clearActors();buildArena(L);
  Object.assign(player,{vy:0,vx:0,vz:0,y:0,yaw:0,pitch:0,tilt:0,bobAmt:0,coyote:0,jumpBuf:0,max:100+Math.floor(L/10)*10+save.up.hp*20+(myOp().hp||0),armor:Math.min(100,(L%10===0?50:0)+save.plates*50+(myOp().armor||0)),reloading:0,cool:.3,recoil:0,hurtT:9,aim:0,crouch:0,crouchTog:false,slideT:0,slideCd:0});
  cfg.pdmg*=1+.12*save.up.dmg;cashRun=0;player.frags=Math.max(2,save.frags)+(myOp().frag||0);applyOp();cfg.spread*=myOp().stealth||1;if(myOp().regen)cfg.regen=[cfg.regen[0]*.5,cfg.regen[1],cfg.regen[2]*1.5];player.throwT=0;player.hp=player.max;player.pos.set(0,0,26);player.ammo=WEAPONS.map(w=>w.mag);
  player.weapon=ruleGun()>=0?ruleGun():owns(save.weapon)?save.weapon:0;
  comboN=0;comboT=0;
  levelScore=0;stat={kills:0,heads:0,t0:time};endT=0;toSpawn=cfg.count;spawnT=1;shake=0;$('boss').style.display='none';$('hurt').style.opacity=0;
  if(L%10===0){makeBoss();for(const[x,z]of[[-24,20],[24,20],[0,-28]])if(!blocked(x,z,.8))drop(x,z,'hp');bossSupply=10}
  $('hLevel').textContent='LEVEL '+L;$('hSector').textContent=SECTORS[Math.floor((L-1)/10)][0];
  show(null);state='play';lockPointer();
  message(L%10===0?'BOSS: '+BOSSES[L/10-1]:'LEVEL '+L,L%10===0?'#ff5040':'#fff',2.6);
}
let stat={kills:0,heads:0,t0:0},bossSupply=10,cashRun=0,nades=[];
function finish(win){
  const earned=Math.round((cashRun+(win?80+level*12+(level%10===0?level*40:0):0))*(myOp().cash||1));save.cash+=earned;save.frags=Math.max(0,player.frags-(myOp().frag||0));if(win)save.plates=0;persist();
  save.career.matches=(save.career.matches||0)+1;if(win){save.career.wins=(save.career.wins||0)+1;dailyEvent('wins',1)}else save.career.deaths=(save.career.deaths||0)+1;
  if(win){score+=levelScore;save.score=score;if(!net.live||level<=save.unlocked)save.unlocked=Math.max(save.unlocked,Math.min(100,level+1))}persist();
  if(window.renderCareer)window.renderCareer();if(window.pushLeaderboard)window.pushLeaderboard();
  const mvp=$('mvpCard');if(mvp){mvp.classList.toggle('on',!!win);if(win){$('mvpName').textContent=save.name||'YOU';$('mvpStat').textContent=`${stat.kills} K · ${stat.heads} HS`}}
  state='end';releasePointer();firing=false;
  $('eTitle').textContent=win?(level===100?'VICTORY':level%10===0?'BOSS DEFEATED':'LEVEL CLEAR'):'YOU DIED';
  $('eText').textContent=win?(level===100?'You broke the siege. All 100 levels are cleared. Final score: '+score:`Level ${level} complete. +${levelScore} points. +${earned} credits (balance ${save.cash}).`):`You fell on level ${level}. You keep ${earned} credits. Buy better gear in the armory and try again.`;
  $('end').classList.toggle('lose',!win);
  const stars=win?1+(player.hp>=player.max*.4)+(player.hp>=player.max*.75):0;[...$('stars').children].forEach((e,i)=>e.className=i<stars?'won':'');
  const secs=Math.round(time-stat.t0),vals=[['KILLS',stat.kills],['HEADSHOTS',stat.heads],['TIME',Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')],['CREDITS',earned]];
  $('stats').innerHTML=vals.map(v=>`<div><b>${v[1]}</b><small>${v[0]}</small></div>`).join('');
  const cEl=$('stats').lastChild.firstChild,t0=performance.now();(function count(){const k=clamp((performance.now()-t0)/900,0,1);cEl.textContent='+'+Math.round(earned*k);if(k<1&&state==='end')requestAnimationFrame(count)})();
  if(win)for(let i=0;i<stars;i++)setTimeout(()=>sTone(700+i*220,1400+i*300,.18,.25),200+i*250);
  $('bNext').textContent=win?(level===100?'PLAY LEVEL 100 AGAIN':'NEXT LEVEL'):'RETRY';
  $('bNext').onclick=()=>startLevel(win?Math.min(100,level+1):level);
  $('bShop2').style.display='';if(net.live)netFinish(win);
  net.menu=false;show('end');
}
let msgT=0,hitT=0,dirT=0,flashT=0;
function message(t,c,d){const m=$('msg');m.textContent=t;m.style.color=c;m.style.opacity=1;msgT=d}

/* ---------- update ---------- */
const pvel=V(),prevPos=V();const keys={};let firing=false,aiming=false,touchMode=false,moveX=0,moveY=0;
function startSlide(){
  if(player.slideT>0||player.slideCd>0||player.y>floorAt(player.pos.x,player.pos.z,player.y)+.12)return;
  const f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-moveY, r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+moveX;
  const len=Math.hypot(f,r);if(len<.45)return;
  const nf=f/len,nr=r/len,sy=Math.sin(player.yaw),cy=Math.cos(player.yaw);
  player.slideDX=-sy*nf+cy*nr;player.slideDZ=-cy*nf-sy*nr;
  player.slideT=.52;player.slideCd=.85;sNoise(.26,880,.18,'bandpass');
}
function update(dt){
  time+=dt;skyU.time.value=time;
  // movement + smooth acceleration, coyote time, jump buffer, crouch & tactical slide
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-moveY, r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+moveX;
  if(net.live){netRespawnTick(dt);if(net.down>0||net.menu){f=r=0;firing=aiming=false;player.slideT=0;player.crouchTog=false;player.vx=player.vz=0}}
  const len=Math.hypot(f,r);if(len>1){f/=len;r/=len}
  if(keys.ArrowLeft)player.yaw+=dt*2.4;if(keys.ArrowRight)player.yaw-=dt*2.4;
  if(keys.ArrowUp)player.pitch=clamp(player.pitch+dt*1.5,-1.45,1.45);if(keys.ArrowDown)player.pitch=clamp(player.pitch-dt*1.5,-1.45,1.45);
  player.slideCd=Math.max(0,player.slideCd-dt);
  const wantCrouch=!!(keys.KeyC||keys.ControlLeft||player.crouchTog);
  const sliding=player.slideT>0;
  const ruleSpd=ruleGun()===1?1.18:1;
  const grounded=player.y<=floorAt(player.pos.x,player.pos.z,player.y)+.02;
  player.coyote=grounded?.12:Math.max(0,player.coyote-dt);
  player.jumpBuf=keys.Space?.12:Math.max(0,player.jumpBuf-dt);
  const sprint=(!sliding&&(keys.ShiftLeft||keys.ShiftRight)&&f>0&&!aiming&&!wantCrouch);
  if(sliding){
    player.slideT=Math.max(0,player.slideT-dt);
    const sp=lerp(5.8,11.6,player.slideT/.52)*ruleSpd*(pvp()?1:myOp().speed||1);
    player.vx=player.slideDX*sp;player.vz=player.slideDZ*sp;
    moveBody(player.pos,player.vx*dt,player.vz*dt,.45,player.y);
    if(player.slideT<=0&&!wantCrouch)player.crouchTog=false;
  }else{
    const maxSp=(sprint?9.2:6.3)*(wantCrouch?.62:1)*(aiming?.58:1)*ruleSpd*(WEAPONS[player.weapon].slow||1)*(pvp()?1:myOp().speed||1);
    const sy=Math.sin(player.yaw),cy=Math.cos(player.yaw);
    const tx=(-sy*f+cy*r)*maxSp, tz=(-cy*f-sy*r)*maxSp;
    const accel=grounded?(len>.05?17:19):5.5;
    const ak=1-Math.exp(-accel*dt);
    player.vx=lerp(player.vx,tx,ak);player.vz=lerp(player.vz,tz,ak);
    const px0=player.pos.x,pz0=player.pos.z;
    moveBody(player.pos,player.vx*dt,player.vz*dt,.45,player.y);
    if(dt>0){const mvx=(player.pos.x-px0)/dt,mvz=(player.pos.z-pz0)/dt;if(Math.abs(mvx)<Math.abs(player.vx)*.4)player.vx=mvx;if(Math.abs(mvz)<Math.abs(player.vz)*.4)player.vz=mvz}
  }
  const hSpd=Math.hypot(player.vx,player.vz);
  player.crouch=lerp(player.crouch,sliding||wantCrouch?1:0,1-Math.exp(-dt*13));
  const tc=$('tCrouch');if(tc)tc.classList.toggle('on',wantCrouch||sliding);
  if(player.jumpBuf>0&&player.coyote>0&&!(net.live&&net.down>0)){player.vy=7.4;player.coyote=0;player.jumpBuf=0;player.slideT=0;player.crouchTog=false}
  player.vy-=20*dt;player.y+=player.vy*dt;const fl=floorAt(player.pos.x,player.pos.z,Math.max(player.y,player.y-player.vy*dt)+.15);if(player.y<=fl){player.y=fl;player.vy=0}
  pvel.set(player.vx,0,player.vz);prevPos.copy(player.pos);
  player.bobAmt=lerp(player.bobAmt,grounded&&!sliding&&hSpd>.4?clamp(hSpd/7,0,1.25):0,1-Math.exp(-dt*10));
  player.bob+=grounded&&!sliding?dt*clamp(hSpd*1.45,0,13.5):0;
  // weapon
  const w=WEAPONS[player.weapon];
  player.throwT=Math.max(0,player.throwT-dt);player.inspectT=Math.max(0,player.inspectT-dt);if(aiming||player.reloading>0)player.inspectT=0;stepNades(dt);if(state!=='play')return;
  player.spin+=((firing&&player.weapon===6&&player.reloading<=0?38:0)-player.spin)*Math.min(1,dt*4);
  player.cool-=dt;player.recoil=Math.max(0,player.recoil-dt*7);
  if(player.reloading>0){player.reloading-=dt;if(player.reloading<=0){player.ammo[player.weapon]=w.mag}}
  player.aim=clamp(player.aim+(aiming&&player.reloading<=0?dt:-dt)*7,0,1);
  camera.fov=lerp(sliding?83:sprint?81:75,w.zoom,player.aim);camera.updateProjectionMatrix();
  shake=save.fx===false?0:Math.max(0,shake-dt*1.6);
  const eyeH=net.live&&net.down>0?.5:lerp(1.65,sliding?.94:1.06,player.crouch);
  player.tilt=lerp(player.tilt,sliding?-.065:-r*.022*(1-player.aim),1-Math.exp(-dt*10));
  camera.position.set(player.pos.x+rand(-shake,shake)*.15,player.y+eyeH+Math.sin(player.bob*2)*.038*player.bobAmt+rand(-shake,shake)*.15,player.pos.z);
  camera.rotation.set(player.pitch,player.yaw,rand(-shake,shake)*.035+player.tilt);camera.updateMatrixWorld();
  if(firing&&endT<=0){fire();if(!w.auto&&!touchMode)firing=false}
  // health regen
  player.hurtT+=dt;const[wait,cap,rate]=cfg.regen;if(player.hurtT>wait&&player.hp<player.max*cap)player.hp=Math.min(player.max*cap,player.hp+rate*dt);
  // spawning
  if(toSpawn>0&&!coopGuest()){spawnT-=dt;if(spawnT<=0&&enemies.filter(e=>!e.dead).length<cfg.alive){const[x,z]=spawnPoint();makeEnemy(pickType(),x,z);toSpawn--;spawnT=lerp(1.3,.5,level/100)}}
  if(bossE&&!bossE.dead){bossSupply-=dt;if(bossSupply<=0){bossSupply=14;const[x,z]=spawnPoint();drop(x*.6,z*.6,Math.random()<.6?'hp':'armor')}}
  // enemies
  for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];
    if(e.remote)continue;
    if(e.dead){e.deadT+=dt;
      if(e.type==='drone'||e.deadT>(e.boss?3:2.5)){scene.remove(e.m);if(e.boss)e.m.userData.paint.dispose();enemies.splice(i,1)}
      else{e.m.rotation.x=(e.boss?-1:e.fall)*Math.min(1.5,e.deadT*e.deadT*(e.boss?1.2:7));
        if(!e.boss&&!e.m.userData.isGlb){const u=e.m.userData,k=Math.min(1,e.deadT*3);e.m.rotation.z=e.roll*k;u.legs.forEach((l,i)=>{l.rotation.x*=1-k*.2;u.knees[i].rotation.x=k*(i?.9:.25)});u.arms.rotation.x=-e.fall*k*.7}e.pos.y=e.deadT>1.8?-(e.deadT-1.8)*.6:.08;
        if(e.boss&&Math.random()<dt*9)explode(V(e.pos.x+rand(-2,2),rand(.5,3),e.pos.z+rand(-2,2)),2,0,false)}}
    else if(e.ghost)stepGhost(e,dt);else{if(coopHost())tgt=pickTarget(e);stepEnemy(e,dt);tgt=ME}
    if(state!=='play')return;}
  // enemy projectiles
  for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.life-=dt;
    const p=b.m.position,d=b.v.clone().normalize(),step=b.v.length()*dt,wh=rayWorld(p,d,step);
    // segment against player body
    const ax=V(player.pos.x,player.y+1.1,player.pos.z).sub(p),t=clamp(ax.dot(d),0,Math.min(step,wh.t));
    const q=p.clone().addScaledVector(d,t),h=q.y-player.y,hitP=Math.hypot(q.x-player.pos.x,q.z-player.pos.z)<.42+b.size*.6&&h>0&&h<1.85;
    let gone=b.life<=0;
    if(hitP){if(b.boom)explode(q,b.boom,0,b.dmg);else damagePlayer(b.dmg,p.clone().addScaledVector(d,-5));gone=true}
    else if(wh.hit){const at=p.clone().addScaledVector(d,wh.t-.05);if(b.boom)explode(at,b.boom,0,b.dmg);else spray(at,0xffa050,4,2,.08,.25);gone=true}
    else{p.addScaledVector(b.v,dt);if(b.boom)puff(p,0x777777,.3,.5,V(),0,false,1,.5)}
    if(gone){b.m.children[0].material.dispose();scene.remove(b.m);bullets.splice(i,1)}
    if(state!=='play')return;}
  // player rockets
  for(let i=rockets.length-1;i>=0;i--){const k=rockets[i];k.life-=dt;const p=k.m.position,d=k.v.clone().normalize(),step=k.v.length()*dt;
    let t=rayWorld(p,d,step).t,hit=t<step;for(const e of enemies){if(e.dead)continue;const h=rayEnemy(p,d,e);if(h&&h.t<t){t=h.t;hit=true}}
    if(hit||k.life<=0){const at=p.clone().addScaledVector(d,Math.max(0,t-.2));scene.remove(k.m);rockets.splice(i,1);explode(at,5,k.ghost?0:WEAPONS[3].dmg*cfg.pdmg,k.ghost?0:25);if(state!=='play')return}
    else{p.addScaledVector(k.v,dt);puff(p,0xff9030,.35,.12,V());puff(p,0x888888,.3,.7,V(),0,false,1.2,.5)}}
  for(const b of barrels)if(b.fuse>0&&!b.dead){b.fuse-=dt;if(b.fuse<=0)popBarrel(b)}
  for(let i=waves.length-1;i>=0;i--){const v=waves[i];v.r+=dt*17;v.m.scale.set(v.r,v.r,1);v.m.material.opacity=1-v.r/30;
    const d=Math.hypot(player.pos.x-v.m.position.x,player.pos.z-v.m.position.z);
    if(!v.hit&&Math.abs(d-v.r+.5)<.8){v.hit=true;if(player.y<.35)damagePlayer(22*cfg.dmg*.8,v.m.position)}
    if(v.r>30){scene.remove(v.m);v.m.material.dispose();waves.splice(i,1)}if(state!=='play')return}
  for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.life-=dt;p.g.rotation.y+=dt*2;p.g.position.y=.6+Math.sin(time*3)*.1;
    let take=Math.hypot(player.pos.x-p.g.position.x,player.pos.z-p.g.position.z)<1.2;
    if(take){if(p.kind==='hp'&&player.hp<player.max)player.hp=Math.min(player.max,player.hp+35);else if(p.kind==='armor'&&player.armor<100)player.armor=Math.min(100,player.armor+35);else take=false}
    if(take)sTone(600,1200,.15,.25);
    if(take||p.life<=0){scene.remove(p.g);pickups.splice(i,1)}}
  // win check
  if(!pvp()&&!coopGuest()&&toSpawn===0&&!enemies.some(e=>!e.dead)){if(endT<=0){endT=level%10===0?3.2:1.6;if(level%10)message('AREA CLEAR','#7dff9a',1.5)}else{endT-=dt;if(endT<=0)finish(true)}}
}
let fireT=0;
function effects(dt){
  fireT-=dt;if(fireT<=0&&world.visible){fireT=.07;for(const f of fires){puff(V(f.x+rand(-.2,.2),f.y,f.z+rand(-.2,.2)),Math.random()<.5?0xff7a18:0xffc040,rand(.3,.65),rand(.3,.55),V(rand(-.2,.2),rand(1,2.2),rand(-.2,.2)),0,true,-.3,.8);
    if(Math.random()<.18)puff(V(f.x,f.y+.8,f.z),0x151515,.6,2.2,V(rand(.1,.5),1.3,0),0,false,.8,.45)}
    if(Math.random()<.3){const p=plumes[Math.random()*plumes.length|0];if(p)puff(p,0x202020,4,7,V(rand(.6,1.4),rand(2,3),0),0,false,1.4,.4)}}
  updateParts(dt);updateWeather(dt);
  for(const t of tracers)if(t.life>0){t.life-=dt;t.m.material.opacity=t.life/.07;if(t.life<=0)t.m.visible=false}
  for(const q of shells)if(q.life>0){q.life-=dt;q.v.y-=12*dt;q.m.position.addScaledVector(q.v,dt);q.m.rotation.x+=dt*14;q.m.rotation.z+=dt*9;if(q.m.position.y<.02){q.m.position.y=.02;q.v.y*=-.3;q.v.x*=.6;q.v.z*=.6}if(q.life<=0)q.m.visible=false}
  updateFx(dt);updateBlood(dt);const gg=$('gore');if(+gg.style.opacity>0)gg.style.opacity=Math.max(0,+gg.style.opacity-dt*.45);
  boomLight.intensity=Math.max(0,boomLight.intensity-dt*16);flashLight.intensity=Math.max(0,flashLight.intensity-dt*55);flashT-=dt;
  msgT-=dt;if(msgT<=0)$('msg').style.opacity=0;hitT-=dt;if(hitT<=0)$('hit').style.opacity=0;dirT-=dt;$('dir').style.opacity=clamp(dirT*2,0,1);
  const h=$('hurt'),low=state==='play'&&player.hp<30?.35+Math.sin(time*6)*.1:0;h.style.opacity=Math.max(low,(+h.style.opacity||0)-dt*2.2);
}
let swayX=0,swayY=0;
function placeGun(){
  const w=WEAPONS[player.weapon],g=guns[player.weapon],a=player.aim,moving=Math.abs(moveY)+Math.abs(moveX)>0||keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD;
  guns.forEach(x=>x.visible=x===g&&!(net.live&&net.down>0));
  swayX=lerp(swayX,0,.16);swayY=lerp(swayY,0,.16);
  const rl=player.reloading>0?Math.sin((1-player.reloading/reloadTime(player.weapon))*Math.PI):0,bx=moving?Math.cos(player.bob)*.012*(1-a):0,by=moving?Math.abs(Math.sin(player.bob))*.012*(1-a):Math.sin(time*1.8)*.003;
  const ins=player.inspectT>0?Math.sin((1-player.inspectT/1.85)*Math.PI):0,insW=player.inspectT>0?Math.sin((1-player.inspectT/1.85)*Math.PI*2):0;
  g.position.set(lerp(.23,0,a)+bx+swayX*(1-a*.75)-ins*.12,lerp(-.19,[-.108,-.1,-.11,-.15,-.11,-.165,-.19,-.14][player.weapon],a)-by-rl*.17+ins*.06-(player.throwT>0?Math.sin(player.throwT/.6*Math.PI)*.22:0)+swayY*(1-a*.75),lerp(-.57,-.46,a)+player.recoil*.07+ins*.1);
  g.rotation.set(player.recoil*.09+rl*.5+swayY*1.6+ins*.22,lerp(.035,0,a)+swayX*2.1+insW*.48,rl*.45-swayX*1.4-ins*.38);
  const scoped=player.weapon===2&&a>.8;$('scope').style.display=scoped&&state==='play'?'block':'none';if(scoped)g.visible=false;
  if(g.userData.spin)g.userData.spin.rotation.z+=player.spin*.016;
  flash.visible=flashT>0&&!scoped;flash.children[0].material.color.set(player.weapon===7?0x30c8ff:0xff8a20);if(flash.visible){flash.position.set(0,.015,g.userData.muzzle).applyEuler(g.rotation).add(g.position);flash.rotation.z=Math.random()*6;star.material.rotation=Math.random()*6;flash.scale.setScalar(rand(.8,1.3))}
}
const radar=$('radar').getContext('2d'),comp=$('compass').getContext('2d');
let slotKey='',hudCanvasT=0,lastHudKey='';
function compass(){const c=comp,W=840;c.clearRect(0,0,W,68);const head=((-player.yaw*180/Math.PI)%360+360)%360;
  c.textAlign='center';c.font='700 24px Rajdhani,sans-serif';c.shadowColor='rgba(0,0,0,.95)';c.shadowBlur=7;
  for(let a=0;a<360;a+=15){const d=((a-head+540)%360)-180;if(Math.abs(d)>75)continue;const x=W/2+d*5.4,l={0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'}[a];
    c.globalAlpha=clamp(1.12-Math.abs(d)/78,.28,1);c.fillStyle=l?'#fff':'#c6d4e2';c.fillRect(x-1,l?38:46,2,l?16:8);c.fillText(l||a,x,28)}
  c.globalAlpha=1;for(const e of enemies){if(e.dead||e.remote)continue;const b=Math.atan2(e.pos.x-player.pos.x,-(e.pos.z-player.pos.z))*180/Math.PI,d=((b-head+900)%360)-180;if(Math.abs(d)<75){c.fillStyle='#ff4a38';c.beginPath();c.arc(W/2+d*5.4,60,e.boss?8:5,0,7);c.fill()}}
  c.fillStyle='#ffb23e';c.beginPath();c.moveTo(W/2,52);c.lineTo(W/2-9,68);c.lineTo(W/2+9,68);c.fill();c.shadowBlur=0}
function hud(){
  const now=performance.now(),drawCanvas=now-hudCanvasT>33;
  if(drawCanvas){hudCanvasT=now;compass()}
  const leftVal=pvp()?avatars().length:(coopGuest()?net.left||0:toSpawn+enemies.filter(e=>!e.dead).length);
  const hpVal=Math.ceil(player.hp),arVal=Math.ceil(player.armor),ammoVal=player.reloading>0?'···':player.ammo[player.weapon];
  const hk=leftVal+'|'+hpVal+'|'+arVal+'|'+ammoVal+'|'+(save.cash+cashRun)+'|'+(score+levelScore)+'|'+player.frags+'|'+player.weapon+'|'+(player.reloading>0?1:0);
  if(hk!==lastHudKey){
    lastHudKey=hk;
    $('hCash').textContent=save.cash+cashRun;$('hArm').textContent=arVal;
    $('nades').textContent='FRAG × '+player.frags;$('hMag').textContent='/ '+WEAPONS[player.weapon].mag;
    const sk=player.weapon+'|'+save.owned.join()+save.all+pvp();if(sk!==slotKey){slotKey=sk;$('gunImg').src=ICONS[player.weapon];$('slots').innerHTML=WEAPONS.map((w,i)=>owns(i)?`<span class="${i===player.weapon?'sel':''}">${i+1}${i===player.weapon?' '+w.name.split(' ').pop():''}</span>`:'').join('')}
    $('hLeft').textContent=leftVal;$('hWhat').textContent=pvp()?'OPPONENTS':'HOSTILES';$('hScore').textContent=score+levelScore;
    $('hHp').textContent=hpVal;$('hpBar').style.width=player.hp/player.max*100+'%';$('hpBar').style.background=player.hp<player.max*.3?'linear-gradient(90deg,#c9241e,#ff5a4e)':'linear-gradient(90deg,#1ec273,#5aff9f)';$('arBar').style.width=player.armor+'%';
    $('hAmmo').textContent=ammoVal;$('hGun').textContent=WEAPONS[player.weapon].name+(player.reloading>0?' · RELOADING':'');
  }
  if(bossE)$('bBar').style.width=Math.max(0,bossE.hp/bossE.max*100)+'%';
  const rw=$('reloadWrap'),rb=$('reloadBar');if(player.reloading>0){rw.style.display='block';rb.style.width=clamp((1-player.reloading/reloadTime(player.weapon))*100,0,100)+'%'}else if(rw.style.display!=='none')rw.style.display='none';
  $('cross').style.setProperty('--g',(4+WEAPONS[player.weapon].spread*260*(1-player.aim*.6)*(1-player.crouch*.32)+player.recoil*8)+'px');$('cross').style.opacity=1-player.aim*.6;
  if(!drawCanvas)return;
  const c=radar,R=110;c.clearRect(0,0,220,220);
  const rg=c.createRadialGradient(R,R,4,R,R,R);rg.addColorStop(0,'rgba(14,34,42,.72)');rg.addColorStop(1,'rgba(4,9,14,.86)');
  c.fillStyle=rg;c.beginPath();c.arc(R,R,R-2,0,7);c.fill();
  c.strokeStyle='rgba(56,226,255,.22)';c.lineWidth=1.5;c.beginPath();c.arc(R,R,R*.33,0,7);c.stroke();c.beginPath();c.arc(R,R,R*.66,0,7);c.stroke();
  c.beginPath();c.moveTo(R,8);c.lineTo(R,212);c.moveTo(8,R);c.lineTo(212,R);c.stroke();
  const sw=(time*2.1)%6.283;c.save();c.translate(R,R);c.rotate(sw);const sg=c.createLinearGradient(0,0,R,0);sg.addColorStop(0,'rgba(56,226,255,.28)');sg.addColorStop(1,'rgba(56,226,255,0)');
  c.fillStyle=sg;c.beginPath();c.moveTo(0,0);c.arc(0,0,R-3,-.45,0);c.closePath();c.fill();c.restore();
  c.strokeStyle='rgba(56,226,255,.55)';c.lineWidth=2.5;c.beginPath();c.arc(R,R,R-2,0,7);c.stroke();
  const dot=(x,z,col,s)=>{const dx=x-player.pos.x,dz=z-player.pos.z,cy=Math.cos(player.yaw),sy=Math.sin(player.yaw);let px=(dx*cy-dz*sy)*3,py=(dx*sy+dz*cy)*3;const d=Math.hypot(px,py);if(d>R-10){px*=(R-10)/d;py*=(R-10)/d}c.fillStyle=col;c.beginPath();c.arc(R+px,R+py,s,0,7);c.fill()};
  for(const p of pickups)dot(p.g.position.x,p.g.position.z,p.kind==='hp'?'#40e38c':'#38e2ff',5);
  if(net.live&&net.mode==='co')for(const a of avatars())if(a.al)dot(a.pos.x,a.pos.z,'#38e2ff',6.5);
  for(const e of enemies)if(!e.dead&&!e.remote)dot(e.pos.x,e.pos.z,'#ff473e',e.boss?11:6);
  c.fillStyle='#ffbe5c';c.beginPath();c.moveTo(R,R-10);c.lineTo(R+7,R+8);c.lineTo(R,R+4);c.lineTo(R-7,R+8);c.closePath();c.fill();
}

/* ---------- screens & input ---------- */
addEventListener('click',e=>{if(e.target.closest('.screen button,#chatToggle,#bChatClose,#bChatSend,#bInvJoin,#bInvDecline')){initAudio();playUiClick()}},true);
function show(id){for(const s of document.querySelectorAll('.screen'))s.classList.toggle('on',s.id===id);
  $('hud').classList.toggle('on',state==='play'&&!id||id===null);$('touch').classList.toggle('on',touchMode&&id===null);if(id===null)applyLayout();if(id)$('scope').style.display='none'}
const canvas=$('game');
let locked=false;
function lockPointer(){if(touchMode)return;try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
function releasePointer(){if(document.pointerLockElement)document.exitPointerLock()}
function pause(){if(state!=='play'||net.menu)return;if(net.live)net.menu=true;else state='pause';firing=aiming=false;for(const k in keys)keys[k]=false;moveX=moveY=0;releasePointer();$('bRestart').style.display=net.live?'none':'';$('pInfo').textContent=`Level ${level} · ${SECTORS[Math.floor((level-1)/10)][0]} · ${stat.kills} kills`;if(net.live)$('pInfo').textContent='The match keeps running while this menu is open.';show('pause')}
function resume(){net.menu=false;state='play';show(null);lockPointer()}
/* the lobby: Free Fire / Valorant style squad hangar stage with AI backdrop & live friend characters */
let hero=null,heroYaw=-.28,heroVel=0,heroDrag=null,lobbyBgTex=null,lobbySquadKey='';
const lobbyStage=new THREE.Group();lobbyStage.visible=false;scene.add(lobbyStage);
const lobbyFloorM=new THREE.MeshStandardMaterial({color:0x0f1824,roughness:.24,metalness:.72,transparent:true,opacity:.32,envMapIntensity:.9});
const lobbyFloor=new THREE.Mesh(new THREE.CircleGeometry(6.4,48),lobbyFloorM);lobbyFloor.rotation.x=-Math.PI/2;lobbyFloor.position.set(.2,-.01,25.2);lobbyFloor.receiveShadow=true;lobbyStage.add(lobbyFloor);
const plinth=new THREE.Group();plinth.position.set(0,0,26);plinth.visible=false;lobbyStage.add(plinth);
mesh(new THREE.CylinderGeometry(1.02,1.16,.11,36),std({color:0x16202e,roughness:.24,metalness:.84}),1,1,1,0,.055,0,plinth);
mesh(new THREE.CylinderGeometry(.82,.88,.04,36),std({color:0x0c131e,roughness:.18,metalness:.9}),1,1,1,0,.12,0,plinth);
const pRingA=new THREE.Mesh(new THREE.TorusGeometry(.98,.022,10,64),new THREE.MeshBasicMaterial({color:0x38e2ff,transparent:true,opacity:.95}));pRingA.rotation.x=Math.PI/2;pRingA.position.y=.125;plinth.add(pRingA);
const pRingB=new THREE.Mesh(new THREE.TorusGeometry(1.26,.014,8,56,Math.PI*1.35),new THREE.MeshBasicMaterial({color:0x7cf4ff,transparent:true,opacity:.72}));pRingB.rotation.x=Math.PI/2;pRingB.position.y=.035;plinth.add(pRingB);
const pRingC=new THREE.Mesh(new THREE.TorusGeometry(.76,.011,8,48),new THREE.MeshBasicMaterial({color:0x1da8e8,transparent:true,opacity:.55}));pRingC.rotation.x=Math.PI/2;pRingC.position.y=.145;plinth.add(pRingC);
const pBeam=new THREE.Mesh(new THREE.CylinderGeometry(.92,.92,2.1,28,1,true),new THREE.MeshBasicMaterial({color:0x38e2ff,transparent:true,opacity:.015,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));pBeam.position.y=1.16;plinth.add(pBeam);
// 3 sleek squad pedestals around your hero so friends stand right beside you in the lobby
const SQUAD_POS=[[-1.48,0,24.45],[1.48,0,24.45],[2.62,0,23.55]];
const squadPedestals=SQUAD_POS.map(([x,y,z])=>{
  const g=new THREE.Group();g.position.set(x,y,z);lobbyStage.add(g);
  mesh(new THREE.CylinderGeometry(.68,.78,.08,28),std({color:0x1a222d,roughness:.3,metalness:.75}),1,1,1,0,.04,0,g);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.66,.014,8,40),new THREE.MeshBasicMaterial({color:0x38e2ff,transparent:true,opacity:.32}));
  ring.rotation.x=Math.PI/2;ring.position.y=.085;g.add(ring);
  g.userData.ring=ring;g.userData.char=null;return g;
});
function clearSquadChars(){
  for(const p of squadPedestals){
    if(p.userData.char){
      if(p.userData.char.userData&&p.userData.char.userData.mixer)p.userData.char.userData.mixer.stopAllAction();
      p.userData.char.traverse(q=>{if(q.isMesh){if(!q.userData.sharedGeo)q.geometry.dispose();if((q.userData.holoMat||q.userData.tintMat)&&q.material)q.material.dispose()}if(q.isSprite&&q.material){if(q.material.map)q.material.map.dispose();q.material.dispose()}});
      p.remove(p.userData.char);p.userData.char=null;
    }
    p.userData.ring.material.opacity=.22;p.userData.ring.material.color.set(0x38e2ff);
  }
}
function pickLobbySquad(){
  const out=[],seen=new Set();
  const add=(name,op,status,tag)=>{
    const k=String(tag||name).toUpperCase();if(seen.has(k)||out.length>=3)return;seen.add(k);
    out.push({name:txt(name),op:Math.round(num(op,0,OPS.length-1,0)),status});
  };
  // 1. Active squad/room members
  if(net.game&&typeof members==='function')for(const m of members())add(m.presence.n,m.presence.op,'SQUAD',m.presence.ft||m.peer);
  // 2. Online friends
  const fList=Array.isArray(save.friends)?save.friends:[];
  const fTags=new Set(fList.map(f=>String(f.tag||'').toUpperCase()));
  if(typeof others==='function')for(const p of others()){
    const ft=String(p.presence&&p.presence.ft||'').toUpperCase();
    if(ft&&fTags.has(ft))add(p.presence.n,p.presence.op,'ONLINE',ft);
  }
  // 3. Saved friends (shown as subtle cyan hologram until they come online!)
  for(let i=0;i<fList.length&&out.length<3;i++){
    const f=fList[i];
    add(f.name||f.tag,(i*2+3)%OPS.length,'OFFLINE',f.tag);
  }
  return out;
}
function syncLobbySquad(force=false){
  if(state!=='menu')return;
  const list=pickLobbySquad(),key=JSON.stringify([save.weapon,save.skin,list]);
  if(!force&&key===lobbySquadKey)return;lobbySquadKey=key;
  clearSquadChars();
  list.forEach((f,idx)=>{
    const ped=squadPedestals[idx];if(!ped)return;
    const o=OPS[f.op]||OPS[0],F=FACES[o.face];
    const fk=o.glb||'swat';
    if(!GLB_MODELS[fk])loadGlbModel(fk);
    let m=cloneRealModel(fk,{tintAmt:0,holo:f.status==='OFFLINE'});
    if(!m){
      m=buildSmoothOp(o,true);
      m.traverse(q=>{if(q.material===M.face)q.material=F.face;else if(q.material===M.skin)q.material=F.plain});
      if(f.status==='OFFLINE'){
        m.traverse(q=>{if(q.isMesh&&q.material){const cm=q.material.clone();cm.transparent=true;cm.opacity=.46;if(cm.emissive)cm.emissive.set(0x165a78);if(cm.emissiveIntensity!==undefined)cm.emissiveIntensity=.45;q.material=cm;q.userData.holoMat=true}});
      }
    }
    if(f.status==='OFFLINE'){ped.userData.ring.material.color.set(0x38e2ff);ped.userData.ring.material.opacity=.42}
    else{ped.userData.ring.material.color.set(f.status==='SQUAD'?0xff9e2c:0x40e38c);ped.userData.ring.material.opacity=.88}
    const labelCol=f.status==='SQUAD'?'#ffbe5c':f.status==='ONLINE'?'#40e38c':'#78d8ff';
    const tag=nameTag(`${f.name}`,labelCol);tag.position.set(0,2.22,0);tag.scale.set(1.55,1.55,1);m.add(tag);
    m.position.set(0,.085,0);m.scale.setScalar(.92);
    m.rotation.y=idx===0?.34:idx===1?-.32:-.48;
    ped.add(m);ped.userData.char=m;
  });
  renderer.shadowMap.needsUpdate=true;
}
window.syncLobbySquad=syncLobbySquad;
function removeHero(){plinth.visible=false;lobbyStage.visible=false;clearSquadChars();if(!hero)return;disposeGlbWrap(hero);hero.traverse(q=>{if(q.isMesh){if(!q.userData.sharedGeo)q.geometry.dispose();if((q.userData.tintMat||q.userData.holoMat)&&q.material&&!Array.isArray(q.material))q.material.dispose()}});scene.remove(hero);hero=null}
function makeHero(){removeHero();const o=myOp(),F=FACES[o.face];
  if(window.customHeroObj){hero=window.customHeroObj.clone();hero.position.set(0,.14,26);scene.add(hero);plinth.visible=true;lobbyStage.visible=true;renderer.shadowMap.needsUpdate=true;syncLobbySquad(true);return}
  const hk=o.glb||'swat';
  if(!GLB_MODELS[hk])loadGlbModel(hk);
  const realHero=cloneRealModel(hk,{tintAmt:0});
  if(realHero){hero=realHero;hero.position.set(0,.14,26);scene.add(hero);plinth.visible=true;lobbyStage.visible=true;renderer.shadowMap.needsUpdate=true;syncLobbySquad(true);return}
  hero=buildSmoothOp(o,true);
  hero.traverse(q=>{if(q.material===M.face)q.material=F.face;else if(q.material===M.skin)q.material=F.plain});hero.position.set(0,.14,26);scene.add(hero);plinth.visible=true;lobbyStage.visible=true;renderer.shadowMap.needsUpdate=true;syncLobbySquad(true)}
window.loadCustomHeroGlb=file=>{
  if(!file)return Promise.reject(new Error('No file'));
  const ensureLoader=()=>new Promise((res,rej)=>{
    if(THREE.GLTFLoader)return res();
    const sc=document.createElement('script');
    sc.src='https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js';
    sc.onload=()=>THREE.GLTFLoader?res():rej(new Error('GLTFLoader missing'));
    sc.onerror=()=>rej(new Error('Could not load GLTFLoader'));
    document.head.appendChild(sc);
  });
  return ensureLoader().then(()=>new Promise((res,rej)=>{
    const url=URL.createObjectURL(file),loader=new THREE.GLTFLoader();
    loader.load(url,gltf=>{
      URL.revokeObjectURL(url);
      const root=gltf.scene||gltf.scenes[0];
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
      const sc=1.88/Math.max(.01,size.y);root.scale.setScalar(sc);
      root.position.set(-center.x*sc,-box.min.y*sc,-center.z*sc);
      const wrap=new THREE.Group();wrap.add(root);
      wrap.traverse(q=>{if(q.isMesh){q.castShadow=true;q.receiveShadow=true;q.userData.sharedGeo=true}});
      window.customHeroObj=wrap;if(state==='menu')makeHero();res(true);
    },undefined,err=>{URL.revokeObjectURL(url);rej(err)});
  }));
};
function fitLobbyBg(){
  if(!lobbyBgTex||!lobbyBgTex.image)return;
  const ia=lobbyBgTex.image.width/lobbyBgTex.image.height,sa=innerWidth/Math.max(1,innerHeight);
  if(sa>ia){lobbyBgTex.repeat.set(1,ia/sa);lobbyBgTex.offset.set(0,(1-ia/sa)/2)}
  else{lobbyBgTex.repeat.set(sa/ia,1);lobbyBgTex.offset.set((1-sa/ia)/2,0)}
}
function lobbyFrame(dt){
  time+=dt;skyU.time.value=time;effects(dt);
  const hasSquad=squadPedestals.some(p=>!!p.userData.char);
  const tall=innerHeight>innerWidth,fov=tall?44:38,d=tall?5.9:(hasSquad?5.35:4.55);camera.fov=fov;camera.updateProjectionMatrix();
  const half=Math.tan(fov*Math.PI/360)*d*camera.aspect,ox=tall?half*.42:half*(hasSquad?.22:.32),sway=Math.sin(time*.36)*.22;
  camera.position.set(-ox+sway,tall?1.38:1.5+Math.sin(time*.27)*.04,26+d);camera.lookAt(-ox+(hasSquad?.35:0),tall?.96:1.05,hasSquad?25.2:26);
  if(heroDrag===null){heroYaw+=heroVel*dt;heroVel*=Math.pow(.08,dt)}
  if(hero){
    hero.rotation.y=heroYaw+(heroDrag===null?Math.sin(time*.42)*.07:0);
    if(hero.userData&&hero.userData.isGlb)setGlbAnim(hero,'Idle',dt);
    else hero.scale.set(1,1+Math.sin(time*2.2)*.007,1);
  }
  squadPedestals.forEach((p,idx)=>{
    const ch=p.userData.char;
    if(ch){
      if(ch.userData&&ch.userData.isGlb)setGlbAnim(ch,'Idle',dt);
      else ch.scale.set(.92,.92*(1+Math.sin(time*2.1+idx*1.3)*.007),.92);
    }
    p.userData.ring.rotation.z=time*(.35+idx*.12);
  });
  pRingB.rotation.z=time*.52;pRingA.material.opacity=.76+Math.sin(time*2.6)*.16;pBeam.material.opacity=.02+Math.sin(time*1.9)*.008;
  sun.color.set(0xffe9cf);sun.intensity=1.45;sun.position.set(18,22,28);
  hemi.color.set(0xd4e8ff);hemi.groundColor.set(0x283240);hemi.intensity=.95;
  renderer.toneMappingExposure=1.08;
  boomLight.position.set(-3.4,2.8,24.2);boomLight.color.set(0xff9e38);boomLight.intensity=1.25;
  flashLight.position.set(3.2,2.4,28.4);flashLight.color.set(0x52e6ff);flashLight.distance=18;flashLight.intensity=.85;
  if(save.fx!==false&&Math.random()<dt*3.5)puff(V(rand(-4,4.5),rand(0,1.4),rand(22,28)),Math.random()<.45?0xff9e2c:0x38e2ff,rand(.02,.048),rand(1.6,3.0),V(rand(-.2,.2),rand(.3,.9),rand(-.1,.1)),0,true);
}
$('menu').addEventListener('pointerdown',e=>{if(!e.target.closest('button')){heroDrag=e.clientX;heroVel=0}});
addEventListener('pointermove',e=>{if(heroDrag!==null){const dx=e.clientX-heroDrag;heroYaw+=dx*.012;heroVel=dx*.45;heroDrag=e.clientX}});
addEventListener('pointerup',()=>heroDrag=null);addEventListener('pointercancel',()=>heroDrag=null);
function refreshMenu(){
  const L=save.unlocked,si=Math.floor((L-1)/10),n=(L-1)%10,o=myOp(),w=owns(save.weapon)?save.weapon:0;
  $('bPlay').innerHTML=`<b>${L>1?'CONTINUE':'PLAY'}</b><small>LEVEL ${L} · ${SECTORS[si][0]}</small>`;
  $('mCash').textContent=save.cash.toLocaleString();$('mScore').textContent=(save.score||0).toLocaleString();$('mProg').textContent=(L-1)+' / 100';$('mBar').style.width=(L-1)+'%';
  $('mission').innerHTML=`<small>NEXT MISSION · SECTOR ${si+1}</small><h3>${SECTORS[si][0]}</h3><div class="pips">${Array.from({length:10},(_,i)=>`<i class="${i<n?'done':i===n?'now':''}"></i>`).join('')}</div>
    <p>${n===9?'<b>BOSS FIGHT:</b> ':'Boss ahead: '}${BOSSES[si]}<br>${o.name} · ${WEAPONS[w].name}</p><img src="${ICONS[w]}" alt="">`;
}
function toMenu(){netLeave();state='menu';releasePointer();clearActors();buildArena(Math.min(100,save.unlocked));showDiff();refreshMenu();makeHero();show('menu')}
document.addEventListener('pointerlockchange',()=>{const now=document.pointerLockElement===canvas;if(locked&&!now&&state==='play')pause();locked=now});
addEventListener('keydown',e=>{
  if(editing)return;
  if(state==='play'&&/^(Space|Arrow)/.test(e.code))e.preventDefault();
  keys[e.code]=true;
  if(e.code==='KeyP'||e.code==='Escape'){if(net.menu){if(e.code==='KeyP'&&$('pause').classList.contains('on'))resume()}else if(state==='play')pause();else if(state==='pause'&&e.code==='KeyP')resume();return}
  if(state!=='play'||net.menu)return;
  if(e.code==='KeyR')reload();
  if(e.code==='KeyF'&&!e.repeat&&!aiming&&player.reloading<=0){player.inspectT=1.85;play('dry',.35,{rate:1.25})}
  if((e.code==='KeyC'||e.code==='ControlLeft')&&!e.repeat&&(keys.ShiftLeft||keys.ShiftRight))startSlide();
  const n=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8'].indexOf(e.code);if(e.code==='KeyG'&&!e.repeat)throwNade();if(n>=0)setWeapon(n);
  if(e.code==='KeyQ')cycle(1);
});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',pause);
function cycle(d){const N=WEAPONS.length;for(let k=1;k<N;k++){const i=(player.weapon+d*k+N*N)%N;if(owns(i)){setWeapon(i);return}}}
addEventListener('wheel',e=>{if(state==='play')cycle(Math.sign(e.deltaY))},{passive:true});
function look(dx,dy,k){const S=save.set,s=k*(touchMode?S.touch:S.sens)*lerp(1,S.ads,player.aim)*(1-player.aim*(player.weapon===2?.7:.4));player.yaw-=dx*s;player.pitch=clamp(player.pitch-dy*s*(S.invert?-1:1),-1.45,1.45);swayX=clamp(swayX-dx*s*.09,-.035,.035);swayY=clamp(swayY+dy*s*.06,-.025,.025)}
let drag=null;
canvas.addEventListener('mousedown',e=>{if(state!=='play'||touchMode)return;if(!document.pointerLockElement){lockPointer();drag=[e.clientX,e.clientY]}if(e.button===0)firing=true;if(e.button===2)aiming=true});
addEventListener('mouseup',e=>{if(touchMode)return;if(e.button===0){firing=false;drag=null}if(e.button===2)aiming=false});
addEventListener('mousemove',e=>{if(state!=='play'||touchMode)return;
  if(document.pointerLockElement){if(Math.abs(e.movementX)<300)look(e.movementX,e.movementY,.0022)}
  else if(e.buttons){if(drag)look(e.clientX-drag[0],e.clientY-drag[1],.005);drag=[e.clientX,e.clientY]}else drag=null});
addEventListener('contextmenu',e=>e.preventDefault());
// touch
function tryLandscapeLock(){
  const el=document.documentElement;
  const goLock=()=>{try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(()=>{})}catch{}};
  try{
    if(!document.fullscreenElement&&(el.requestFullscreen||el.webkitRequestFullscreen)){
      const fn=el.requestFullscreen?el.requestFullscreen({navigationUI:'hide'}):el.webkitRequestFullscreen();
      if(fn&&fn.then)fn.then(goLock,goLock);else goLock();
    }else goLock();
  }catch{goLock()}
}
function enableTouch(){if(touchMode)return;touchMode=true;releasePointer();if(state==='play'){$('touch').classList.add('on');applyLayout()}}
if($('bRotateLock'))$('bRotateLock').onclick=()=>{initAudio();tryLandscapeLock();setTimeout(()=>{if(innerWidth>=innerHeight)document.body.classList.add('skipRotate')},400)};
if($('bRotateSkip'))$('bRotateSkip').onclick=()=>{document.body.classList.add('skipRotate');initAudio()};
if(matchMedia('(pointer:coarse)').matches)enableTouch();
addEventListener('touchstart',enableTouch,{passive:true,capture:true});
addEventListener('orientationchange',()=>{if(innerWidth>innerHeight)document.body.classList.remove('skipRotate');setTimeout(()=>{resize();applyLayout()},180)});
addEventListener('click',e=>{if(touchMode&&e.target.closest('#bPlay,#bMulti'))tryLandscapeLock()},{passive:true});
let stickId=null,lookId=null,fireId=null,stickO,lookO,fireO;const stick=$('stick'),knob=stick.firstElementChild,pad=$('touch');
pad.addEventListener('touchstart',e=>{e.preventDefault();if(editing)return;for(const t of e.changedTouches){const id=t.target.id;
  if(id==='tFire'){firing=true;if(state==='play')fire();fireId=t.identifier;fireO=[t.clientX,t.clientY]}
  else if(id==='tAim')aiming=!aiming;else if(id==='tJump')keys.Space=true;else if(id==='tCrouch'){if(Math.hypot(moveX,moveY)>.68&&player.slideCd<=0&&!player.crouchTog)startSlide();else player.crouchTog=!player.crouchTog}else if(id==='tReload')reload();else if(id==='tSwap')cycle(1);else if(id==='tNade')throwNade();
  else if(stickId===null&&(save.set.fixedStick?Math.hypot(t.clientX-stickHome()[0],t.clientY-stickHome()[1])<95*stickHome()[2]:t.clientX<innerWidth*.45)){stickId=t.identifier;
      if(save.set.fixedStick)stickO=stickHome().slice(0,2);else{stickO=[t.clientX,t.clientY];stick.style.display='block';stick.style.left=t.clientX-55+'px';stick.style.top=t.clientY-55+'px'}}
  else if(lookId===null){lookId=t.identifier;lookO=[t.clientX,t.clientY]}}},{passive:false});
pad.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){
  if(t.identifier===stickId){let dx=t.clientX-stickO[0],dy=t.clientY-stickO[1];const d=Math.hypot(dx,dy);if(d>50){dx*=50/d;dy*=50/d}moveX=dx/50;moveY=dy/50;knob.style.transform=`translate(${dx}px,${dy}px)`}
  if(t.identifier===lookId){look(t.clientX-lookO[0],t.clientY-lookO[1],.006);lookO=[t.clientX,t.clientY]}
  if(t.identifier===fireId){look(t.clientX-fireO[0],t.clientY-fireO[1],.006);fireO=[t.clientX,t.clientY]}}},{passive:false});
const tEnd=e=>{for(const t of e.changedTouches){
  if(t.identifier===stickId){stickId=null;moveX=moveY=0;if(!save.set.fixedStick)stick.style.display='none';knob.style.transform=''}
  if(t.identifier===lookId)lookId=null;if(t.identifier===fireId){fireId=null;firing=false}if(t.target.id==='tJump')keys.Space=false}};
pad.addEventListener('touchend',tEnd);pad.addEventListener('touchcancel',tEnd);

const UPS=[['dmg','HIGH-VELOCITY ROUNDS','+12% damage per rank.',5,700],['hp','BODY ARMOR VEST','+20 maximum health per rank.',5,600],['reload','QUICK HANDS','10% faster reload per rank.',4,500]];
let shopFrom='menu',shopTab='COSMETICS';
function openShop(from){shopFrom=from;buildShop();show('shop')}
for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>{shopTab=b.dataset.t;buildShop()};
function buildShop(){
  $('wallet').textContent=save.cash.toLocaleString()+' CREDITS';const box=$('cards');box.innerHTML='';
  let cur='';for(const b of document.querySelectorAll('#tabs button'))b.classList.toggle('on',b.dataset.t===shopTab);
  const card=(html,label,can,act,eq)=>{if(cur!==shopTab)return;const d=document.createElement('div');d.className='card'+(eq?' eq':'');d.innerHTML=html;const b=document.createElement('button');b.textContent=label;b.disabled=!can;b.onclick=()=>{initAudio();act();persist();buildShop()};d.appendChild(b);box.appendChild(d)};
  const buy=(n,fn)=>()=>{save.cash-=n;fn()};
  const stat=(n,v)=>`<div class="stat">${n}<i style="--v:${clamp(v*100,6,100)}%"></i></div>`;
  const section=t=>cur=t;
  section('COSMETICS');
  const BLANK_IMG='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  OPS.forEach((o,i)=>{
    const have=owned_op(i),eq=myOp()===o,pick=()=>{save.op=i;applyOp();if(state==='menu')makeHero()};
    const gk=o.glb||'swat';
    const ready=PORTRAIT_MAP[gk]||(GLB_MODELS[gk]?renderSinglePortrait(gk):null);
    if(!GLB_MODELS[gk]&&cur===shopTab)loadGlbModel(gk);
    card(`<img class="portrait${ready?'':' loading'}" data-glb="${gk}" src="${ready||BLANK_IMG}" alt="${o.name}"><h3>${o.name}</h3><p>${o.perk}</p>`,eq?'SELECTED':have?'SELECT':'BUY · '+o.price,have?!eq:save.cash>=o.price,have?pick:buy(o.price,()=>{save.ops.push(i);pick()}),eq);
  });
  section('GUNS');
  WEAPONS.forEach((w,i)=>{const have=owns(i),eq=have&&save.weapon===i;
    card(`<img src="${ICONS[i]}" alt="${w.name}"><h3>${w.name}</h3><p>${w.desc}</p>`+stat('DAMAGE',Math.sqrt(w.dmg*w.pellets/260))+stat('FIRE RATE',Math.sqrt(.045/w.rate))+stat('AMMO',Math.sqrt(w.mag/200)),
      eq?'EQUIPPED':have?'EQUIP':'BUY · '+w.price,have?!eq:save.cash>=w.price,have?()=>{save.weapon=i;if(state==='menu')makeHero()}:buy(w.price,()=>{save.owned.push(i);save.weapon=i;if(state==='menu')makeHero()}),eq)});
  section('GUN SKINS');
  SKINS.forEach((k,i)=>{const have=save.all||save.skins.includes(i),eq=save.skin===i;
    const wear=()=>{save.skin=i;applySkin();ICONS.splice(0,ICONS.length,...renderIcons());slotKey='';if(state==='menu')makeHero()};
    card(`<div class="swatch" style="background-image:url(${k.swatch})"></div><h3>${k.name}</h3><p>Weapon skin. Applies to every gun.</p>`,eq?'EQUIPPED':have?'USE SKIN':'BUY · '+k.price,have?!eq:save.cash>=k.price,have?wear:buy(k.price,()=>{save.skins.push(i);wear()}),eq)});
  section('SUPPLIES');
  card(`<h3>FRAG GRENADE</h3><p>Carried: ${save.frags} of 8. You always start a level with at least 2.</p>`,save.frags>=8?'FULL':'BUY · 120',save.frags<8&&save.cash>=120,buy(120,()=>save.frags++));
  card(`<h3>ARMOR PLATES</h3><p>+50 armor at the start of each level until you clear one. Fitted: ${save.plates} of 2.</p>`,save.plates>=2?'FULL':'BUY · 250',save.plates<2&&save.cash>=250,buy(250,()=>save.plates++));
  for(const[k,n,d,max,base]of UPS){const lv=save.up[k],cost=base*(lv+1);card(`<h3>${n}</h3><p>${d} Rank ${lv} of ${max}.</p>`,lv>=max?'MAXED':'UPGRADE · '+cost,lv<max&&save.cash>=cost,buy(cost,()=>save.up[k]++))}
}
function showDiff(){for(const b of document.querySelectorAll('#diff button'))b.classList.toggle('on',b.dataset.d===(save.diff||'normal'))}
for(const b of document.querySelectorAll('#diff button'))b.onclick=()=>{save.diff=b.dataset.d;persist();showDiff()};
$('bShop1').onclick=()=>openShop('menu');$('bShop2').onclick=()=>openShop('end');$('bShopBack').onclick=()=>{if(shopFrom==='menu'){refreshMenu();makeHero()}show(shopFrom)};
let mapSector=0;
function buildGrid(){const g=$('grid'),t=$('sectors');g.innerHTML='';t.innerHTML='';
  for(let k=0;k<10;k++){const b=document.createElement('button');b.textContent=k+1;b.className=k===mapSector?'on':'';b.setAttribute('aria-label',SECTORS[k][0]);b.onclick=()=>{mapSector=k;buildGrid()};t.appendChild(b)}
  $('secName').textContent='SECTOR '+(mapSector+1)+' · '+SECTORS[mapSector][0];
  for(let i=mapSector*10+1;i<=mapSector*10+10;i++){const b=document.createElement('button'),locked=!save.all&&i>save.unlocked,boss=i%10===0,done=i<save.unlocked,now=i===save.unlocked;
    b.innerHTML=`${i}<small>${boss?'BOSS':done?'✔ CLEAR':now?'NEXT':locked?'🔒':'OPEN'}</small>`;b.className=[done?'done':'',now?'now':'',boss&&!now?'boss':''].join(' ');b.disabled=locked;b.onclick=()=>startLevel(i);g.appendChild(b)}}
$('bPlay').onclick=()=>startLevel(save.unlocked);
$('bSelect').onclick=()=>{mapSector=Math.floor((save.unlocked-1)/10);buildGrid();show('select')};
$('bBack').onclick=()=>show('menu');
$('cAll').checked=save.all;$('cAll').onchange=e=>{save.all=e.target.checked;persist();buildGrid()};
const GFX_NOTE={low:'Ultra-fast. No shadows or bloom. Best for older phones and laptops.',medium:'Balanced & smooth. Crisp shadows with lightweight rendering (recommended).',high:'Sharpest picture with subtle bloom glow and 1024px shadows.'};
let setFrom='menu';
function syncSettings(){
  for(const b of document.querySelectorAll('.modes button'))b.classList.toggle('on',b.dataset.g===save.gfx);
  $('gfxNote').textContent=GFX_NOTE[save.gfx];
  for(const e of document.querySelectorAll('#settings input[data-k]')){e.value=save.set[e.dataset.k];e.nextElementSibling.textContent=Math.round(save.set[e.dataset.k]*100)+'%'}
  for(const e of document.querySelectorAll('#settings input[data-c]'))e.checked=!!save.set[e.dataset.c];
}
for(const e of document.querySelectorAll('#settings input[data-k]'))e.oninput=()=>{save.set[e.dataset.k]=+e.value;e.nextElementSibling.textContent=Math.round(e.value*100)+'%';initAudio();applyVolume();persist()};
for(const e of document.querySelectorAll('#settings input[data-k="guns"],#settings input[data-k="master"]'))e.onchange=()=>play('gun0',.8);
for(const e of document.querySelectorAll('#settings input[data-c]'))e.onchange=()=>{save.set[e.dataset.c]=e.checked;initAudio();applyVolume();applyLayout();persist()};
for(const b of document.querySelectorAll('.modes button'))b.onclick=()=>{save.gfx=b.dataset.g;persist();resize();syncSettings();if(state==='menu')buildArena(Math.min(100,save.unlocked))};
function openSettings(from){setFrom=from;syncSettings();show('settings')}
$('bSet1').onclick=()=>openSettings('menu');$('bSet2').onclick=()=>openSettings('pause');$('bSetBack').onclick=()=>show(setFrom);

const BTN={tFire:'Fire',tAim:'Aim',tJump:'Jump',tCrouch:'Crouch/Slide',tReload:'Reload',tSwap:'Swap gun',tNade:'Grenade',tStick:'Move stick'};
let editing=false,sel=null,dragBtn=null;
function applyLayout(){
  for(const id in BTN){const el=$(id),L=save.layout[id];el.style.left=el.style.top=el.style.right=el.style.bottom=el.style.transform='';el.style.opacity=save.set.opacity;
    if(L&&el.offsetWidth){const w=el.offsetWidth,h=el.offsetHeight;el.style.right=el.style.bottom='auto';
      el.style.left=clamp(L.x*innerWidth,w/2,innerWidth-w/2)-w/2+'px';el.style.top=clamp(L.y*innerHeight,h/2,innerHeight-h/2)-h/2+'px';el.style.transform=`scale(${L.s})`}}
  placeStick();
}
function stickHome(){const L=save.layout.tStick||{x:95/innerWidth,y:1-165/innerHeight,s:1};return[L.x*innerWidth,L.y*innerHeight,L.s]}
function placeStick(){const k=$('stick');k.style.transform='';k.style.opacity=save.set.opacity;
  if(!save.set.fixedStick){k.style.display='none';return}
  const[x,y,sc]=stickHome();k.style.display='block';k.style.left=x-55+'px';k.style.top=y-55+'px';k.style.transform=`scale(${sc})`}
function entry(id){if(!save.layout[id]){const b=$(id).getBoundingClientRect();save.layout[id]={x:(b.left+b.width/2)/innerWidth,y:(b.top+b.height/2)/innerHeight,s:1}}return save.layout[id]}
function select(id){sel=id;for(const k in BTN)$(k).classList.toggle('sel',k===id);$('edName').textContent=id?BTN[id]:'No button selected';$('edSize').disabled=!id;$('edSize').value=id&&save.layout[id]?save.layout[id].s:1}
function editLayout(on){editing=on;dragBtn=null;
  for(const q of document.querySelectorAll('.screen'))q.classList.toggle('on',!on&&q.id==='settings');
  $('touch').classList.toggle('on',on);$('touch').classList.toggle('edit',on);$('editor').classList.toggle('on',on);$('edOpacity').value=save.set.opacity;select(null);applyLayout()}
for(const id in BTN){const el=$(id);
  el.addEventListener('pointerdown',e=>{if(!editing)return;e.preventDefault();select(id);const b=el.getBoundingClientRect();dragBtn={id,dx:e.clientX-b.left-b.width/2,dy:e.clientY-b.top-b.height/2,x:e.clientX,y:e.clientY};el.setPointerCapture(e.pointerId)});
  el.addEventListener('pointermove',e=>{if(!editing||!dragBtn||dragBtn.id!==id||Math.hypot(e.clientX-dragBtn.x,e.clientY-dragBtn.y)<3)return;const L=entry(id);
    L.x=clamp((e.clientX-dragBtn.dx)/innerWidth,.03,.97);L.y=clamp((e.clientY-dragBtn.dy)/innerHeight,.05,.95);applyLayout()});
  el.addEventListener('pointerup',()=>{dragBtn=null;const a=el.getBoundingClientRect(),p=$('editor'),q=p.getBoundingClientRect();if(a.left<q.right&&a.right>q.left&&a.top<q.bottom&&a.bottom>q.top)p.classList.toggle('low')});el.addEventListener('pointercancel',()=>dragBtn=null);
}
$('edSize').oninput=e=>{if(!sel)return;entry(sel).s=+e.target.value;applyLayout()};
$('edOpacity').oninput=e=>{save.set.opacity=+e.target.value;applyLayout()};
$('edReset').onclick=()=>{save.layout={};save.set.opacity=1;$('edOpacity').value=1;select(null);applyLayout()};
$('edDone').onclick=()=>{persist();editLayout(false)};
$('bLayout').onclick=()=>editLayout(true);
$('cFx').checked=save.fx!==false;$('cFx').onchange=e=>{save.fx=e.target.checked;persist()};
$('cGore').checked=save.gore!==false;$('cGore').onchange=e=>{save.gore=e.target.checked;persist();if(!save.gore)clearBlood()};
$('bResume').onclick=resume;$('bRestart').onclick=()=>startLevel(level);$('bMenu1').onclick=$('bMenu2').onclick=toMenu;
$('pauseBtn').onclick=pause;

function resize(){
  const w=innerWidth,h=innerHeight;renderer.setPixelRatio({low:.7,medium:Math.min(devicePixelRatio||1,1),high:Math.min(devicePixelRatio||1,1.25)}[save.gfx]);renderer.setSize(w,h,false);
  camera.aspect=gunCam.aspect=w/h;camera.updateProjectionMatrix();gunCam.updateProjectionMatrix();
  const sh=save.gfx!=='low';wGeo.setDrawRange(0,{low:100,medium:220,high:WN}[save.gfx]);if(renderer.shadowMap.enabled!==sh){renderer.shadowMap.enabled=sh;scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true)});Object.values(M).flat().forEach(m=>m.needsUpdate=true)}
  const sm=save.gfx==='high'?1024:512;if(sun.shadow.mapSize.x!==sm){sun.shadow.mapSize.set(sm,sm);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}
  const v=renderer.getDrawingBufferSize(new THREE.Vector2());makeTargets(v.x,v.y);
}
addEventListener('resize',()=>{resize();applyLayout();fitLobbyBg()});

let last=performance.now();
function frame(now){
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  if(state==='play'){update(dt);effects(dt);placeGun();hud()}
  else if(state==='menu')lobbyFrame(dt);
  backdrop();
  netTick(dt);
  sky.position.copy(camera.position);
  draw();
  requestAnimationFrame(frame);
}
/* ---------- multiplayer ---------- */
/* Every player publishes their own state through the artifact's live "room".
   Damage is sent as running totals, so a lost update is made up by the next one.
   In co-op the host's game runs the enemies and the others mirror them. */
const MAXP=4, DM_GOAL=10, DM_TIME=300, ETYPES=['soldier','rusher','heavy','sniper','drone','boss'];
const num=(v,lo,hi,d=0)=>typeof v==='number'&&isFinite(v)?clamp(v,lo,hi):d;
const list=v=>Array.isArray(v)?v:[];
const txt=v=>(typeof v==='string'?v:'').replace(/[^\p{L}\p{N} _.-]/gu,'').slice(0,12)||'PLAYER';
const r1=v=>Math.round(v*10)/10, r2=v=>Math.round(v*100)/100;
save.name=save.name||'PLAYER'+(100+Math.random()*900|0);
let M_={}; // everything that belongs to one match
function freshMatch(){return{av:new Map(),seen:new Map(),dmg:{},by:{},ed:{},eseen:{},ev:[],evSeq:0,evGot:null,sh:[0,0,0,0,0],pj:null,pjN:0,bp:[],t:0,send:0,hostGone:0,lost:0,clk:0,clkAt:performance.now(),wn:0,over:false,left:0}}
M_=freshMatch();
const myPeer=()=>{const p=net.room&&net.room.peers().find(p=>p.sameTab);return p?p.peer:null};
const others=()=>net.room?net.room.peers().filter(p=>!p.sameTab&&p.kind!=='agent'&&p.presence):[];
const members=()=>others().filter(p=>p.presence.g===net.game);
const hostPeer=()=>members().find(p=>p.presence.h===1);
const avatars=()=>[...M_.av.values()].filter(a=>!a.gone);
const nameOf=peer=>{if(peer===myPeer())return save.name;const a=M_.av.get(peer);return a?a.name:'PLAYER'};

/* --- standalone online multiplayer (Claude room -> public WSS relay -> local tabs) --- */
const MP_BROKERS=['wss://broker.hivemq.com:8884/mqtt','wss://broker.emqx.io:8084/mqtt'];
const MP_BASE='iron-siege-100/v2/';
function mergePeerPatch(target,patch){
  if(!patch||typeof patch!=='object')return;
  for(const k of Object.keys(patch)){
    if(patch[k]===null||patch[k]===undefined)delete target[k];
    else target[k]=patch[k];
  }
}
const mqEnc=new TextEncoder(),mqDec=new TextDecoder();
function mqCat(...parts){let n=0;for(const p of parts)n+=p.length;const o=new Uint8Array(n);let f=0;for(const p of parts){o.set(p,f);f+=p.length}return o}
function mqVar(n){const o=[];do{let b=n%128;n=Math.floor(n/128);if(n>0)b|=128;o.push(b)}while(n>0);return o}
function mqStr(s){const b=mqEnc.encode(s);return new Uint8Array([b.length>>8,b.length&255,...b])}
function mqPkt(tf,body){return mqCat(new Uint8Array([tf,...mqVar(body.length)]),body)}
function mqConnect(id,willTopic){
  const vh=new Uint8Array([0,4,77,81,84,84,4,0x26,0,25]); // MQTT 3.1.1, clean + retained LWT, 25s keepalive
  return mqPkt(0x10,mqCat(vh,mqStr(id),mqStr(willTopic),new Uint8Array([0,0])));
}
function mqSub(pid,topics){
  const parts=[new Uint8Array([pid>>8,pid&255])];for(const t of topics){parts.push(mqStr(t),new Uint8Array([0]))}
  return mqPkt(0x82,mqCat(...parts));
}
function mqPub(topic,text,retain=false){return mqPkt(0x30|(retain?1:0),mqCat(mqStr(topic),mqEnc.encode(text)))}
function mqParse(buf,onPkt){
  let off=0;
  while(off+2<=buf.length){
    const type=buf[off]>>4;let mul=1,rem=0,pos=off+1,ok=false;
    while(pos<buf.length){const b=buf[pos++];rem+=(b&127)*mul;if(!(b&128)){ok=true;break}mul*=128}
    if(!ok||pos+rem>buf.length)break;
    onPkt(type,buf.subarray(pos,pos+rem));off=pos+rem;
  }
  return buf.subarray(off);
}
let netCleanup=null,netConnectSeq=0,lastUiEmit=0;
function useRoom(r,transport,url=''){
  net.room=r;net.status='on';net.transport=transport;net.wsUrl=url;
  const pushUi=()=>{
    const now=performance.now();if(now-lastUiEmit<160)return;lastUiEmit=now;
    if($('mp').classList.contains('on')||$('menu').classList.contains('on'))mpRender();
    if(window.onNetPeers)window.onNetPeers();
  };
  r.onPeers(pushUi,()=>{if(net.room!==r)return;net.room=null;net.status='off';net.transport='none';if(net.live||net.game)toMenu();mpRender()});
  // Immediately announce online presence so friends see you online in <300ms (zero 4s delay!)
  try{r.presence({n:save.name,ft:save.ftag||'',on:1,op:typeof myOp==='function'?OPS.indexOf(myOp()):0}).catch(()=>{})}catch{}
  mpKey='';mpRender();
  if(window.onNetPeers)window.onNetPeers();
}
function createLocalRoom(){
  const myId='tab-'+Math.random().toString(36).slice(2,10);
  const myPres={};
  const map=new Map([[myId,{peer:myId,sameTab:true,presence:myPres}]]);
  const seen=new Map();
  let listeners=[],closeFns=[],closed=false;
  const emit=()=>listeners.forEach(fn=>fn());
  const LS_PREFIX='is100_mp_';
  const bc=typeof BroadcastChannel==='function'?new BroadcastChannel('iron-siege-100-mp'):null;
  const send=msg=>{
    if(closed)return;
    const data={...msg,from:myId,at:Date.now()};
    if(bc){try{bc.postMessage(data)}catch{}}
    try{localStorage.setItem(LS_PREFIX+myId,JSON.stringify({presence:myPres,at:data.at}));}catch{}
  };
  const handle=(from,presence,bye)=>{
    if(closed||!from||from===myId)return;
    if(bye){if(map.delete(from)){seen.delete(from);emit()}return}
    seen.set(from,Date.now());
    const ex=map.get(from);
    if(ex)ex.presence=presence||{};
    else map.set(from,{peer:from,sameTab:false,presence:presence||{}});
    if(presence&&Array.isArray(presence.inv)&&presence.inv[0]===String(save.ftag||'').toUpperCase()&&Date.now()-(presence.inv[5]||0)<25000&&window.onLobbyInvite){
      window.onLobbyInvite({id:presence.inv[4],code:presence.inv[1],mode:presence.inv[2],lv:presence.inv[3],from:presence.n||presence.ft,fromTag:presence.ft,at:presence.inv[5]});
    }
    emit();
  };
  const sweep=()=>{
    const now=Date.now();let ch=false;
    for(const[id,t]of seen)if(now-t>5000){seen.delete(id);map.delete(id);ch=true}
    try{
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);if(!k||!k.startsWith(LS_PREFIX))continue;
        const id=k.slice(LS_PREFIX.length);if(id===myId)continue;
        const raw=JSON.parse(localStorage.getItem(k)||'null');
        if(!raw||now-(raw.at||0)>5000){localStorage.removeItem(k);continue}
        const prevT=seen.get(id)||0;
        if(raw.at>prevT){handle(id,raw.presence,false)}
      }
    }catch{}
    if(ch)emit();
  };
  if(bc)bc.onmessage=e=>{const m=e.data;if(!m||m.from===myId)return;
    if(m.type==='inv'){if(m.to===String(save.ftag||'').toUpperCase()&&window.onLobbyInvite)window.onLobbyInvite(m.info);return}
    if(m.type==='chat'){if(window.onChatMsg)window.onChatMsg(m.ch,m.payload);return}
    handle(m.from,m.presence,m.type==='bye')};
  window.sendLobbyInvite=(toTag,info)=>{if(bc&&toTag)try{bc.postMessage({type:'inv',from:myId,to:toTag,info})}catch{}};
  window.sendChatMsg=(ch,payload)=>{if(bc&&ch&&payload)try{bc.postMessage({type:'chat',from:myId,ch,payload})}catch{}};
  const onStorage=e=>{
    if(!e.key||!e.key.startsWith(LS_PREFIX))return;
    const id=e.key.slice(LS_PREFIX.length);if(id===myId)return;
    if(!e.newValue){handle(id,null,true);return}
    try{const raw=JSON.parse(e.newValue);if(raw)handle(id,raw.presence,false)}catch{}
  };
  const onUnload=()=>{
    if(bc){try{bc.postMessage({type:'bye',from:myId})}catch{}}
    try{localStorage.removeItem(LS_PREFIX+myId)}catch{}
  };
  addEventListener('storage',onStorage);
  addEventListener('beforeunload',onUnload);
  const timer=setInterval(()=>{send({type:'sync',presence:myPres});sweep()},1200);
  send({type:'sync',presence:myPres});sweep();
  netCleanup=()=>{
    if(closed)return;closed=true;clearInterval(timer);onUnload();
    removeEventListener('storage',onStorage);removeEventListener('beforeunload',onUnload);
    if(bc)bc.close();
  };
  return{
    peers:()=>[...map.values()],
    presence:async patch=>{mergePeerPatch(myPres,patch);send({type:'sync',presence:myPres});emit()},
    onPeers:(cb,onClose)=>{listeners.push(cb);if(onClose)closeFns.push(onClose)},
  };
}
function createMqttRoom(url){
  return new Promise((resolve,reject)=>{
    let ws;try{ws=new WebSocket(url,'mqtt')}catch(e){reject(e);return}
    ws.binaryType='arraybuffer';
    const myId='p-'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
    const myTopic=MP_BASE+'p/'+myId,whoTopic=MP_BASE+'who',myPres={};
    const map=new Map([[myId,{peer:myId,sameTab:true,presence:myPres}]]),seen=new Map();
    let rx=new Uint8Array(0),settled=false,closed=false,listeners=[],closeFns=[],pingT=null,hbT=null,sweepT=null;
    const emit=()=>listeners.forEach(fn=>fn());
    const sendRaw=pkt=>{if(ws.readyState===1)try{ws.send(pkt)}catch{}};
    const pubPres=(retain=false)=>{if(!Object.keys(myPres).length)return;sendRaw(mqPub(myTopic,JSON.stringify(myPres),retain))};
    const clearMyTopic=()=>sendRaw(mqPub(myTopic,'',true));
    const timer=setTimeout(()=>{if(!settled){settled=true;try{ws.close()}catch{}reject(new Error('timeout'))}},6000);
    const onUnload=()=>{if(!closed){clearMyTopic();sendRaw(new Uint8Array([0xe0,0]))}};
    const closeAll=()=>{
      if(closed)return;closed=true;clearTimeout(timer);clearInterval(pingT);clearInterval(hbT);clearInterval(sweepT);
      removeEventListener('beforeunload',onUnload);removeEventListener('pagehide',onUnload);
      if(!settled){settled=true;reject(new Error('closed'));return}
      closeFns.forEach(fn=>fn());
    };
    ws.onopen=()=>sendRaw(mqConnect(myId,myTopic));
    ws.onmessage=ev=>{
      rx=mqCat(rx,new Uint8Array(ev.data));
      rx=mqParse(rx,(type,body)=>{
        if(type===2){ // CONNACK
          if(body[1]!==0){try{ws.close()}catch{}closeAll();return}
          clearTimeout(timer);
          sendRaw(mqSub(1,[MP_BASE+'p/+',whoTopic,MP_BASE+'inv/+',MP_BASE+'chat/+',MP_BASE+'dm/+',MP_BASE+'rtc/+']));
          window.sendLobbyInvite=(toTag,info)=>{const tg=String(toTag||'').trim().toUpperCase();if(tg)sendRaw(mqPub(MP_BASE+'inv/'+tg,JSON.stringify(info),false))};
          window.sendChatMsg=(ch,payload)=>{if(ch&&payload)sendRaw(mqPub(MP_BASE+ch,JSON.stringify(payload),false))};
          window.sendRtcSig=(roomCode,payload)=>{if(roomCode&&payload)sendRaw(mqPub(MP_BASE+'rtc/'+roomCode,JSON.stringify({...payload,from:myId}),false))};
          window.askNetWho=()=>sendRaw(mqPub(whoTopic,'1',false));
          setTimeout(()=>sendRaw(mqPub(whoTopic,'1',false)),40);
          setTimeout(()=>sendRaw(mqPub(whoTopic,'1',false)),1200);
          pingT=setInterval(()=>sendRaw(new Uint8Array([0xc0,0])),18000);
          hbT=setInterval(()=>{if(!myPres.g&&myPres.ft)pubPres(false)},2000);
          sweepT=setInterval(()=>{const now=Date.now();let ch=false;for(const[id,t]of seen){const p=map.get(id),lim=p&&p.presence&&p.presence.g?22000:8000;if(now-t>lim){seen.delete(id);map.delete(id);ch=true}}if(ch)emit()},2000);
          addEventListener('beforeunload',onUnload);addEventListener('pagehide',onUnload);
          if(!settled){settled=true;netCleanup=()=>{onUnload();closeAll();try{ws.close()}catch{}};resolve({
            peers:()=>[...map.values()],
            presence:async patch=>{
              const hadG=!!myPres.g,wasH=myPres.h===1;mergePeerPatch(myPres,patch);
              if(patch&&patch.g===null){
                if(wasH)clearMyTopic(); // wipe retained ghost room so nobody joins a dead room!
                if(myPres.ft){myPres.on=1;pubPres(false)}else if(!wasH)clearMyTopic();
                return;
              }
              if(myPres.g)pubPres(!hadG&&myPres.h===1);
              else if(myPres.ft)pubPres(false);
            },
            onPeers:(cb,onClose)=>{listeners.push(cb);if(onClose)closeFns.push(onClose)},
          })}
        }else if(type===3){ // PUBLISH
          const tl=(body[0]<<8)|body[1],topic=mqDec.decode(body.subarray(2,2+tl)),text=mqDec.decode(body.subarray(2+tl));
          if(topic===whoTopic){if(myPres.g||myPres.ft)pubPres(false);return}
          if(topic.startsWith(MP_BASE+'inv/')){const tg=topic.slice((MP_BASE+'inv/').length).trim().toUpperCase();if(tg===String(save.ftag||'').trim().toUpperCase()&&text&&window.onLobbyInvite){try{window.onLobbyInvite(JSON.parse(text))}catch{}}return}
          if(topic.startsWith(MP_BASE+'rtc/')){if(net.game&&topic===MP_BASE+'rtc/'+net.game&&text&&window.onRtcSig){try{const s=JSON.parse(text);if(s&&s.from!==myId)window.onRtcSig(s)}catch{}}return}
          if((topic.startsWith(MP_BASE+'chat/')||topic.startsWith(MP_BASE+'dm/'))&&text&&window.onChatMsg){try{window.onChatMsg(topic.slice(MP_BASE.length),JSON.parse(text))}catch{}return}
          if(!topic.startsWith(MP_BASE+'p/'))return;
          const id=topic.slice((MP_BASE+'p/').length);if(!id||id===myId)return;
          if(!text){if(map.delete(id)){seen.delete(id);emit()}return}
          let d;try{d=JSON.parse(text)}catch{return}
          if(!d||typeof d!=='object')return;
          seen.set(id,Date.now());
          const ex=map.get(id);if(ex)ex.presence=d;else map.set(id,{peer:id,sameTab:false,presence:d});
          if(Array.isArray(d.inv)&&String(d.inv[0]||'').trim().toUpperCase()===String(save.ftag||'').trim().toUpperCase()&&Date.now()-(d.inv[5]||0)<25000&&window.onLobbyInvite){
            window.onLobbyInvite({id:d.inv[4],code:d.inv[1],mode:d.inv[2],lv:d.inv[3],from:d.n||d.ft,fromTag:d.ft,at:d.inv[5]});
          }
          emit();
        }
      });
    };
    ws.onerror=()=>closeAll();
    ws.onclose=()=>closeAll();
  });
}
function connectRoom(){
  const seq=++netConnectSeq;
  if(netCleanup){try{netCleanup()}catch{}netCleanup=null}
  net.room=null;net.status='wait';net.transport='none';mpKey='';mpRender();
  const fallbackLocal=()=>{
    if(seq!==netConnectSeq)return;
    net.note='';useRoom(createLocalRoom(),'local','');
  };
  const tryBroker=idx=>{
    if(seq!==netConnectSeq)return;
    if(idx>=MP_BROKERS.length){fallbackLocal();return}
    createMqttRoom(MP_BROKERS[idx]).then(r=>{
      if(seq!==netConnectSeq)return;
      net.note='';useRoom(r,'online',MP_BROKERS[idx]);
      r.onPeers(()=>{},()=>{if(seq===netConnectSeq&&!net.live&&!net.game)setTimeout(()=>tryBroker(0),1500)});
    }).catch(()=>tryBroker(idx+1));
  };
  if(window.claude&&window.claude.use){
    window.claude.use('room').then(r=>{
      if(seq!==netConnectSeq)return;
      if(r){useRoom(r,'claude','');return}
      tryBroker(0);
    },()=>tryBroker(0));
    return;
  }
  tryBroker(0);
}

/* --- finding and leaving games --- */
function hostGame(mode){if(!net.room)return;initAudio();net.game=Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random()*24|0]).join('');
  net.host=true;net.mode=mode;net.wr='all';net.match=0;net.stage='l';net.df=save.diff||'normal';net.lv=isDmMode(mode)?1:save.unlocked;publish();mpRender()}
function joinGame(code){if(!net.room)return;initAudio();net.game=code;net.host=false;net.wr='all';net.match=0;net.stage='l';M_=freshMatch();if(window.askNetWho)window.askNetWho();const h=hostPeer();net.mode=h&&['dm','tdm'].includes(h.presence.md)?h.presence.md:'co';if(h&&WR_INFO[h.presence.wr])net.wr=h.presence.wr;publish();mpRender()}
function netLeave(){
  if(window.stopMic)window.stopMic();
  const was=net.game;clearAvatars();net.live=false;net.game=null;net.host=false;net.mode=null;net.wr='all';net.down=net.prot=0;net.menu=false;M_=freshMatch();$('mpBoard').textContent='';
  if($('hudMic'))$('hudMic').classList.remove('show');
  if(was&&net.room){const off={};for(const k of['g','h','md','wr','st','m','lv','df','wn','p','w','hp','al','dm','by','ed','sh','pj','bp','E','ev','left','clk','slots'])off[k]=null;net.room.presence(off).catch(()=>{})}
}
function toSquad(){ // back to the waiting screen, staying in the game
  clearAvatars();net.live=false;net.down=net.prot=0;net.menu=false;net.stage='l';$('mpBoard').textContent='';
  state='menu';releasePointer();clearActors();buildArena(Math.min(100,net.lv||1));
  if(net.room){const off={};for(const k of['p','hp','al','dm','by','ed','sh','pj','bp','E','ev','left','slots'])off[k]=null;net.room.presence(off).catch(()=>{})}makeHero();show('mp');publish();mpRender();
}

/* --- starting a match --- */
function startMatch(info){
  net.live=true;net.mode=info.mode;net.wr=WR_INFO[info.wr]?info.wr:'all';net.match=info.m;net.lv=info.lv;net.df=info.df;net.eid=0;net.down=0;net.prot=2;net.left=0;
  clearAvatars();M_=freshMatch();startLevel(info.lv,true);
  const n=1+members().length;
  if(isDmMode(info.mode)){
    cfg=config(1);cfg.pdmg=.6;cfg.regen=[5,.6,8];cfg.count=0;toSpawn=0;
    for(const e of enemies){scene.remove(e.m);if(e.boss)e.m.userData.paint.dispose()}enemies=[];bossE=null;$('boss').style.display='none';
    for(const p of pickups)scene.remove(p.g);pickups=[];
    player.max=player.hp=100;player.armor=0;player.frags=2;spawnSelf();
    const rTag=net.wr!=='all'?' · '+WR_INFO[net.wr].lbl:'';
    const modeTitle=info.mode==='tdm'?'TEAM 2v2':'DEATHMATCH';
    $('hLevel').textContent=modeTitle+rTag;message((info.mode==='tdm'?'TEAM '+(teamOf(myPeer())===0?'CYAN':'CRIMSON')+' · ':'')+'FIRST TO '+DM_GOAL+rTag,info.mode==='tdm'&&teamOf(myPeer())===0?'#38e2ff':'#ffbe5c',2.6);
  }else{
    const c=config(info.lv,info.df);for(const k of['hp','dmg','speed','lead','count','alive','spread','fire','bspeed','boss','rest','aim','dodge'])cfg[k]=c[k];
    cfg.spread*=myOp().stealth||1;cfg.hp*=1+.45*(n-1);cfg.count=Math.round(cfg.count*(1+.5*(n-1)));cfg.alive+=2*(n-1);cfg.boss=[c.boss[0]*(1+.7*(n-1)),c.boss[1]];
    toSpawn=cfg.count;
    if(info.lv%10===0){ // rebuild the boss with squad-sized health
      for(const e of enemies){scene.remove(e.m);e.m.userData.paint.dispose()}enemies=[];bossE=null;net.eid=0;
      if(net.host)makeBoss();else $('boss').style.display='none';}
    const me=myPeer(),slot=[me,...members().map(p=>p.peer)].sort().indexOf(me);
    player.pos.set((slot-1.5)*2.2,0,27);
  }
  syncAvatars();publish();
}
function spawnSelf(){ // somewhere open, as far from the others as we can find
  let best=null,bd=-1;const foes=avatars().filter(a=>a.al);
  for(let i=0;i<40;i++){const x=rand(-31,31),z=rand(-31,31);if(blocked(x,z,.8))continue;const d=foes.length?Math.min(...foes.map(a=>Math.hypot(x-a.pos.x,z-a.pos.z))):rand(0,40);if(d>bd){bd=d;best=[x,z]}}
  if(!best)best=[0,26];player.pos.set(best[0],0,best[1]);player.y=player.vy=0;player.yaw=Math.atan2(best[0],best[1]);player.pitch=0;prevPos.copy(player.pos);
}

/* --- other players in the world --- */
function nameTag(name,col){const t=canvasTex(256,(g,s)=>{g.clearRect(0,0,s,s);g.font='700 40px Rajdhani,sans-serif';g.textAlign='center';g.lineWidth=7;g.strokeStyle='rgba(0,0,0,.85)';g.strokeText(name,128,140);g.fillStyle=col;g.fillText(name,128,140)});
  t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;const m=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));m.scale.set(1.8,1.8,1);return m}
function makeAvatar(p){
  const d=p.presence,i=Math.round(num(d.op,0,OPS.length-1)),o=OPS[i],F=FACES[o.face],name=txt(d.n);
  const gk=o.glb||'swat';
  let m=cloneRealModel(gk,{tintAmt:0,clipName:'Idle'});
  if(!m){
    if(!GLB_MODELS[gk])loadGlbModel(gk);
    m=buildSmoothOp(o,true);
    m.traverse(q=>{if(q.material===M.face)q.material=F.face;else if(q.material===M.skin)q.material=F.plain});
  }
  const tagCol=net.mode==='tdm'?(teamOf(p.peer)===0?'#38e2ff':'#ff5e4d'):(net.mode==='dm'?'#ff8a70':'#7fe0ff');
  const tag=nameTag(name,tagCol);tag.position.y=2.25;m.add(tag);scene.add(m);
  const n=k=>m.getObjectByName(k);
  const a={peer:p.peer,name,m,tag,pos:m.position,type:'soldier',T:{s:1,pts:0},rad:.45,remote:true,dead:false,al:true,hp:100,max:100,phase:0,deadT:0,dodgeT:9,flinch:0,shN:null,pjN:null,to:V(),yaw:0,pitch:0,gone:false,d:null,
    u:{legs:[n('leg0'),n('leg1')],knees:[n('knee0'),n('knee1')],arms:n('arms')}};
  const q=list(d.p);a.pos.set(num(q[0],-HALF,HALF),num(q[1],0,12),num(q[2],-HALF,HALF));a.to.copy(a.pos);M_.av.set(p.peer,a);if(isDmMode(net.mode)&&!(net.mode==='tdm'&&teamOf(p.peer)===teamOf(myPeer())))enemies.push(a);return a;
}
function dropAvatar(a){disposeGlbWrap(a.m);scene.remove(a.m);a.m.traverse(q=>{if(q.isMesh&&!q.userData.sharedGeo)q.geometry.dispose()});a.tag.material.map.dispose();a.tag.material.dispose();const i=enemies.indexOf(a);if(i>=0)enemies.splice(i,1)}
function clearAvatars(){for(const a of M_.av.values())if(!a.gone)dropAvatar(a);M_.av.clear()}
function syncAvatars(){
  const here=new Set(),me=myPeer();
  for(const p of members()){const d=p.presence;if(d.m!==net.match||!Array.isArray(d.p))continue;here.add(p.peer);
    let a=M_.av.get(p.peer);if(!a||a.gone){const old=a;a=makeAvatar(p);if(old)a.d=old.d}
    a.d=d;const q=d.p;a.to.set(num(q[0],-HALF,HALF),num(q[1],0,12),num(q[2],-HALF,HALF));a.yaw=num(q[3],-1e4,1e4);a.pitch=num(q[4],-1.5,1.5);
    const al=d.al!==0;if(al!==a.al){a.al=al;a.dead=!al;a.deadT=0;if(al){a.pos.copy(a.to);a.m.rotation.x=0}else bleed(V(a.pos.x,1.4,a.pos.z),false)}
    a.hp=num(list(d.hp)[0],0,999,100);a.max=num(list(d.hp)[1],1,999,100);
    // their gunfire
    const sh=list(d.sh);if(a.shN===null)a.shN=sh[0];else if(sh[0]!==a.shN){a.shN=sh[0];const w=Math.round(num(sh[4],0,7)),f=V(a.pos.x-Math.sin(a.yaw)*.9,a.pos.y+1.35,a.pos.z-Math.cos(a.yaw)*.9);
      if(w!==3){const end=V(num(sh[1],-99,99),num(sh[2],-5,60),num(sh[3],-99,99));tracer(f,end,w===7?0x60f0ff:0xffd080,w===7?.14:.038);streaks(end,3,6);if(w===7)blast(end,2.6,0x40d8ff)}
      puff(f,0xffa040,.6,.08,V());farShot(w,a.pos)}
    const pj=list(d.pj);if(a.pjN===null)a.pjN=pj[0]||0;else if(pj.length&&pj[0]!==a.pjN){a.pjN=pj[0];ghostProj(pj)}
    for(const i of list(d.bp)){const b=barrels[i];if(b&&!b.dead)popBarrel(b,true)}
    // what they have done to me
    const hit=list(d.dm).find(x=>list(x)[0]===me),total=hit?num(hit[1],0,1e7):0;
    if(!M_.seen.has(p.peer))M_.seen.set(p.peer,0);
    const delta=total-M_.seen.get(p.peer);if(delta>0){M_.seen.set(p.peer,total);M_.lastHit=p.peer;damagePlayer(Math.min(delta,600),a.pos)}
  }
  for(const a of M_.av.values())if(!a.gone&&!here.has(a.peer)){a.gone=true;dropAvatar(a)}
}
function stepAvatars(dt){
  const k=1-Math.exp(-dt*14),lk=1-Math.exp(-dt*13);
  for(const a of avatars()){
    const ox=a.pos.x,oz=a.pos.z;
    const dx=a.to.x-ox,dz=a.to.z-oz,sp=Math.hypot(dx,dz);
    if(sp>8)a.pos.copy(a.to);else{a.pos.x+=dx*k;a.pos.z+=dz*k;a.pos.y+=(a.to.y-a.pos.y)*k}
    a.m.rotation.y=angLerp(a.m.rotation.y,a.yaw+Math.PI,k);
    if(!a.al){a.deadT+=dt;a.m.rotation.x=-Math.min(1.5,a.deadT*a.deadT*7);a.tag.visible=false;continue}
    a.tag.visible=true;
    const realSpd=dt>0?Math.hypot(a.pos.x-ox,a.pos.z-oz)/dt:0;
    const mv=realSpd>.35;if(mv)a.phase+=realSpd*dt*1.85;
    if(a.m.userData&&a.m.userData.isGlb){
      setGlbAnim(a.m,mv?(realSpd>4.1?'Run':'Walk'):'Idle',dt);
      continue;
    }
    const amp=clamp(realSpd/6.5,0,1)*.68;
    const sw=mv?Math.sin(a.phase)*amp:0,u=a.u;
    if(u.legs[0])u.legs[0].rotation.x=lerp(u.legs[0].rotation.x,sw,lk);
    if(u.legs[1])u.legs[1].rotation.x=lerp(u.legs[1].rotation.x,-sw,lk);
    if(u.knees[0])u.knees[0].rotation.x=lerp(u.knees[0].rotation.x,mv?Math.max(0,Math.cos(a.phase))*amp*1.4:0,lk);
    if(u.knees[1])u.knees[1].rotation.x=lerp(u.knees[1].rotation.x,mv?Math.max(0,-Math.cos(a.phase))*amp*1.4:0,lk);
    if(u.arms)u.arms.rotation.x=lerp(u.arms.rotation.x,-a.pitch,lk);
  }
}
function ghostProj(pj){
  const kind=pj[1],at=V(num(pj[2],-99,99),num(pj[3],-5,40),num(pj[4],-99,99)),v=V(num(pj[5],-60,60),num(pj[6],-60,60),num(pj[7],-60,60));
  if(kind===1){const m=mesh(G.cyl,M.steel,.09,.5,.09,0,0,0,scene,false);m.position.copy(at);m.quaternion.setFromUnitVectors(V(0,1,0),v.clone().normalize());rockets.push({m,v,life:4,ghost:true})}
  else{const g=new THREE.Group();mesh(G.sph,M.soldier,.11,.135,.11,0,0,0,g);mesh(G.sph,EYE,.03,.03,.03,0,.17,0,g,false);g.position.copy(at);scene.add(g);nades.push({m:g,v,fuse:1.7,ghost:true})}
}

/* --- what I tell the others --- */
function netShot(end){if(!net.live)return;const s=M_.sh;M_.sh=[s[0]+1,end?r1(end.x):0,end?r1(end.y):0,end?r1(end.z):0,player.weapon]}
function netProj(kind,p,v){if(net.live)M_.pj=[++M_.pjN,kind,r1(p.x),r1(p.y),r1(p.z),r1(v.x),r1(v.y),r1(v.z)]}
function netBarrel(i){if(net.live&&i>=0)M_.bp.push(i)}
function netHit(a,amt,point,head){
  if(!a.al)return;
  if(net.mode==='tdm'&&teamOf(a.peer)===teamOf(myPeer()))return;
  M_.dmg[a.peer]=Math.round((M_.dmg[a.peer]||0)+amt);
  if(point){bleed(point,head);damageNumber(point,amt,head)}
  $('hit').style.opacity=1;$('hit').style.filter=head?'sepia(1) saturate(9) hue-rotate(-45deg)':'none';hitT=.12;playHitSound(head);
}
function netEnemyDmg(e,amt){M_.ed[e.id]=Math.round((M_.ed[e.id]||0)+amt)}
function netEvent(a){M_.ev.push({at:time,d:[++M_.evSeq,...a.map(r2)]});if(M_.ev.length>40)M_.ev.shift()}
let pubTick=0;
function publish(){
  if(!net.room||!net.game)return;
  const d={n:save.name,ft:save.ftag||'',on:1,op:OPS.indexOf(myOp()),g:net.game,m:net.match,h:net.host?1:null};
  if(net.host)Object.assign(d,{md:net.mode,wr:net.wr||'all',st:net.stage,lv:net.lv,df:net.df,wn:M_.wn,clk:Math.round(M_.t)});
  if(net.live){
    pubTick++;
    d.p=[r1(player.pos.x),r1(player.y),r1(player.pos.z),r2(player.yaw),r2(player.pitch)];d.hp=[Math.ceil(player.hp),player.max];d.al=net.down>0?0:1;
    d.dm=Object.entries(M_.dmg);d.by=Object.entries(M_.by);d.ed=Object.entries(M_.ed).map(([k,v])=>[+k,v]);d.sh=M_.sh;d.pj=M_.pj;d.bp=M_.bp;
    if(coopHost()&&(pubTick%2===0||M_.ev.length)){
      const slots=targets().map(t=>t.peer);
      d.E=enemies.filter(e=>!e.remote).map(e=>[e.id,ETYPES.indexOf(e.type),r1(e.pos.x),r1(e.pos.z),r2(e.m.rotation.y),e.dead?0:Math.max(1,Math.round(e.hp/e.max*1000)),
        e.boss?(e.windup>0?['burst','fan','rocket','charge','summon','slam'].indexOf(e.kind)+1:0):(e.aimT>0?1+Math.max(0,slots.indexOf(e.aimPeer||null)):0),r1(e.pos.y)]);
      d.left=toSpawn+enemies.filter(e=>!e.dead&&!e.remote).length;d.slots=slots.map(p=>p||myPeer());
      M_.ev=M_.ev.filter(e=>time-e.at<1);d.ev=M_.ev.map(e=>e.d);
      while(d.ev.length&&JSON.stringify(d).length>3600)d.ev.shift();
    }
  }
  net.room.presence(d).catch(()=>{});
}

/* --- co-op: host side --- */
function targets(){
  const out=[];if(!(net.live&&net.down>0))out.push(ME);
  if(coopHost())for(const a of avatars())if(a.al)out.push({pos:a.pos,y:a.pos.y,vel:V(),peer:a.peer});
  return out;
}
function pickTarget(e){
  let best=null,bd=1e9;for(const t of targets()){let d=Math.hypot(t.pos.x-e.pos.x,t.pos.z-e.pos.z);if(t.peer===(e.aimPeer||null))d-=4;if(d<bd){bd=d;best=t}}
  if(!best)return ME;if(!(e.aimT>0))e.aimPeer=best.peer;else best=targets().find(t=>t.peer===e.aimPeer)||best;return best;
}
function hurtTarget(a,from){if(tgt.peer)M_.dmg[tgt.peer]=Math.round((M_.dmg[tgt.peer]||0)+a);else damagePlayer(a,from)}
function applyGuestDamage(){
  for(const p of members()){if(p.presence.m!==net.match)continue;
    for(const x of list(p.presence.ed)){const [id,total]=list(x),key=p.peer+':'+id,v=num(total,0,1e7),delta=v-(M_.eseen[key]||0);if(delta<=0)continue;M_.eseen[key]=v;
      const e=enemies.find(e=>e.id===id&&!e.remote);if(!e||e.dead)continue;e.hp-=delta;e.flinch=.12;if(e.hp<=0){kill(e,false);if(state!=='play')return}}}
}

/* --- co-op: guest side --- */
function mirrorHost(d){
  if(state!=='play')return;
  const seen=new Set();net.left=num(d.left,0,999);net.slots=list(d.slots);
  for(const r of list(d.E)){const [id,t,x,z,ry,hpf,fl,y]=list(r),type=ETYPES[t];if(!type||typeof id!=='number')continue;seen.add(id);
    let e=enemies.find(e=>e.ghost&&e.id===id);
    if(!e){if(!(hpf>0))continue;if(type==='boss'){if(level%10)continue;makeBoss();e=bossE}else e=makeEnemy(type,num(x,-HALF,HALF),num(z,-HALF,HALF));e.ghost=true;e.id=id;e.to=V(e.pos.x,e.pos.y,e.pos.z);e.ry=num(ry,-7,7)}
    if(e.dead)continue;
    e.to.set(num(x,-HALF,HALF),num(y,-2,12),num(z,-HALF,HALF));e.ry=num(ry,-7,7);
    if(e.boss){const k=fl|0;if(k&&!e.fl){sTone(120,520,.6,.25,'square');if(k===4)message('CHARGE: MOVE!','#ffd040',1);if(k===6)message('SHOCKWAVE: JUMP!','#ffd040',1)}}
    e.fl=fl|0;e.hp=num(hpf,0,1000)/1000*e.max;if(e.hp<=0){kill(e,false);if(state!=='play')return}
  }
  for(const e of[...enemies])if(e.ghost&&!e.dead&&!seen.has(e.id)){kill(e,false);if(state!=='play')return}
  for(const k in M_.ed)if(!seen.has(+k))delete M_.ed[k];
  const ev=list(d.ev);
  if(M_.evGot===null)M_.evGot=ev.length?ev[ev.length-1][0]:0;
  for(const a of ev){const [s,kind,x,y,z,dx,dy,dz,sp,dmg,size,mi,boom]=list(a);if(!(s>M_.evGot))continue;M_.evGot=s;
    if(kind===1)shockwave({pos:V(num(x,-HALF,HALF),0,num(z,-HALF,HALF))});
    else{const f=V(num(x,-60,60),num(y,0,20),num(z,-60,60));enemyShot(f,V(num(dx,-1,1),num(dy,-1,1),num(dz,-1,1)),num(sp,1,120),num(dmg,0,200),num(size,.05,.3,.07),[boltMat,orbMat,rocketMat][mi]||boltMat,num(boom,0,6));puff(f,0xffa040,.5,.08,V());if(Math.random()<.5)farShot(0,f)}
  }
}
function stepGhost(e,dt){
  const k=1-Math.exp(-dt*12),lk=1-Math.exp(-dt*12),ox=e.pos.x,oz=e.pos.z;
  const dx=e.to.x-ox,dz=e.to.z-oz;
  e.pos.x+=dx*k;e.pos.z+=dz*k;e.m.rotation.y=angLerp(e.m.rotation.y,e.ry,k);
  if(e.type==='drone'){e.pos.y+=(e.to.y-e.pos.y)*k;for(const r of e.m.userData.rot)r.rotation.y+=dt*42;return}
  const realSpd=dt>0?Math.hypot(e.pos.x-ox,e.pos.z-oz)/dt:0,mv=realSpd>.25;
  if(e.m.userData&&e.m.userData.isGlb){
    setGlbAnim(e.m,mv?(realSpd>4.1?'Run':'Walk'):'Idle',dt);
    if(e.laser){const who=e.fl&&(net.slots||[])[e.fl-1],a=who&&who!==myPeer()?M_.av.get(who):null,to=a?V(a.pos.x,a.pos.y+1.2,a.pos.z):V(player.pos.x,player.y+1.2,player.pos.z);
      e.laser.visible=!!e.fl;if(e.fl){const from=V(e.pos.x,1.27,e.pos.z);e.laser.position.lerpVectors(from,to,.5);e.laser.lookAt(to);e.laser.scale.set(.012,.012,from.distanceTo(to))}}
    return;
  }
  if(mv)e.phase+=realSpd*dt*(e.boss?1.25:2.0);
  const amp=clamp(realSpd/(e.T.spd+.01),0,1)*(e.boss?.42:.68),u=e.m.userData,sw=mv?Math.sin(e.phase)*amp:0;
  u.legs[0].rotation.x=lerp(u.legs[0].rotation.x,sw,lk);u.legs[1].rotation.x=lerp(u.legs[1].rotation.x,-sw,lk);
  if(e.boss){u.core.scale.setScalar(.3+Math.sin(time*6)*.05+(e.fl?.18:0));return}
  u.knees[0].rotation.x=lerp(u.knees[0].rotation.x,mv?Math.max(0,Math.cos(e.phase))*amp*1.4:0,lk);
  u.knees[1].rotation.x=lerp(u.knees[1].rotation.x,mv?Math.max(0,-Math.cos(e.phase))*amp*1.4:0,lk);
  if(e.laser){const who=e.fl&&(net.slots||[])[e.fl-1],a=who&&who!==myPeer()?M_.av.get(who):null,to=a?V(a.pos.x,a.pos.y+1.2,a.pos.z):V(player.pos.x,player.y+1.2,player.pos.z);
    e.laser.visible=!!e.fl;if(e.fl){const from=V(e.pos.x,1.27,e.pos.z);e.laser.position.lerpVectors(from,to,.5);e.laser.lookAt(to);e.laser.scale.set(.012,.012,from.distanceTo(to))}}
}

/* --- going down and coming back --- */
function netDown(){
  net.down=isDmMode(net.mode)?3:8;firing=aiming=false;player.reloading=0;player.slideT=0;player.crouchTog=false;
  if(isDmMode(net.mode)){const k=M_.lastHit;if(k){M_.by[k]=(M_.by[k]||0)+1;killFeed(nameOf(k),'KILL',save.name||'YOU',false,'die')}else killFeed('BOOM','FRAG',save.name||'YOU',false,'die');M_.lastHit=null}
  message(isDmMode(net.mode)?'ELIMINATED':'YOU ARE DOWN','#ff5040',net.down);publish();
}
function netRespawnTick(dt){
  net.prot=Math.max(0,net.prot-dt);
  if(net.down>0){net.down-=dt;if(net.down<=0){net.down=0;net.prot=2;M_.lastHit=null;player.hp=player.max;player.ammo=WEAPONS.map(w=>w.mag);player.reloading=0;
    if(isDmMode(net.mode)){player.frags=2;spawnSelf()}else{const mate=avatars().find(a=>a.al);if(mate){player.pos.set(mate.pos.x,0,mate.pos.z);prevPos.copy(player.pos)}player.y=0}}}
}

/* --- scores and the end of a match --- */
function scores(){
  const me=myPeer(),rows=[{peer:me,name:save.name,me:true,by:M_.by,al:net.down<=0,hp:player.hp,max:player.max,deaths:0,kills:0}];
  if(!M_.kfBy)M_.kfBy={};
  for(const a of M_.av.values()){
    const by={};
    for(const x of list(a.d&&a.d.by)){
      const[k,v]=list(x);if(typeof k!=='string')continue;
      const n=num(v,0,999);by[k]=n;
      const pk=a.peer+'>'+k;
      if(net.live&&isDmMode(net.mode)&&M_.kfBy[pk]!==undefined&&n>M_.kfBy[pk]){
        killFeed(nameOf(k),k===me?(WSHORT[player.weapon]||'AR'):'DM',a.name,false,k===me?'me':'');
        if(k===me){save.career.kills=(save.career.kills||0)+1;dailyEvent('kills',1);onComboKill()}
      }
      M_.kfBy[pk]=n;
    }
    rows.push({peer:a.peer,name:a.name,by,al:a.al,hp:a.hp,max:a.max,gone:a.gone,deaths:0,kills:0});
  }
  for(const r of rows){r.deaths=Object.values(r.by).reduce((s,v)=>s+v,0);for(const o of rows)if(o!==r)r.kills+=o.by[r.peer]||0}
  return rows.sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
}
let boardKey='';
function board(){
  const rows=scores(),dm=isDmMode(net.mode),left=Math.max(0,DM_TIME-Math.round(M_.t));
  const lines=rows.filter(r=>!r.gone).map(r=>[(net.mode==='tdm'?(teamOf(r.peer)===0?'[C] ':'[R] '):'')+r.name,dm?String(r.kills):r.al?Math.ceil(r.hp)+' HP':'DOWN',(r.me?'me':'')+(r.al?'':' out')]);
  if(net.mode==='tdm'){const t0=rows.filter(r=>teamOf(r.peer)===0).reduce((s,r)=>s+r.kills,0),t1=rows.filter(r=>teamOf(r.peer)===1).reduce((s,r)=>s+r.kills,0);lines.unshift(['CYAN '+t0,'RED '+t1,''])}
  if(dm)lines.unshift(['TIME',Math.floor(left/60)+':'+String(left%60).padStart(2,'0'),'']);
  if(M_.hostGone>3)lines.unshift(['WAITING FOR HOST','','out']);
  const key=JSON.stringify(lines);if(key===boardKey&&$('mpBoard').childElementCount)return;boardKey=key;
  $('mpBoard').replaceChildren(...lines.map(([a,b,c])=>{const d=document.createElement('div');d.className=c;const x=document.createElement('span'),y=document.createElement('span');x.textContent=a;y.textContent=b;d.append(x,y);return d}));
}
function dmEnd(){
  if(M_.over)return;M_.over=true;const rows=scores(),mine=rows.findIndex(r=>r.me),top=rows[0];
  state='end';releasePointer();firing=false;net.menu=false;
  const myTeam=teamOf(myPeer()),t0=rows.filter(r=>teamOf(r.peer)===0).reduce((s,r)=>s+r.kills,0),t1=rows.filter(r=>teamOf(r.peer)===1).reduce((s,r)=>s+r.kills,0);
  const won=net.mode==='tdm'?(myTeam===0?t0>=t1:t1>=t0):(top.kills===rows[mine].kills);
  save.career.matches=(save.career.matches||0)+1;save.career.deaths=(save.career.deaths||0)+(rows[mine].deaths||0);if(won){save.career.wins=(save.career.wins||0)+1;dailyEvent('wins',1)}persist();if(window.renderCareer)window.renderCareer();if(window.pushLeaderboard)window.pushLeaderboard();
  const mvp=$('mvpCard');if(mvp&&top){mvp.classList.add('on');$('mvpName').textContent=top.name;$('mvpStat').textContent=`${top.kills} K · ${top.deaths} D · ${(top.kills/Math.max(1,top.deaths)).toFixed(1)} KD`}
  $('eTitle').textContent=net.mode==='tdm'?(won?'TEAM VICTORY':'TEAM DEFEAT'):(won?'YOU WIN':top.name+' WINS');
  $('eText').textContent=rows.map((r,i)=>`${i+1}. ${r.name}: ${r.kills} kills, ${r.deaths} deaths`).join('   ');
  $('end').classList.toggle('lose',!won);[...$('stars').children].forEach(e=>e.className='');
  const vals=[['KILLS',rows[mine].kills],['DEATHS',rows[mine].deaths],['PLACE',mine+1]];
  $('stats').replaceChildren(...vals.map(v=>{const d=document.createElement('div'),b=document.createElement('b'),s=document.createElement('small');b.textContent=v[1];s.textContent=v[0];d.append(b,s);return d}));
  endButtons();show('end');
}
function endButtons(){$('bNext').textContent='BACK TO SQUAD';$('bNext').onclick=toSquad;$('bShop2').style.display='none'}
function netFinish(win){ // co-op level over (credits are already paid by finish)
  M_.over=true;if(net.host){net.stage='e';M_.wn=win?1:0;if(win)net.lv=Math.min(100,level+1);publish()}
  if(!win)$('eText').textContent=`The whole squad went down on level ${level}. You keep your credits.`;
  endButtons();
}

/* --- once per frame --- */
function netTick(dt){
  if(!net.room||!net.game){if($('mp').classList.contains('on'))mpRender();return}
  const h=net.host?null:hostPeer();
  if(!net.host){
    if(!h){
      const now=performance.now();
      M_.lost=M_.lost||now;
      M_.hostGone=(now-M_.lost)/1000;
      if(M_.hostGone>1.5&&now-(M_.lastWho||0)>2500){M_.lastWho=now;if(window.askNetWho)window.askNetWho()}
      if(M_.hostGone>(net.live?22:14)){toMenu();openMulti('The host left that game.');return}
    }
    else{const d=h.presence;M_.lost=0;
      if(d.st!=='p'||d.clk!==M_.clk){M_.clk=d.clk;M_.clkAt=performance.now()}M_.hostGone=(performance.now()-M_.clkAt)/1000;net.mode=['dm','tdm'].includes(d.md)?d.md:'co';net.wr=WR_INFO[d.wr]?d.wr:'all';net.lv=Math.round(num(d.lv,1,100,1));net.df=DIFF[d.df]?d.df:'normal';
      const m=num(d.m,0,1e9);
      if(d.st==='p'&&m&&m!==net.match){
        if(members().filter(p=>p.presence.m===m).length<MAXP)startMatch({m,mode:net.mode,wr:net.wr,lv:net.lv,df:net.df})}
      else if(net.live&&!M_.over&&m===net.match){
        if(isDmMode(net.mode)){M_.t=num(d.clk,0,9999);if(d.st!=='p'){syncAvatars();dmEnd()}}
        else if(d.st!=='p')finish(!!d.wn);
        else{M_.t=num(d.clk,0,9999);mirrorHost(d)}
      }
    }
  }
  if(net.live){
    if($('hudMic'))$('hudMic').classList.toggle('show',state==='play');
    if(state==='play'){
      syncAvatars();stepAvatars(dt);
      if(net.host){M_.t+=dt;
        if(state==='play'&&net.mode==='co'){applyGuestDamage();if(state==='play'&&net.down>0&&avatars().every(a=>!a.al))finish(false)}
        else if(state==='play'&&(M_.t>=DM_TIME||scores()[0].kills>=DM_GOAL)){net.stage='e';dmEnd();publish()}}
      if(state==='play')board();
    }
  }else if($('mp').classList.contains('on'))mpRender();
  M_.send-=dt;if(M_.send<=0){M_.send=(net.live&&state==='play')?.1:1.0;publish()}
}

/* --- the multiplayer screen --- */
let mpKey='';
function openMulti(note){initAudio();net.note=note||'';mpKey='';$('mpName').value=save.name;show('mp');mpRender()}
function mpRender(){
  const on=!!net.room,inGame=!!net.game,me=myPeer();
  const games=on&&!inGame?others().filter(p=>p.presence.h===1&&typeof p.presence.g==='string').map(p=>{const d=p.presence;return{code:txt(d.g),name:txt(d.n),mode:d.md==='tdm'?'TEAM 2v2':d.md==='dm'?'DEATHMATCH':'CO-OP',playing:d.st==='p',n:others().filter(o=>o.presence.g===d.g).length}}):[];
  const squad=inGame?[{name:save.name,op:OPS.indexOf(myOp()),host:net.host,me:true},...members().map(p=>({name:txt(p.presence.n),op:Math.round(num(p.presence.op,0,OPS.length-1)),host:p.presence.h===1}))]:[];
  const key=JSON.stringify([net.status,net.transport,inGame,net.host,net.mode,net.wr,net.lv,net.note,games,squad]);if(key===mpKey)return;mpKey=key;
  const tagTxt=net.status==='wait'?'CONNECTING…':net.transport==='online'?'ONLINE':net.transport==='local'?'LOCAL TABS':net.transport==='claude'?'LIVE ROOM':'OFFLINE';
  const tagCls=net.status==='wait'?'wait':net.transport==='online'||net.transport==='claude'?'online':'local';
  const mc=$('mNetChip'),mt=$('mNetTag');if(mc&&mt){mc.className='chip net '+tagCls;mt.textContent=net.status==='wait'?'SYNC…':net.transport==='online'||net.transport==='claude'?'ONLINE':'LOCAL'}
  $('mpFind').style.display=on&&!inGame?'':'none';$('mpSquad').style.display=inGame?'':'none';
  $('mpModeTag').textContent=tagTxt;$('mpModeTag').className=tagCls;
  $('mpTitle').textContent=inGame?(net.mode==='tdm'?'TEAM 2v2':net.mode==='dm'?'DEATHMATCH':'CO-OP')+' · '+net.game:'MULTIPLAYER';
  $('mpStatus').textContent=net.status==='wait'?'Connecting online…':!on?'Offline. Reconnecting…'
    :inGame?(net.host?'Friends with this game open will see it under Open Games. Keep this window open while you play.':'Waiting for the host to start.')
    :net.note||(net.transport==='local'?'No internet connection — using same-browser tabs mode.':'Up to 4 players. Send the game files to friends and play online from anywhere.');
  const row=(a,b)=>{const d=document.createElement('div'),s=document.createElement('span');s.textContent=a;d.append(s);if(b)d.append(b);return d};
  $('mpGames').replaceChildren(...(games.length?games.map(g=>{const b=document.createElement('button');b.textContent=g.n>=MAXP?'FULL':'JOIN';b.disabled=g.n>=MAXP;b.onclick=()=>joinGame(g.code);return row(`${g.name} · ${g.mode} · ${g.n}/${MAXP}${g.playing?' · IN PROGRESS':''}`,b)}):[row('No open games yet.')]));
  $('mpPlayers').replaceChildren(...squad.map(p=>{const tag=document.createElement('small');tag.textContent=[p.host?'HOST':'',p.me?'YOU':''].filter(Boolean).join(' · ');return row(p.name+' · '+OPS[p.op].name,tag)}));
  $('mpPick').style.display=net.host?'':'none';$('mpStart').style.display=net.host?'':'none';
  const br=$('bMpRule');if(br){br.style.display=inGame?'':'none';br.disabled=!net.host;br.textContent='GUNS: '+(WR_INFO[net.wr]?WR_INFO[net.wr].lbl:'ALL GUNS');br.classList.toggle('special',net.wr!=='all')}
  $('mpMap').textContent=isDmMode(net.mode)?'MAP: '+SECTORS[Math.floor((net.lv-1)/10)][0]:'LEVEL '+net.lv+(net.lv%10===0?' · BOSS':'')+' · '+net.df.toUpperCase();
  $('mpStart').disabled=squad.length<2||squad.length>MAXP;$('mpStart').textContent=squad.length<2?'WAITING FOR PLAYERS':'START MATCH';
}
function stepPick(dir){if(!net.host)return;
  if(isDmMode(net.mode))net.lv=((Math.floor((net.lv-1)/10)+dir+10)%10)*10+1;else net.lv=clamp(net.lv+dir,1,save.all?100:save.unlocked);
  buildArena(net.lv);mpKey='';mpRender()}
$('bMulti').onclick=()=>openMulti();
$('mpName').oninput=e=>{save.name=txt(e.target.value);persist()};
$('mpName').onkeydown=e=>e.stopPropagation();
$('bHostDm').onclick=()=>hostGame('dm');if($('bHostTdm'))$('bHostTdm').onclick=()=>hostGame('tdm');$('bHostCo').onclick=()=>hostGame('co');
if($('ammo'))$('ammo').addEventListener('click',()=>{if(state==='play'&&!aiming&&player.reloading<=0){player.inspectT=1.85;play('dry',.35,{rate:1.25})}});

/* --- Daily Missions & Login Streak Rewards --- */
const todayStr=()=>new Date().toISOString().slice(0,10);
const MIS_DEF=[['kills','ELIMINATE 20 ENEMIES',20,250],['heads','LAND 6 HEADSHOTS',6,300],['wins','WIN 2 MATCHES / LEVELS',2,400]];
function ensureDaily(){
  const td=todayStr();
  if(!save.daily||save.daily.date!==td){
    const prev=save.daily&&save.daily.date,yest=new Date(Date.now()-86400000).toISOString().slice(0,10);
    const st=prev===yest?((save.daily.streak||1)%7)+1:1;
    save.daily={date:td,streak:st,streakClaimed:false,kills:0,heads:0,wins:0,claimed:{}};
    persist();
  }
  return save.daily;
}
function dailyEvent(k,n=1){const d=ensureDaily();d[k]=(d[k]||0)+n;syncMisBadge()}
function syncMisBadge(){
  const d=ensureDaily(),b=$('misBadge');if(!b)return;
  const ready=!d.streakClaimed||MIS_DEF.some(([k,,g])=>(d[k]||0)>=g&&!d.claimed[k]);
  b.classList.toggle('on',ready);
}
function renderMissions(){
  const d=ensureDaily(),sr=$('streakRow'),ml=$('misList'),cb=$('bClaimStreak');
  const rew=[100,150,200,250,300,400,500];
  if(sr)sr.replaceChildren(...rew.map((cr,i)=>{
    const div=document.createElement('div');
    const day=i+1;div.className='stDay'+(day<d.streak||(day===d.streak&&d.streakClaimed)?' done':day===d.streak?' now':'');
    div.innerHTML=`D${day}<b>+${cr}</b>`;return div;
  }));
  if(cb){cb.disabled=!!d.streakClaimed;cb.textContent=d.streakClaimed?'STREAK CLAIMED':'CLAIM DAY '+d.streak+' (+'+rew[d.streak-1]+' CR)'}
  if(ml)ml.replaceChildren(...MIS_DEF.map(([k,lbl,goal,cr])=>{
    const cur=Math.min(goal,d[k]||0),done=cur>=goal,cl=!!d.claimed[k];
    const row=document.createElement('div');row.className='misItem'+(done?' done':'');
    const meta=document.createElement('div');meta.className='misMeta';
    meta.innerHTML=`<b>${lbl}</b><small>${cur}/${goal} · +${cr} CREDITS</small><div class="misBar"><i style="width:${Math.round(cur/goal*100)}%"></i></div>`;
    const btn=document.createElement('button');btn.textContent=cl?'CLAIMED':done?'CLAIM':'PLAY';btn.disabled=cl||!done;
    btn.onclick=()=>{if(!done||cl)return;d.claimed[k]=true;save.cash+=cr;persist();refreshMenu();renderMissions();syncMisBadge();sTone(540,980,.18,.18,'triangle')};
    row.append(meta,btn);return row;
  }));
  syncMisBadge();
}
if($('bClaimStreak'))$('bClaimStreak').onclick=()=>{const d=ensureDaily(),rew=[100,150,200,250,300,400,500];if(d.streakClaimed)return;d.streakClaimed=true;save.cash+=rew[d.streak-1];persist();refreshMenu();renderMissions();sTone(520,1040,.22,.2,'triangle')};
if($('bMissions1'))$('bMissions1').onclick=()=>{renderMissions();show('missions')};
if($('bMisBack'))$('bMisBack').onclick=()=>show('menu');
syncMisBadge();

/* --- Squad Voice Chat (WebRTC P2P Mic via existing MQTT room) --- */
const rtc={stream:null,on:false,pcs:new Map(),auds:new Map()};
const RTC_CFG={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]};
function syncMicUi(){
  for(const id of ['bMic','hudMic']){
    const b=$(id);if(!b)continue;
    b.classList.toggle('on',rtc.on);
    b.textContent=rtc.on?'🎤 MIC ON':'🎤 MIC OFF';
  }
}
function ensurePc(pid){
  if(rtc.pcs.has(pid))return rtc.pcs.get(pid);
  const pc=new RTCPeerConnection(RTC_CFG);rtc.pcs.set(pid,pc);
  if(rtc.stream)for(const t of rtc.stream.getTracks())pc.addTrack(t,rtc.stream);
  pc.onicecandidate=e=>{if(e.candidate&&net.game&&window.sendRtcSig)window.sendRtcSig(net.game,{to:pid,ice:e.candidate})};
  pc.ontrack=e=>{
    let a=rtc.auds.get(pid);if(!a){a=new Audio();a.autoplay=true;rtc.auds.set(pid,a)}
    a.srcObject=e.streams[0];a.play().catch(()=>{});
  };
  return pc;
}
async function toggleMic(){
  if(!net.game){message('JOIN A ROOM FIRST','#ffbe5c',1.5);return}
  if(rtc.on){
    rtc.on=false;if(rtc.stream)rtc.stream.getAudioTracks().forEach(t=>t.enabled=false);syncMicUi();return;
  }
  try{
    if(!rtc.stream)rtc.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    rtc.stream.getAudioTracks().forEach(t=>t.enabled=true);rtc.on=true;syncMicUi();
    for(const p of members()){
      const pc=ensurePc(p.peer);
      if(!pc.getSenders().some(s=>s.track))for(const t of rtc.stream.getTracks())pc.addTrack(t,rtc.stream);
      const off=await pc.createOffer();await pc.setLocalDescription(off);
      if(window.sendRtcSig)window.sendRtcSig(net.game,{to:p.peer,sdp:off});
    }
  }catch(e){rtc.on=false;syncMicUi();message('MIC BLOCKED / UNAVAILABLE','#ff6050',2)}
}
function stopMic(){
  rtc.on=false;
  for(const pc of rtc.pcs.values())try{pc.close()}catch{}rtc.pcs.clear();
  for(const a of rtc.auds.values())try{a.srcObject=null}catch{}rtc.auds.clear();
  if(rtc.stream){rtc.stream.getTracks().forEach(t=>t.stop());rtc.stream=null}
  syncMicUi();
}
window.stopMic=stopMic;
window.onRtcSig=async msg=>{
  if(!msg||!msg.from||!net.game)return;
  const me=myPeer();if(msg.to&&me&&msg.to!==me)return;
  try{
    const pc=ensurePc(msg.from);
    if(msg.sdp){
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      if(msg.sdp.type==='offer'){
        const ans=await pc.createAnswer();await pc.setLocalDescription(ans);
        if(window.sendRtcSig)window.sendRtcSig(net.game,{to:msg.from,sdp:ans});
      }
    }else if(msg.ice){await pc.addIceCandidate(new RTCIceCandidate(msg.ice))}
  }catch{}
};
if($('bMic'))$('bMic').onclick=toggleMic;
if($('hudMic'))$('hudMic').onclick=toggleMic;
$('mpPrev').onclick=()=>stepPick(-1);$('mpNext').onclick=()=>stepPick(1);
if($('bMpRule'))$('bMpRule').onclick=()=>{if(!net.host)return;const ord=['all','sn','sg'];net.wr=ord[(ord.indexOf(net.wr)+1)%ord.length];mpKey='';publish();mpRender()};
$('mpStart').onclick=()=>{if(!net.host||!members().length)return;net.stage='p';startMatch({m:1+(Math.random()*1e8|0),mode:net.mode,wr:net.wr,lv:net.lv,df:net.df});publish()};
$('mpBack').onclick=()=>{if(net.game){netLeave();net.note='';mpKey='';mpRender()}else toMenu()};
connectRoom();

function backdrop(){ // dedicated smooth twilight hangar stage in lobby, live 3D arena in match!
  const inLobby=state==='menu';
  lobbyStage.visible=inLobby;plinth.visible=inLobby;
  world.visible=!inLobby;sky.visible=!inLobby;weather.visible=!inLobby;
  scene.background=(inLobby&&lobbyBgTex)?lobbyBgTex:null;
  renderer.shadowMap.autoUpdate=!inLobby;
}
// Load lightweight AI-generated lobby backdrop & smooth seamless map floor texture
const tl=new THREE.TextureLoader();
tl.load('lobby-bg.jpg?v=14',t=>{t.encoding=THREE.sRGBEncoding;t.minFilter=THREE.LinearFilter;lobbyBgTex=t;fitLobbyBg();if(state==='menu')scene.background=lobbyBgTex});
tl.load('map-floor.jpg?v=14',t=>{
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(18,18);t.encoding=THREE.sRGBEncoding;
  t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  groundArt=t;M.ground.map=t;M.ground.normalMap=null;M.ground.roughnessMap=null;M.ground.aoMap=null;M.ground.roughness=.82;M.ground.metalness=.06;
  GS.art={map:t,n:null,orm:null};GS.proc={map:t,n:null,orm:null};M.ground.needsUpdate=true;
});

const LD_TIPS=[
  'TIP: Sprint + Crouch (C) triggers a fast Tactical Slide!',
  'TIP: Try SNIPER ONLY or SHOTGUN RUSH inside Multiplayer rooms!',
  'TIP: Chain kills within 4.8s for DOUBLE / TRIPLE / GODLIKE combos!',
  'TIP: Tap 🔇 in chat to mute spammers instantly.',
  'TIP: Drag any friend into your squad from the online bar!'
];
let ldDone=false;
function setLoad(pct,label){
  const b=$('ldBar'),p=$('ldPct'),s=$('ldStage');
  if(b)b.style.width=clamp(pct,0,100)+'%';
  if(p)p.textContent=Math.round(clamp(pct,0,100))+'%';
  if(s&&label)s.textContent=label;
}
function hideLoad(){
  if(ldDone)return;ldDone=true;setLoad(100,'READY FOR DEPLOYMENT');
  const el=$('loadScreen');if(el){setTimeout(()=>{el.classList.add('hide');setTimeout(()=>el.remove(),550)},260)}
}
if($('ldTip'))$('ldTip').textContent=LD_TIPS[Math.floor(Math.random()*LD_TIPS.length)];
setLoad(38,'BUILDING SQUAD HANGAR…');
resize();cfg=config(1);setLoad(68,'LOADING OPERATORS & MAPS…');toMenu();setLoad(88,'SYNCING AUDIO & NETWORK…');requestAnimationFrame(frame);
setTimeout(()=>setLoad(96,'FINALIZING…'),520);
setTimeout(hideLoad,1350);
// Also hide smoothly sooner if textures finish early (after min polish frame)
setTimeout(()=>{if(lobbyBgTex)hideLoad()},950);
// keep progress if the page is updated while open
window.claude?.hot?.snapshot(()=>save);
const restore=d=>{if(d&&d.unlocked){Object.assign(save,d);save.up=Object.assign({dmg:0,hp:0,reload:0},save.up);save.set=Object.assign({sens:1,ads:1,touch:1,invert:false,master:.8,guns:1,fxv:1,mute:false,fixedStick:false,opacity:1},save.set);save.layout=save.layout||{};persist();if(state==='menu')toMenu()}};
if(window.claude?.hot?.ready)window.claude.hot.ready(restore);else restore(window.claude?.hot?.data);
;
