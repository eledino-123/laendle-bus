// Mäder-Fahrt: Spielablauf
import * as T from 'three';
import {D,X0,Z0,X1,Z1,sin,cos,abs,min,max,hypot,PI,floor,sign,atan2,clamp,mobile,ground,nx,nz,adj,at,road,onRoad,surf,hit,put,zufall} from './basis.js';
import {R,scene,cam,sun,head,g,Q,U,ZEIT,STUFEN,setZeit,groesse,zeichne,bereit,additiv,innenL} from './grafik.js';
import {strome,halme,lampenNah,baumbilder,neuBauen} from './welt.js';
import {ADR,ORTE,tuer,eigen,stil} from './haus.js';
import {CARS,laden,parkStrom,auto,verkehrsauto,lichter,instrumente} from './autos.js';
const $=s=>document.querySelector(s),rnd=zufall(42),warte=()=>new Promise(r=>setTimeout(r,0));let auto_=true;
try{const v=localStorage.getItem('maeder-grafik');if(v!=null){g.stufe=clamp(+v||0,0,2);auto_=false}}catch{}
const me={x:0,z:0,y:0,a:0,v:0,st:0,car:null,k:CARS[0],pitch:0,roll:0};
function setCar(i){if(me.car)scene.remove(me.car);me.k=CARS[i];me.car=auto(me.k);scene.add(me.car);save.car=i;startA=null}
let time=2,rain=true;
function light(){setZeit(time,rain);$('#bz').textContent=ZEIT[time].n;$('#br').textContent=rain?'Trocken':'Regen';document.querySelectorAll('#zeit button').forEach((b,i)=>b.setAttribute('aria-pressed',i==time));$('#sr').setAttribute('aria-pressed',rain);$('#sr').textContent=rain?'Regen an':'Regen aus';rainO.visible=rain}
function quali(){$('#gq').textContent='Grafik: '+STUFEN[g.stufe].n;$('#bq').textContent=STUFEN[g.stufe].n}
// Regen: Striche rund um die Kamera, von Lampen und Scheinwerfern aufgehellt
const rainN=mobile?1500:5200,rainG=new T.BufferGeometry;{const p=[],e=[];for(let i=0;i<rainN;i++){const x=Math.random()*36-18,y=Math.random()*16,z=Math.random()*36-18;p.push(x,y,z,x,y,z);e.push(0,1)}rainG.setAttribute('position',new T.Float32BufferAttribute(p,3));rainG.setAttribute('e',new T.Float32BufferAttribute(e,1))}
const rainU={t:U.zeit,hp:{value:g.head},hd:{value:g.headDir},hi:{value:0},l:{value:.1}},rainO=new T.LineSegments(rainG,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:rainU,
 vertexShader:'attribute float e;uniform float t;varying vec3 w;varying float k;void main(){vec3 p=position;p.y-=t*13.;vec3 c=cameraPosition;p=mod(p-c+vec3(18.,8.,18.),vec3(36.,16.,36.))-vec3(18.,8.,18.)+c;p+=e*vec3(.03,.42,.012);w=p;k=smoothstep(18.,8.,distance(p,c))*smoothstep(.6,2.,distance(p,c));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
 fragmentShader:'varying vec3 w;varying float k;uniform vec3 hp,hd;uniform float hi,l;void main(){vec3 e=w-hp;float d=length(e);float c=smoothstep(.88,.98,dot(e/d,hd))*hi/(1.+d*d*.05);gl_FragColor=vec4(vec3(.75,.82,1.)*l+vec3(1.,.9,.7)*c,k*.5);}'}));rainO.frustumCulled=false;rainO.renderOrder=6;scene.add(rainO);
/* ---------- Spielstand ---------- */
const save={eur:0,own:[0],car:0,done:0};
try{Object.assign(save,JSON.parse(localStorage.getItem('maeder')||'{}'))}catch{}
const store=()=>{try{localStorage.setItem('maeder',JSON.stringify(save))}catch{}};

/* ---------- Wege finden ---------- */
const comp=new Map();{ // größtes zusammenhängendes Netz: nur dort starten, zielen und fahren
  const und=new Map();for(const [a,l]of adj)for(const e of l){put(und,a,e.to);put(und,e.to,a)}
  let c=0,sz=[];for(const s of und.keys()){if(comp.has(s))continue;const q=[s];comp.set(s,c);let n=0;while(q.length){const a=q.pop();n++;for(const b of und.get(a))if(!comp.has(b)){comp.set(b,c);q.push(b)}}sz.push(n);c++}
  var MAIN=sz.indexOf(max(...sz))}
function route(from,to){const d=new Map([[from,0]]),pr=new Map(),q=[[0,from]];
  const push=v=>{let i=q.length;q.push(v);while(i){const p=(i-1)>>1;if(q[p][0]<=v[0])break;q[i]=q[p];i=p}q[i]=v},pop=()=>{const r=q[0],v=q.pop();if(q.length){let i=0;for(;;){let c=i*2+1;if(c>=q.length)break;if(c+1<q.length&&q[c+1][0]<q[c][0])c++;if(q[c][0]>=v[0])break;q[i]=q[c];i=c}q[i]=v}return r};
  while(q.length){const[c,a]=pop();if(a==to){const r=[a];let k=a;while(pr.has(k))r.push(k=pr.get(k));return{r:r.reverse(),c:d.get(to)}}if(c>d.get(a))continue;
    for(const e of adj.get(a)||[]){const n=c+e.L/clamp(e.s.lim,20,100)*50;if(n<(d.get(e.to)??1e9)){d.set(e.to,n);pr.set(e.to,a);push([n,e.to])}}}return null}
const PL=[];const platz=(x,z)=>{let b=null,bd=80;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const r=road(x+i*30,z+j*30,null,60);if(r&&comp.get(r.s.a)==MAIN&&!r.s.w.c.startsWith('motorway')){const d=hypot(r.p[0]-x,r.p[2]-z);if(d<bd){bd=d;b=r}}}return b&&{x:b.p[0],z:b.p[2],y:b.p[1],node:b.t<.5?b.s.a:b.s.b,ox:x,oz:z}};
{ const seen=new Set,add=(n,x,z,w)=>{if(seen.has(n))return;const p=platz(x,z);if(p){seen.add(n);PL.push({n,...p,w})}};
  for(const o of ORTE)add(o.n.replace(/^(Gemeindeamt|Feuerwehr|Volksschule|Öko-Mittelschule|Schulheim) Mäder$/,'$1').replace('ADEG Rainer','ADEG'),o.x,o.z,1);
  for(const[n,x,z]of D.stops)if(n.startsWith('Mäder')||n=='Baggersee'||n=='Kriessern Dorf')add(n.replace(/^Mäder /,'Haltestelle '),x,z)}
let job=null,path=null;
const ring=new T.Group();{const m=additiv({color:0xff5a2a,opacity:.9}),a=new T.Mesh(new T.TorusGeometry(3.6,.05,8,72),m);a.rotation.x=PI/2;a.position.y=.16;const w=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:{t:U.zeit},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float t;void main(){float a=pow(1.-u.y,3.)*(.6+.4*sin(u.x*75.4+t*1.5));gl_FragColor=vec4(1.6,.42,.16,a*.42);}'}),b=new T.Mesh(new T.CylinderGeometry(3.6,3.6,5,64,1,true),w);b.position.y=2.5;ring.add(a,b);ring.traverse(e=>e.renderOrder=4);scene.add(ring)}
const WHO=['Oma Rosi','Lukas','Frau Amann','Familie Ender','Jonas','Miriam','Herr Fend','Selin','Tante Helga'];
function pick(from,lo,hi){const l=PL.filter(p=>{const d=hypot(p.x-from.x,p.z-from.z);return d>lo&&d<hi&&route(near(from),p.node)});return l[floor(Math.random()*l.length)]||PL.find(p=>p!==from)}
function near(p){if(p.node!=null)return p.node;let r=null;for(const f of[30,60]){r=road(p.x,p.z,me.y,f)||road(p.x,p.z,null,f);if(r&&comp.get(r.s.a)==MAIN)break}if(!r)return PL[0].node;const vor=cos(me.a)*(nz(r.s.b)-nz(r.s.a))+sin(me.a)*(nx(r.s.b)-nx(r.s.a))>0;return r.s.w.o||vor?r.s.b:r.s.a}
function newJob(){const a=pick(me,120,900),b=pick(a,350,2400);job={who:WHO[floor(Math.random()*WHO.length)],a,b,st:0,bump:0};goal()}
const ziel=()=>heimweg?heim.p:job.st?job.b:job.a;
function goal(){const p=ziel();ring.position.set(p.x,p.y,p.z);path=null;reroute();$('#job b').textContent=heimweg?`Zu ${heim.a.str} ${heim.a.nr}`:job.st?`Ziel: ${job.b.n}`:`${job.who} abholen`}
function reroute(){const p=ziel();path=route(near(me),p.node)}
let mt;function msg(t){const m=$('#msg');m.textContent=t;m.classList.add('on');clearTimeout(mt);mt=setTimeout(()=>m.classList.remove('on'),2600)}

/* ---------- Verkehr ---------- */
const cars=[];function verkehrStart(){const cols=[0xdddddd,0x35383d,0x7d8a94,0x2d5c86,0x8c2f2c,0x496b50,0xe9e4d6];
  const es=[...adj].filter(([a])=>comp.get(a)==MAIN).flatMap(([,l])=>l).filter(e=>e.L>12&&!['service','living_street'].includes(e.s.w.c));
  for(let i=0;i<(mobile?22:38);i++){const e=es[floor(rnd()*es.length)],c=verkehrsauto(CARS[i%5==4?2:i%2],i%5==4?0xe0a800:cols[i%7]);scene.add(c);cars.push({e,from:e.f?e.s.a:e.s.b,d:rnd()*e.L,v:8,m:c,x:1e6,z:1e6,a:null,r:i%5==4?2.6:1.5,long:i%5==4})}}
function traffic(dt){for(const c of cars){let lim=min(c.e.s.lim,90)/3.6*.9;
  const fx=sin(c.a||0),fz=cos(c.a||0);for(const o of[me,...cars]){if(o===c)continue;const dx=o.x-c.x,dz=o.z-c.z;if(abs(dx)>30||abs(dz)>30||abs((o.y??0)-(c.y??0))>3)continue;const f=dx*fx+dz*fz,s=abs(dx*fz-dz*fx),same=o===me||cos((o.a||0)-(c.a||0))>.3;if(f>0&&f<8+c.v*1.1+(c.long?4:0)&&s<1.9&&same)lim=min(lim,max(0,(f-7-(c.long?4:0))*.7))}
  const nxl=adj.get(c.e.to);if(c.e.L-c.d<14&&nxl&&nxl.length>2)lim=min(lim,6);
  // festgefahrene Autos neu einsetzen, wenn sie außer Sicht sind
  c.stuck=c.v<.3?(c.stuck||0)+dt:0;
  c.v+=clamp(lim-c.v,-8*dt,2.5*dt);c.d+=c.v*dt;
  while(c.d>c.e.L){c.d-=c.e.L;const a=c.e.to,prev=c.from;let l=(adj.get(a)||[]).filter(e=>e.to!=prev);const big=l.filter(e=>e.s.w.c!='service');if(big.length)l=big;if(!l.length)l=adj.get(a)||[];if(!l.length||c.stuck>12){respawn(c);break}c.from=a;c.e=l[floor(Math.random()*l.length)]}
  if(c.stuck>12&&hypot(c.x-me.x,c.z-me.z)>150||c.stuck>6&&hypot(c.x-me.x,c.z-me.z)<14&&abs(me.v)<1.5)respawn(c);
  const s=c.e.s,t=clamp(c.d/c.e.L,0,1),p=at(c.from,c.e.to,t,s.w),dx=(nx(c.e.to)-nx(c.from))/c.e.L,dz=(nz(c.e.to)-nz(c.from))/c.e.L,o=s.w.o?0:s.w.w*.24,tx=p[0]-dz*o,tz=p[2]+dx*o,ta=atan2(dx,dz);
  if(c.a==null||hypot(tx-c.x,tz-c.z)>15){c.x=tx;c.z=tz;c.a=ta}else{const k=min(1,dt*(2+c.v*.6));c.x+=(tx-c.x)*k;c.z+=(tz-c.z)*k;let q=ta-c.a;q=atan2(sin(q),cos(q));c.a+=q*min(1,dt*5)}
  c.y=p[1];const vis=hypot(c.x-me.x,c.z-me.z)<900;c.m.visible=vis;if(vis){c.m.position.set(c.x,c.y+.13,c.z);c.m.rotation.y=c.a;lichter(c.m,(cam.position.x-c.x)*sin(c.a)+(cam.position.z-c.z)*cos(c.a)>0)}}}
function respawn(c){const k=[...adj.keys()].filter(a=>comp.get(a)==MAIN&&hypot(nx(a)-me.x,nz(a)-me.z)>250),a=k[floor(Math.random()*k.length)];c.from=a;c.e=adj.get(a)[0];c.d=0;c.a=null;c.stuck=0;c.v=5}

/* ---------- Ton ---------- */
let au=null;function sound(){if(au){au.on=!au.on;au.c[au.on?'resume':'suspend']();$('#bt').textContent=au.on?'Ton aus':'Ton an';return}
  try{const c=new AudioContext,o=c.createOscillator(),o2=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain(),h=c.createOscillator(),hg=c.createGain();o.type='sawtooth';o2.type='square';f.type='lowpass';f.frequency.value=320;g.gain.value=.05;o.connect(f);o2.connect(f);f.connect(g);g.connect(c.destination);h.type='square';h.frequency.value=410;hg.gain.value=0;h.connect(hg);hg.connect(c.destination);o.start();o2.start();h.start();au={c,o,o2,g,hg,f,on:true};$('#bt').textContent='Ton aus'}catch{}}
function horn(){if(au)au.hg.gain.setTargetAtTime(.05,au.c.currentTime,.01),au.hg.gain.setTargetAtTime(0,au.c.currentTime+.35,.03)}

/* ---------- Karte ---------- */
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c},poly=(q,f,p)=>{q.moveTo(...f(p[0],p[1]));for(let i=2;i<p.length;i+=2)q.lineTo(...f(p[i],p[i+1]));q.closePath()};
const mapC=canvas(2000,2000*(Z1-Z0)/(X1-X0)|0,(g,W)=>{const k=W/(X1-X0),f=(x,z)=>[(x-X0)*k,(z-Z0)*k];g.fillStyle='#141a22';g.fillRect(0,0,W,W);
  for(const[t,p]of D.areas)if(t=='w'){g.beginPath();poly(g,f,p);g.fillStyle='#1a2720';g.fill()}
  g.fillStyle=g.strokeStyle='#16384a';for(const rs of D.water){g.beginPath();rs.forEach(p=>poly(g,f,p));g.fill('evenodd')}
  g.fillStyle='#39414c';for(const b of D.buildings){g.beginPath();poly(g,f,b.p);g.fill()}
  g.lineCap=g.lineJoin='round';for(const pass of[0,1])for(const w of D.ways){if(!w.d&&pass==0)continue;g.beginPath();w.p.forEach((n,i)=>g[i?'lineTo':'moveTo'](...f(nx(n),nz(n))));const mw=w.c.startsWith('motorway'),q=w.d?max(3.4,w.w*k*1.1):1;g.lineWidth=pass?q:q+2;g.strokeStyle=pass?(w.d?(mw?'#5f7fa8':w.w>6?'#b9a06a':'#6d7682'):'#3a4038'):'#0c1016';g.stroke()}
  if(D.border.length){g.beginPath();poly(g,f,D.border);g.strokeStyle='#4f8fd6';g.setLineDash([14,9]);g.lineWidth=3;g.stroke();g.setLineDash([])}});
const MK=2000/(X1-X0);
function drawMap(g,W,HH,cx,cz,s,rot,big){g.setTransform(1,0,0,1,0,0);g.fillStyle='#141a22';g.fillRect(0,0,W,HH);g.translate(W/2,HH/2);g.rotate(rot);g.scale(s,s);g.translate(-cx,-cz);g.drawImage(mapC,X0,Z0,X1-X0,Z1-Z0);
  if(path){g.beginPath();path.r.forEach((n,i)=>g[i?'lineTo':'moveTo'](nx(n),nz(n)));g.lineTo(ring.position.x,ring.position.z);g.strokeStyle='#ff5a2a';g.lineWidth=(big?5:7)/s;g.lineJoin='round';g.stroke()}
  const dot=(x,z,r,c)=>{g.beginPath();g.arc(x,z,r/s,0,7);g.fillStyle=c;g.fill();g.strokeStyle='#fff';g.lineWidth=3/s;g.stroke()};
  const u=devicePixelRatio>1?2:1;
  if(big){g.textAlign='center';const used=[];for(const p of PL){if(p.n.startsWith('Halte')&&s<.7*u)continue;g.font=`600 ${14*u/s}px "Sofia Sans Condensed",Arial`;const w=g.measureText(p.n).width/2;dot(p.ox,p.oz,4*u,'#0a4a9c');const y=p.oz-10*u/s;if(used.some(q=>abs(q[0]-p.ox)<w+q[2]&&abs(q[1]-y)<17*u/s))continue;used.push([p.ox,y,w]);g.lineWidth=4*u/s;g.strokeStyle='#0b0f15';g.strokeText(p.n,p.ox,y);g.fillStyle='#fff';g.fillText(p.n,p.ox,y)}}
  if(mein){const r=(big?9*u:13)/s;g.save();g.translate(mein.x,mein.z);g.rotate(-rot);g.beginPath();g.moveTo(-r,0);g.lineTo(0,-r*1.1);g.lineTo(r,0);g.lineTo(r*.7,0);g.lineTo(r*.7,r);g.lineTo(-r*.7,r);g.lineTo(-r*.7,0);g.closePath();g.fillStyle='#2fae5a';g.fill();g.strokeStyle='#fff';g.lineWidth=2.5/s;g.stroke();g.restore()}
  if(job)dot(ring.position.x,ring.position.z,big?9*u:10,'#ff5a2a');
  g.save();g.translate(me.x,me.z);g.rotate(-me.a);g.scale((big?1.1*u:1.6)/s,(big?1.1*u:1.6)/s);g.beginPath();g.moveTo(0,11);g.lineTo(8,-8);g.lineTo(0,-4);g.lineTo(-8,-8);g.closePath();g.fillStyle='#0a4a9c';g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.stroke();g.restore()}
const mv={x:0,z:0,s:.4};function bigMap(){const c=$('#map canvas'),r=min(devicePixelRatio,2);c.width=innerWidth*r;c.height=innerHeight*r;drawMap(c.getContext('2d'),c.width,c.height,mv.x,mv.z,mv.s*r,0,1)}
function openMap(o){$('#map').hidden=!o;if(o){mv.x=me.x;mv.z=me.z;mv.s=innerWidth<700?.35:.5;bigMap()}}
{const c=$('#map canvas'),P=new Map;c.onpointerdown=e=>{P.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId)};c.onpointerup=c.onpointercancel=e=>P.delete(e.pointerId);
 c.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];if(P.size==2){const q=[...P].find(([k])=>k!=e.pointerId)[1];mv.s=clamp(mv.s*hypot(n[0]-q[0],n[1]-q[1])/(hypot(o[0]-q[0],o[1]-q[1])||1),.15,4)}else{mv.x-=(n[0]-o[0])/mv.s;mv.z-=(n[1]-o[1])/mv.s}P.set(e.pointerId,n);bigMap()};
 c.onwheel=e=>{mv.s=clamp(mv.s*Math.exp(-e.deltaY*.0015),.15,4);bigMap()}}

/* ---------- Mein Haus ---------- */
const ag=new Map;ADR.forEach(a=>put(ag,floor(a.x/60)*4096+floor(a.z/60),a));
function hausnr(n){let b=null,bd=34;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const a of ag.get((floor(me.x/60)+i)*4096+floor(me.z/60)+j)||[])if(a.str==n){const d=hypot(a.x-me.x-sin(me.a)*5,a.z-me.z-cos(me.a)*5);if(d<bd){bd=d;b=a}}return b?.nr}
const stift=new T.Group;{const m=new T.MeshBasicMaterial({color:0x38d070}),k=new T.Mesh(new T.ConeGeometry(.55,1.3,4),m);k.rotation.x=PI;k.position.y=.65;const o=new T.Mesh(new T.OctahedronGeometry(.34),new T.MeshBasicMaterial({color:0xffffff}));o.position.y=1.7;stift.add(k,o);stift.visible=false;scene.add(stift)}
/** Ansicht auf ein Haus: von der Eingangsseite */
function hausBlick(a){const b=D.buildings[a.b],t=tuer(b).find(q=>q.a===a)||tuer(b)[0],gr=hypot(b.bb[2]-b.bb[0],b.bb[3]-b.bb[1]),top=max(b.h,...(b.T||[]).map(q=>q[6]=='f'?q[7]:q[6]=='p'?q[9]:q[8]),...(b.st||[]).map(q=>q[0]));let w=t?atan2(t.w.n[0],t.w.n[1]):0,x=b.cx,z=b.cz;
  if(gr>34&&t){x=t.w.a[0]+t.w.tx*t.u;z=t.w.a[1]+t.w.tz*t.u}const r=min(gr,34)*.72+9;
  let be=-1e9;for(const o of[0,.3,-.3,.6,-.6,.9,-.9,1.3,-1.3,1.8,-1.8]){let f=0;for(let q=min(gr,34)*.55;q<r+1;q+=1)if(!hit(x+sin(w+o)*q,z+cos(w+o)*q,.5))f++;f-=abs(o)*3+2.5*baumImWeg(x,z,w+o,min(gr,34)*.5,r);if(f>be){be=f;var wo=w+o}}
  return{x,z,y:b.y,h:top,o:top,w:wo,r,b,dreh:0}}
/** Steht ein Baum im Blick? */
function baumImWeg(x,z,w,r0,r1){const s=sin(w),q=cos(w);let n=0;for(let i=0;i<D.trees.length;i+=8){const dx=D.trees[i]-x,dz=D.trees[i+1]-z,k=D.trees[i+4]||1.5,l=dx*s+dz*q;if(l<r0*.6||l>r1+k+1)continue;if(abs(dx*q-dz*s)<k+1+l*.12)n+=l>r1-4?3:1}return n}
let schau=null,heim=null,mein=null,heimweg=false,wahl=null;
const meinSpeichern=()=>{try{localStorage.setItem('maeder-haus',JSON.stringify(mein?{s:mein.str,o:mein.ort,n:mein.nr,e:eigen.get(mein.b)||{}}:null))}catch{}};
function meinSetzen(a){mein={...a,h:hausBlick(a)};const i=PL.findIndex(p=>p.n=='Zuhause');if(i>=0)PL.splice(i,1);const p=platz(a.x,a.z);if(p)PL.push({n:'Zuhause',...p})}
try{const m=JSON.parse(localStorage.getItem('maeder-haus')||'null'),a=m&&ADR.find(a=>a.str==m.s&&a.ort==m.o&&a.nr==m.n);if(a){if(m.e&&Object.keys(m.e).length)eigen.set(a.b,m.e);meinSetzen(a)}}catch{}
const nrSort=(a,b)=>(parseInt(a.nr)||0)-(parseInt(b.nr)||0)||a.nr.localeCompare(b.nr);
function suchAuf(o){$('#such').hidden=!o;if(o){openMap(false);me.v=0;for(const k in K)K[k]=0;if(!$('#ss').options.length){const l=[...new Map(ADR.map(a=>[a.ort+'|'+a.str,a])).values()].sort((a,b)=>(b.ort=='Mäder')-(a.ort=='Mäder')||a.ort.localeCompare(b.ort)||a.str.localeCompare(b.str,'de'));$('#ss').append(...l.map(a=>new Option(a.ort=='Mäder'?a.str:`${a.str} (${a.ort})`,a.ort+'|'+a.str)))}
    zeigHaus(wahl||mein||ADR.find(a=>a.str=='Alte Schulstraße'&&a.nr=='7')||ADR[0])}else{schau=null;camP=null;if(play)strome(me.x,me.z,true)}$('#start').hidden=o||play;$('#hud').hidden=o||!play}
const nummern=()=>{const[o,s]=$('#ss').value.split('|'),l=ADR.filter(a=>a.ort==o&&a.str==s).sort(nrSort);$('#sn').replaceChildren(...l.map(a=>new Option(a.nr,a.nr)));return l};
function zeigHaus(a){wahl=ADR.find(q=>q.str==a.str&&q.ort==a.ort&&q.nr==a.nr);$('#ss').value=a.ort+'|'+a.str;nummern();$('#sn').value=a.nr;schau=hausBlick(wahl);strome(schau.x,schau.z,true);const ist=mein&&mein.b==wahl.b&&mein.nr==wahl.nr;$('#sm').textContent=ist?'Gemerkt':'Das ist mein Haus';$('#sm').setAttribute('aria-pressed',!!ist);$('#gest').hidden=!ist;farbfelder()}
const FARB={p:['Wand',['#f6f3ea','#f1e6cc','#efd9a0','#e9c49a','#d99a78','#c9d3bd','#b9c9d4','#c4c0b8','#8f9092','#a8433a']],d:['Dach',['#7c4434','#9a5a42','#b5694a','#5a3f35','#4a4a4c','#2f3235','#7d8286','#5f7a66']],l:['Fensterläden',[0,'#4f6b4a','#6a4a34','#7a2f28','#3f5a70','#e8e6df','#33363a']],t:['Fensterrahmen',[0,2,3]],h:['Obergeschoß',[0,1]]};
function farbfelder(){const e=eigen.get(wahl.b)||{};$('#gest').replaceChildren(...Object.entries(FARB).map(([k,[n,l]])=>{const d=document.createElement('div');d.className='fz';const t=document.createElement('span');t.textContent=n;d.append(t,...l.map(v=>{const b=document.createElement('button');if(typeof v=='string'){b.style.background=v;b.setAttribute('aria-label',n+' '+v)}else{b.className='tx';b.textContent=k=='l'?'keine':k=='t'?{0:'weiß',2:'dunkel',3:'Holz'}[v]:v?'Holz':'verputzt'}b.setAttribute('aria-pressed',e[k]===v);b.onclick=()=>{const q={...(eigen.get(wahl.b)||{}),[k]:v};eigen.set(wahl.b,q);neuBauen(D.buildings[wahl.b]);strome(schau.x,schau.z,true);meinSpeichern();farbfelder()};return b}));return d}))}
$('#ss').onchange=()=>zeigHaus(nummern()[0]);$('#sn').onchange=()=>{const[o,s]=$('#ss').value.split('|');zeigHaus({ort:o,str:s,nr:$('#sn').value})};
$('#sx').onclick=()=>suchAuf(false);$('#sh').onclick=$('#bh').onclick=()=>suchAuf(true);
$('#sm').onclick=()=>{meinSetzen(wahl);meinSpeichern();zeigHaus(wahl);garage()};
$('#sf').onclick=()=>{const p=platz(wahl.x,wahl.z);if(!p)return;suchAuf(false);if(!play)$('#go').click();me.x=p.x;me.z=p.z;me.y=p.y;reset();strome(me.x,me.z,true);msg(`${wahl.str} ${wahl.nr}`)};
$('#sr2').onclick=()=>{const p=platz(wahl.x,wahl.z);if(!p)return;suchAuf(false);if(!play)$('#go').click();heim={a:wahl,p,h:hausBlick(wahl)};heimweg=true;goal()};
$('#sl').onclick=()=>{if(schau){schau.frei=1;schau.dreh-=.6}};$('#sr3').onclick=()=>{if(schau){schau.frei=1;schau.dreh+=.6}};

/* ---------- Bedienung ---------- */
const K={};const KM={ArrowUp:'u',KeyW:'u',ArrowDown:'d',KeyS:'d',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',Space:'b'};
let play=false,view=0;
addEventListener('keydown',e=>{if(!play||/SELECT|INPUT/.test(e.target.tagName))return;if(KM[e.code]){K[KM[e.code]]=1;e.preventDefault()}else if(!e.repeat)({KeyC:()=>view=(view+1)%3,KeyM:()=>openMap($('#map').hidden),KeyF:()=>suchAuf(!schau),KeyH:horn,KeyR:reset,Escape:()=>{openMap(false);if(schau)suchAuf(false)}})[e.code]?.()});
addEventListener('keyup',e=>{if(KM[e.code])K[KM[e.code]]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});
document.querySelectorAll('.touch button').forEach(b=>{const k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();K[k]=1;b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=()=>K[k]=0});
document.addEventListener('contextmenu',e=>e.preventDefault());
$('#bk').onclick=()=>view=(view+1)%3;$('#bz').onclick=()=>{time=(time+1)%4;light()};$('#br').onclick=()=>{rain=!rain;light()};$('#bq').onclick=$('#gq').onclick=()=>{g.stufe=(g.stufe+1)%3;auto_=false;try{localStorage.setItem('maeder-grafik',g.stufe)}catch{}groesse(1);strome(me.x,me.z,true);quali()};$('#bt').onclick=sound;$('#mini').onclick=()=>openMap(true);$('#mx').onclick=()=>openMap(false);
$('#sr').onclick=()=>{rain=!rain;light()};$('#q').onclick=()=>$('#info').hidden=false;$('#ix').onclick=()=>$('#info').hidden=true;
$('#bg').onclick=()=>{play=false;me.v=0;$('#hud').hidden=true;$('#start').hidden=false;garage()};
document.querySelectorAll('#hud button').forEach(b=>b.addEventListener('click',()=>b.blur()));
$('#zeit').append(...ZEIT.map((t,i)=>{const b=document.createElement('button');b.textContent=t.n;b.onclick=()=>{time=i;light()};return b}));
function garage(){$('#cars').replaceChildren(...CARS.map((c,i)=>{const b=document.createElement('button'),own=save.own.includes(i),s=document.createElement('small');b.textContent=c.n;s.textContent=own?`${Math.round(c.v*3.6)} km/h`:`${c.e} € kaufen`;b.append(s);b.setAttribute('aria-pressed',save.car==i);
  b.onclick=()=>{if(!own){if(save.eur<c.e){s.textContent=`Noch ${c.e-save.eur} €`;return}save.eur-=c.e;save.own.push(i)}setCar(i);store();light();garage()};return b}));
  $('#go').disabled=false;$('#go').textContent=save.done?`Losfahren (${save.eur} €)`:'Losfahren'}
$('#go').onclick=()=>{play=true;$('#start').hidden=true;$('#hud').hidden=false;camP=null;if(!job){newJob();reset()}document.activeElement.blur()};
/** Zurück auf die nächste Straße, Nase in Richtung Ziel */
function reset(){let r=null;for(const f of[14,30,60]){r=road(me.x,me.z,me.y,f)||road(me.x,me.z,null,f);if(r&&comp.get(r.s.a)==MAIN)break;r=null}
  if(!r){const p=PL[0];r=road(p.x,p.z,null,20)}
  const s=r.s;let to=s.b;if(!s.w.o){if(job){const g=ziel().node,c=(n,l)=>(route(n,g)?.c??1e9)+l;if(c(s.a,r.t*s.L)<c(s.b,(1-r.t)*s.L))to=s.a}else if(cos(me.a)*(nz(s.b)-nz(s.a))+sin(me.a)*(nx(s.b)-nx(s.a))<0)to=s.a}
  const f=to==s.b?s.a:s.b,dx=(nx(to)-nx(f))/s.L,dz=(nz(to)-nz(f))/s.L,o=s.w.o?0:s.w.w*.22;me.x=r.p[0]-dz*o;me.z=r.p[2]+dx*o;me.y=r.p[1];me.a=atan2(dx,dz);me.v=0;me.st=0;camP=null;startA=null;if(job)reroute()}

/* ---------- Fahren ---------- */
function drive(dt){const k=me.k,fwd=k.a,off=!(me.r&&me.r.d<me.r.s.w.w/2+1),vmax=off?min(k.v,13):k.v;
  let a=0;if(K.u)a+=me.v<0?9:fwd*(1-max(0,me.v)/vmax);if(K.d)a-=me.v>.5?9.5:me.v>-6?3:0;if(K.b)a-=sign(me.v)*min(11,abs(me.v)/dt);
  if(me.v>vmax)a-=4;a-=sign(me.v)*min(abs(me.v)/dt,.35+me.v*me.v*.0009);a-=clamp(me.slope||0,-.3,.3)*(abs(me.v)>.4||K.u?6:0);me.v+=a*dt;
  const ms=(rain?.75:1)*clamp(9/(8+abs(me.v)),.07,.62),t=((K.l||0)-(K.r||0))*ms;me.st+=clamp(t-me.st,-2.4*dt,2.4*dt);
  me.a+=me.v*Math.tan(me.st)/(k.l*.62)*dt;me.x+=sin(me.a)*me.v*dt;me.z+=cos(me.a)*me.v*dt;
  const B=12;if(me.x<X0+B||me.x>X1-B||me.z<Z0+B||me.z>Z1-B){me.x=clamp(me.x,X0+B,X1-B);me.z=clamp(me.z,Z0+B,Z1-B);if(abs(me.v)>2)msg('Hier endet die Karte');me.v*=.5}
  const n=k.l>8?[-.38,-.13,.13,.38]:[-.27,.27],r=k.w/2+.05;for(const f of n){const x=me.x+sin(me.a)*k.l*f,z=me.z+cos(me.a)*k.l*f,h=onRoad(x,z,-.2)?null:hit(x,z,r);/* Häuser, die in die Fahrbahn ragen, sperren sie nicht */if(h){const q=min(1,.2/hypot(...h));me.x+=h[0]*q;me.z+=h[1]*q;bump('Haus',h[0],h[1])}
    for(const c of cars){if(c.stuck>2.5||abs(c.x-x)>8||abs(c.z-z)>8||abs(c.y-me.y)>2.5)continue;for(const q of c.long?[-3.6,-1.2,1.2,3.6]:[-1,1]){const dx=x-c.x-sin(c.a)*q,dz=z-c.z-cos(c.a)*q,d=hypot(dx,dz),m=r+(c.long?1.2:.85);if(d<m&&d>.01){me.x+=dx/d*(m-d);me.z+=dz/d*(m-d);c.v=0;bump('Auto',dx,dz)}}}}
  /* Streifen bremst nur, erst frontal prallt man ab */
  function bump(w,hx,hz){const s=me.v<0?-1:1,l=hypot(hx,hz)||1,auf=-(sin(me.a)*hx+cos(me.a)*hz)/l*s;if(window.G?.log)window.G.log.push(w+' '+(me.x|0)+','+(me.z|0)+' '+(me.r?.s.w.n||me.r?.s.w.c));if(auf<=0)return;if(abs(me.v)*auf>3){if(job&&job.st)job.bump++;msg('Rums!')}if(auf<.6){me.v*=1-.3*auf;me.a+=sign(sin(me.a)*hz-cos(me.a)*hx)*-.02*s}else me.v*=-.15}
  const y=surf(me.x,me.z,me.y),l=k.l*.3,yf=surf(me.x+sin(me.a)*l,me.z+cos(me.a)*l,me.y+.3),yb=surf(me.x-sin(me.a)*l,me.z-cos(me.a)*l,me.y+.3);me.slope=(yf-yb)/(2*l);me.y+=(y-me.y)*min(1,dt*14);
  me.pitch+=(-Math.atan(me.slope)-clamp(a,-9,6)*.0035-me.pitch)*min(1,dt*7);me.roll+=(-me.st*me.v*.012-me.roll)*min(1,dt*6)}
/** Wie weit kann die Kamera in Richtung (dx,dz) zurück, ohne in ein Haus zu geraten? */
function clear(dx,dz,d){for(let q=1.5;q<=d;q+=.6)if(hit(me.x+dx*q,me.z+dz*q,.6))return max(2.6,q-.8);return d}
let camP=null,camD=7,startA=null,fov=60;const look=new T.Vector3,want=new T.Vector3,v3=new T.Vector3;
function camera(dt,now){const c=me.car,nar=innerWidth<innerHeight;let f=nar?70:55;cam.clearViewOffset();cam.near=.25;if(schau){const h=schau,q=h.w+(h.frei?h.dreh:sin(now*.00016)*.75),R_=h.r,cx=h.x+sin(q)*R_,cz=h.z+cos(q)*R_;cam.position.set(cx,max(h.y+h.h*.9+2.2,ground(cx,cz)+1.6),cz);look.set(h.x,h.y+h.h*.48,h.z);cam.near=max(.25,R_-min(h.r,33)*.62);cam.fov=nar?60:42;cam.updateProjectionMatrix();cam.lookAt(look);if(nar)cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.24,innerWidth,innerHeight);else cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.15,0,innerWidth,innerHeight);camP=null;return}
  if(!play){const bus=me.k.l>8,R0=(bus?10.5:5.3)*(nar?1.3:1);if(startA==null){let b=-1;for(const o of[.62,-.62,.95,-.95,.4,-.4,2.6,-2.6]){const q=min(...[-.12,0,.12].map(e=>clear(sin(me.a+o+e),cos(me.a+o+e),R0+2)));if(q>b+.4){b=q;startA=o}}}
    const q=me.a+startA+sin(now*.00012)*.10,r=clear(sin(q),cos(q),R0);cam.position.set(me.x+sin(q)*r,me.y+(bus?1.5:.82)+(nar?.5:0),me.z+cos(q)*r);look.set(me.x,me.y+(bus?1.55:.78)-(nar?.95:0),me.z);cam.fov=nar?58:44;cam.updateProjectionMatrix();cam.lookAt(look);if(!nar)cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.16,0,innerWidth,innerHeight);camP=null;return}
  const s=sin(me.a),co=cos(me.a),L=me.k.l,bus=L>8;
  if(view==2){c.updateMatrixWorld(true);cam.position.set(...me.k.auge).applyMatrix4(c.matrixWorld);look.set(bus?-2:-3.4,me.k.auge[1]-(bus?1.6:2.2),30).applyMatrix4(c.matrixWorld);cam.lookAt(look);f=nar?74:54;camP=null}
  else{const sg=me.v<-2?-1:1,d0=(view?8.5:3.4)+L*(view?.8:.52)+abs(me.v)*.045+(nar?1.6:0),cl=clear(-s*sg,-co*sg,d0);const mi=L*.5+(bus?3.4:1.7),eng=max(0,mi-camD);camD=cl<camD?cl:camD+(cl-camD)*min(1,dt*2);const cd=max(camD,mi),h=(view?5:1.12)+(bus?1.9:.55)+(d0-cd)*.3+eng*1.1;want.set(me.x-s*cd*sg,0,me.z-co*cd*sg);want.y=max(me.y,ground(want.x,want.z))+h;if(!camP)camP=want.clone();camP.lerp(want,1-Math.exp(-dt*7));cam.position.copy(camP);look.set(me.x+s*5*sg,me.y+(bus?1.8:1.05),me.z+co*5*sg);cam.lookAt(look);f+=min(9,abs(me.v)*.3)}
  fov+=(f-fov)*min(1,dt*3);if(abs(cam.fov-fov)>.05){cam.fov=fov;cam.updateProjectionMatrix()}}
function resize(){groesse();if(!$('#map').hidden)bigMap()}addEventListener('resize',resize);
let last=performance.now(),tk=0,langsam=0,skala=1,ruhe=0;
function step(dt){me.r=road(me.x,me.z,me.y,14);if($('#map').hidden&&play&&!schau)drive(dt);traffic(dt)}
function szene(el,now){const c=me.car,u=c.userData;g.t+=el;c.position.set(me.x,me.y+.13,me.z);c.rotation.set(-Math.atan(me.slope||0),me.a,0);u.kar.rotation.set((me.pitch+Math.atan(me.slope||0))*.9,0,me.roll*.9);for(const w of u.wh){w.q.rotation.x+=me.v*el/me.k.R;if(w.f>0)w.h.rotation.y=me.st}if(u.lr)u.lr.quaternion.copy(u.lr.userData.q).multiply(qy.setFromAxisAngle(yA,me.st*6));
  const z=ZEIT[time],br=(K.d&&me.v>0)||K.b;u.ml.k.emissiveIntensity=.8+z.lamp*16;u.ml.r.emissiveIntensity=(br?9:.25)+z.lamp*2.2;camera(el,now);
  const s=sin(me.a),q=cos(me.a);g.headDir.set(s,-.055+(me.slope||0),q).normalize();g.head.set(me.x,me.y+(me.k.l>8?.9:.74),me.z).addScaledVector(g.headDir,me.k.l*.5+.12);head.position.copy(g.head);head.position.y+=.5;head.target.position.copy(g.head).addScaledVector(g.headDir,16);head.target.updateMatrixWorld();g.headI=z.lamp;head.intensity=z.lamp*520;g.innen=view==2&&play&&!schau;U.innen.value=g.innen?1:0;
  g.rueck.set(me.x,me.y+.85,me.z).addScaledVector(g.headDir,-me.k.l*.5-.15);g.rueckI=z.lamp*(br?.9:.16);rainU.hi.value=z.lamp*.9;rainU.l.value=[.55,.4,.13,.06][time];
  const m=75*2/sun.shadow.mapSize.x;const tx=schau?schau.x:play?me.x+s*26:me.x,tz=schau?schau.z:play?me.z+q*26:me.z;v3.copy(ZEIT[time].s).normalize();sun.target.position.set(Math.round(tx/m)*m,schau?schau.y:me.y,Math.round(tz/m)*m);sun.position.copy(sun.target.position).addScaledVector(v3,200);
  {const X=schau?schau.x:me.x,Z=schau?schau.z:me.z;strome(X,Z);parkStrom(X,Z,Q().rad)}stift.visible=!!(schau||heimweg||mein);if(stift.visible){const h=schau?schau:heimweg?heim.h:mein.h;stift.position.set(h.x,h.y+h.o+1.5+sin(g.t*2)*.25,h.z);stift.rotation.y=g.t*.8;stift.scale.setScalar(clamp(hypot(h.x-cam.position.x,h.z-cam.position.z)/45,.6,5))}for(const c of cars)c.m.visible=hypot(c.x-me.x,c.z-me.z)<(z.lamp?420:300);if(g.innen){innenL.position.set(.1,me.k.auge[1]+.12,me.k.auge[2]-.1).applyMatrix4(c.matrixWorld);innenL.intensity=[7,8,2.2,1.4][time]}else innenL.intensity=0;halme(cam.position.x+(look.x-cam.position.x)*.5,cam.position.z+(look.z-cam.position.z)*.5);const f=v3.set(look.x-cam.position.x,0,look.z-cam.position.z).normalize();lampenNah(cam.position.x,cam.position.z,f.x,f.z,z.lamp>.2?z.lamp:0)}
const qy=new T.Quaternion,yA=new T.Vector3(0,1,0);
function frame(now){requestAnimationFrame(frame);const roh=(now-last)/1000,el=min(.1,roh);last=now;const n=Math.ceil(el/.034)||1;for(let i=0;i<n;i++)step(el/n);szene(el,now);
  // Zu langsam? Erst Auflösung, dann Stufe senken
  if(auto_&&play&&roh<1&&!document.hidden){langsam+=(roh>.036?1:-1.4)*roh;langsam=max(0,langsam);if((ruhe-=roh)<0&&langsam>2.5){langsam=0;ruhe=4;if(skala>.75){skala-=.15;groesse(skala)}else if(g.stufe){g.stufe--;skala=1;groesse(1);quali()}}}
  ring.visible=play&&!!job&&!schau;
  if(play&&job){const p=ziel(),d=hypot(p.x-me.x,p.z-me.z);if(d<6.5&&abs(me.v)<2){if(heimweg){heimweg=false;msg(mein&&mein.b==heim.a.b?'Daheim!':'Angekommen');goal()}else if(!job.st){job.st=1;job.bump=0;msg(`${job.who} ist eingestiegen`);goal()}else{const e=max(20,Math.round((60+hypot(job.a.x-job.b.x,job.a.z-job.b.z)*.12-job.bump*15)/5)*5);save.eur+=e;save.done++;store();msg(`Danke! +${e} €`);newJob()}}
    if((tk++&7)==0){if(!(tk>>3&7)&&!(path&&path.r.some(n=>hypot(nx(n)-me.x,nz(n)-me.z)<12)))reroute();
      if(path){let bi=0,bd=1e9;path.r.forEach((n,i)=>{const e=hypot(nx(n)-me.x,nz(n)-me.z);if(e<bd){bd=e;bi=i}});if(bi>0&&bd<15)path.r.splice(0,bi)}
      const m=$('#mini canvas');drawMap(m.getContext('2d'),280,280,me.x,me.z,.75,me.a+PI);$('#spd b').textContent=Math.round(abs(me.v)*3.6);
      const r=me.r&&me.r.d<me.r.s.w.w/2+3?me.r.s:null;{const h=r&&hausnr(r.w.n);$('#road').textContent=r?(r.w.n||'Zufahrt')+(h?' '+h:''):'Abseits der Straße'}$('#lim').hidden=!r;if(r)$('#lim').textContent=r.lim;if(view==2)instrumente(me.car.userData.uhr,abs(me.v)*3.6,r?.lim);
      $('#job span').textContent=`${heimweg?'Route zum Haus':job.st?job.who+' fährt mit':job.a.n}, ${d>950?(d/1000).toFixed(1).replace('.',',')+' km':Math.round(d/10)*10+' m'}${d<14&&abs(me.v)>=2?', bitte anhalten':''}`;$('#geld').textContent=save.eur+' €'}}
  if(au&&au.on){const r=45+abs(me.v)%14*5+abs(me.v)*1.2;au.o.frequency.value=r;au.o2.frequency.value=r/2;au.f.frequency.value=K.u?520:280;au.g.gain.value=play?.045:0}
  zeichne()}
// Start
const lade=async(t,f)=>{$('#go').textContent=t;await warte();return f()};
try{await document.fonts.load('800 40px "Sofia Sans Condensed"');await lade('Lädt Modelle …',()=>Promise.all([laden(),bereit()]));verkehrStart();
  {const p=PL.find(p=>p.n=='Pfarrkirche')||PL[0],q=PL.find(p=>p.n=='Gemeindeamt')||p;me.x=q.x;me.z=q.z;me.y=q.y;reset()}
  setCar(save.own.includes(save.car)?save.car:0);groesse(1);await lade('Pflanzt Bäume …',baumbilder);light();quali();await lade('Baut Häuser …',()=>strome(me.x,me.z,true));instrumente(me.car.userData.uhr,0,50);
  await lade('Schaltet Licht ein …',()=>{step(.03);szene(.016,0);zeichne()});garage();$('#blende').classList.add('weg');last=performance.now();requestAnimationFrame(frame)}catch(e){$('#go').textContent='Laden fehlgeschlagen, bitte neu laden';console.error(e)}
if(location.hash=='#test')window.G={log:[],me,K,PL,road,route,surf,ground,hit,D,cars,R,scene,cam,step,g,szene,zeichne,groesse,strome,get job(){return job},get path(){return path},set(o){if('time'in o)time=o.time;if('rain'in o)rain=o.rain;if('view'in o)view=o.view;camP=null;light()},reset,setCar,suchAuf,zeigHaus,ADR,ORTE,get schau(){return schau},get wahl(){return wahl},get mein(){return mein},get heimweg(){return heimweg}};
