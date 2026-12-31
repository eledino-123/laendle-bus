import * as T from './three.module.min.js';
const $=s=>document.querySelector(s), D=await (await fetch('data.json')).json();
const {sin,cos,abs,min,max,hypot,PI,floor,sign,atan2}=Math, clamp=(v,a,b)=>min(b,max(a,v));
let seed=6841;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const mobile=matchMedia('(pointer:coarse)').matches;
const [X0,Z0,X1,Z1]=D.box,[G,NX,NZ]=D.grid,H=D.h;

/* ---------- Gelände ---------- */
function ground(x,z){
  const a=clamp((x-X0)/G,0,NX-1.001),b=clamp((z-Z0)/G,0,NZ-1.001),i=floor(a),j=floor(b),u=a-i,v=b-j,o=j*NX+i;
  const p=H[o],q=H[o+1],r=H[o+NX],s=H[o+NX+1];
  return u+v<=1?p+(q-p)*u+(r-p)*v:s+(r-s)*(1-u)+(q-s)*(1-v);
}
const R=new T.WebGLRenderer({canvas:$('#c'),antialias:!mobile,powerPreference:'high-performance'});
R.setPixelRatio(min(devicePixelRatio,mobile?1.5:2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
R.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.3,32000);
const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight();scene.add(hemi,sun,sun.target);
sun.castShadow=true;sun.shadow.mapSize.setScalar(mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:10,far:500});sun.shadow.bias=-.0006;sun.shadow.normalBias=.4;
scene.fog=new T.Fog(0xffffff,300,2600);
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
const tex=(c,rep)=>{const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;return t};

function poly(g,f,p){g.moveTo(...f(p[0],p[1]));for(let i=2;i<p.length;i+=2)g.lineTo(...f(p[i],p[i+1]));g.closePath()}
const AC={m:'#8fb457',g:'#86ad55',f:'#b7b06a',g2:'#7da24f',p:'#6faa52',r:'#93ae68',o:'#83a850',c:'#98b277',i:'#a5a698',q:'#b3a893',w:'#4f7a3c'};
{ // Boden: Nutzung als Bild auf dem Höhenraster
  const W=mobile?2048:4096,HH=W*(Z1-Z0)/(X1-X0)|0,k=W/(X1-X0),f=(x,z)=>[(x-X0)*k,(z-Z0)*k];
  const c=canvas(W,HH,g=>{
    g.fillStyle='#8db05a';g.fillRect(0,0,W,HH);
    for(const [t,p] of D.areas){g.beginPath();poly(g,f,p);g.fillStyle=AC[t]||AC.g;g.fill();
      if(t=='f'){g.save();g.clip();g.strokeStyle='#8f8a4a40';g.lineWidth=1.5;const [x,y]=f(p[0],p[1]);for(let i=-300;i<300;i+=5){g.beginPath();g.moveTo(x-600,y+i*2-200);g.lineTo(x+600,y+i*2+200);g.stroke()}g.restore()}
      if(t=='p'){g.strokeStyle='#ffffffb0';g.lineWidth=1.2;g.stroke()}}
    g.strokeStyle=g.fillStyle='#4e88a0';g.lineCap=g.lineJoin='round';
    for(const [w,...p] of D.lines){g.lineWidth=max(1.4,w*k);g.beginPath();for(let i=0;i<p.length;i+=2)g[i?'lineTo':'moveTo'](...f(p[i],p[i+1]));g.stroke()}
    for(const rs of D.water){g.beginPath();rs.forEach(p=>poly(g,f,p));g.fill('evenodd');g.lineWidth=2;g.strokeStyle='#b9b592';g.stroke();g.strokeStyle='#4e88a0'}
    for(const b of D.buildings){g.beginPath();poly(g,f,b.p);g.fillStyle=g.strokeStyle='#a7a08c';g.lineWidth=2.5*k;g.stroke();g.fill()}
  });
  const n=NX*NZ,pos=new Float32Array(n*3),uv=new Float32Array(n*2),ix=[];
  for(let j=0,i=0;j<NZ;j++)for(let q=0;q<NX;q++,i++){pos.set([X0+q*G,H[i],Z0+j*G],i*3);uv.set([q*G/(X1-X0),1-j*G/(Z1-Z0)],i*2);
    if(q<NX-1&&j<NZ-1)ix.push(i,i+NX,i+1,i+1,i+NX,i+NX+1)}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
  const m=new T.MeshLambertMaterial({map:tex(c)});
  m.onBeforeCompile=s=>{ // feine Körnung, damit das Gras aus der Nähe nicht verschwimmt
    s.vertexShader=s.vertexShader.replace('void main() {','varying vec2 wp;void main() {wp=position.xz;');
    s.fragmentShader=s.fragmentShader.replace('void main() {','varying vec2 wp;float hh(vec2 p){return fract(sin(dot(floor(p),vec2(127.1,311.7)))*43758.5);}\nvoid main() {').replace('#include <map_fragment>','#include <map_fragment>\nfloat fd=clamp(1.-vViewPosition.z/130.,0.,1.);diffuseColor.rgb*=1.+fd*((hh(wp*3.)-.5)*.13+(hh(wp*11.)-.5)*.12);')};
  const me=new T.Mesh(geo,m);me.receiveShadow=true;scene.add(me);
}
// Bergkulisse ringsum aus echten Höhen
const farM=new T.MeshBasicMaterial({vertexColors:true,fog:false});
{ const [g,n,h]=D.far,R0=(n-1)*g/2,pos=[],col=[],ix=[],C=new T.Color(),hz=new T.Color(0xc3d8e6);
  const inn=(x,z)=>x>X0+200&&x<X1-200&&z>Z0+200&&z<Z1-200;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=i*g-R0,z=j*g-R0,y=h[j*n+i],d=hypot(x,z),nearE=x>X0-900&&x<X1+900&&z>Z0-900&&z<Z1+900;
    pos.push(x,inn(x,z)?-60:nearE?min(y,ground(x,z))-7:y-7,z);
    const sl=((h[j*n+min(n-1,i+1)]-h[j*n+max(0,i-1)])-(h[min(n-1,j+1)*n+i]-h[max(0,j-1)*n+i]))/(2*g);
    C.set(y>1500?0xb9b7ae:y>1150?0x8b9b74:y>60?0x55784a:0x8aab5c).multiplyScalar(clamp(1-sl*.9,.6,1.35));C.lerp(hz,clamp(d/21000,0,.82));col.push(C.r,C.g,C.b);
    if(i<n-1&&j<n-1){const a=j*n+i;ix.push(a,a+n,a+1,a+1,a+n,a+n+1)}}
  const q=new T.BufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(pos,3));q.setAttribute('color',new T.Float32BufferAttribute(col,3));q.setIndex(ix);scene.add(new T.Mesh(q,farM));
}

/* ---------- Straßen ---------- */
const nx=i=>D.nodes[i*2],nz=i=>D.nodes[i*2+1],CELL=40,key=(x,z)=>floor(x/CELL)*4096+floor(z/CELL);
const segGrid=new Map(),adj=new Map(),put=(m,k,v)=>{const a=m.get(k);a?a.push(v):m.set(k,[v])};
const LIM={motorway:130,motorway_link:80,trunk:100,service:30,living_street:20};
{ const pos=[],col=[],ix=[],mk=[],mi=[],C=new T.Color();
  const COL={track:0xa89c7c,path:0xb0a586,footway:0xb5b2aa,cycleway:0x9a8f8c,pedestrian:0xbdb5a5,service:0x77787a};
  const ORD=['path','footway','track','cycleway','pedestrian','service'];
  const rank=w=>{const i=ORD.indexOf(w.c);return i<0?6+(w.w>6):i};
  for(const w of [...D.ways].sort((a,b)=>rank(a)-rank(b))){
    const lim=w.s||LIM[w.c]||50,off=.07+rank(w)*.012;
    const hw=w.w/2,pts=[];
    for(let q=0;q<w.p.length-1;q++){const a=w.p[q],b=w.p[q+1],L=hypot(nx(b)-nx(a),nz(b)-nz(a)),n=max(1,Math.ceil(L/7));
      if(w.d&&L>.05){const s={a,b,w,L,lim};for(let x=min(nx(a),nx(b))-CELL;x<=max(nx(a),nx(b))+CELL;x+=CELL)for(let z=min(nz(a),nz(b))-CELL;z<=max(nz(a),nz(b))+CELL;z+=CELL)put(segGrid,key(x,z),s);
        put(adj,a,{to:b,L,s,f:1});if(!w.o)put(adj,b,{to:a,L,s,f:0})}
      for(let i=q?1:0;i<=n;i++)pts.push(at(a,b,i/n,w))}
    C.set(COL[w.c]??0x5a5d62);C.multiplyScalar(.95+rnd()*.1);
    const base=pos.length/3;
    pts.forEach((p,i)=>{const u=pts[max(0,i-1)],v=pts[min(pts.length-1,i+1)],l=hypot(v[0]-u[0],v[2]-u[2])||1,dx=-(v[2]-u[2])/l,dz=(v[0]-u[0])/l;
      p.d=[dx,dz];
      for(const s of[-1,1]){const x=p[0]+dx*hw*s,z=p[2]+dz*hw*s,y=(p[3]>.25?p[1]:max(p[1],ground(x,z)))+off;pos.push(x,y,z);col.push(C.r,C.g,C.b)}
      if(i){const k=base+i*2;ix.push(k-2,k-1,k,k,k-1,k+1)}
      });
    // Seitenwände bei Rampen und Brücken
    for(const s of[-1,1])for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(max(a[3],b[3])<.3)continue;const k=pos.length/3;
      for(const p of[a,b]){const x=p[0]+p.d[0]*hw*s,z=p[2]+p.d[1]*hw*s,low=w.b?p[1]-.8:ground(x,z)-.3;pos.push(x,p[1]+off+(w.b?.7:0),z,x,min(low,p[1]),z);const c=w.b?[.42,.42,.41]:[.2,.31,.1];col.push(...c,...c)}
      ix.push(k,k+1,k+2,k+2,k+1,k+3,k,k+2,k+1,k+2,k+3,k+1)}
    // Markierung
    if(w.w>6&&w.d){const M=(o,wd,dash)=>{let run=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];run++;if(dash&&run%2)continue;const k=mk.length/3;
        for(const p of[a,b])for(const s of[-1,1])mk.push(p[0]+p.d[0]*(o+s*wd),p[1]+off+.03,p[2]+p.d[1]*(o+s*wd));mi.push(k,k+1,k+2,k+2,k+1,k+3)}};
      if(w.c=='motorway'){M(-hw+.7,.1);M(hw-.7,.1);M(-1,.08,1)}else if(!w.o)M(0,.07,1)}
  }
  const mesh=(p,i,m,c)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(c)g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(i);g.computeVertexNormals();const q=new T.Mesh(g,m);q.receiveShadow=true;scene.add(q);return q};
  var roadM=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  mesh(pos,ix,roadM,col);mesh(mk,mi,new T.MeshLambertMaterial({color:0xf2f2ea,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));
}
function at(a,b,t,w){const x=nx(a)+(nx(b)-nx(a))*t,z=nz(a)+(nz(b)-nz(a))*t,la=D.lift[a],lb=D.lift[b],g=ground(x,z);
  if(w.b){const y=max(g,(ground(nx(a),nz(a))+la)*(1-t)+(ground(nx(b),nz(b))+lb)*t);return[x,y,z,max(y-g,.3)]}
  const l=la+(lb-la)*t;return[x,g+l,z,l]}
/** Nächste Straße; cy = aktuelle Höhe, damit man auf/unter Brücken richtig bleibt */
function road(x,z,cy,far=30){let best=null,bd=far;for(const s of segGrid.get(key(x,z))||[]){
  const ax=nx(s.a),az=nz(s.a),bx=nx(s.b),bz=nz(s.b),t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/(s.L*s.L),0,1),d=hypot(x-ax-(bx-ax)*t,z-az-(bz-az)*t);
  if(d<bd+.01){const p=at(s.a,s.b,t,s.w);if(cy!=null&&abs(p[1]-cy)>2.4)continue;if(d<bd-.01||!best){bd=d;best={s,t,d,p}}}}return best}
function surf(x,z,cy){let y=ground(x,z);for(const s of segGrid.get(key(x,z))||[]){if(!D.lift[s.a]&&!D.lift[s.b]&&!s.w.b)continue;
  const ax=nx(s.a),az=nz(s.a),bx=nx(s.b),bz=nz(s.b),t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/(s.L*s.L),0,1);
  if(hypot(x-ax-(bx-ax)*t,z-az-(bz-az)*t)>s.w.w/2+.4)continue;const p=at(s.a,s.b,t,s.w)[1];if(p<cy+1.3&&p>y)y=p}return y}

/* ---------- Häuser ---------- */
const bGrid=new Map(),wallM=[],glow=[];
const WALL=[0xf4efe4,0xf7f4ec,0xe9dcc3,0xf0e3b8,0xe4d2c0,0xdfe3e2,0xc9b79c,0xe8c9a4,0xd9e0d0],ROOF=[0x8b4a36,0x9a5540,0x70392c,0x5b4a42,0x4a4a4d,0x6b5648,0xa5644a];
{ const win=(lit,kind)=>canvas(256,256,g=>{ // 4×4 Felder: eines ist 3 m breit und 2,9 m hoch
    let q=kind*99+7;const r=()=>(q=(q*16807)%2147483647)/2147483647;
    g.fillStyle=lit?'#000':'#fff';g.fillRect(0,0,256,256);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){const x=i*64,y=j*64,on=r()<.36,skip=kind==0&&r()<.2;if(skip)continue;
      if(kind==2){if(!lit){g.fillStyle='#d9dcdd';g.fillRect(x,y,2,64);g.fillStyle='#5f7480';g.fillRect(x+6,y+14,52,20)}else if(on){g.fillStyle='#ffe2a6';g.fillRect(x+6,y+14,52,20)}continue}
      if(!lit){g.fillStyle='#fff';g.fillRect(x+17,y+13,30,34);g.fillStyle='#8a9aa5';g.fillRect(x+18,y+14,28,32);g.fillStyle='#4d6270';g.fillRect(x+20,y+16,11,28);g.fillRect(x+33,y+16,11,28);
        if(kind==0){g.fillStyle=['#7a5a40','#56735a'][j&1];g.fillRect(x+9,y+13,8,34);g.fillRect(x+47,y+13,8,34)}g.fillStyle='#c9c4b8';g.fillRect(x+15,y+47,34,3)}
      else if(on){g.fillStyle=r()<.7?'#ffd48a':'#ffeccb';g.fillRect(x+20,y+16,11,28);g.fillRect(x+33,y+16,11,28)}}});
  for(const k of[0,1,2,3])wallM[k]=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...(k==1||k==3?{}:{map:tex(win(0,k),1),emissiveMap:tex(win(1,k),1),emissive:0xffffff,emissiveIntensity:0})});
  const roofM=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const ch=new Map(),CH=420,C=new T.Color();
  const get=(x,z,m)=>{const k=floor(x/CH)+'_'+floor(z/CH)+'_'+m;let c=ch.get(k);if(!c)ch.set(k,c={m,p:[],u:[],c:[],i:[]});return c};
  const quad=(o,v,uv,c)=>{const k=o.p.length/3;v.forEach((a,i)=>{o.p.push(...a);o.u.push(...uv[i]);o.c.push(c.r,c.g,c.b)});o.i.push(k,k+1,k+2);if(v.length>3)o.i.push(k,k+2,k+3)};
  const roofOnly=(b,rf,cap)=>{ // offenes Dach auf Stützen, darunter kann man durchfahren
    const p=b.p,n=p.length/2,top=b.y+b.h,c=new T.Color(0xe3e6e6);cap(top,c);cap(top-.6,c);
    for(let i=0;i<n;i++){const j=(i+1)%n,v=[p[i*2],p[i*2+1],p[j*2],p[j*2+1]];quad(rf,[[v[0],top-.6,v[1]],[v[2],top-.6,v[3]],[v[2],top,v[3]],[v[0],top,v[1]]],[[0,0],[0,0],[0,0],[0,0]],new T.Color(0x0a4a9c));
      if(hypot(v[2]-v[0],v[3]-v[1])>3&&!onRoad(v[0],v[1]))for(const [a,e]of[[.18,0],[0,.18]])quad(rf,[[v[0]-a,b.y-.4,v[1]-e],[v[0]+a,b.y-.4,v[1]+e],[v[0]+a,top,v[1]+e],[v[0]-a,top,v[1]-e]],[[0,0],[0,0],[0,0],[0,0]],c)}};
  D.buildings.forEach((b,id)=>{
    const p=b.p,n=p.length/2,y=b.y-.4,top=b.y+b.h,x0=p[0],z0=p[1],o=get(x0,z0,b.k%4),rf=get(x0,z0,'r');
    const wc=new T.Color(b.k==2?[0xd5d8d8,0xc4cacc,0xe6e4dc,0xaeb8bd][id%4]:b.k==3?0xf6f1e4:b.k==1?[0xb99b74,0xd8cfbd,0x9c8262][id%3]:WALL[floor(rnd()*WALL.length)]);
    const rc=new T.Color(b.r?ROOF[floor(rnd()*ROOF.length)]:[0x8d8f8e,0x9a9a94,0x7b7f80][id%3]);
    const fl=max(1,Math.round(b.h/2.9))/4;b.bb=[1e9,1e9,-1e9,-1e9];
    const cap=(yy,c)=>{const ct=[];for(let i=0;i<n;i++)ct.push(new T.Vector2(p[i*2],p[i*2+1]));const k=rf.p.length/3;ct.forEach(v=>{rf.p.push(v.x,yy,v.y);rf.u.push(0,0);rf.c.push(c.r,c.g,c.b)});T.ShapeUtils.triangulateShape(ct,[]).forEach(t=>rf.i.push(k+t[0],k+t[2],k+t[1]))};
    if(b.k==4){for(let i=0;i<n;i++)b.bb=[min(b.bb[0],p[i*2]),min(b.bb[1],p[i*2+1]),max(b.bb[2],p[i*2]),max(b.bb[3],p[i*2+1])];return roofOnly(b,rf,cap)}
    for(let i=0;i<n;i++){const j=(i+1)%n,ax=p[i*2],az=p[i*2+1],bx=p[j*2],bz=p[j*2+1],L=hypot(bx-ax,bz-az),u=max(1,Math.round(L/3))/4,s=(id*7+i*3)%4/4;
      b.bb=[min(b.bb[0],ax),min(b.bb[1],az),max(b.bb[2],ax),max(b.bb[3],az)];
      C.copy(wc).multiplyScalar(.93+.07*abs((bx-ax)/(L||1)));
      const blank=L<1.6;quad(o,[[ax,y,az],[bx,y,bz],[bx,top,bz],[ax,top,az]],blank?[[0,0],[0,0],[0,0],[0,0]]:[[s,0],[s+u,0],[s+u,fl],[s,fl]],C)}
    if(b.r){let q=[0,1,2,3].map(i=>[b.r[i*2],b.r[i*2+1]]);if(hypot(q[1][0]-q[0][0],q[1][1]-q[0][1])<hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]))q=[q[1],q[2],q[3],q[0]];
      const w=hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]),L=hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),ex=[(q[1][0]-q[0][0])/L,(q[1][1]-q[0][1])/L],ez=[(q[2][0]-q[1][0])/w,(q[2][1]-q[1][1])/w];
      const ov=b.k==1?.25:.6,rh=w*(b.k==3?.62:.34),dr=ov*rh/(w/2),cx=(q[0][0]+q[2][0])/2,cz=(q[0][1]+q[2][1])/2,P=(a,c,yy)=>[cx+ex[0]*a+ez[0]*c,yy,cz+ex[1]*a+ez[1]*c],l=L/2,h=w/2,Z=[[0,0],[0,0],[0,0],[0,0]];
      for(const s of[-1,1]){C.copy(rc).multiplyScalar(s>0?1:.92);quad(rf,[P(-l-ov,s*(h+ov),top-dr),P(l+ov,s*(h+ov),top-dr),P(l+ov,0,top+rh),P(-l-ov,0,top+rh)],Z,C);
        C.copy(wc).multiplyScalar(.94);quad(rf,[P(s*l,-h,top-.02),P(s*l,h,top-.02),P(s*l,0,top+rh-.05)],Z,C)}
      if(b.k==0&&id%3){C.set(0x8c6a58);const a=l*.4,t=.35;for(const [u,v,s,d]of[[-t,-t,t,-t],[t,-t,t,t],[t,t,-t,t],[-t,t,-t,-t]])quad(rf,[P(a+u,h*.3+v,top+rh*.5),P(a+s,h*.3+d,top+rh*.5),P(a+s,h*.3+d,top+rh+.7),P(a+u,h*.3+v,top+rh+.7)],Z,C)}
      if(b.k==3){ // frei gestalteter Turm am Giebel
        const big=/Barthol/.test(b.n||''),tw=big?5.5:2.2,th=big?25:rh+b.h+2,ty=big?top-b.h:b.y,at=big?-l-tw/2:-l*.75;C.copy(wc);
        const c4=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[at+u*tw/2,v*tw/2]);
        for(let i=0;i<4;i++){const a=c4[i],c=c4[(i+1)%4];quad(rf,[P(a[0],a[1],ty),P(c[0],c[1],ty),P(c[0],c[1],ty+th),P(a[0],a[1],ty+th)],Z,C);
          const k=1.12,r2=new T.Color(0x5a4038);quad(rf,[P(at+(a[0]-at)*k,a[1]*k,ty+th),P(at+(c[0]-at)*k,c[1]*k,ty+th),P(at,0,ty+th+tw*(big?2.3:1.6))],Z,r2)}}
    }else{cap(top,rc)}
    if(b.x)return; // ragt laut Karte in die Fahrbahn: sichtbar, aber ohne Aufprall
    for(let x=floor(b.bb[0]/CELL);x<=floor(b.bb[2]/CELL);x++)for(let z=floor(b.bb[1]/CELL);z<=floor(b.bb[3]/CELL);z++)put(bGrid,x*4096+z,b);
  });
  for(const c of ch.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(c.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(c.u,2));g.setAttribute('color',new T.Float32BufferAttribute(c.c,3));g.setIndex(c.i);g.computeVertexNormals();
    const m=new T.Mesh(g,c.m=='r'?roofM:wallM[c.m]);m.castShadow=m.receiveShadow=true;scene.add(m)}
}

/* ---------- Bäume, Lampen, Haltestellen ---------- */
const lampM=new T.MeshLambertMaterial({color:0xfff2d0,emissive:0xffcf80,emissiveIntensity:0});
const dummy=new T.Object3D();
function inst(geo,mat,list,shadow=true){ // in Kacheln, damit nur Sichtbares gezeichnet wird
  const by=new Map();list.forEach(v=>put(by,floor(v[0]/450)+'_'+floor(v[2]/450),v));
  for(const l of by.values()){const m=new T.InstancedMesh(geo,mat,l.length);l.forEach(([x,y,z,s=1,ry=0,c],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(0,ry,0);dummy.scale.setScalar(s);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(c)m.setColorAt(i,c)});m.castShadow=shadow;m.computeBoundingSphere();scene.add(m)}}
{ const tr=[[],[]],st=[];
  for(let i=0;i<D.trees.length;i+=3){const x=D.trees[i],z=D.trees[i+1],k=D.trees[i+2],con=k==2?rnd()<.35:rnd()<.12,s=(k==2?1.25:k?1:.62)*(.8+rnd()*.5),c=new T.Color().setHSL(con?.33+rnd()*.04:.23+rnd()*.07,.36+rnd()*.12,con?.2+rnd()*.05:.27+rnd()*.09),v=[x,ground(x,z)-.1,z,s,rnd()*6,c];tr[+con].push(v);st.push(v.slice(0,5))}
  const blob=new T.IcosahedronGeometry(2.7,1),a=blob.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),f=1+.13*sin(x*3+z*2)*cos(y*3);a.setXYZ(i,x*f,y*f*1.15+5,z*f)}blob.computeVertexNormals();
  const cone=new T.ConeGeometry(2.1,8.5,7);cone.translate(0,5.6,0);const stem=new T.CylinderGeometry(.18,.27,3.4,5);stem.translate(0,1.6,0);
  const lm=new T.MeshLambertMaterial({color:0xffffff,flatShading:true});inst(blob,lm,tr[0]);inst(cone,lm,tr[1]);inst(stem,new T.MeshLambertMaterial({color:0x6a503a}),st,false);
  const L=[];for(const w of D.ways)if(['secondary','tertiary','residential'].includes(w.c)&&!w.b){let c=20;for(let q=1;q<w.p.length;q++){const a=w.p[q-1],b=w.p[q],l=hypot(nx(b)-nx(a),nz(b)-nz(a));for(;c<l;c+=42){const p=at(a,b,c/l,w),dx=(nx(b)-nx(a))/l,dz=(nz(b)-nz(a))/l,o=w.w/2+1;const x=p[0]-dz*o,z=p[2]+dx*o;if(!hit(x,z,.6)&&!onRoad(x,z)&&nearHouse(x,z))L.push([x,p[1],z,1,atan2(-dx,-dz)+PI])}c-=l}}
  const mast=new T.CylinderGeometry(.06,.09,6,5);mast.translate(0,3,0);const head=new T.BoxGeometry(1.3,.12,.3);head.translate(.55,6,0);
  inst(mast,new T.MeshLambertMaterial({color:0x7d858a}),L,false);inst(head,lampM,L,false);
  const gt=tex(canvas(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'#ffdf9acc');r.addColorStop(.3,'#ffc86a44');r.addColorStop(1,'#ffc86a00');g.fillStyle=r;g.fillRect(0,0,64,64)}));
  const pg=new T.PlaneGeometry(15,15);pg.rotateX(-PI/2);pg.translate(1.6,.25,0);const pm=new T.MeshBasicMaterial({map:gt,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-10});inst(pg,pm,L,false);glow.push(pm);
  const pp=L.flatMap(v=>[v[0],v[1]+5.9,v[2]]),pgm=new T.PointsMaterial({map:gt,size:5,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}),bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute(pp,3));scene.add(new T.Points(bg,pgm));glow.push(pgm);
  // Haltestellen
  const pole=new T.CylinderGeometry(.05,.05,2.7,6);pole.translate(0,1.35,0);const S=[];
  for(const [n,x0,z0] of D.stops){let x=x0,z=z0;const r=road(x,z,null);if(r&&r.d<r.s.w.w/2+1){const s=r.s,dx=(nx(s.b)-nx(s.a))/s.L,dz=(nz(s.b)-nz(s.a))/s.L,e=sign((x-r.p[0])*-dz+(z-r.p[2])*dx)||1;x=r.p[0]-dz*e*(s.w.w/2+1.3);z=r.p[2]+dx*e*(s.w.w/2+1.3)}
    const y=ground(x,z);S.push([x,y,z]);const sp=new T.Sprite(new T.SpriteMaterial({map:tex(canvas(512,128,g=>{g.fillStyle='#fff';g.fillRect(0,0,512,128);g.fillStyle='#0a4a9c';g.fillRect(0,0,110,128);g.fillStyle='#fff';g.font='bold 84px Arial';g.textAlign='center';g.fillText('H',55,94);g.fillStyle='#10203a';g.textAlign='left';let f=50;do g.font=`bold ${f--}px Arial Narrow,Arial`;while(g.measureText(n).width>380);g.fillText(n,122,80)}))}));sp.scale.set(2.8,.7,1);sp.position.set(x,y+2.9,z);scene.add(sp)}
  inst(pole,new T.MeshLambertMaterial({color:0x0a4a9c}),S,false);
}
function onRoad(x,z){const r=road(x,z,null,8);return r&&r.d<r.s.w.w/2+.4}
function nearHouse(x,z){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if(bGrid.has(key(x+i*CELL,z+j*CELL)))return true}
/** Kreis gegen Hausgrundrisse; liefert Verschiebung nach außen */
function hit(x,z,r){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=bGrid.get(key(x+i*r,z+j*r));if(l)for(const b of l){
  if(x<b.bb[0]-r||x>b.bb[2]+r||z<b.bb[1]-r||z>b.bb[3]+r)continue;const p=b.p,n=p.length;let inside=false,bd=1e9,qx=0,qz=0;
  for(let i=0,k=n-2;i<n;k=i,i+=2){const ax=p[k],az=p[k+1],bx=p[i],bz=p[i+1];if((az>z)!=(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
    const t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/((bx-ax)**2+(bz-az)**2||1),0,1),cx=ax+(bx-ax)*t,cz=az+(bz-az)*t,d=hypot(x-cx,z-cz);if(d<bd){bd=d;qx=cx;qz=cz}}
  if(inside||bd<r){const l=bd||1,s=inside?-(bd+r):r-bd;return[(x-qx)/l*s,(z-qz)/l*s]}}}return null}

/* ---------- Fahrzeuge ---------- */
const CARS=[{n:'Kleinwagen',e:0,c:0xc8262c,v:39,a:4.6,l:3.6,w:1.62,h:1.42,s:'Start'},{n:'Kombi',e:400,c:0x24508f,v:50,a:6.4,l:4.6,w:1.8,h:1.46},{n:'Landbus',e:900,c:0xf3c81e,v:29,a:3.1,l:10.4,w:2.5,h:2.95}];
const glass=new T.MeshStandardMaterial({color:0x1b2a35,roughness:.15,metalness:.3}),tyre=new T.MeshLambertMaterial({color:0x17181a}),rim=new T.MeshStandardMaterial({color:0xb8bcc0,roughness:.4,metalness:.6}),dark=new T.MeshLambertMaterial({color:0x25282c});
function makeCar(k,color=k.c){
  const g=new T.Group(),paint=new T.MeshStandardMaterial({color,roughness:.35,metalness:.15}),L=k.l/2,W=k.w,bus=k.l>8,wr=bus?.48:.31;
  const ex=(pts,w,m)=>{const s=new T.Shape(pts.map(p=>new T.Vector2(...p))),q=new T.ExtrudeGeometry(s,{depth:w-.12,bevelSize:.06,bevelThickness:.06,bevelSegments:2});q.translate(0,0,-(w-.12)/2);q.rotateY(-PI/2);const e=new T.Mesh(q,m);e.castShadow=true;g.add(e);return e}; // Shape-x → Fahrtrichtung +z
  const box=(w,h,d,x,y,z,m)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);g.add(b);return b};
  if(bus){ex([[-L,.4],[L,.4],[L,1.25],[L-.12,2.9],[-L,2.9]],W,paint);box(W+.03,1.05,k.l-1,0,1.95,-.2,glass);box(W-.3,1.35,.1,0,1.85,L+.0,glass);box(W-.4,.9,.1,0,2,-L-.03,glass);
    for(let z=-L+1.6;z<L-1;z+=1.6)box(W+.05,1.1,.1,0,1.95,z,paint);box(W+.04,.22,k.l-.1,0,.55,0,dark);
    const t=tex(canvas(256,48,c=>{c.fillStyle='#111';c.fillRect(0,0,256,48);c.fillStyle='#ffb52e';c.font='bold 34px Arial';c.textAlign='center';c.fillText('MÄDER',128,37)}));const s=new T.Mesh(new T.PlaneGeometry(1.7,.32),new T.MeshBasicMaterial({map:t}));s.position.set(0,2.72,L+.09);g.add(s);
  }else{const hh=k.h,kb=k.l>4;ex([[-L,.3],[L,.3],[L+.02,.6],[L-.15,.8],[L*.45,.92],[-L,.94],[-L-.04,.6]],W,paint);
    const cab=[[L*.48,.88],[L*.12,hh-.06],[-L*(kb?.78:.62),hh-.04],[-L*.97,.88]];ex(cab,W-.14,glass);ex([[L*.13,hh-.1],[L*.1,hh],[-L*(kb?.77:.6),hh],[-L*(kb?.82:.68),hh-.1]],W-.16,paint);
    for(const s of[-1,1]){box(.05,.5,.09,s*(W/2-.055),1.13,-L*.12,paint);box(.05,.5,.13,s*(W/2-.055),1.13,-L*.6,paint);box(.16,.12,.1,s*(W/2+.07),1,L*.36,paint)}
    box(W-.1,.16,.12,0,.42,L+.03,dark);box(W-.1,.16,.12,0,.42,-L-.03,dark)}
  const hl=new T.MeshStandardMaterial({color:0xf8f6ea,emissive:0xfff1c8,emissiveIntensity:.2}),tl=new T.MeshStandardMaterial({color:0x8c1116,emissive:0xff1a1a,emissiveIntensity:.15});
  for(const s of[-1,1]){box(.34,.16,.1,s*(W/2-.27),bus?.85:.68,L+.03,hl);box(.24,.22,.08,s*(W/2-.2),bus?.95:.74,-L-.05,tl)}
  const pl=tex(canvas(128,32,c=>{c.fillStyle='#fff';c.fillRect(0,0,128,32);c.fillStyle='#c22';c.fillRect(0,0,128,2);c.fillRect(0,30,128,2);c.fillStyle='#111';c.font='bold 24px Arial';c.textAlign='center';c.fillText('FK 6841',64,25)}));
  const pm=new T.Mesh(new T.PlaneGeometry(.52,.13),new T.MeshLambertMaterial({map:pl}));pm.position.set(0,.55,-L-.11);pm.rotation.y=PI;g.add(pm);
  const wh=[];for(const f of[1,-1])for(const s of[-1,1]){const h=new T.Group(),q=new T.Group(),c=new T.CylinderGeometry(wr,wr,.22,16),r=new T.CylinderGeometry(wr*.6,wr*.6,.24,8);c.rotateZ(PI/2);r.rotateZ(PI/2);q.add(new T.Mesh(c,tyre),new T.Mesh(r,rim));h.add(q);h.position.set(s*(W/2-.1),wr,f*L*(bus?.6:.62));g.add(h);wh.push({h,q,f})}
  g.userData={wh,wr,hl,tl};return g}
const me={x:0,z:0,y:0,a:0,v:0,st:0,car:null,k:CARS[0],pitch:0,roll:0};
const spot=new T.SpotLight(0xfff0cf,0,75,.55,.6,1.1);scene.add(spot,spot.target);
function setCar(i){if(me.car)scene.remove(me.car);me.k=CARS[i];me.car=makeCar(me.k);me.car.rotation.order='YXZ';scene.add(me.car);save.car=i;startA=null}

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
const PL=[];{ const nm={'Hl. Apostel Bartholomäus':'Pfarrkirche','ADEG Rainer':'ADEG','Ortsfeuerwehr Mäder':'Feuerwehr','Gemeindeamt Mäder':'Gemeindeamt','Öko-Mittelschule Mäder':'Öko-Mittelschule','Volksschule Mäder':'Volksschule','Schulheim Mäder':'Schulheim','Kindergarten Mäder':'Kindergarten','Zollstelle Mäder':'Zollamt Mäder','J.J. Ender Saal':'J.-J.-Ender-Saal','St. Rochus':'Kapelle St. Rochus','Pumpwerk Mäder':'Pumpwerk am Rhein','Gasthof Rose':'Gasthof Rose','Amann Girrbach AG':'Amann Girrbach'},seen=new Set;
  const add=(n,x,z)=>{if(seen.has(n))return;let b=null,bd=80;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const r=road(x+i*30,z+j*30,null,60);if(r&&comp.get(r.s.a)==MAIN&&!r.s.w.c.startsWith('motorway')){const d=hypot(r.p[0]-x,r.p[2]-z);if(d<bd){bd=d;b=r}}}if(b){seen.add(n);PL.push({n,x:b.p[0],z:b.p[2],y:b.p[1],node:b.t<.5?b.s.a:b.s.b,ox:x,oz:z})}};
  for(const b of D.buildings)if(nm[b.n])add(nm[b.n],(b.bb[0]+b.bb[2])/2,(b.bb[1]+b.bb[3])/2);
  for(const[n,x,z]of D.stops)if(n.startsWith('Mäder')||n=='Baggersee'||n=='Kriessern Dorf')add(n.replace(/^Mäder /,'Haltestelle '),x,z)}
let job=null,path=null;
const ring=new T.Group();{const m=new T.MeshBasicMaterial({color:0xd5232b,transparent:true,opacity:.8});const a=new T.Mesh(new T.TorusGeometry(4.5,.22,6,40),m);a.rotation.x=PI/2;a.position.y=.4;const b=new T.Mesh(new T.CylinderGeometry(4.4,4.4,26,32,1,true),new T.MeshBasicMaterial({color:0xd5232b,transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false}));b.position.y=13;ring.add(a,b);scene.add(ring)}
const WHO=['Oma Rosi','Lukas','Frau Amann','Familie Ender','Jonas','Miriam','Herr Fend','Selin','Tante Helga'];
function pick(from,lo,hi){const l=PL.filter(p=>{const d=hypot(p.x-from.x,p.z-from.z);return d>lo&&d<hi&&route(near(from),p.node)});return l[floor(Math.random()*l.length)]||PL.find(p=>p!==from)}
function near(p){if(p.node!=null)return p.node;let r=null;for(const f of[30,60]){r=road(p.x,p.z,me.y,f)||road(p.x,p.z,null,f);if(r&&comp.get(r.s.a)==MAIN)break}if(!r)return PL[0].node;const vor=cos(me.a)*(nz(r.s.b)-nz(r.s.a))+sin(me.a)*(nx(r.s.b)-nx(r.s.a))>0;return r.s.w.o||vor?r.s.b:r.s.a}
function newJob(){const a=pick(me,120,900),b=pick(a,350,2400);job={who:WHO[floor(Math.random()*WHO.length)],a,b,st:0,bump:0};goal()}
function goal(){const p=job.st?job.b:job.a;ring.position.set(p.x,p.y,p.z);path=null;reroute();$('#job b').textContent=job.st?`Ziel: ${job.b.n}`:`${job.who} abholen`}
function reroute(){const p=job.st?job.b:job.a;path=route(near(me),p.node)}
let mt;function msg(t){const m=$('#msg');m.textContent=t;m.classList.add('on');clearTimeout(mt);mt=setTimeout(()=>m.classList.remove('on'),2600)}

/* ---------- Verkehr ---------- */
const cars=[];{const cols=[0xdddddd,0x35383d,0x7d8a94,0x2d5c86,0x8c2f2c,0x496b50,0xe9e4d6];
  const es=[...adj].filter(([a])=>comp.get(a)==MAIN).flatMap(([,l])=>l).filter(e=>e.L>12&&!['service','living_street'].includes(e.s.w.c));
  for(let i=0;i<(mobile?22:38);i++){const e=es[floor(rnd()*es.length)],c=makeCar(CARS[i%5==4?2:i%2],i%5==4?0xf3c81e:cols[i%7]);c.rotation.order='YXZ';scene.add(c);cars.push({e,from:e.f?e.s.a:e.s.b,d:rnd()*e.L,v:8,m:c,x:1e6,z:1e6,a:null,r:i%5==4?2.6:1.5,long:i%5==4})}}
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
  c.y=p[1];const vis=hypot(c.x-me.x,c.z-me.z)<900;c.m.visible=vis;if(vis){c.m.position.set(c.x,c.y+.12,c.z);c.m.rotation.y=c.a;for(const w of c.m.userData.wh)w.q.rotation.x+=c.v*dt/c.m.userData.wr}}}
function respawn(c){const k=[...adj.keys()].filter(a=>comp.get(a)==MAIN&&hypot(nx(a)-me.x,nz(a)-me.z)>250),a=k[floor(Math.random()*k.length)];c.from=a;c.e=adj.get(a)[0];c.d=0;c.a=null;c.stuck=0;c.v=5}

/* ---------- Licht und Wetter ---------- */
const skyM=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{a:{value:new T.Color},b:{value:new T.Color},s:{value:new T.Vector3},g:{value:new T.Color},n:{value:0}},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec3 d;uniform vec3 a,b,s,g;uniform float n;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}void main(){vec3 e=normalize(d);float t=pow(clamp(e.y,0.,1.),.5);vec3 c=mix(b,a,t);float q=max(dot(e,s),0.);c+=g*(pow(q,8.)*.35+pow(q,900.)*3.);c+=n*step(.9985,h(floor(e*230.)))*clamp(e.y*4.,0.,1.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'});
const sky=new T.Mesh(new T.SphereGeometry(28000,24,16),skyM);sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
const TIME=[{n:'Tag',a:0x3f86c9,b:0xc8dfec,s:[-.5,.8,.45],g:0xfff2d0,si:3.1,sc:0xfff3dc,hi:2.3,hs:0xd6e8f5,hg:0x7e8a5c,far:0xffffff,e:1,l:0},
 {n:'Abend',a:0x46719f,b:0xf4c795,s:[-.88,.24,.2],g:0xffb566,si:2.7,sc:0xffbe7a,hi:2.1,hs:0xb9c6dc,hg:0x756a4c,far:0xe8bfa0,e:1,l:.45},
 {n:'Nacht',a:0x060d1c,b:0x1b2e48,s:[.4,.6,-.5],g:0x223048,si:.32,sc:0x9fb8e8,hi:1.1,hs:0x6b86b8,hg:0x24303a,far:0x1c2a40,e:1.15,l:1}];
let time=0,rain=false,cur;const dir=new T.Vector3;
function light(){const t=cur=TIME[time],w=rain?.45:1,gr=new T.Color(time==2?0x141d2a:0x9aa6ae),B=new T.Color(t.b).lerp(gr,rain?.7:0);skyM.uniforms.a.value.set(t.a).lerp(gr,rain?.75:0);skyM.uniforms.b.value.copy(B);dir.set(...t.s).normalize();skyM.uniforms.s.value.copy(dir);skyM.uniforms.g.value.set(rain?0:t.g);skyM.uniforms.n.value=t.l==1&&!rain?.8:0;
  sun.color.set(t.sc);sun.intensity=t.si*w;hemi.color.set(t.hs);hemi.groundColor.set(t.hg);hemi.intensity=t.hi*(rain?1.1:1);scene.fog.color.copy(B);scene.fog.near=rain?80:500;scene.fog.far=rain?1300:4200;farM.color.set(t.far).lerp(gr,rain?.55:0);R.toneMappingExposure=t.e;
  wallM[0].emissiveIntensity=wallM[2].emissiveIntensity=t.l*.95;lampM.emissiveIntensity=t.l*2.5;glow.forEach(m=>m.opacity=t.l==1?.8:t.l*.4);spot.intensity=t.l*90;
  roadM.roughness=rain?.35:.95;rainO.visible=rain;for(const c of[me.car,...cars.map(c=>c.m)])if(c)c.userData.hl.emissiveIntensity=.2+t.l*3;
  $('#bz').textContent=t.n;$('#br').textContent=rain?'Trocken':'Regen';document.querySelectorAll('#zeit button').forEach((b,i)=>b.setAttribute('aria-pressed',i==time))}
const rainN=mobile?1200:2600,rp=new Float32Array(rainN*6);for(let i=0;i<rainN;i++){const x=(Math.random()-.5)*50,y=Math.random()*24,z=(Math.random()-.5)*50;rp.set([x,y,z,x+.04,y+.75,z],i*6)}
const rainG=new T.BufferGeometry();rainG.setAttribute('position',new T.BufferAttribute(rp,3));const rainO=new T.LineSegments(rainG,new T.LineBasicMaterial({color:0xcfdbe4,transparent:true,opacity:.42,fog:false}));rainO.frustumCulled=false;rainO.visible=false;scene.add(rainO);

/* ---------- Ton ---------- */
let au=null;function sound(){if(au){au.on=!au.on;au.c[au.on?'resume':'suspend']();$('#bt').textContent=au.on?'Ton aus':'Ton an';return}
  try{const c=new AudioContext,o=c.createOscillator(),o2=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain(),h=c.createOscillator(),hg=c.createGain();o.type='sawtooth';o2.type='square';f.type='lowpass';f.frequency.value=320;g.gain.value=.05;o.connect(f);o2.connect(f);f.connect(g);g.connect(c.destination);h.type='square';h.frequency.value=410;hg.gain.value=0;h.connect(hg);hg.connect(c.destination);o.start();o2.start();h.start();au={c,o,o2,g,hg,f,on:true};$('#bt').textContent='Ton aus'}catch{}}
function horn(){if(au)au.hg.gain.setTargetAtTime(.05,au.c.currentTime,.01),au.hg.gain.setTargetAtTime(0,au.c.currentTime+.35,.03)}

/* ---------- Karte ---------- */
const mapC=canvas(2000,2000*(Z1-Z0)/(X1-X0)|0,(g,W)=>{const k=W/(X1-X0),f=(x,z)=>[(x-X0)*k,(z-Z0)*k];g.fillStyle='#dfe8d6';g.fillRect(0,0,W,W);
  for(const[t,p]of D.areas)if(t=='w'){g.beginPath();poly(g,f,p);g.fillStyle='#b9d3a6';g.fill()}
  g.fillStyle=g.strokeStyle='#8fc0dd';for(const rs of D.water){g.beginPath();rs.forEach(p=>poly(g,f,p));g.fill('evenodd')}
  g.fillStyle='#c0b9ad';for(const b of D.buildings){g.beginPath();poly(g,f,b.p);g.fill()}
  g.lineCap=g.lineJoin='round';for(const pass of[0,1])for(const w of D.ways){if(!w.d&&pass==0)continue;g.beginPath();w.p.forEach((n,i)=>g[i?'lineTo':'moveTo'](...f(nx(n),nz(n))));const mw=w.c.startsWith('motorway'),q=w.d?max(3.4,w.w*k*1.1):1;g.lineWidth=pass?q:q+2;g.strokeStyle=pass?(w.d?(mw?'#7ea6d8':w.w>6?'#ffe08a':'#fff'):'#b3a58a'):'#8d9388';g.stroke()}
  if(D.border.length){g.beginPath();poly(g,f,D.border);g.strokeStyle='#0a4a9c';g.setLineDash([14,9]);g.lineWidth=3;g.stroke();g.setLineDash([])}});
const MK=2000/(X1-X0);
function drawMap(g,W,HH,cx,cz,s,rot,big){g.setTransform(1,0,0,1,0,0);g.fillStyle='#dfe8d6';g.fillRect(0,0,W,HH);g.translate(W/2,HH/2);g.rotate(rot);g.scale(s,s);g.translate(-cx,-cz);g.drawImage(mapC,X0,Z0,X1-X0,Z1-Z0);
  if(path){g.beginPath();path.r.forEach((n,i)=>g[i?'lineTo':'moveTo'](nx(n),nz(n)));g.lineTo(ring.position.x,ring.position.z);g.strokeStyle='#d5232b';g.lineWidth=(big?5:7)/s;g.lineJoin='round';g.stroke()}
  const dot=(x,z,r,c)=>{g.beginPath();g.arc(x,z,r/s,0,7);g.fillStyle=c;g.fill();g.strokeStyle='#fff';g.lineWidth=3/s;g.stroke()};
  const u=devicePixelRatio>1?2:1;
  if(big){g.textAlign='center';const used=[];for(const p of PL){if(p.n.startsWith('Halte')&&s<.7*u)continue;g.font=`600 ${14*u/s}px "DIN Alternate",Bahnschrift,Arial`;const w=g.measureText(p.n).width/2;dot(p.ox,p.oz,4*u,'#0a4a9c');const y=p.oz-10*u/s;if(used.some(q=>abs(q[0]-p.ox)<w+q[2]&&abs(q[1]-y)<17*u/s))continue;used.push([p.ox,y,w]);g.lineWidth=4*u/s;g.strokeStyle='#fff';g.strokeText(p.n,p.ox,y);g.fillStyle='#10203a';g.fillText(p.n,p.ox,y)}}
  if(job)dot(ring.position.x,ring.position.z,big?9*u:10,'#d5232b');
  g.save();g.translate(me.x,me.z);g.rotate(-me.a);g.scale((big?1.1*u:1.6)/s,(big?1.1*u:1.6)/s);g.beginPath();g.moveTo(0,11);g.lineTo(8,-8);g.lineTo(0,-4);g.lineTo(-8,-8);g.closePath();g.fillStyle='#0a4a9c';g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.stroke();g.restore()}
const mv={x:0,z:0,s:.4};function bigMap(){const c=$('#map canvas'),r=min(devicePixelRatio,2);c.width=innerWidth*r;c.height=innerHeight*r;drawMap(c.getContext('2d'),c.width,c.height,mv.x,mv.z,mv.s*r,0,1)}
function openMap(o){$('#map').hidden=!o;if(o){mv.x=me.x;mv.z=me.z;mv.s=innerWidth<700?.35:.5;bigMap()}}
{const c=$('#map canvas'),P=new Map;c.onpointerdown=e=>{P.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId)};c.onpointerup=c.onpointercancel=e=>P.delete(e.pointerId);
 c.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];if(P.size==2){const q=[...P].find(([k])=>k!=e.pointerId)[1];mv.s=clamp(mv.s*hypot(n[0]-q[0],n[1]-q[1])/(hypot(o[0]-q[0],o[1]-q[1])||1),.15,4)}else{mv.x-=(n[0]-o[0])/mv.s;mv.z-=(n[1]-o[1])/mv.s}P.set(e.pointerId,n);bigMap()};
 c.onwheel=e=>{mv.s=clamp(mv.s*Math.exp(-e.deltaY*.0015),.15,4);bigMap()}}

/* ---------- Bedienung ---------- */
const K={};const KM={ArrowUp:'u',KeyW:'u',ArrowDown:'d',KeyS:'d',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',Space:'b'};
let play=false,view=0;
addEventListener('keydown',e=>{if(!play)return;if(KM[e.code]){K[KM[e.code]]=1;e.preventDefault()}else if(!e.repeat)({KeyC:()=>view=(view+1)%3,KeyM:()=>openMap($('#map').hidden),KeyH:horn,KeyR:reset,Escape:()=>openMap(false)})[e.code]?.()});
addEventListener('keyup',e=>{if(KM[e.code])K[KM[e.code]]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});
document.querySelectorAll('.touch button').forEach(b=>{const k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();K[k]=1;b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=()=>K[k]=0});
document.addEventListener('contextmenu',e=>e.preventDefault());
$('#bk').onclick=()=>view=(view+1)%3;$('#bz').onclick=()=>{time=(time+1)%3;light()};$('#br').onclick=()=>{rain=!rain;light()};$('#bt').onclick=sound;$('#mini').onclick=()=>openMap(true);$('#mx').onclick=()=>openMap(false);
$('#q').onclick=()=>$('#info').hidden=false;$('#ix').onclick=()=>$('#info').hidden=true;
$('#bg').onclick=()=>{play=false;me.v=0;$('#hud').hidden=true;$('#start').hidden=false;garage()};
document.querySelectorAll('#hud button').forEach(b=>b.addEventListener('click',()=>b.blur()));
$('#zeit').append(...TIME.map((t,i)=>{const b=document.createElement('button');b.textContent=t.n;b.onclick=()=>{time=i;light()};return b}));
function garage(){$('#cars').replaceChildren(...CARS.map((c,i)=>{const b=document.createElement('button'),own=save.own.includes(i),s=document.createElement('small');b.textContent=c.n;s.textContent=own?`${Math.round(c.v*3.6)} km/h`:`${c.e} € kaufen`;b.append(s);b.setAttribute('aria-pressed',save.car==i);
  b.onclick=()=>{if(!own){if(save.eur<c.e){s.textContent=`Noch ${c.e-save.eur} €`;return}save.eur-=c.e;save.own.push(i)}setCar(i);store();light();garage()};return b}));
  $('#go').disabled=false;$('#go').textContent=save.done?`Losfahren (${save.eur} €)`:'Losfahren'}
$('#go').onclick=()=>{play=true;$('#start').hidden=true;$('#hud').hidden=false;camP=null;if(!job){newJob();reset()}document.activeElement.blur()};
/** Zurück auf die nächste Straße, Nase in Richtung Ziel */
function reset(){let r=null;for(const f of[14,30,60]){r=road(me.x,me.z,me.y,f)||road(me.x,me.z,null,f);if(r&&comp.get(r.s.a)==MAIN)break;r=null}
  if(!r){const p=PL[0];r=road(p.x,p.z,null,20)}
  const s=r.s;let to=s.b;if(!s.w.o){if(job){const g=(job.st?job.b:job.a).node,c=(n,l)=>(route(n,g)?.c??1e9)+l;if(c(s.a,r.t*s.L)<c(s.b,(1-r.t)*s.L))to=s.a}else if(cos(me.a)*(nz(s.b)-nz(s.a))+sin(me.a)*(nx(s.b)-nx(s.a))<0)to=s.a}
  const f=to==s.b?s.a:s.b,dx=(nx(to)-nx(f))/s.L,dz=(nz(to)-nz(f))/s.L,o=s.w.o?0:s.w.w*.22;me.x=r.p[0]-dz*o;me.z=r.p[2]+dx*o;me.y=r.p[1];me.a=atan2(dx,dz);me.v=0;me.st=0;camP=null;startA=null;if(job)reroute()}

/* ---------- Fahren ---------- */
function drive(dt){const k=me.k,fwd=k.a,off=!(me.r&&me.r.d<me.r.s.w.w/2+1),vmax=off?min(k.v,13):k.v;
  let a=0;if(K.u)a+=me.v<0?9:fwd*(1-max(0,me.v)/vmax);if(K.d)a-=me.v>.5?9.5:me.v>-6?3:0;if(K.b)a-=sign(me.v)*min(11,abs(me.v)/dt);
  if(me.v>vmax)a-=4;a-=sign(me.v)*min(abs(me.v)/dt,.35+me.v*me.v*.0009);a-=clamp(me.slope||0,-.3,.3)*(abs(me.v)>.4||K.u?6:0);me.v+=a*dt;
  const ms=(rain?.75:1)*clamp(9/(8+abs(me.v)),.07,.62),t=((K.l||0)-(K.r||0))*ms;me.st+=clamp(t-me.st,-2.4*dt,2.4*dt);
  me.a+=me.v*Math.tan(me.st)/(k.l*.62)*dt;me.x+=sin(me.a)*me.v*dt;me.z+=cos(me.a)*me.v*dt;
  const B=12;if(me.x<X0+B||me.x>X1-B||me.z<Z0+B||me.z>Z1-B){me.x=clamp(me.x,X0+B,X1-B);me.z=clamp(me.z,Z0+B,Z1-B);if(abs(me.v)>2)msg('Hier endet die Karte');me.v*=.5}
  const n=k.l>8?[-.38,-.13,.13,.38]:[-.27,.27],r=k.w/2+.05;for(const f of n){const x=me.x+sin(me.a)*k.l*f,z=me.z+cos(me.a)*k.l*f,h=hit(x,z,r);if(h){me.x+=h[0];me.z+=h[1];bump('Haus')}
    for(const c of cars){if(abs(c.x-x)>8||abs(c.z-z)>8||abs(c.y-me.y)>2.5)continue;for(const q of c.long?[-3.6,-1.2,1.2,3.6]:[-1,1]){const dx=x-c.x-sin(c.a)*q,dz=z-c.z-cos(c.a)*q,d=hypot(dx,dz),m=r+(c.long?1.2:.85);if(d<m&&d>.01){me.x+=dx/d*(m-d);me.z+=dz/d*(m-d);c.v=0;bump('Auto')}}}}
  function bump(w){if(window.G?.log)window.G.log.push(w+' '+(me.x|0)+','+(me.z|0)+' '+(me.r?.s.w.n||me.r?.s.w.c));if(abs(me.v)>3){if(job&&job.st)job.bump++;msg('Rums!')}me.v*=-.15}
  const y=surf(me.x,me.z,me.y),l=k.l*.3,yf=surf(me.x+sin(me.a)*l,me.z+cos(me.a)*l,me.y+.3),yb=surf(me.x-sin(me.a)*l,me.z-cos(me.a)*l,me.y+.3);me.slope=(yf-yb)/(2*l);me.y+=(y-me.y)*min(1,dt*14);
  me.pitch+=(-Math.atan(me.slope)-clamp(a,-9,6)*.0035-me.pitch)*min(1,dt*7);me.roll+=(-me.st*me.v*.012-me.roll)*min(1,dt*6)}
/** Wie weit kann die Kamera in Richtung (dx,dz) zurück, ohne in ein Haus zu geraten? */
function clear(dx,dz,d){for(let q=1.5;q<=d;q+=.7)if(hit(me.x+dx*q,me.z+dz*q,.7))return max(3.2,q-.9);return d}
let camP=null,camD=8,startA=null;const look=new T.Vector3,want=new T.Vector3;
function camera(dt,now){if(!play){ // Startbild: langsamer Blick auf Auto und Ort
    const R0=me.k.l>8?17:11,nar=innerWidth<700;if(startA==null){let b=-1;for(const o of[2.5,-2.5,2.1,-2.1,2.8,-2.8,.7,-.7]){const c=min(...[-.25,0,.25].map(e=>clear(sin(me.a+o+e),cos(me.a+o+e),R0+5)));if(c>b+.5){b=c;startA=o}}}
    const q=me.a+startA+sin(now*.00006)*.2,r=clear(sin(q),cos(q),R0);cam.position.set(me.x+sin(q)*r,me.y+(nar?4.5:3),me.z+cos(q)*r);look.set(me.x,me.y+(nar?-1.8:.9),me.z);cam.lookAt(look);
    if(!nar){cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.17,0,innerWidth,innerHeight)}camP=null;return}
  cam.clearViewOffset();const s=sin(me.a),c=cos(me.a),L=me.k.l;
  if(view==2){cam.position.set(me.x+s*(L*.5-(L>8?.1:1.1)),me.y+(L>8?2.1:1.28),me.z+c*(L*.5-(L>8?.1:1.1)));look.set(me.x+s*30,me.y+1.1+me.slope*28,me.z+c*30);cam.lookAt(look);camP=null;return}
  const sg=me.v<-2?-1:1,d0=(view?11:5.4)+L*(view?.8:.55),cl=clear(-s*sg,-c*sg,d0);camD=cl<camD?cl:camD+(cl-camD)*min(1,dt*2);const d=camD,h=(view?7:2)+(L>8?1.9:.6)+(d0-d)*.35;startA=null;want.set(me.x-s*d*sg,0,me.z-c*d*sg);want.y=max(me.y,ground(want.x,want.z))+h;
  if(!camP)camP=want.clone();camP.lerp(want,1-Math.exp(-dt*6));cam.position.copy(camP);look.set(me.x+s*4*sg,me.y+1.3,me.z+c*4*sg);cam.lookAt(look)}
function resize(){R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=innerWidth<innerHeight?74:60;cam.updateProjectionMatrix();if(!$('#map').hidden)bigMap()}
addEventListener('resize',resize);
let last=performance.now(),tk=0;
function step(dt){me.r=road(me.x,me.z,me.y,14);if($('#map').hidden&&play)drive(dt);traffic(dt)}
function frame(now){requestAnimationFrame(frame);const el=min(.1,(now-last)/1000);last=now;const n=Math.ceil(el/.034)||1;for(let i=0;i<n;i++)step(el/n);
  const c=me.car,u=c.userData;c.position.set(me.x,me.y+.12,me.z);c.rotation.set(me.pitch,me.a,me.roll);c.visible=!(view==2&&play);for(const w of u.wh){w.q.rotation.x+=me.v*el/u.wr;if(w.f>0)w.h.rotation.y=me.st}
  u.tl.emissiveIntensity=(K.d&&me.v>0)||K.b?3:.15+cur.l;camera(el,now);
  const s=sin(me.a),q=cos(me.a);spot.position.set(me.x+s*me.k.l*.5,me.y+1.1,me.z+q*me.k.l*.5);spot.target.position.set(me.x+s*24,me.y-.6+me.slope*20,me.z+q*24);
  sun.target.position.set(me.x+s*30,me.y,me.z+q*30);sun.position.copy(sun.target.position).addScaledVector(dir,220);sky.position.copy(cam.position);
  if(rain){rainO.position.copy(cam.position);rainO.position.y-=10;const a=rainG.attributes.position;for(let i=1;i<rp.length;i+=6){rp[i]-=22*el;if(rp[i]<0)rp[i]+=24;rp[i+3]=rp[i]+.75}a.needsUpdate=true}
  ring.visible=play&&!!job;ring.children[0].scale.setScalar(1+.06*sin(now*.005));
  if(play&&job){const p=job.st?job.b:job.a,d=hypot(p.x-me.x,p.z-me.z);if(d<6.5&&abs(me.v)<2){if(!job.st){job.st=1;job.bump=0;msg(`${job.who} ist eingestiegen`);goal()}else{const e=max(20,Math.round((60+hypot(job.a.x-job.b.x,job.a.z-job.b.z)*.12-job.bump*15)/5)*5);save.eur+=e;save.done++;store();msg(`Danke! +${e} €`);newJob()}}
    if((tk++&7)==0){if(!(tk>>3&7)&&!(path&&path.r.some(n=>hypot(nx(n)-me.x,nz(n)-me.z)<12)))reroute();
      if(path){let bi=0,bd=1e9;path.r.forEach((n,i)=>{const e=hypot(nx(n)-me.x,nz(n)-me.z);if(e<bd){bd=e;bi=i}});if(bi>0&&bd<15)path.r.splice(0,bi)}
      const m=$('#mini canvas');drawMap(m.getContext('2d'),280,280,me.x,me.z,.75,me.a+PI);$('#spd b').textContent=Math.round(abs(me.v)*3.6);
      const r=me.r&&me.r.d<me.r.s.w.w/2+3?me.r.s:null;$('#road').textContent=r?(r.w.n||'Zufahrt'):'Abseits der Straße';$('#lim').hidden=!r;if(r)$('#lim').textContent=r.lim;
      $('#job span').textContent=`${job.st?job.who+' fährt mit':job.a.n}, ${d>950?(d/1000).toFixed(1).replace('.',',')+' km':Math.round(d/10)*10+' m'}${d<14&&abs(me.v)>=2?', bitte anhalten':''} · ${save.eur} €`}}
  if(au&&au.on){const r=45+abs(me.v)%14*5+abs(me.v)*1.2;au.o.frequency.value=r;au.o2.frequency.value=r/2;au.f.frequency.value=K.u?520:280;au.g.gain.value=play?.045:0}
  R.render(scene,cam)}
{const p=PL.find(p=>p.n=='Gemeindeamt')||PL[0];me.x=p.x;me.z=p.z;me.y=p.y;me.r=null;reset()}
setCar(save.own.includes(save.car)?save.car:0);light();resize();garage();requestAnimationFrame(frame);
if(location.hash=='#test')window.G={log:[],me,K,PL,road,route,surf,ground,hit,D,cars,R,scene,cam,step,get job(){return job},get path(){return path},set(o){if('time'in o)time=o.time;if('rain'in o)rain=o.rain;if('view'in o)view=o.view;camP=null;light()},reset,setCar};
