// Innenraum: Lenkrad mit Händen und Armen, Instrumente, Handy mit Navi
import * as T from 'three';
import {sin,cos,PI,min,max,abs,clamp,round} from './basis.js';
import {modell} from './modell.js';
import {U} from './grafik.js';
import {DATEN} from './fahrwerk.js';
const V=(...a)=>new T.Vector3(...a),canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const TIL=26*PI/180,LC=V(.36,.845,-.01),UP=V(0,cos(TIL),sin(TIL)),AX=V(0,sin(TIL),-cos(TIL)),LR=.184;
export const AUGE=V(.36,1.245,-.50);
export const cock=new T.Group;cock.visible=false;
// Farbe, Rauheit, Metall, Narbung (Stärke, Feinheit)
const M=(c,r,m=0,n=0,f=900,o={})=>{const q=new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,vertexColors:true,envMapIntensity:.75,...o});if(n)q.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 oP;').replace('#include <begin_vertex>','#include <begin_vertex>\noP=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 oP;float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
   float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {float w=length(fwidth(oP))*${f.toFixed(1)},k=1.-smoothstep(.35,1.1,w);if(k>0.){float h=abs(n3(oP*${f.toFixed(1)})-.5)*2.;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gr*${n.toFixed(5)}*k);}}`)};
  q.customProgramCacheKey=()=>'narbe'+n+f;return q};
const S={kunst:M(0x3a3b3f,.72,0,.0007,700),kunst2:M(0x232427,.55),leder:M(0x2c2a2a,.52,0,.0006,620),handschuh:M(0x553826,.52,0,.0005,760),naht:M(0xcfc5b4,.8),himmel:M(0x8f8c86,.95,0,.0005,500),alu:M(0xc3c6ca,.32,1),klavier:M(0x08080a,.12),metall:M(0x999999,.4,1),gummi:M(0x141414,.9),stoff:M(0x2e3546,.95,0,.0008,900),sitz:M(0x34363d,.95,0,.0009,600),teppich:M(0x1b1b1d,1),chrom:M(0xdddddd,.1,1)};
export const haube=new T.MeshPhysicalMaterial({roughness:.32,metalness:.3,clearcoat:1,clearcoatRoughness:.05});S.lack=haube;
let lr,arme=[],uhr,radio,navM,hu;const mitte=new T.Group;
const ebene=(w,h,m,o,u,v)=>{const e=new T.Mesh(new T.PlaneGeometry(w,h),m);e.matrixAutoUpdate=false;e.matrix.makeBasis(u,v,V().crossVectors(u,v)).setPosition(o);return e};
export async function cockpitLaden(){const m=await modell('modelle/cockpit.bin');for(const k in m)m[k].traverse(o=>{if(!o.isMesh)return;const n=o.userData.stoff;o.material=S[n]||S.kunst;o.receiveShadow=true;o.castShadow=n=='himmel'||n=='leder';if(n=='lack')hu=o});
  cock.add(m.innen);
  const la=new T.Group;la.matrixAutoUpdate=false;la.matrix.makeBasis(V(1,0,0),UP,AX).setPosition(LC);lr=new T.Group;lr.add(m.lenkrad);la.add(lr);cock.add(la);
  for(const s of[1,-1]){const a=m.arm.clone();a.matrixAutoUpdate=false;a.userData.s=s;arme.push(a);cock.add(a)}
  // Emblem und Tastensymbole
  const te=(w,h,f)=>{const c=canvas(w,h);f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
  const em=te(128,128,q=>{const r=q.createRadialGradient(50,44,8,64,64,64);r.addColorStop(0,'#f2f2f0');r.addColorStop(1,'#82868c');q.fillStyle=r;q.beginPath();q.arc(64,64,62,0,7);q.fill();q.fillStyle='#0d0f13';q.beginPath();q.arc(64,64,52,0,7);q.fill();q.fillStyle='#e9e9e6';q.font='800 66px "Sofia Sans Condensed",Arial';q.textAlign='center';q.textBaseline='middle';q.fillText('M',64,69)});
  const e=new T.Mesh(new T.CircleGeometry(.0165,40),new T.MeshStandardMaterial({map:em,roughness:.25,metalness:.5}));e.position.set(0,-.004,.0185);lr.add(e);
  const sy=te(256,200,(q,w,h)=>{q.strokeStyle=q.fillStyle='#ff8a2a';q.lineWidth=7;q.lineCap='round';q.font='800 60px Arial';q.textAlign='center';q.textBaseline='middle';[['+',64,50],['◂',192,50],['–',64,150],['▸',192,150]].forEach(a=>q.fillText(...a))}),sm=new T.MeshBasicMaterial({map:sy,transparent:true,depthWrite:false});S.sym=sm;
  for(const s of[-1,1]){const t=new T.Mesh(new T.PlaneGeometry(.044,.034),sm);t.position.set(s*.107,.0045,.0092);t.rotation.y=0;if(1)t.scale.x=-1;t.material.side=T.DoubleSide;lr.add(t)}e.scale.x=-1;e.material.side=T.DoubleSide;
  // Instrumente
  const c=canvas(768,352),t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.generateMipmaps=false;t.minFilter=T.LinearFilter;uhr={c,t,m:new T.MeshBasicMaterial({map:t,color:0xffffff})};cock.add(ebene(.262,.120,uhr.m,V(.36,.871,.2635),V(-1,0,0),V(0,.963,-.270)));
  const c2=canvas(320,172),t2=new T.CanvasTexture(c2);t2.colorSpace=T.SRGBColorSpace;radio={c:c2,t:t2,m:new T.MeshBasicMaterial({map:t2})};const k=9*PI/180,KO=V(-.005,.715,.37),kx=V(cos(k),0,sin(k)),kz=V(-sin(k),0,cos(k)),W=(x,y,z)=>KO.clone().addScaledVector(kx,x).add(V(0,y,0)).addScaledVector(kz,z);cock.add(ebene(.150,.062,radio.m,W(0,.074,-.1695),kx.clone().negate(),V(0,1,0)));
  // Handy
  const HC=V(.150,.985,.125),hr=V(.36,1.16,-.42).sub(HC).normalize(),hx=V().crossVectors(V(0,1,0),hr).normalize(),hy=V().crossVectors(hr,hx);navM=new T.MeshBasicMaterial({color:0x223344});cock.add(ebene(.0655,.1455,navM,HC.clone().addScaledVector(hr,.0047),hx,hy));
  skala()}
export function navBild(t){navM.map=t;navM.color.set(0xffffff);navM.needsUpdate=true}
let grund=null,fuer='';
function skala(k={f:'klein'}){const d=DATEN[k.f];grund=canvas(768,352);fuer=k.f;const q=grund.getContext('2d');q.fillStyle='#040405';q.fillRect(0,0,768,352);
  const rund=(cx,r,n,je,rot,t)=>{const gr=q.createRadialGradient(cx,176,r*.3,cx,176,r*1.05);gr.addColorStop(0,'#15100c');gr.addColorStop(.9,'#0b0908');gr.addColorStop(1,'#040405');q.fillStyle=gr;q.beginPath();q.arc(cx,176,r*1.05,0,7);q.fill();q.strokeStyle='#5a3012';q.lineWidth=2;q.beginPath();q.arc(cx,176,r*1.03,PI*.72,PI*2.28);q.stroke();
    for(let i=0;i<=n*5;i++){const a=PI*.75+i/(n*5)*PI*1.5,g=i%5==0;q.strokeStyle=rot&&i/5>=rot?'#ff3014':'#ff8c34';q.lineWidth=g?5:2;q.beginPath();q.moveTo(cx+cos(a)*r,176+sin(a)*r);q.lineTo(cx+cos(a)*r*(g?.87:.93),176+sin(a)*r*(g?.87:.93));q.stroke();if(g){q.fillStyle=rot&&i/5>=rot?'#ff4a24':'#ffa04c';q.font='700 27px "Sofia Sans Condensed",Arial';q.textAlign='center';q.textBaseline='middle';q.fillText(i/5*je,cx+cos(a)*r*.70,177+sin(a)*r*.70)}}q.fillStyle='#b06026';q.font='600 20px "Sofia Sans Condensed",Arial';q.fillText(t,cx,176+r*.46)};
  const T_=k.f=='bus'?[6,20]:[9,20];rund(200,158,T_[0]*1,T_[1],0,'km/h');const u=Math.ceil(d.max/1000+.4);rund(568,158,u,1,d.max/1000,'x1000/min');grund.v=T_[0]*T_[1];grund.u=u*1000}
const zeiger=(q,cx,f)=>{const a=PI*.75+clamp(f,0,1)*PI*1.5;q.save();q.translate(cx,176);q.rotate(a);q.fillStyle='#ff3a16';q.shadowColor='#ff4a20';q.shadowBlur=12;q.beginPath();q.moveTo(-22,-5);q.lineTo(138,-1.6);q.lineTo(138,1.6);q.lineTo(-22,5);q.fill();q.restore();q.fillStyle='#16130f';q.beginPath();q.arc(cx,176,20,0,7);q.fill();q.strokeStyle='#3b2413';q.lineWidth=2;q.stroke()};
let tk=0;
/** i: {v (m/s), u, gang, limit, zeit, lamp, km, blink} */
export function cockpitBild(k,s,i,el){lr.rotation.z=-s.lenkrad*1.95;const R0=LR+.055,th=lr.rotation.z;for(const a of arme){const f=4*PI/180-.045/LR,w=(a.userData.s>0?f:PI-f)+th,H=LC.clone().addScaledVector(V(1,0,0),cos(w)*R0).addScaledVector(UP,sin(w)*R0).addScaledVector(AX,.098),d=(a.userData.s>0?V(.70,.72,-.50):V(.02,.72,-.50)).sub(H).normalize(),x=V().crossVectors(V(0,1,0),d).normalize();a.matrix.makeBasis(x,V().crossVectors(d,x),d).setPosition(H)}
  hu.visible=k.f!='bus';if(fuer!=k.f)skala(k);if((tk+=el)<.07)return;tk=0;
  const q=uhr.c.getContext('2d');q.drawImage(grund,0,0);zeiger(q,200,abs(s.v)*3.6/grund.v);zeiger(q,568,s.u/grund.u);q.textAlign='center';q.textBaseline='middle';q.fillStyle='#ffb070';q.font='800 54px "Sofia Sans Condensed",Arial';q.fillText(round(abs(s.v)*3.6),384,120);q.font='700 30px "Sofia Sans Condensed",Arial';q.fillStyle=s.gang?'#ff9a4a':'#ff4a24';q.fillText(s.gang?'D'+s.gang:'R',384,172);if(i.limit){q.strokeStyle='#d0261a';q.lineWidth=6;q.beginPath();q.arc(384,232,25,0,7);q.fillStyle='#ece8e0';q.fill();q.stroke();q.fillStyle='#111';q.font='800 27px "Sofia Sans Condensed",Arial';q.fillText(i.limit,384,234)}
  if(i.lamp>.3){q.fillStyle='#3a8cff';q.font='700 20px Arial';q.fillText('≡D',330,300)}if(s.rutsch>.45&&tk==0&&(performance.now()>>7)&1){q.fillStyle='#ffb000';q.font='800 24px Arial';q.fillText('ESP',438,300)}uhr.t.needsUpdate=true;
  const r=radio.c.getContext('2d');r.fillStyle='#06080b';r.fillRect(0,0,320,172);r.fillStyle='#ffa04c';r.textAlign='left';r.textBaseline='middle';r.font='800 62px "Sofia Sans Condensed",Arial';r.fillText(i.uhr,18,56);r.font='600 30px "Sofia Sans Condensed",Arial';r.fillStyle='#c06a2c';r.fillText(i.ort||'Mäder',18,122);r.textAlign='right';r.fillText(i.grad,302,56);radio.t.needsUpdate=true}
/** Helligkeit von Anzeigen und Symbolen an Tag und Nacht anpassen */
export function cockpitLicht(z,i){const h=[2.4,2.2,1.35,1.0][i];uhr.m.color.setScalar(h);radio.m.color.setScalar(h*.8);S.sym.color.setScalar(h*.8);navM.color.setScalar(h*1.15);for(const k in S)if(S[k].envMapIntensity!=null)S[k].envMapIntensity=[.9,.9,.7,.8][i]}
