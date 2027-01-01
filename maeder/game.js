// Mäder-Fahrt: Ablauf, Kamera, Bedienung
import * as T from 'three';
import {D,X0,Z0,X1,Z1,sin,cos,abs,min,max,hypot,PI,floor,sign,atan2,clamp,mobile,ground,nx,nz,adj,at,road,onRoad,surf,hit,put,zufall} from './basis.js';
import {R,scene,cam,sun,head,g,Q,U,ZEIT,STUFEN,setZeit,groesse,zeichne,zeichneSzene,bereit,additiv,innenL} from './grafik.js';
import {strome,halme,lampenNah,baumbilder,neuBauen} from './welt.js';
import {ADR,ORTE,tuer,eigen,stil} from './haus.js';
import {CARS,laden,parkStrom,auto,verkehrsauto,lichter} from './autos.js';
import {DATEN,neu,halt,fahren} from './fahrwerk.js';
import {cock,haube,cockpitLaden,cockpitBild,cockpitLicht,navBild,AUGE} from './cockpit.js';
import {kSzene,kCam,kRoute,kAuto,kBlick,kZeit,sicht,navRT,naviBild} from './karte3d.js';
import {gSzene,gCam,garageStart,zeigeAuto,garageBild,dreh} from './garage.js';
import {personenLaden,personenBild} from './personen.js';
import {tonStart,tonMotor,hupe,rums,pling,tonUm,tonAn} from './ton.js';
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s),rnd=zufall(42),warte=()=>new Promise(r=>setTimeout(r,0)),winkel=a=>atan2(sin(a),cos(a));let auto_=true;
const lies=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},merke=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
{const v=lies('maeder-grafik',null);if(v!=null){g.stufe=clamp(+v||0,0,2);auto_=false}}
const me=Object.assign(neu(),{car:null,k:CARS[0]}),save=Object.assign({eur:0,own:[0],car:0,done:0,farbe:{}},lies('maeder',{})),store=()=>merke('maeder',save);
const LACK=[0x12409c,0xd99a0c,0x9c1418,0x1c5a34,0x14787c,0xc9ccd0,0x16181c],lackVon=i=>save.farbe[i]??CARS[i].c;
let time=2,rain=true,modus='titel',view=mobile?2:0,frei=null;
function setCar(i){if(me.car){cock.removeFromParent();scene.remove(me.car)}me.k=CARS[i];me.car=auto(me.k,lackVon(i));haube.color.set(lackVon(i));me.car.userData.kar.add(cock);cock.position.set(...[[0,0,0],[0,.03,.1],[.34,.78,4.35]][i]);scene.add(me.car);save.car=i;startA=null;innenAn=null}
function light(){setZeit(time,rain);cockpitLicht(ZEIT[time],time);rainO.visible=rain;druck('#zeit',time);druck('#wetter',rain?1:0)}
const druck=(s,i)=>$$(s+' button').forEach((b,q)=>b.setAttribute('aria-pressed',+(b.dataset.v??q)==i));
function quali(){druck('#guete',g.stufe)}
// Regen: Striche rund um die Kamera, von Lampen und Scheinwerfern aufgehellt
const rainN=mobile?1500:5200,rainG=new T.BufferGeometry;{const p=[],e=[];for(let i=0;i<rainN;i++){const x=Math.random()*36-18,y=Math.random()*16,z=Math.random()*36-18;p.push(x,y,z,x,y,z);e.push(0,1)}rainG.setAttribute('position',new T.Float32BufferAttribute(p,3));rainG.setAttribute('e',new T.Float32BufferAttribute(e,1))}
const rainU={t:U.zeit,hp:{value:g.head},hd:{value:g.headDir},hi:{value:0},l:{value:.1}},rainO=new T.LineSegments(rainG,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:rainU,
 vertexShader:'attribute float e;uniform float t;varying vec3 w;varying float k;void main(){vec3 p=position;p.y-=t*13.;vec3 c=cameraPosition;p=mod(p-c+vec3(18.,8.,18.),vec3(36.,16.,36.))-vec3(18.,8.,18.)+c;p+=e*vec3(.03,.42,.012);w=p;k=smoothstep(18.,8.,distance(p,c))*smoothstep(.6,2.,distance(p,c));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
 fragmentShader:'varying vec3 w;varying float k;uniform vec3 hp,hd;uniform float hi,l;void main(){vec3 e=w-hp;float d=length(e);float c=smoothstep(.88,.98,dot(e/d,hd))*hi/(1.+d*d*.05);gl_FragColor=vec4(vec3(.75,.82,1.)*l+vec3(1.,.9,.7)*c,k*.5);}'}));rainO.frustumCulled=false;rainO.renderOrder=6;scene.add(rainO);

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
const ziel=()=>frei?frei.p:job.st?job.b:job.a;
function goal(){const p=ziel();ring.position.set(p.x,p.y,p.z);path=null;reroute()}
function reroute(){const p=ziel();path=route(near(me),p.node);kRoute(path&&[[me.x,me.z],...path.r.map(n=>[nx(n),nz(n)]),[p.x,p.z]].filter((q,i,l)=>!i||hypot(q[0]-l[i-1][0],q[1]-l[i-1][1])>1))}
/* ---------- Verkehr ---------- */
const cars=[];function verkehrStart(){const cols=[0xdddddd,0x35383d,0x7d8a94,0x2d5c86,0x8c2f2c,0x496b50,0xe9e4d6];
  const es=[...adj].filter(([a])=>comp.get(a)==MAIN).flatMap(([,l])=>l).filter(e=>e.L>12&&!['service','living_street'].includes(e.s.w.c));
  for(let i=0;i<(mobile?22:38);i++){const e=es[floor(rnd()*es.length)],c=verkehrsauto(CARS[i%5==4?2:i%2],i%5==4?0xe0a800:cols[i%7]);scene.add(c);cars.push({e,from:e.f?e.s.a:e.s.b,d:rnd()*e.L,v:8,m:c,x:1e6,z:1e6,a:null,r:i%5==4?2.6:1.5,long:i%5==4})}}
function traffic(dt){for(const c of cars){let lim=min(c.e.s.lim,90)/3.6*.9;if(c.schock>0){c.schock-=dt;lim=0}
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

/* ---------- Minikarte ---------- */
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c},poly=(q,f,p)=>{q.moveTo(...f(p[0],p[1]));for(let i=2;i<p.length;i+=2)q.lineTo(...f(p[i],p[i+1]));q.closePath()};
const mapC=canvas(2000,2000*(Z1-Z0)/(X1-X0)|0,(g,W)=>{const k=W/(X1-X0),f=(x,z)=>[(x-X0)*k,(z-Z0)*k];g.fillStyle='#141a22';g.fillRect(0,0,W,W);
  for(const[t,p]of D.areas)if(t=='w'){g.beginPath();poly(g,f,p);g.fillStyle='#1a2720';g.fill()}
  g.fillStyle=g.strokeStyle='#16384a';for(const rs of D.water){g.beginPath();rs.forEach(p=>poly(g,f,p));g.fill('evenodd')}
  g.fillStyle='#39414c';for(const b of D.buildings){g.beginPath();poly(g,f,b.p);g.fill()}
  g.lineCap=g.lineJoin='round';for(const pass of[0,1])for(const w of D.ways){if(!w.d&&pass==0)continue;g.beginPath();w.p.forEach((n,i)=>g[i?'lineTo':'moveTo'](...f(nx(n),nz(n))));const mw=w.c.startsWith('motorway'),q=w.d?max(3.4,w.w*k*1.1):1;g.lineWidth=pass?q:q+2;g.strokeStyle=pass?(w.d?(mw?'#5f7fa8':w.w>6?'#b9a06a':'#6d7682'):'#3a4038'):'#0c1016';g.stroke()}
  if(D.border.length){g.beginPath();poly(g,f,D.border);g.strokeStyle='#4f8fd6';g.setLineDash([14,9]);g.lineWidth=3;g.stroke();g.setLineDash([])}});
const MK=2000/(X1-X0);
function drawMap(g,W,HH,cx,cz,s,rot){g.setTransform(1,0,0,1,0,0);g.fillStyle='#141a22';g.fillRect(0,0,W,HH);g.translate(W/2,HH/2);g.rotate(rot);g.scale(s,s);g.translate(-cx,-cz);g.drawImage(mapC,X0,Z0,X1-X0,Z1-Z0);
  if(path){g.beginPath();path.r.forEach((n,i)=>g[i?'lineTo':'moveTo'](nx(n),nz(n)));g.lineTo(ring.position.x,ring.position.z);g.strokeStyle='#ff5a2a';g.lineWidth=7/s;g.lineJoin='round';g.stroke()}
  const dot=(x,z,r,c)=>{g.beginPath();g.arc(x,z,r/s,0,7);g.fillStyle=c;g.fill();g.strokeStyle='#fff';g.lineWidth=3/s;g.stroke()};
  if(mein){const r=13/s;g.save();g.translate(mein.x,mein.z);g.rotate(-rot);g.beginPath();g.moveTo(-r,0);g.lineTo(0,-r*1.1);g.lineTo(r,0);g.lineTo(r*.7,0);g.lineTo(r*.7,r);g.lineTo(-r*.7,r);g.lineTo(-r*.7,0);g.closePath();g.fillStyle='#2fae5a';g.fill();g.strokeStyle='#fff';g.lineWidth=2.5/s;g.stroke();g.restore()}
  if(job)dot(ring.position.x,ring.position.z,10,'#ff5a2a');
  g.save();g.translate(me.x,me.z);g.rotate(-me.a);g.scale(1.6/s,1.6/s);g.beginPath();g.moveTo(0,11);g.lineTo(8,-8);g.lineTo(0,-4);g.lineTo(-8,-8);g.closePath();g.fillStyle='#0a4a9c';g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.stroke();g.restore()}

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
let schau=null,heim=null,mein=null,wahl=null;
const meinSpeichern=()=>{try{localStorage.setItem('maeder-haus',JSON.stringify(mein?{s:mein.str,o:mein.ort,n:mein.nr,e:eigen.get(mein.b)||{}}:null))}catch{}};
function meinSetzen(a){mein={...a,h:hausBlick(a)};const i=PL.findIndex(p=>p.n=='Zuhause');if(i>=0)PL.splice(i,1);const p=platz(a.x,a.z);if(p)PL.push({n:'Zuhause',...p})}
try{const m=JSON.parse(localStorage.getItem('maeder-haus')||'null'),a=m&&ADR.find(a=>a.str==m.s&&a.ort==m.o&&a.nr==m.n);if(a){if(m.e&&Object.keys(m.e).length)eigen.set(a.b,m.e);meinSetzen(a)}}catch{}
const nrSort=(a,b)=>(parseInt(a.nr)||0)-(parseInt(b.nr)||0)||a.nr.localeCompare(b.nr);
let vorher='titel';
function suchAuf(o){if(o){vorher=modus=='haus'?vorher:modus=='menu'||modus=='karte'?'fahrt':modus;setze('haus');if(!$('#ss').options.length){const l=[...new Map(ADR.map(a=>[a.ort+'|'+a.str,a])).values()].sort((a,b)=>(b.ort=='Mäder')-(a.ort=='Mäder')||a.ort.localeCompare(b.ort)||a.str.localeCompare(b.str,'de'));$('#ss').append(...l.map(a=>new Option(a.ort=='Mäder'?a.str:`${a.str} (${a.ort})`,a.ort+'|'+a.str)))}
    zeigHaus(wahl||mein||ADR.find(a=>a.str=='Alte Schulstraße'&&a.nr=='7')||ADR[0])}else{schau=null;camP=null;strome(me.x,me.z,true);setze(vorher)}}
const nummern=()=>{const[o,s]=$('#ss').value.split('|'),l=ADR.filter(a=>a.ort==o&&a.str==s).sort(nrSort);$('#sn').replaceChildren(...l.map(a=>new Option(a.nr,a.nr)));return l};
function zeigHaus(a){wahl=ADR.find(q=>q.str==a.str&&q.ort==a.ort&&q.nr==a.nr);$('#ss').value=a.ort+'|'+a.str;nummern();$('#sn').value=a.nr;schau=hausBlick(wahl);strome(schau.x,schau.z,true);const ist=mein&&mein.b==wahl.b&&mein.nr==wahl.nr;$('#sm').textContent=ist?'Gemerkt':'Das ist mein Haus';$('#sm').setAttribute('aria-pressed',!!ist);$('#gest').hidden=!ist;farbfelder()}
const FARB={p:['Wand',['#f6f3ea','#f1e6cc','#efd9a0','#e9c49a','#d99a78','#c9d3bd','#b9c9d4','#c4c0b8','#8f9092','#a8433a']],d:['Dach',['#7c4434','#9a5a42','#b5694a','#5a3f35','#4a4a4c','#2f3235','#7d8286','#5f7a66']],l:['Fensterläden',[0,'#4f6b4a','#6a4a34','#7a2f28','#3f5a70','#e8e6df','#33363a']],t:['Fensterrahmen',[0,2,3]],h:['Obergeschoß',[0,1]]};
function farbfelder(){const e=eigen.get(wahl.b)||{};$('#gest').replaceChildren(...Object.entries(FARB).map(([k,[n,l]])=>{const d=document.createElement('div');d.className='fz';const t=document.createElement('span');t.textContent=n;d.append(t,...l.map(v=>{const b=document.createElement('button');if(typeof v=='string'){b.style.background=v;b.setAttribute('aria-label',n+' '+v)}else{b.className='tx';b.textContent=k=='l'?'keine':k=='t'?{0:'weiß',2:'dunkel',3:'Holz'}[v]:v?'Holz':'verputzt'}b.setAttribute('aria-pressed',e[k]===v);b.onclick=()=>{const q={...(eigen.get(wahl.b)||{}),[k]:v};eigen.set(wahl.b,q);neuBauen(D.buildings[wahl.b]);strome(schau.x,schau.z,true);meinSpeichern();farbfelder()};return b}));return d}))}
$('#ss').onchange=()=>zeigHaus(nummern()[0]);$('#sn').onchange=()=>{const[o,s]=$('#ss').value.split('|');zeigHaus({ort:o,str:s,nr:$('#sn').value})};
$('#sx').onclick=()=>suchAuf(false);

/* ---------- Ansichten umschalten ---------- */
function setze(m){modus=m;const H={titel:m=='titel',garage:m=='garage',hud:m=='fahrt',karte:m=='karte',menu:m=='menu',such:m=='haus'};for(const i in H)$('#'+i).hidden=!H[i];for(const q in K)K[q]=0;tast.lenk=tast.gas=tast.br=0;hbAus();if(m!='haus')schau=null;if(m=='garage')garage();if(m=='karte')karteAuf();camP=null;if(m!='fahrt')tonMotor(me.k.f,me,{an:false,regen:rain})}
let mt;function msg(t){const m=$('#msg');m.textContent=t;m.classList.add('on');clearTimeout(mt);mt=setTimeout(()=>m.classList.remove('on'),2400)}
function los(){tonStart();if(!job){newJob();reset()}setze('fahrt')}

/* ---------- Garage ---------- */
const INFO=[['1994, Schaltung mit fünf Gängen'],['2016, Diesel mit sechs Gängen'],['Niederflurbus, zehn Meter lang']];let gw=save.car,bilder=null;
const eurT=v=>v.toLocaleString('de-AT')+' €';
function garage(){const c=CARS[gw],d=DATEN[c.f],own=save.own.includes(gw);zeigeAuto(c,lackVon(gw));$('#ge').textContent=eurT(save.eur);$('#gn').textContent=c.n;$('#gp').textContent=own?'':eurT(c.e);$('#gt').textContent=INFO[gw][0];
  const W=[['Leistung',d.ps,'PS',d.ps/300],['0 bis 50',{klein:'4,2',kombi:'3,5',bus:'9,2'}[c.f],'s',{klein:.6,kombi:.72,bus:.2}[c.f]],['Gewicht',d.m>=1e4?(d.m/1000).toLocaleString('de-AT'):d.m,d.m>=1e4?'t':'kg',min(1,d.m/12000+.06)],['Antrieb',d.heck?'hinten':'vorn','',0]];
  $('#werte').innerHTML=W.map(([a,b,e,f])=>`<div><small>${a}</small><b>${b}</b><em>${e}</em><i style="width:${f*100}%"></i></div>`).join('');
  if(!bilder){bilder=CARS.map((k,i)=>{zeigeAuto(k,lackVon(i));dreh.a=.62;garageBild(0,false,300,160);gCam.clearViewOffset();gCam.fov*=.72;gCam.aspect=300/160;gCam.updateProjectionMatrix();zeichneSzene(gSzene,gCam,{ex:1.5});const q=document.createElement('canvas');q.width=300;q.height=160;q.getContext('2d').drawImage(R.domElement,0,0,300,160);return q.toDataURL('image/jpeg',.85)});zeigeAuto(c,lackVon(gw))}
  $('#wahl').replaceChildren(...CARS.map((k,i)=>{const b=document.createElement('button');b.innerHTML=`<img alt="${k.n}" src="${bilder[i]}">`;b.className=save.own.includes(i)?'':'zu';b.setAttribute('aria-pressed',i==gw);b.onclick=()=>{gw=i;garage()};return b}));
  $('#farben').replaceChildren(...LACK.map(f=>{const b=document.createElement('button');b.innerHTML=`<i style="--c:#${f.toString(16).padStart(6,'0')}"></i>`;b.setAttribute('aria-label','Farbe');b.setAttribute('aria-pressed',lackVon(gw)==f);b.onclick=()=>{save.farbe[gw]=f;store();if(own&&save.car==gw)setCar(gw);garage()};return b}));
  const k=$('#gk');k.textContent=own?'Losfahren':save.eur>=c.e?'Kaufen':`Noch ${eurT(c.e-save.eur)} verdienen`;k.disabled=!own&&save.eur<c.e;
  k.onclick=()=>{if(!own){save.eur-=c.e;save.own.push(gw);store();garage();return}if(save.car!=gw){setCar(gw);halt(me);reset()}store();light();los()}}
$('#gz').onclick=()=>setze(job?'fahrt':'titel');

/* ---------- Karte ---------- */
const ART_=[[/ADEG|SPAR|Markt|Laden|Bäck|Metzg|Blum|Hof/i,'<path d="M5 8h14l-1 12H6zM9 8a3 3 0 016 0"/>'],[/Sparkasse|Raiff|Bank/i,'<path d="M4 10l8-5 8 5M5 20h14M7 10v8M12 10v8M17 10v8"/>'],[/kirche|Kapelle|Friedhof/i,'<path d="M12 3v8M9 6h6M6 21v-8l6-4 6 4v8z"/>'],[/schul|Kinder/i,'<path d="M3 9l9-4 9 4-9 4zM7 11v5q5 3 10 0v-5"/>'],[/Gasthaus|Krone|Café|Pizz|Rest|Imbiss/i,'<path d="M7 3v8M5 3v5q2 3 4 0V3M7 11v10M17 3q-3 4-1 9h1zM17 12v9"/>'],[/Halte|Bahnhof/i,'<path d="M6 4h12v13H6zM6 11h12M8 20v-3M16 20v-3"/>'],[/Zuhause/,'<path d="M4 12l8-8 8 8M6 10v10h12V10"/>'],[/Feuer/,'<path d="M12 3q6 6 5 11a5 5 0 01-10 0q0-4 3-5 1 2 2 2 1-3 0-8z"/>'],[/./,'<path d="M12 21s-6-6-6-11a6 6 0 0112 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>']];
let pins=[],gew=null;
function karteAuf(){Object.assign(sicht,{x:me.x,z:me.z,a:PI,d:innerWidth<700?700:900,n:.80});gew=null;$('#ktafel').hidden=true;if(pins.length!=PL.length||pins[0]?.neu){$('#pins').replaceChildren();pins=PL.map(p=>{const b=document.createElement('button');b.innerHTML=`<i><svg viewBox="0 0 24 24">${ART_.find(a=>a[0].test(p.n))[1]}</svg></i><span></span>`;b.lastChild.textContent=p.n.replace('Haltestelle ','');b.onclick=()=>{gew=p;$('#ktafel').hidden=false;$('#ktafel b').textContent=p.n};$('#pins').append(b);return{p,b,w:p.n.length*4.2+8,r:p.n=='Zuhause'?0:p.n.startsWith('Halte')?3:/Gemeindeamt|kirche|ADEG|SPAR|Sparkasse|Krone|Feuerwehr|schule/i.test(p.n)?1:2}}).sort((a,b)=>a.r-b.r)}}
$('#ktafel button').onclick=()=>{if(!gew)return;frei={n:gew.n,p:gew};goal();setze('fahrt');msg(gew.n)};
const pv=new T.Vector3;
function karteBild(el){kZeit(g.t);kAuto(me.x,me.z,me.a,sicht.d);kBlick(kCam,sicht,innerWidth/innerHeight);zeichneSzene(kSzene,kCam,{ex:1.25,bl:.10});const Z=ziel(),bel=[];$('#komp').style.transform=`rotate(${(sicht.a-PI)*57.3}deg)`;
  for(const q of pins){const{p,b}=q,z=job&&(p===Z||p.n==Z.n);pv.set(p.ox??p.x,9,p.oz??p.z).project(kCam);const x=(pv.x*.5+.5)*innerWidth,y=(.5-pv.y*.5)*innerHeight,sicht_=pv.z<1&&x>-40&&x<innerWidth+40&&y>0&&y<innerHeight+60&&(q.r<3||sicht.d<900||z||p===gew);b.style.display=sicht_?'':'none';if(!sicht_||x>innerWidth-76&&y<330&&!z){b.style.display='none';continue}const eng=(r,h)=>bel.some(o=>abs(o[0]-x)<o[2]+r&&y-o[1]<h+4&&o[1]-y<o[3]+4),kl=!z&&eng(22,60),oh=!kl&&!z&&bel.some(o=>abs(o[0]-x)<o[2]+q.w&&abs(o[1]-y)<46);b.className=(z?'ziel ':'')+(q.r==0?'heim ':'')+(kl?'klein ohne':oh?'ohne':'');bel.push(kl?[x,y,8,10]:[x,y,oh?22:max(22,q.w),70]);b.style.transform=`translate(${x}px,${y}px) translate(-50%,${kl?'-7px':'-52px'})`}}
{const c=$('#c'),P=new Map;let weg=0;
 c.onpointerdown=e=>{P.set(e.pointerId,[e.clientX,e.clientY]);weg=0;try{c.setPointerCapture(e.pointerId)}catch{}};c.onpointerup=c.onpointercancel=e=>{P.delete(e.pointerId);dreh.frei=0;if(modus=='karte'&&weg<6){gew=null;$('#ktafel').hidden=true}};
 c.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY],dx=n[0]-o[0],dy=n[1]-o[1];weg+=abs(dx)+abs(dy);P.set(e.pointerId,n);
  if(modus=='garage'){dreh.frei=1;dreh.a+=dx*.009;dreh.v=clamp(dx*.25,-4,4)}
  else if(modus=='haus'&&schau){schau.frei=1;schau.dreh-=dx*.008;schau.hoch=clamp((schau.hoch||0)+dy*.05,-3,9)}
  else if(modus=='fahrt'){blick.a=clamp(blick.a+dx*.006,-2.6,2.6);blick.p=clamp(blick.p+dy*.004,-.5,.6);blick.t=1.6}
  else if(modus=='karte'){if(P.size==2){const q=[...P].find(([k])=>k!=e.pointerId)[1],l0=hypot(o[0]-q[0],o[1]-q[1])||1,l1=hypot(n[0]-q[0],n[1]-q[1])||1;sicht.d=clamp(sicht.d*l0/l1,140,3600);sicht.a+=winkel(atan2(n[1]-q[1],n[0]-q[0])-atan2(o[1]-q[1],o[0]-q[0]))}else{const k=sicht.d*.78/innerHeight;const s=sin(sicht.a),co=cos(sicht.a);sicht.x+=(s*dy/sin(sicht.n)+co*dx)*k;sicht.z+=(co*dy/sin(sicht.n)-s*dx)*k;sicht.x=clamp(sicht.x,X0,X1);sicht.z=clamp(sicht.z,Z0,Z1)}}};
 c.onwheel=e=>{if(modus=='karte')sicht.d=clamp(sicht.d*Math.exp(e.deltaY*.0012),140,3600)}}
$('#kx').onclick=()=>setze('fahrt');$('#ko').onclick=()=>{sicht.a=PI};$('#kg').onclick=()=>Object.assign(sicht,{x:150,z:150,d:innerWidth<700?3000:2300});$('#ki').onclick=()=>Object.assign(sicht,{x:me.x,z:me.z,d:520});

/* ---------- Bedienung ---------- */
const K={},tast={lenk:0,gas:0,br:0,hand:0};const KM={ArrowUp:'u',KeyW:'u',ArrowDown:'d',KeyS:'d',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',Space:'b'},blick={a:0,p:0,t:0};
addEventListener('keydown',e=>{if(/SELECT|INPUT/.test(e.target.tagName))return;if(modus=='fahrt'&&KM[e.code]){K[KM[e.code]]=1;tonStart();e.preventDefault()}else if(!e.repeat)({KeyC:()=>modus=='fahrt'&&kamera(),KeyM:()=>modus=='karte'?setze('fahrt'):modus=='fahrt'&&setze('karte'),KeyF:()=>suchAuf(modus!='haus'),KeyH:hupe,KeyR:()=>modus=='fahrt'&&reset(),Escape:()=>{if(modus=='haus')suchAuf(false);else if(modus=='fahrt')setze('menu');else if(job)setze('fahrt')}})[e.code]?.()});
addEventListener('keyup',e=>{if(KM[e.code])K[KM[e.code]]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault());
// Lenken: Daumen irgendwo links aufsetzen und ziehen; losgelassen stellt sich das Rad gerade
{const z=$('#lenk'),b=$('#bahn'),k=$('#knopf');let id=null,x0=0;const weit=()=>b.clientWidth/2-27,setz=v=>{tast.lenk=-sign(v)*abs(v)**1.45;k.style.transform=`translateX(${v*weit()}px)`};
 z.onpointerdown=e=>{e.preventDefault();id=e.pointerId;x0=e.clientX;z.setPointerCapture(id);tonStart()};z.onpointermove=e=>{if(e.pointerId!=id)return;const w=weit()*1.05;let v=(e.clientX-x0)/w;if(abs(v)>1){x0+=(abs(v)-1)*w*sign(v);v=sign(v)}setz(v)};z.onpointerup=z.onpointercancel=e=>{if(e.pointerId==id){id=null;setz(0)}}}
// Pedale: je weiter oben, desto mehr
for(const[s,n]of[['#gap','gas'],['#brp','br']]){const p=$(s),i=p.firstElementChild,f=e=>{const r=p.getBoundingClientRect(),v=clamp(.45+.75*(r.bottom-e.clientY)/r.height-.1,.35,1);tast[n]=v;i.style.height=v*100+'%'};p.onpointerdown=e=>{e.preventDefault();p.setPointerCapture(e.pointerId);tonStart();f(e)};p.onpointermove=e=>{if(tast[n])f(e)};p.onpointerup=p.onpointercancel=()=>{tast[n]=0;i.style.height=0}}
const hbAus=()=>{tast.hand=0;$('#hb').classList.remove('an')};$('#hb').onpointerdown=e=>{e.preventDefault();$('#hb').setPointerCapture(e.pointerId);tast.hand=1;$('#hb').classList.add('an')};$('#hb').onpointerup=$('#hb').onpointercancel=hbAus;
function kamera(){view=(view+1)%3;camP=null;merke('maeder-sicht',view)}{const v=lies('maeder-sicht',null);if(v!=null)view=v%3}
$('#kk').onclick=kamera;$('#km').onclick=()=>setze('menu');$('#mini').onclick=()=>setze('karte');$('#nav').style.pointerEvents='auto';$('#nav').onclick=()=>setze('karte');
$('#mw').onclick=$('#mf').onclick=()=>setze('fahrt');$('#mr').onclick=()=>{reset();setze('fahrt')};$('#mh').onclick=()=>suchAuf(true);$('#mg').onclick=()=>{gw=save.car;setze('garage')};$('#mt').onclick=hupe;
$('#zeit').append(...ZEIT.map((t,i)=>{const b=document.createElement('button');b.textContent=t.n;b.onclick=()=>{time=i;light()};return b}));$$('#wetter button').forEach(b=>b.onclick=()=>{rain=b.dataset.v=='1';light()});$$('#ton button').forEach(b=>b.onclick=()=>{if(tonAn()!=(b.dataset.v=='1'))tonUm();druck('#ton',tonAn()?1:0)});druck('#ton',1);
$('#guete').append(...STUFEN.map((s,i)=>{const b=document.createElement('button');b.textContent=s.n;b.onclick=()=>{g.stufe=i;auto_=false;merke('maeder-grafik',i);skala=1;groesse(1);strome(me.x,me.z,true);quali()};return b}));
$('#los').onclick=()=>los();$('#tg').onclick=()=>{gw=save.car;setze('garage')};$('#th').onclick=()=>suchAuf(true);$('#tq').onclick=()=>$('#info').hidden=false;$('#ix').onclick=()=>$('#info').hidden=true;
$('#sm').onclick=()=>{meinSetzen(wahl);meinSpeichern();zeigHaus(wahl);pins=[]};
$('#sf').onclick=()=>{const p=platz(wahl.x,wahl.z),w=wahl;if(!p)return;if(!job)newJob();vorher='fahrt';me.x=p.x;me.z=p.z;me.y=p.y;reset();tonStart();suchAuf(false);msg(`${w.str} ${w.nr}`)};
$('#sr2').onclick=()=>{const p=platz(wahl.x,wahl.z),w=wahl;if(!p)return;if(!job){newJob();reset()}vorher='fahrt';frei={n:`${w.str} ${w.nr}`,p};tonStart();suchAuf(false);goal()};
// Als App installieren
{const st=matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone;let ev=null;$('#inst').hidden=!!st||!mobile;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;$('#inst').hidden=false});addEventListener('appinstalled',()=>$('#inst').hidden=true);$('#inst').onclick=()=>{if(ev){ev.prompt();ev=null}else $('#heim').hidden=false};$('#hx').onclick=()=>$('#heim').hidden=true}
// Bildschirm beim Fahren wach halten
let wach=null;const wachHalten=async()=>{try{wach=await navigator.wakeLock?.request('screen')}catch{}};$('#los').addEventListener('click',wachHalten);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&modus=='fahrt')wachHalten()});
/** Zurück auf die nächste Straße, Nase in Richtung Ziel */
function reset(){let r=null;for(const f of[14,30,60]){r=road(me.x,me.z,me.y,f)||road(me.x,me.z,null,f);if(r&&comp.get(r.s.a)==MAIN)break;r=null}
  if(!r){const p=PL[0];r=road(p.x,p.z,null,20)}
  const s=r.s;let to=s.b;if(!s.w.o){if(job){const g=ziel().node,c=(n,l)=>(route(n,g)?.c??1e9)+l;if(c(s.a,r.t*s.L)<c(s.b,(1-r.t)*s.L))to=s.a}else if(cos(me.a)*(nz(s.b)-nz(s.a))+sin(me.a)*(nx(s.b)-nx(s.a))<0)to=s.a}
  const f=to==s.b?s.a:s.b,dx=(nx(to)-nx(f))/s.L,dz=(nz(to)-nz(f))/s.L,o=s.w.o?0:s.w.w*.22;halt(me);me.x=r.p[0]-dz*o;me.z=r.p[2]+dx*o;me.y=surf(me.x,me.z,r.p[1]+.3);me.a=atan2(dx,dz);camP=null;startA=null;if(job)reroute()}

/* ---------- Fahren ---------- */
const um={nass:true,autos:[],stoss(k,art){rums(k);if(job?.st&&k>2)job.bump+=min(3,k/4);if(k>2.2)msg(art=='baum'?'Baum!':art=='auto'?'Blechschaden!':'Rums!');if(window.G?.log)window.G.log.push(art+' '+k.toFixed(1)+' '+(me.x|0)+','+(me.z|0));wackel=min(1,k*.12);try{navigator.vibrate?.(min(120,k*18))}catch{}}};let wackel=0;
function eingabe(){const e={lenk:(K.l?1:0)-(K.r?1:0)||tast.lenk,gas:max(K.u?1:0,tast.gas),bremse:max(K.d?1:0,tast.br),hand:K.b||tast.hand};const p=navigator.getGamepads?.().find?.(q=>q);if(p){const x=p.axes[0]||0;if(abs(x)>.08)e.lenk=-sign(x)*((abs(x)-.08)/.92)**1.4;e.gas=max(e.gas,p.buttons[7]?.value||0);e.bremse=max(e.bremse,p.buttons[6]?.value||0);if(p.buttons[0]?.pressed)e.hand=1}return e}
function step(dt){if(modus=='fahrt'){um.nass=rain;um.autos=cars;fahren(me,me.k,eingabe(),dt,um);const m=3;me.x=clamp(me.x,X0+m,X1-m);me.z=clamp(me.z,Z0+m,Z1-m);spuren()}else me.r=road(me.x,me.z,me.y,14);if(modus!='karte'&&modus!='menu'&&modus!='garage')traffic(dt)}
// Reifenspuren auf trockenem Asphalt
const SN=700,sG=new T.BufferGeometry,sP=new Float32Array(SN*12),sC=new Float32Array(SN*4);{const ix=[];for(let i=0;i<SN;i++)ix.push(i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2);sG.setIndex(ix);sG.setAttribute('position',new T.BufferAttribute(sP,3));sG.setAttribute('k',new T.BufferAttribute(sC,1));const m=new T.Mesh(sG,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-16,blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,vertexShader:'attribute float k;varying float a;void main(){a=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(0.,0.,0.,a);}'}));m.frustumCulled=false;m.renderOrder=3;scene.add(m)}
let sI=0;const sL=[null,null];function spuren(){const d=DATEN[me.k.f],an=me.rutsch>.38&&!rain&&me.belag=='asphalt';[1,-1].forEach((s,q)=>{if(!an){sL[q]=null;return}const S=sin(me.a),C=cos(me.a),x=me.x-S*d.lh+C*s*d.sp/2,z=me.z-C*d.lh-S*s*d.sp/2,y=surf(x,z,me.y+.4)+.15,p=sL[q];if(p&&hypot(x-p[0],z-p[2])<.22)return;const w=.085,a=[x+C*w,y,z-S*w,x-C*w,y,z+S*w],k=min(.62,me.rutsch*.7);if(p){const i=sI++%SN;sP.set([...p[3],...a],i*12);sC.set([p[4],p[4],k,k],i*4);sG.attributes.position.needsUpdate=sG.attributes.k.needsUpdate=true}sL[q]=[x,y,z,a,k]})}

/* ---------- Kamera ---------- */
function clear(dx,dz,d){for(let q=1.5;q<=d;q+=.6)if(hit(me.x+dx*q,me.z+dz*q,.6))return max(2.6,q-.8);return d}
let camP=null,camD=7,kY=0,startA=null,fov=60,innenAn=null;const look=new T.Vector3,want=new T.Vector3,v3=new T.Vector3,qk=new T.Quaternion,up=new T.Vector3,hoehe={p:0,r:0};
function innenSicht(an){if(innenAn===an)return;innenAn=an;const u=me.car.userData;for(const o of u.kar.children)if(o!==cock)o.visible=!an;for(const w of u.wh)w.h.visible=!an;cock.visible=an;document.body.classList.toggle('innen',an)}
function camera(dt,now){const c=me.car,nar=innerWidth<innerHeight;let f=nar?68:54;cam.clearViewOffset();cam.near=.25;cam.up.set(0,1,0);innenSicht(modus=='fahrt'&&view==2||modus=='menu'&&view==2);
  if(schau){const h=schau,q=h.w+(h.frei?h.dreh:sin(now*.00016)*.75),R_=h.r,cx=h.x+sin(q)*R_,cz=h.z+cos(q)*R_;cam.position.set(cx,max(h.y+h.h*.9+2.2+(h.hoch||0),ground(cx,cz)+1.6),cz);look.set(h.x,h.y+h.h*.48,h.z);cam.near=max(.25,R_-min(h.r,33)*.62);cam.fov=nar?60:42;cam.updateProjectionMatrix();cam.lookAt(look);if(nar)cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.24,innerWidth,innerHeight);else cam.setViewOffset(innerWidth,innerHeight,innerWidth*.15,0,innerWidth,innerHeight);camP=null;return}
  const bus=me.k.l>8;
  if(modus=='titel'){const R0=(bus?10.5:5.3)*(nar?1.45:1);if(startA==null){let b=-1;for(const o of[.62,-.62,.95,-.95,.4,-.4,2.6,-2.6]){const q=min(...[-.12,0,.12].map(e=>clear(sin(me.a+o+e),cos(me.a+o+e),R0+2)));if(q>b+.4){b=q;startA=o}}}
    const q=me.a+startA+sin(now*.00012)*.10,r=clear(sin(q),cos(q),R0);cam.position.set(me.x+sin(q)*r,me.y+(bus?1.5:.82)+(nar?.5:0),me.z+cos(q)*r);look.set(me.x,me.y+(bus?1.55:.78),me.z);cam.fov=nar?56:42;cam.updateProjectionMatrix();cam.lookAt(look);if(nar)cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.13,innerWidth,innerHeight);else cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.16,0,innerWidth,innerHeight);camP=null;return}
  if((blick.t-=dt)<0){const k=Math.exp(-dt*(1.2+abs(me.v)*.35));blick.a*=k;blick.p*=k}wackel*=Math.exp(-dt*7);const wk=wackel*sin(now*.06);
  if(view==2){ // Kopf gibt beim Bremsen und in Kurven nach und schaut in die Kurve
    hoehe.p+=(clamp(-me.ax*.0055,-.05,.05)-hoehe.p)*min(1,dt*5);hoehe.r+=(clamp(-me.ay*.0055,-.05,.05)-hoehe.r)*min(1,dt*5);const ya=(me.lenkrad||0)*.16*min(1,abs(me.v)/4+.3)+clamp(me.quer,-.4,.4)*.45+blick.a-(nar?.04:.03),pi=(nar?-.375:-.15)+blick.p+hoehe.p*.35+(me.huckel||0)*.0016+wk*.03;
    c.updateMatrixWorld(true);cock.getWorldQuaternion(qk);cam.position.copy(AUGE);cam.position.x+=hoehe.r;cam.position.z+=hoehe.p+(nar?0:.07);cam.position.y+=(me.huckel||0)*.0022+wk*.01+(nar?0:-.015);cam.position.applyMatrix4(cock.matrixWorld);look.set(sin(ya)*cos(pi),sin(pi),cos(ya)*cos(pi)).applyQuaternion(qk).add(cam.position);up.set(-hoehe.r*.5,1,0).applyQuaternion(qk);cam.up.copy(up);cam.near=.14;cam.lookAt(look);f=nar?89:60;camP=null}
  else{const rw=me.gang==0&&me.v<-1,zielY=me.a+clamp(me.quer,-.6,.6)*.5+(rw?PI:0)+blick.a;if(!camP){kY=zielY;camD=99}kY+=winkel(zielY-kY)*min(1,dt*(blick.t>0?9:3.4+abs(me.v)*.10));const s=sin(kY),co=cos(kY),d0=me.k.l*.52+(view?6.2:3.3)+(nar?1.3:0)+abs(me.v)*.035+clamp(me.ax*.09,-.7,.45),cl=clear(-s,-co,d0),mi=me.k.l*.5+1.7+(bus?1.6:0);camD=cl<camD?cl:camD+(cl-camD)*min(1,dt*2.2);const cd=max(camD,mi),h=(view?4.3:1.30)+(bus?2.1:.35)+(d0-cd)*.30-blick.p*5;want.set(me.x-s*cd,0,me.z-co*cd);want.y=max(me.y+.2,ground(want.x,want.z)+.1)+max(.5,h);if(!camP)camP=want.clone();camP.x=want.x;camP.z=want.z;camP.y+=(want.y-camP.y)*min(1,dt*7);cam.position.copy(camP);cam.position.y+=wk*.05;look.set(me.x+s*4,me.y+(bus?1.9:1.05),me.z+co*4);cam.lookAt(look);f+=min(11,abs(me.v)*.33);if(nar)cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.07,innerWidth,innerHeight)}
  fov+=(f-fov)*min(1,dt*4);cam.fov=fov;cam.updateProjectionMatrix()}
function resize(){groesse();camP=null}addEventListener('resize',resize);

/* ---------- Navi ---------- */
const PF={g:'M24 42V8M12 20L24 8l12 12',r:'M13 42V25q0-7 7-7h18M28 8l10 10-10 10',l:'M35 42V25q0-7-7-7H10M20 8L10 18l10 10',z:'M14 42V6h22l-6 8 6 8H14',w:'M14 42V18a10 10 0 0120 0v16M26 27l8 8 8-8'};
function abbiegen(){const r=path?.r,Z=ziel(),d=hypot(Z.x-me.x,Z.z-me.z);if(!r||r.length<2)return['z',d,''];const P=[[me.x,me.z],...r.map(n=>[nx(n),nz(n)])];let l=0;const a0=atan2(P[1][0]-P[0][0],P[1][1]-P[0][1]);if(abs(winkel(a0-me.a))>2.1&&hypot(P[1][0]-P[0][0],P[1][1]-P[0][1])>14)return['w',0,'Bitte wenden'];
  for(let i=1;i<P.length-1;i++){l+=hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);if((adj.get(r[i-1])||[]).length<3)continue;let v=i,n=i,s=0;while(v>0&&s<9){v--;s+=hypot(P[v+1][0]-P[v][0],P[v+1][1]-P[v][1])}s=0;while(n<P.length-1&&s<9){n++;s+=hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1])}const w=winkel(atan2(P[n][0]-P[i][0],P[n][1]-P[i][1])-atan2(P[i][0]-P[v][0],P[i][1]-P[v][1]));if(abs(w)>.62&&l>4){const e=(adj.get(r[i-1])||[]).find(q=>q.to==r[i]);return[w>0?'l':'r',l,e?.s.w.n||'Zufahrt']}}
  if(d<15)return['z',d,abs(me.v)>=2?'Hier anhalten':Z.n||''];return[l+hypot(P.at(-1)[0]-P.at(-2)[0],P.at(-1)[1]-P.at(-2)[1])>90?'g':'z',d,Z.n||frei?.n||'']}
const met=d=>d>950?(d/1000).toFixed(1).replace('.',',')+' km':Math.max(0,Math.round(d/10)*10)+' m';
function anzeige(){const s=abs(me.v)*3.6,r=me.r&&me.r.d<me.r.s.w.w/2+3?me.r.s:null,p=ziel(),d=hypot(p.x-me.x,p.z-me.z);$('#tacho b').textContent=Math.round(s);$('#gg').textContent=me.gang||'R';const li=$('#lim');li.hidden=!r;if(r){li.textContent=r.lim;li.classList.toggle('zu',s>r.lim+8)}
  const[a,w,n]=abbiegen();$('#pf').setAttribute('d',PF[a]);$('#nd').textContent=a=='w'?'Wenden':met(w);$('#ns').textContent=a=='w'?'sobald möglich':n;
  const h=r&&hausnr(r.w.n),ort=r?(r.w.n||'Zufahrt')+(h?' '+h:''):'Abseits der Straße';$('#auftrag').innerHTML='';const b=document.createElement('b');b.textContent=frei?'Route':job.st?job.who+' fährt mit':job.who+' abholen';$('#auftrag').append(b,document.createElement('br'),frei?frei.n:job.st?job.b.n:job.a.n,document.createElement('br'),ort);return{ort,lim:r?.lim,d}}

/* ---------- Bild ---------- */
let letztes=performance.now(),tk=0,langsam=0,skala=1,ruhe=0,info={};
function szene(el,now){const c=me.car,u=c.userData;g.t+=el;c.position.set(me.x,me.y+.13,me.z);c.rotation.set(-Math.atan(me.slope||0),me.a,me.neig||0);u.kar.rotation.set(me.pitch,0,me.roll);u.kar.position.y=me.hub;const d=DATEN[me.k.f];for(const w of u.wh){w.q.rotation.x+=me.v*el/me.k.R;if(w.f>0)w.h.rotation.y=me.st}
  const z=ZEIT[time],br=me.bremst;u.ml.k.emissiveIntensity=.8+z.lamp*16;u.ml.r.emissiveIntensity=(br?9:.25)+z.lamp*2.2;camera(el,now);
  const s=sin(me.a),q=cos(me.a);g.headDir.set(s,-.055+(me.slope||0)-me.pitch,q).normalize();g.head.set(me.x,me.y+(me.k.l>8?.9:.74),me.z).addScaledVector(g.headDir,me.k.l*.5+.12);head.position.copy(g.head);head.position.y+=.5;head.target.position.copy(g.head).addScaledVector(g.headDir,16);head.target.updateMatrixWorld();g.headI=z.lamp;head.intensity=z.lamp*(rain?270:380);g.innen=cock.visible;U.innen.value=g.innen?1:0;
  g.rueck.set(me.x,me.y+.85,me.z).addScaledVector(g.headDir,-me.k.l*.5-.15);g.rueckI=z.lamp*(br?.6:.06);rainU.hi.value=z.lamp*.9;rainU.l.value=[.55,.4,.13,.06][time];
  const fa=modus=='fahrt'||modus=='menu',m=75*2/sun.shadow.mapSize.x,tx=schau?schau.x:fa?me.x+s*26:me.x,tz=schau?schau.z:fa?me.z+q*26:me.z;v3.copy(ZEIT[time].s).normalize();sun.target.position.set(Math.round(tx/m)*m,schau?schau.y:me.y,Math.round(tz/m)*m);sun.position.copy(sun.target.position).addScaledVector(v3,200);
  {const X=schau?schau.x:me.x,Z=schau?schau.z:me.z;strome(X,Z);parkStrom(X,Z,Q().rad)}const hz=schau||(frei&&hausBlickCache(frei));stift.visible=!!(hz||mein)&&!g.innen;if(stift.visible){const h=hz||mein.h;stift.position.set(h.x,h.y+h.o+1.5+sin(g.t*2)*.25,h.z);stift.rotation.y=g.t*.8;stift.scale.setScalar(clamp(hypot(h.x-cam.position.x,h.z-cam.position.z)/45,.6,5))}
  for(const c of cars)c.m.visible=hypot(c.x-me.x,c.z-me.z)<(z.lamp?420:300);
  if(g.innen){innenL.position.set(.05,1.28,-.30).applyMatrix4(cock.matrixWorld);innenL.intensity=[2.2,4.2,3.6,3.0][time];innenL.distance=2.6;innenL.color.set(time>1?0xf3ecff:0xfff6ea);if(modus=='fahrt'){cockpitBild(me.k,me,{limit:info.lim,lamp:z.lamp,uhr:new Date().toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'}),grad:['21°','17°','11°','7°'][time],ort:(info.ort||'').slice(0,20)},el);if(!(navT++%(g.stufe==2?2:4)))naviBild(R,me.x,me.z,me.a,abs(me.v))}kZeit(g.t)}else innenL.intensity=0;
  halme(cam.position.x+(look.x-cam.position.x)*.5,cam.position.z+(look.z-cam.position.z)*.5);const f=v3.set(look.x-cam.position.x,0,look.z-cam.position.z).normalize();lampenNah(cam.position.x,cam.position.z,f.x,f.z,z.lamp>.2?z.lamp:0)}
let navT=0;const hausBlickCache=f=>f.h;
function auftrag(){const p=ziel(),d=hypot(p.x-me.x,p.z-me.z);if(d<6.5&&abs(me.v)<2){if(frei){msg(mein&&frei.n=='Zuhause'?'Daheim!':'Angekommen');pling();frei=null;goal()}else if(!job.st){job.st=1;job.bump=0;msg(`${job.who} ist eingestiegen`);pling();goal()}else{const e=max(20,Math.round((60+hypot(job.a.x-job.b.x,job.a.z-job.b.z)*.12-job.bump*12)/5)*5);save.eur+=e;save.done++;store();msg(`Danke! +${e} €`);pling();newJob()}}
  if((tk++&7)==0){if(!(tk>>3&7)&&!(path&&path.r.some(n=>hypot(nx(n)-me.x,nz(n)-me.z)<12)))reroute();if(path){let bi=0,bd=1e9;path.r.forEach((n,i)=>{const e=hypot(nx(n)-me.x,nz(n)-me.z);if(e<bd){bd=e;bi=i}});if(bi>0&&bd<15)path.r.splice(0,bi)}info=anzeige();if(!g.innen)drawMap($('#mini canvas').getContext('2d'),240,240,me.x,me.z,.62,me.a+PI)}}
function bild(el,now){const hoch=innerWidth<innerHeight;
  if(modus=='garage'){g.t+=el;garageBild(el,hoch,innerWidth,innerHeight);zeichneSzene(gSzene,gCam,{ex:1.25,bl:.05});return}
  if(modus=='karte'){g.t+=el;karteBild(el);return}
  if(modus=='menu')el=0;const n=Math.ceil(el/.034)||1;if(el)for(let i=0;i<n;i++)step(el/n);if(el)personenBild(el,me,rain,()=>{if(modus=='fahrt'){msg('Achtung, Leute!');if(job?.st)job.bump+=.6}});szene(el,now);ring.visible=(modus=='fahrt'||modus=='menu')&&!!job;if(modus=='fahrt'&&job)auftrag();if(modus=='fahrt')tonMotor(me.k.f,me,{an:true,innen:g.innen,regen:rain});zeichne()}
function frame(now){requestAnimationFrame(frame);const roh=(now-letztes)/1000,el=min(.1,roh);letztes=now;bild(el,now);
  // Zu langsam? Erst Auflösung, dann Stufe senken
  if(auto_&&modus=='fahrt'&&roh<1&&!document.hidden){langsam+=(roh>.030?1:-1.4)*roh;langsam=max(0,langsam);if((ruhe-=roh)<0&&langsam>2.2){langsam=0;ruhe=3;if(skala>.7){skala-=.1;groesse(skala)}else if(g.stufe){g.stufe--;skala=1;groesse(1);quali()}}}}

/* ---------- Start ---------- */
const lade=async(t,f)=>{$('#los').textContent=t;await warte();return f()};
try{await document.fonts.load('800 40px "Sofia Sans Condensed"');await lade('Lädt Modelle …',()=>Promise.all([laden(),cockpitLaden(),personenLaden(a=>comp.get(a)==MAIN),bereit()]));verkehrStart();
  {const p=PL.find(p=>p.n=='Gemeindeamt')||PL[0];me.x=p.x;me.z=p.z;me.y=p.y;reset()}
  setCar(save.own.includes(save.car)?save.car:0);groesse(1);await lade('Pflanzt Bäume …',baumbilder);garageStart();navBild(navRT.texture);light();quali();await lade('Baut Häuser …',()=>strome(me.x,me.z,true));
  await lade('Schaltet Licht ein …',()=>bild(.016,0));$('#los').disabled=false;$('#los').textContent='Losfahren';$('#blende').classList.add('weg');letztes=performance.now();requestAnimationFrame(frame)}catch(e){$('#los').textContent='Laden fehlgeschlagen, bitte neu laden';console.error(e)}
if(location.hash=='#test')window.G={log:[],me,K,tast,PL,road,route,surf,ground,hit,D,cars,R,scene,cam,step,g,szene,bild,zeichne,groesse,strome,setze,sicht,dreh,cock,get modus(){return modus},get job(){return job},get path(){return path},set(o){if('time'in o)time=o.time;if('rain'in o)rain=o.rain;if('view'in o)view=o.view;camP=null;light()},reset,setCar,suchAuf,zeigHaus,ADR,ORTE,save,garage,wahlAuto(i){gw=i;garage()},get schau(){return schau},get wahl(){return wahl},get mein(){return mein},get frei(){return frei},abbiegen,auftrag,ziel};
