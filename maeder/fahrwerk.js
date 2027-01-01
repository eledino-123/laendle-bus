// Fahrphysik: Reifen mit Haftgrenze, Gewichtsverlagerung, Motor mit Getriebe, Federung, Aufprall.
// Vorzeichen: a = Blickrichtung (sin a, cos a); links ist positiv (Lenkung, Querfahrt, Gieren).
import {sin,cos,abs,min,max,hypot,PI,clamp,atan2,sign,surf,road,onRoad,hit,floor,D,put,ground} from './basis.js';
const G=9.81;
/** Kennwerte; Drehmoment als Stützstellen [U/min, Nm] */
export const DATEN={
 klein:{m:930,ps:60,lv:1.02,lh:1.28,h:.50,R:.285,sp:1.42,mu:.98,lenk:.60,dreh:[[800,62],[1600,84],[2800,93],[4200,89],[5300,80],[6200,58]],gang:[3.55,1.95,1.28,.93,.74],rueck:3.5,achs:3.9,max:6100,leer:850,cw:.64,brems:9800,feder:[1.5,.33],roll:.040,nick:.026},
 kombi:{m:1480,ps:150,lv:1.25,lh:1.45,h:.54,R:.32,sp:1.57,mu:1.03,lenk:.58,dreh:[[800,150],[1500,240],[2000,320],[3200,320],[4200,255],[5200,160]],gang:[3.6,2.0,1.32,.97,.76,.63],rueck:3.5,achs:3.35,max:4900,leer:800,cw:.70,brems:16500,feder:[1.35,.36],roll:.034,nick:.022},
 bus:{m:11800,ps:280,lv:2.9,lh:2.2,h:1.15,R:.48,sp:2.25,mu:.82,lenk:.78,heck:1,dreh:[[600,750],[1000,1080],[1600,1100],[2000,980],[2400,700]],gang:[3.4,1.9,1.42,1.0,.72],rueck:4.8,achs:5.9,max:2350,leer:600,cw:4.2,brems:86000,feder:[.95,.30],roll:.050,nick:.018}};
const kurve=(p,r)=>{if(r<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++)if(r<p[i][0]){const t=(r-p[i-1][0])/(p[i][0]-p[i-1][0]);return p[i-1][1]+(p[i][1]-p[i-1][1])*t}return 0};
// Baumstämme als feste Hindernisse
const stamm=new Map;for(let i=0;i<D.trees.length;i+=8){const h=D.trees[i+3];if(h>=4&&!onRoad(D.trees[i],D.trees[i+1],.9))put(stamm,floor(D.trees[i]/12)*8192+floor(D.trees[i+1]/12),[D.trees[i],D.trees[i+1],clamp(h*.022,.14,.34)])}
const hecke=new Map;for(let i=0;i<D.hecken.length;i+=7){const h=D.hecken.slice(i,i+7),n=Math.ceil(h[4]/5);for(let k=-n;k<=n;k++)put(hecke,floor((h[0]+h[2]*h[4]*k/(n||1))/12)*8192+floor((h[1]+h[3]*h[4]*k/(n||1))/12),h)}
const um=function*(m,x,z){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=m.get((floor(x/12)+i)*8192+floor(z/12)+j);if(l)yield*l}};

export const neu=(x=0,z=0,y=0,a=0)=>({x,z,y,a,v:0,q:0,w:0,st:0,ax:0,ay:0,gang:1,u:850,schalt:0,gas:0,pitch:0,roll:0,hub:0,vp:0,vr:0,vh:0,slope:0,quer:0,rutsch:0,belag:'asphalt',rad:0,blockiert:0});
export function halt(s){Object.assign(s,{v:0,q:0,w:0,st:0,ax:0,ay:0,gang:1,schalt:0,gas:0,pitch:0,roll:0,hub:0,vp:0,vr:0,vh:0,rutsch:0,blockiert:0})}

/** e = {lenk:-1..1, gas:0..1, bremse:0..1, hand:0/1}; u = {nass, autos, stoss(kraft,art)} */
export function fahren(s,k,e,dt,u){
  const d=DATEN[k.f],L=d.lv+d.lh,vs=hypot(s.v,s.q);
  // Untergrund
  const r=s.r=road(s.x,s.z,s.y,14),auf=r&&r.d<r.s.w.w/2+.7;s.belag=!auf?'wiese':['track','path'].includes(r.s.w.c)?'kies':'asphalt';
  const mu=d.mu*(s.belag=='asphalt'?(u.nass?.76:1):s.belag=='kies'?(u.nass?.56:.62):(u.nass?.40:.52)),zieh=s.belag=='asphalt'?.012:s.belag=='kies'?.028:.075;
  // Lenkung: der größte Einschlag sinkt mit dem Tempo, damit man nicht sofort abfliegt
  const grenz=Math.atan(L*mu*G*1.18/max(1,s.v*s.v))+.035,maxSt=min(d.lenk,grenz),ziel=clamp(e.lenk,-1,1)*maxSt,auto=abs(s.v)>6?clamp(atan2(s.q,abs(s.v))*.55,-.22,.22):0;
  const tempo=(abs(ziel)<abs(s.st)?4.2:2.6)*(k.l>8?.55:1)*(.45+.55*clamp(9/max(1,abs(s.v)),0,1)+(s.rutsch>.35?.5:0));
  s.st+=clamp(clamp(ziel+(s.rutsch>.25?auto:0),-d.lenk,d.lenk)-s.st,-tempo*dt,tempo*dt);s.lenkrad=s.st/d.lenk;
  // Gas und Bremse; im Stand legt die Bremse den Rückwärtsgang ein
  let gas=e.gas,br=e.bremse;if(s.gang==0){const t=gas;gas=br;br=t;if(s.v>-.5&&!gas&&br)s.gang=1}else if(s.v<.5&&br>.1&&!gas){s.warte=(s.warte||0)+dt;if(s.warte>.16){s.gang=0;gas=br;br=0}}else s.warte=0;
  if(s.gang==0&&s.v>-.5&&br){s.gang=1;gas=br;br=0}
  s.gas+=(gas-s.gas)*min(1,dt*(gas>s.gas?9:14));
  const nsub=Math.ceil(dt/.0042),h=dt/nsub;let ax=s.ax,ay=s.ay,fsl=0,rsl=0;
  const sl=s.slope,gh=G*sin(Math.atan(sl));
  for(let i=0;i<nsub;i++){
    const ue=(s.gang?d.gang[s.gang-1]:d.rueck)*d.achs,rad=abs(s.v)/d.R*30/PI*ue;
    // Kupplung schleift beim Anfahren
    const zielU=max(d.leer+s.gas*(rad<2200*d.max/6000?1100*d.max/6000:0),rad);s.u+=(min(s.schalt>0?max(d.leer,rad*.96):zielU,d.max*1.02)-s.u)*min(1,h*(s.schalt>0?9:16));
    if(s.schalt>0)s.schalt-=h;
    else if(s.gang>0){const q=d.gang,hoch=d.max*(.44+.52*s.gas),run=d.max*(.20+.30*s.gas*s.gas);if(rad>hoch&&s.gang<q.length&&s.rutsch<.8){s.gang++;s.schalt=k.l>8?.34:.2}else if(s.gang>1&&rad<run&&rad*q[s.gang-2]/q[s.gang-1]<d.max*.86){s.gang--;s.schalt=.15}}
    const voll=s.u>=d.max?0:kurve(d.dreh,s.u),M=s.schalt>0?0:voll*s.gas-(rad>d.leer*1.1?(1-s.gas)*.17*d.dreh[2][1]*(s.u/d.max+.3):0);
    let Fa=M*ue*.89/d.R*(s.gang?1:-1)*((s.gang?s.v:-s.v)<0&&M<0?0:1);
    if(!s.gang&&s.v<-9)Fa=0;
    // Radlasten mit Gewichtsverlagerung
    const Fzf=max(.05,(d.lh*G-ax*d.h)/L)*d.m,Fzr=max(.05,(d.lv*G+ax*d.h)/L)*d.m,vl=abs(s.v),mf=mu*Fzf,mr=mu*Fzr*(d.heck?1.08:1);
    const Fb=br*d.brems*mu;let Bf=min(Fb*.64,mf*.97),Br=min(Fb*.36,mr*.92);if(e.hand)Br=max(Br,mr*.80);
    const s0=clamp(s.v*4,-1,1);let Xf=(d.heck?0:Fa)-Bf*s0,Xr=(d.heck?Fa:0)-Br*s0;
    // Durchdrehende Räder begrenzen
    s.dreht=max(0,(abs(d.heck?Fa:Fa)-(d.heck?mr:mf)*.98)/d.m);Xf=clamp(Xf,-mf*.98,mf*.98);Xr=clamp(Xr,-mr*.98,mr*.98);
    // Schräglauf und Seitenkräfte (Haftung bricht weich ab)
    const af=atan2(s.q+d.lv*s.w,max(1.2,vl))-s.st*sign(s.v||1),ar=atan2(s.q-d.lh*s.w,max(1.2,vl)),re=(a,F,x,b,c)=>-sqrt_(1-min(.96,(x/F)**2))*F*sin(c*Math.atan(b*a));
    const Yf=re(af,mf,Xf,11.5,1.42),Yr=re(ar,mr*(e.hand&&vl>2?.46:1),e.hand?0:Xr*.8,13.5,1.36);fsl=abs(af);rsl=abs(ar);
    const cs=cos(s.st),sn=sin(s.st),Fx=Xf*cs-Yf*sn+Xr-d.cw*.6*s.v*vl-zieh*d.m*G*clamp(s.v*2,-1,1)*(1+(s.belag=='wiese'?vl*.06:0))-gh*d.m,Fy=Yf*cs+Xf*sn+Yr;
    const nax=Fx/d.m,nay=Fy/d.m;ax+=(nax-ax)*min(1,h*22);ay+=(nay-ay)*min(1,h*22);
    // dynamisch ab etwa 3 m/s, darunter rollt das Auto auf dem Kreis der Räder
    const dy=clamp((vl-1.2)/2.6,0,1),v0=s.v;s.v+=(nax+s.w*s.q*dy)*h;const Iz=d.m*d.lv*d.lh*1.12;
    const wn=s.w+(d.lv*(Yf*cs+Xf*sn)-d.lh*Yr)/Iz*h,qn=s.q+(nay-s.w*v0)*h,wk=s.v*Math.tan(s.st)/L,qk=wk*d.lh;
    s.w=wk+(wn-wk)*dy;s.q=qk+(qn-qk)*dy;
    // leichte Stabilitätshilfe gegen Dreher
    if(!e.hand&&vl>6){const soll=clamp(s.v*Math.tan(s.st)/(L+.0022*s.v*s.v*L),-mu*G/vl*1.05,mu*G/vl*1.05);s.w+=(soll-s.w)*min(1,h*(rsl>.10?3.4:.9))}
    if((br||e.hand)&&abs(s.v)<.12&&!s.gas){s.v=0;s.q=0;s.w=0}else if(!s.gas&&!br&&abs(s.v)<.25&&abs(sl)<.03){s.v*=.97}
    s.x+=(sin(s.a)*s.v+cos(s.a)*s.q)*h;s.z+=(cos(s.a)*s.v-sin(s.a)*s.q)*h;s.a+=s.w*h}
  s.ax=ax;s.ay=ay;s.bremst=br>.05||e.hand;s.quer=atan2(s.q,max(1,abs(s.v)));const rt=vs>3?clamp((max(fsl-.10,rsl-.09))*6.5,0,1):0,dr=s.gas>.8&&abs(s.v)<7?clamp(s.dreht*.25,0,.7):0;s.rutsch+=(max(rt,dr,br>.9&&vs>5&&s.belag!='asphalt'?.5:0)-s.rutsch)*min(1,dt*10);
  s.rad+=s.v*dt;
  // Höhe unter Vorder- und Hinterachse, Federung als gedämpfte Schwinger
  const l=d.lv,lh=d.lh,S=sin(s.a),C=cos(s.a),yv=surf(s.x+S*l,s.z+C*l,s.y+.35),yh=surf(s.x-S*lh,s.z-C*lh,s.y+.35),hb=d.sp/2,yl=surf(s.x+C*hb,s.z-S*hb,s.y+.35),yr=surf(s.x-C*hb,s.z+S*hb,s.y+.35);
  const sn=(yv-yh)/L,qn=clamp((yl-yr)/(2*hb),-.3,.3);s.slope+=(sn-s.slope)*min(1,dt*9);s.neig=(s.neig||0)+(qn-(s.neig||0))*min(1,dt*8);const y0=s.y,ys=(yv*lh+yh*l)/L;s.y+=(ys-s.y)*min(1,dt*16);
  const rau=s.belag=='asphalt'?.10:s.belag=='kies'?.9:1.5,ph=s.rad,huckel=(sin(ph*1.9)*sin(ph*.73+1)+.5*sin(ph*5.1)+.3*sin(ph*11.7))*rau*min(1,vs/7);
  const w0=d.feder[0]*2*PI,zt=d.feder[1],schw=(x,v,z)=>v+((z-x)*w0*w0-2*zt*w0*v)*dt;
  s.vp=schw(s.pitch,s.vp,-ax*d.nick*.2+huckel*.0045);s.pitch=clamp(s.pitch+s.vp*dt,-.12,.12);s.vr=schw(s.roll,s.vr,ay*d.roll*.19+huckel*.004*sin(ph*.9));s.roll=clamp(s.roll+s.vr*dt,-.14,.14);s.vh=schw(s.hub,s.vh,huckel*.006-clamp((s.y-y0)/max(dt,.001),-2,2)*.012);s.hub=clamp(s.hub+s.vh*dt,-.07,.07);
  s.huckel=huckel;
  aufprall(s,k,d,u,dt)}
const sqrt_=Math.sqrt;
/** Stoß am Punkt (px,pz) relativ zur Mitte, n = Richtung weg vom Hindernis */
function stoss(s,d,px,pz,nx_,nz_,wegx,wegz,el=.12,fremd=0){
  const S=sin(s.a),C=cos(s.a),vx=S*s.v+C*s.q,vz=C*s.v-S*s.q,I=d.m*d.lv*d.lh*1.12,cx=vx+s.w*pz-(fremd?fremd[0]:0),cz=vz-s.w*px-(fremd?fremd[1]:0),vn=cx*nx_+cz*nz_;s.x+=wegx;s.z+=wegz;const rn=pz*nx_-px*nz_;
  // schleift das Auto an, dreht es sich von der Wand weg, statt hängenzubleiben
  s.a+=clamp(rn*hypot(wegx,wegz)*2/(d.lv*d.lv+d.lh*d.lh+rn*rn),-.03,.03);if(vn>=0)return 0;
  const J=-(1+el)*vn/(1/d.m+rn*rn/I+(fremd?1/1200:0)),tx=-nz_,tz=nx_,vt=cx*tx+cz*tz,rt=pz*tx-px*tz,Jt=clamp(-vt/(1/d.m+rt*rt/I),-.28*J,.28*J);
  const jx=J*nx_+Jt*tx,jz=J*nz_+Jt*tz,wx=vx+jx/d.m,wz=vz+jz/d.m;s.v=wx*S+wz*C;s.q=wx*C-wz*S;s.w=clamp(s.w+(pz*jx-px*jz)/I,-3.2,3.2);return -vn}
function aufprall(s,k,d,u,dt){const hl=k.l/2,hw=k.w/2,S=sin(s.a),C=cos(s.a),pt=[];const n=Math.ceil(k.l/1.4);
  for(let i=0;i<=n;i++)for(const q of[-1,1])pt.push([q*(hw-.20),-hl+.12+(k.l-.24)*i/n]);pt.push([0,hl-.1],[0,-hl+.1]);let st=0,art='';
  for(let run=0;run<2;run++)for(const[a,f]of pt){const px=C*a+S*f,pz=-S*a+C*f,h=hit(s.x+px,s.z+pz,.1);if(h&&!road(s.x+px,s.z+pz,s.y,hw+.25)){const l=hypot(...h);if(l<1e-4)continue;const v=stoss(s,d,px,pz,h[0]/l,h[1]/l,h[0],h[1]);if(v>st){st=v;art='haus'}}}
  for(const[x,z,r]of um(stamm,s.x,s.z)){const dx=x-s.x,dz=z-s.z;if(abs(dx)>hl+1||abs(dz)>hl+1)continue;const f=dx*S+dz*C,a=dx*C-dz*S,cf=clamp(f,-hl,hl),ca=clamp(a,-hw,hw),of=cf-f,oa=ca-a,l=hypot(of,oa);if(l>=r)continue;const t=l||1,nf=l?of/t:-sign(f),na=l?oa/t:0,x_=nf*S+na*C,z_=nf*C-na*S,v=stoss(s,d,cf*S+ca*C,cf*C-ca*S,x_,z_,x_*(r-l),z_*(r-l));if(v>st){st=v;art='baum'}}
  s.hecke=0;for(const[x,z,dx,dz,l,,b]of um(hecke,s.x,s.z)){const qx=x-s.x,qz=z-s.z;for(const f of[hl*.8,0,-hl*.8]){const ex=S*f-qx,ez=C*f-qz;if(abs(ex*dx+ez*dz)<l&&abs(ex*dz-ez*dx)<b+hw*.7){s.hecke=1}}}
  if(s.hecke){const f=Math.exp(-dt*1.5);s.v*=f;s.q*=f}
  for(const c of u.autos||[]){const dx=c.x-s.x,dz=c.z-s.z;if(abs(dx)>16||abs(dz)>16||abs((c.y??s.y)-s.y)>2)continue;const cl=c.long?5.1:2.1,cw=c.long?1.2:.85,cs=sin(c.a||0),cc=cos(c.a||0);
    for(const[a,f]of pt){const px=C*a+S*f,pz=-S*a+C*f,ex=px-dx,ez=pz-dz,F=ex*cs+ez*cc,A=ex*cc-ez*cs,tf=cl-abs(F),ta=cw-abs(A);if(tf<=0||ta<=0)continue;const q=ta<tf?[cc*sign(A),-cs*sign(A),ta]:[cs*sign(F),cc*sign(F),tf],v=stoss(s,d,px,pz,q[0],q[1],q[0]*q[2],q[1]*q[2],.1,[cs*c.v,cc*c.v]);c.v*=.3;c.schock=2.5;if(v>st){st=v;art='auto'}break}}
  if(st>.7)u.stoss?.(st,art)}
