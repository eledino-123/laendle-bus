// Fußgänger: gehen am Straßenrand, weichen dem Auto aus, bei Regen mit Schirm
import * as T from 'three';
import {nx,nz,adj,at,hit,ground,nearHouse,sin,cos,abs,hypot,atan2,PI,floor,min,max,clamp,zufall} from './basis.js';
import {scene,Q} from './grafik.js';
import {modell} from './modell.js';
const N=26,l=[],teile={},r=zufall(2027),d=new T.Object3D,G=new T.Matrix4,W=new T.Matrix4,C=new T.Color;let kanten=[],uk=0;
const KL={jacke:[0x2b3a55,0x7a2626,0x2f4a3a,0xb08a4a,0x1c1d21,0x6d7480,0xc4bdae,0x8a3f5c],haut:[0xd9a98a,0xc89274,0xe2b79c,0x9a6a4c],haar:[0x2a1c14,0x5a3a20,0x8a8a88,0xb08a50,0x15110f],hose:[0x22283a,0x2b2b2d,0x4a4438,0x394a66],schuh:[0x161616,0x4a3020,0xd8d8d4],schirm:[0x15171c,0x8a1f24,0x1d3a66,0x2f5a46,0xd09a2a]};
export async function personenLaden(netz){const m=await modell('modelle/person.bin');for(const k in m)m[k].children.forEach(o=>{const s=o.userData.stoff,n=k=='rumpf'?N:N*2,e=new T.InstancedMesh(o.geometry,new T.MeshStandardMaterial({roughness:s=='haut'?.6:s=='schuh'?.5:.92}),n);e.frustumCulled=false;e.castShadow=s=='jacke'||s=='hose';e.receiveShadow=true;const f=KL[s];for(let i=0;i<n;i++)e.setColorAt(i,C.set(f[floor((i%N)*7.31+f.length*.37)%f.length]));scene.add(e);(teile[k]??=[]).push(e)});
  const sg=new T.ConeGeometry(.56,.24,10,1,true);sg.translate(0,2.12,0);const sm=new T.InstancedMesh(sg,new T.MeshStandardMaterial({roughness:.5,side:T.DoubleSide}),N),st=new T.CylinderGeometry(.008,.008,.95,5);st.translate(0,1.72,0);const s2=new T.InstancedMesh(st,new T.MeshStandardMaterial({color:0x888888,metalness:.8,roughness:.3}),N);for(const e of[sm,s2]){e.frustumCulled=false;scene.add(e)}for(let i=0;i<N;i++)sm.setColorAt(i,C.set(KL.schirm[i%5]));teile.schirm=[sm,s2];
  kanten=[...adj].filter(([a])=>netz(a)).flatMap(([a,l])=>l.filter(e=>!e.s.w.c.startsWith('motor')&&!e.s.w.b&&e.L>7&&nearHouse(nx(a),nz(a))).map(e=>({e,a})));for(let i=0;i<N;i++)l.push({d:0,v:1.05+r()*.5,ph:r()*6,h:.93+r()*.12,s:r()<.5?1:-1,weg:0,x:1e6,z:1e6,y:0,da:0})}
function setz(p,x,z){for(let t=0;t<14;t++){const k=kanten[floor(Math.random()*kanten.length)],D=hypot(nx(k.a)-x,nz(k.a)-z);if(D>35&&D<170){p.e=k.e;p.a=k.a;p.d=Math.random()*k.e.L;p.da=1;p.g=null;return}}p.da=0}
/** me: eigenes Auto; ruf(p) wenn jemand ausweichen muss */
export function personenBild(dt,me,regen,ruf){let n=0;const rad=Q().rad;for(const p of l){if(!p.da||hypot(p.x-me.x,p.z-me.z)>190)setz(p,me.x,me.z);if(!p.da)continue;
    const v=p.v*(regen?1.18:1)*(p.weg>.1?1.9:1);p.d+=v*dt;if(p.d>p.e.L){const o=p.e.to,w=(adj.get(o)||[]).filter(e=>e.to!=p.a&&!e.s.w.c.startsWith('motor')&&!e.s.w.b);p.d=0;if(w.length){p.a=o;p.e=w[floor(Math.random()*w.length)]}else{const z=(adj.get(o)||[]).find(e=>e.to==p.a);if(!z){p.da=0;continue}p.a=o;p.e=z;p.s=-p.s}}
    const s=p.e.s,t=clamp(p.d/p.e.L,0,1),q=at(p.a,p.e.to,t,s.w),dx=(nx(p.e.to)-nx(p.a))/p.e.L,dz=(nz(p.e.to)-nz(p.a))/p.e.L,o=(s.w.w>3.2?s.w.w/2+.75:.5)+p.weg*1.5;let tx=q[0]-dz*o*p.s,tz=q[2]+dx*o*p.s;
    if(p.g==null){p.x=tx;p.z=tz;p.g=atan2(dx,dz)}const k=min(1,dt*2.6);p.x+=(tx-p.x)*k;p.z+=(tz-p.z)*k;let w=atan2(dx,dz)-p.g;p.g+=atan2(sin(w),cos(w))*min(1,dt*5);
    // Auto kommt: zur Seite springen
    const ex=p.x-me.x,ez=p.z-me.z,fx=sin(me.a)*(me.gang==0?-1:1),fz=cos(me.a)*(me.gang==0?-1:1),vor=ex*fx+ez*fz,quer=ex*fz-ez*fx,V=abs(me.v),hb=me.k.w/2;const droht=V>1.5&&vor>-me.k.l*.5&&vor<me.k.l*.5+V*1.1+1&&abs(quer)<hb+.9;if(droht&&p.weg<.05&&abs(quer)<hb+.35)ruf?.(p);p.weg+=((droht?1:0)-p.weg)*min(1,dt*(droht?7:1.2));
    if(vor>-me.k.l*.5-.3&&vor<me.k.l*.5+.5&&abs(quer)<hb+.45){const z=(hb+.5)*(Math.sign(quer)||1)-quer;p.x+=fz*z;p.z-=fx*z}
    if(hit(p.x,p.z,.22)){p.fest=(p.fest||0)+dt;if(p.fest>1){p.fest=0;p.da=0}continue}p.fest=0;const D=hypot(p.x-me.x,p.z-me.z);if(D>rad)continue;
    p.ph+=v*dt*4.1/p.h;p.y=max(ground(p.x,p.z),s.w.w>6?ground(p.x,p.z)+.16:0)+.03+abs(sin(p.ph))*.022;G.makeRotationY(p.g);G.scale(d.scale.setScalar(p.h));G.setPosition(p.x,p.y,p.z);const i=l.indexOf(p),sch=regen&&i%3!=0;
    for(const e of teile.rumpf)e.setMatrixAt(i,G);for(const S of[0,1]){const u=S?1:-1,b=sin(p.ph+(S?PI:0))*.50,a=S&&sch?-1.5:-b*.72;W.makeRotationX(b).setPosition(u*.088,.885,0).premultiply(G);for(const e of teile.bein)e.setMatrixAt(i+S*N,W);W.makeRotationX(a).setPosition(u*.205,1.385,-.005).premultiply(G);for(const e of teile.arm)e.setMatrixAt(i+S*N,W)}
    for(const e of teile.schirm)e.setMatrixAt(i,sch?W.makeTranslation(.16,0,.18).premultiply(G):leer);p.bild=1;n++}
  for(let i=0;i<N;i++){if(!l[i].bild){for(const e of[...teile.rumpf,...teile.schirm])e.setMatrixAt(i,leer);for(const e of[...teile.bein,...teile.arm]){e.setMatrixAt(i,leer);e.setMatrixAt(i+N,leer)}}l[i].bild=0}for(const k in teile)for(const e of teile[k])e.instanceMatrix.needsUpdate=true}
const leer=new T.Matrix4().makeScale(0,0,0);
