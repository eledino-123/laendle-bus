// Renderer, Himmel, Licht und Nachbearbeitung (AO, nasse Reflexionen, volumetrischer Nebel, Bloom, Color Grading)
import * as T from 'three';
import {mobile,sin,cos,max,min,PI,ground,clamp} from './basis.js';
export const canvasEl=document.querySelector('#c');
export const R=new T.WebGLRenderer({canvas:canvasEl,antialias:false,powerPreference:'high-performance',stencil:false});
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.toneMapping=T.NoToneMapping;R.autoClear=false;R.info.autoReset=false;
export const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.12,32000);
// Stufen: Auflösung, MSAA, Nebelschritte, Lampen, Schatten, Detailradius
export const STUFEN=[{n:'Niedrig',px:1,ms:0,st:8,la:2,sh:1024,rad:100,fern:800,ao:0,ssr:12,gras:0},{n:'Mittel',px:1.4,ms:2,st:12,la:4,sh:2048,rad:150,fern:1500,ao:1,ssr:18,gras:2200},{n:'Hoch',px:2,ms:4,st:20,la:8,sh:4096,rad:230,fern:9e9,ao:1,ssr:30,gras:7000}];
export const g={stufe:mobile?1:2,nass:0,zeit:0,t:0,lampen:[],head:new T.Vector3,headDir:new T.Vector3(0,0,1),headI:0,rueck:new T.Vector3,rueckI:0,innen:0};
export const Q=()=>STUFEN[g.stufe];

/* ---------- Tageszeiten ---------- */
const V=(...a)=>new T.Vector3(...a);
export const ZEIT=[
 {n:'Tag',zen:0x2f6fb5,hor:0xb9d2e2,s:V(-.5,.62,.5),sonne:0xfff0d8,si:5.2,glut:0xffe9c4,gl:.5,hem:0xd2d4d2,hg:0x8f8468,hi:1.15,env:.36,fern:0xffffff,exp:.98,lamp:0,fenster:.04,nebel:0xb9cddb,nd:.0005,nh:.03,ph:.35,wolk:[1,.98,.95],wa:.5,
  lift:[.0,.003,.008],gam:[1,1,1],gain:[1.03,1,.96],sat:1.2,kon:1.12},
 {n:'Abend',zen:0x3b5e92,hor:0xe8c4a4,s:V(-.9,.2,.28),sonne:0xffb980,si:5.4,glut:0xff9a58,gl:1.0,hem:0xb4b2c2,hg:0x6e5c46,hi:1.0,env:.45,fern:0xe0b396,exp:1.05,lamp:.35,fenster:.3,nebel:0xbca596,nd:.0015,nh:.045,ph:.72,wolk:[1.05,.8,.68],wa:.62,
  lift:[.004,.002,.018],gam:[1.0,.985,.97],gain:[1.04,1,.95],sat:1.0,kon:1.1},
 {n:'Dämmerung',zen:0x0e1734,hor:0x3e4a70,s:V(-.93,.10,.2),sonne:0x8a9ad0,si:.45,glut:0xff7a4a,gl:.34,hem:0x74809e,hg:0x37352f,hi:.8,env:1.0,fern:0x4a4a72,exp:1.5,lamp:1,fenster:.5,nebel:0x323a50,nd:.0017,nh:.05,ph:.55,wolk:[.24,.25,.34],wa:.74,
  lift:[.003,.005,.012],gam:[1,.995,1.0],gain:[1.02,1.01,.97],sat:1.08,kon:1.16},
 {n:'Nacht',zen:0x050913,hor:0x141c30,s:V(.4,.6,-.5),sonne:0x7f9ad8,si:.32,glut:0x223048,gl:.1,hem:0x2a3a62,hg:0x1d1f26,hi:1.0,env:1.1,fern:0x11182a,exp:1.9,lamp:1,fenster:.36,nebel:0x141d33,nd:.0036,nh:.05,ph:.4,wolk:[.07,.09,.15],wa:.6,
  lift:[.002,.004,.016],gam:[.98,.99,1.04],gain:[1.06,1,.95],sat:1.05,kon:1.14}];
export let z=ZEIT[2];

/* ---------- Himmel ---------- */
const RAUSCH=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const skyU={a:{value:new T.Color},b:{value:new T.Color},s:{value:V(0,1,0)},gl:{value:new T.Color},w:{value:new T.Color},wa:{value:.5},st:{value:0},t:{value:0},sc:{value:1}};
const skyM=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,uniforms:skyU,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 d;uniform vec3 a,b,s,gl,w;uniform float wa,st,t,sc;${RAUSCH}
 void main(){vec3 e=normalize(d);float y=max(e.y,0.);vec3 c=mix(b,a,pow(y,.42));float q=max(dot(e,s),0.);
  c+=gl*(pow(q,5.)*.32+pow(q,40.)*.35)*exp(-y*3.);c+=gl*sc*smoothstep(.99985,.99995,q)*30.;
  vec2 p=e.xz/(e.y+.16)*1.1+t*.002;float f=fbm(p*1.3+fbm(p*2.1)*.7),m=smoothstep(1.-wa,1.25-wa*.55,f)*smoothstep(.0,.10,e.y);
  float li=clamp(fbm(p*1.3+s.xz*.18+3.)*1.6-.25,0.,1.);vec3 wc=w*(.42+.75*li)+gl*pow(q,3.)*.45;c=mix(c,mix(wc,b,exp(-y*9.)*.75),m*.88);
  c+=st*step(.9983,h21(floor(e.xz/(e.y+.3)*260.)))*(1.-m)*y;
  if(e.y<0.)c=mix(b,b*.22,smoothstep(0.,-.12,e.y));gl_FragColor=vec4(c,1.);}`});
const skyMesh=new T.Mesh(new T.SphereGeometry(20000,32,20),skyM);skyMesh.frustumCulled=false;skyMesh.renderOrder=-10;scene.add(skyMesh);
const pm=new T.PMREMGenerator(R),envS=new T.Scene(),envSky=new T.Mesh(new T.SphereGeometry(50,32,20),skyM);envS.add(envSky);let envRT=null;

/* ---------- Licht ---------- */
export const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight();scene.add(hemi,sun,sun.target);
sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:5,far:420});sun.shadow.bias=-.0006;sun.shadow.normalBias=.14;sun.shadow.radius=2;
export const spots=[];                                   // echte Lichter für die nächsten Straßenlampen
for(let i=0;i<8;i++){const l=new T.SpotLight(0xffd9a0,0,34,1.18,.9,1.7);scene.add(l,l.target);spots.push(l)}
export const head=new T.SpotLight(0xffecc8,0,95,.5,.75,1.25);head.castShadow=!mobile;head.shadow.mapSize.setScalar(1024);head.shadow.camera.near=.6;head.shadow.bias=-.002;head.shadow.normalBias=.05;scene.add(head,head.target);
export const innenL=new T.PointLight(0xffe6d0,0,2.6,1.2);scene.add(innenL);
export const farM=new T.MeshBasicMaterial({vertexColors:true});
export const zeitHoerer=[];
export const U={nass:{value:0},zeit:{value:0},lamp:{value:0},innen:{value:0}};    // gemeinsame Shader-Werte
export function setZeit(i,regen){z=ZEIT[i];g.zeit=i;g.regen=regen;g.nass=regen?1:0;U.nass.value=g.nass;U.lamp.value=z.lamp;
  const grau=new T.Color(i==3?0x0b1019:i==2?0x222a40:0x8a949c),H=new T.Color(z.hor).lerp(grau,regen?(i==2?.3:.6):0),Z=new T.Color(z.zen).lerp(grau,regen?(i==2?.15:.6):0);
  skyU.a.value.copy(Z);skyU.b.value.copy(H);skyU.s.value.copy(z.s).normalize();skyU.gl.value.set(z.glut).multiplyScalar(z.gl*(regen?.45:1));skyU.w.value.setRGB(...z.wolk).multiplyScalar(regen&&i<2?.55:1);skyU.wa.value=regen?min(.95,z.wa+.25):z.wa;skyU.st.value=i==3&&!regen?1.2:0;skyU.sc.value=regen||i>1?0:1;
  sun.color.set(z.sonne);sun.intensity=z.si*(regen?.3:1);hemi.color.set(z.hem);hemi.groundColor.set(z.hg);hemi.intensity=z.hi*(regen&&i<2?1.25:1);scene.environmentIntensity=z.env;farM.color.set(z.fern).lerp(grau,regen?.5:0);
  const old=envRT;envRT=pm.fromScene(envS,0,.1,100);scene.environment=envRT.texture;old?.dispose();
  fogU.fc.value.set(z.nebel).lerp(grau,regen?.35:0).multiplyScalar(i==2?.36:i==3?.5:.9);fogU.sc.value.copy(sun.color).multiplyScalar(sun.intensity*(i<2?.5:.3));fogU.nd.value=z.nd*(regen?1.25:1);fogU.nh.value=z.nh;fogU.ph.value=z.ph;
  Object.assign(U,{});endU.ex.value=z.exp;endU.lift.value.set(...z.lift);endU.gam.value.set(...z.gam);endU.gain.value.set(...z.gain);endU.sat.value=z.sat*(regen&&i<2?.86:1);endU.kon.value=z.kon;
  zeitHoerer.forEach(f=>f(z,regen))}

/* ---------- Nachbearbeitung ---------- */
const qs=new T.Scene,qc=new T.OrthographicCamera(-1,1,1,-1,0,1),qg=new T.BufferGeometry();qg.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));const qm=new T.Mesh(qg);qm.frustumCulled=false;qs.add(qm);
const VS='varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const fs=(uniforms,fragmentShader,defines={})=>new T.ShaderMaterial({uniforms,vertexShader:VS,fragmentShader,defines,depthTest:false,depthWrite:false,toneMapped:false});
const rt=(type=T.HalfFloatType,o={})=>new T.WebGLRenderTarget(4,4,{type,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...o});
const pass=(m,to)=>{qm.material=m;R.setRenderTarget(to);R.render(qs,qc)};
let main,aoRT=rt(T.UnsignedByteType),fogRT=rt(),compRT=rt();const mips=[0,1,2,3,4,5].map(()=>rt()),ups=[0,1,2,3,4].map(()=>rt());
const c0={tD:{value:null},iP:{value:new T.Matrix4},P:{value:new T.Matrix4},iV:{value:new T.Matrix4},Vw:{value:new T.Matrix4},rs:{value:new T.Vector2},t:{value:0}};
const KOPF=`varying vec2 u;uniform sampler2D tD;uniform mat4 iP,P,iV,Vw;uniform vec2 rs;uniform float t;
 vec3 vp(vec2 c,float d){vec4 q=iP*vec4(vec3(c,d)*2.-1.,1.);return q.xyz/q.w;}vec3 vpos(vec2 c){return vp(c,texture2D(tD,c).x);}
 float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
const aoM=fs({...c0},KOPF+`void main(){float d=texture2D(tD,u).x;if(d>=.99999){gl_FragColor=vec4(1);return;}vec3 p=vp(u,d);vec2 px=1./rs;
 vec3 r=vpos(u+vec2(px.x,0))-p,l=p-vpos(u-vec2(px.x,0)),o=vpos(u+vec2(0,px.y))-p,b=p-vpos(u-vec2(0,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(o.z)<abs(b.z)?o:b));
 float a=0.,f=ign(gl_FragCoord.xy)*6.283,R=.95,sc=R*P[1][1]*.5/max(.4,-p.z);for(int i=0;i<12;i++){float k=(float(i)+.5)/12.,an=f+float(i)*2.399;vec2 q=u+vec2(cos(an)*rs.y/rs.x,sin(an))*sc*sqrt(k)*k;vec3 v=vpos(q)-p;float l2=dot(v,v);a+=max(0.,dot(v,n)-.02-.0012*-p.z)/(l2+.06)*smoothstep(R*R*1.6,0.,l2);}
 gl_FragColor=vec4(vec3(clamp(1.-a*.21,0.,1.)),1.);}`);
const LN=10;
export const fogU={...c0,fc:{value:new T.Color},sc:{value:new T.Color},sd:{value:V(0,1,0)},ph:{value:.5},nd:{value:.003},nh:{value:.05},sm:{value:null},sM:{value:new T.Matrix4},so:{value:0},lp:{value:Array.from({length:LN},()=>new T.Vector4)},li:{value:0},hp:{value:new T.Vector3},hd:{value:new T.Vector3},hi:{value:0},rp:{value:new T.Vector3},ri:{value:0},cw:{value:new T.Vector3},gy:{value:0}};
const fogM=fs(fogU,'#include <packing>\n'+KOPF+`uniform vec3 fc,sc,sd,hp,hd,cw,rp;uniform float ph,nd,nh,so,li,hi,gy,ri;uniform sampler2D sm;uniform mat4 sM;uniform vec4 lp[${LN}];${RAUSCH}
 float sh(vec3 w){vec4 q=sM*vec4(w,1.);vec3 c=q.xyz/q.w;if(so<.5||any(lessThan(c,vec3(.01)))||any(greaterThan(c,vec3(.99))))return 1.;return step(c.z-.002,unpackRGBAToDepth(texture2D(sm,c.xy)));}
 float dich(vec3 w){float h=w.y-gy;return nd*(.28+2.6*exp(-max(h,0.)*nh*2.2))*(.55+.9*vn(w.xz*.045+t*.12+h*.05));}
 void main(){float d=texture2D(tD,u).x;vec3 v=vp(u,d);float dist=d>=.99999?9000.:length(v);vec3 rd=normalize((iV*vec4(v,0.)).xyz);float E=min(dist,150.);
  float mu=dot(rd,sd),gg=ph*ph,hg=(1.-gg)/(12.566*pow(1.+gg-2.*ph*mu,1.5))*3.;vec3 S=vec3(0);float T_=1.,j=ign(gl_FragCoord.xy+mod(t*60.,64.)*5.588);
  for(int i=0;i<STEPS;i++){float a=(float(i)+j)/float(STEPS),s=E*a*a,ds=E*2.*a/float(STEPS);vec3 w=cw+rd*s;float de=dich(w);vec3 L=fc+sc*hg*sh(w);
   for(int k=0;k<${LN};k++){vec4 q=lp[k];if(q.w<=0.)continue;vec3 e=w-q.xyz;float d2=dot(e,e);if(d2<420.){float co=clamp(-e.y/sqrt(d2+.01)*1.5+.35,0.,1.);L+=vec3(1.,.72,.40)*li*q.w*co/(d2+.6)*(1.-d2/420.);}}
   if(hi>0.){vec3 e=w-hp;float l=length(e);float c=dot(e/l,hd);L+=vec3(1.,.9,.72)*hi*smoothstep(.86,.985,c)/(l*l*.35+1.6);}
   if(ri>0.){vec3 e=w-rp;L+=vec3(1.,.07,.03)*ri/(dot(e,e)*1.8+.25);}
   float x=exp(-de*ds*1.);S+=T_*L*(1.-x);T_*=x;}
  if(dist>150.){float ra=min(dist,9000.)-150.;float hm=max(0.,cw.y+rd.y*(150.+ra*.5)-gy);float x=exp(-nd*ra*.22*exp(-hm*nh*.12)*(d>=.99999?smoothstep(.22,0.,rd.y):1.));S+=T_*(fc+sc*hg*.55)*(1.-x);T_*=x;}
  gl_FragColor=vec4(S,T_);}`,{STEPS:22});
const compU={...c0,tC:{value:null},tA:{value:null},tF:{value:null},tS:{value:null},nass:{value:0},ao:{value:1},hs:{value:new T.Vector2},cw:fogU.cw,dr:{value:new T.Vector2}};
const BIL=`vec4 bil(sampler2D s,vec2 c,float z0){vec2 px=1./hs;vec4 a=vec4(0);float w=0.;for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){vec2 q=c+(vec2(i,j)-.5)*px;float k=1./(.04+abs(vpos(q).z-z0)/(1.+abs(z0)*.04));a+=texture2D(s,q)*k;w+=k;}return a/w;}`;
// Spiegelung auf nassem Asphalt: halbe Auflösung, danach längs verwischt
const ssrM=fs(compU,KOPF+`uniform sampler2D tC;uniform float nass;uniform vec2 hs;uniform vec3 cw;${RAUSCH}
	 vec4 spur(vec3 p,vec3 r,float j){float s=.25;vec3 q=p;vec2 c;float hitv=0.;for(int i=0;i<SSR;i++){s*=1.22;q+=r*s*(i==0?j+.3:1.);if(q.z>-.1)break;vec4 e=P*vec4(q,1.);c=e.xy/e.w*.5+.5;if(any(lessThan(c,vec2(0)))||any(greaterThan(c,vec2(1))))return vec4(0);float dz=vpos(c).z-q.z;if(dz>0.){if(dz<s*1.6+.4){hitv=1.;vec3 lo=q-r*s,hi=q;for(int k=0;k<5;k++){vec3 m=(lo+hi)*.5;e=P*vec4(m,1.);c=e.xy/e.w*.5+.5;if(vpos(c).z-m.z>0.)hi=m;else lo=m;}break;}}}
	  if(hitv<.5)return vec4(0);vec2 f=smoothstep(0.,.09,c)*smoothstep(0.,.09,1.-c);return vec4(min(texture2D(tC,c).rgb,vec3(20.)),f.x*f.y);}
	 void main(){gl_FragColor=vec4(0);float d=texture2D(tD,u).x;if(d>=.99999||nass<.5)return;vec3 p=vp(u,d);float m=clamp(1.-texture2D(tC,u).a,0.,1.);if(m<.03||-p.z>140.)return;
	  vec3 w=(iV*vec4(p,1.)).xyz;float n1=vn(w.xz*2.3+t*.35)-.5,n2=vn(w.xz*9.+t*.9)-.5,n3=vn(w.zx*31.)-.5;vec3 vd=normalize(p),acc=vec3(0);float W=0.,j=ign(gl_FragCoord.xy+mod(t*60.,64.)*5.588);
	  for(int k=0;k<RAYS;k++){float o=(float(k)+j)/float(RAYS)-.5;float ro=mix(.17,.03,m);vec3 fw=normalize(vec3(w.x-cw.x,0.,w.z-cw.z));vec3 n=normalize(vec3(n1*.03+n2*.022+n3*.03*(1.-m),1.,n2*.03-n1*.02)+fw*o*ro);n=normalize((Vw*vec4(n,0.)).xyz);vec4 h=spur(p,reflect(vd,n),j);acc+=h.rgb*h.a/(1.+max(h.r,max(h.g,h.b))*.1);W+=h.a;}
	  float co=max(0.,-dot(vd,normalize((Vw*vec4(0,1,0,0)).xyz)));float F=.09+.91*pow(1.-co,3.);gl_FragColor=vec4(acc,W)/float(RAYS)*clamp(F*1.7,0.,.95)*m;}`,{SSR:30,RAYS:3});
const blurM=fs(compU,KOPF+`uniform sampler2D tS;uniform vec2 dr;void main(){float z0=vpos(u).z;vec4 a=vec4(0);float w=0.;for(int i=-5;i<=5;i++){vec2 q=u+dr*float(i);float k=exp(-float(i*i)*.16)/(.05+abs(vpos(q).z-z0)/(1.+abs(z0)*.5));a+=texture2D(tS,q)*k;w+=k;}gl_FragColor=a/w;}`);
const compM=fs(compU,KOPF+`uniform sampler2D tC,tA,tF,tS;uniform float nass,ao;uniform vec2 hs;${BIL}
	 void main(){vec4 C=texture2D(tC,u);float d=texture2D(tD,u).x;vec3 p=vp(u,d),col=C.rgb;
	  if(d<.99999){float A=ao>.5?bil(tA,u,p.z).r:1.;col*=A;if(nass>.5&&C.a<.97){vec4 s=bil(tS,u,p.z);s.rgb/=max(.2,1.-max(s.r,max(s.g,s.b))*.1);col=col*(1.-s.a)+s.rgb;}}
	  vec4 F=bil(tF,u,p.z);col=col*F.a+F.rgb;gl_FragColor=vec4(col,1.);}`);
let ssrA=rt(),ssrB=rt(),fogB=rt(),aoB=rt(T.UnsignedByteType);
const dnU={tC:{value:null},px:{value:new T.Vector2},e:{value:0}};
const dnM=fs(dnU,`varying vec2 u;uniform sampler2D tC;uniform vec2 px;uniform float e;vec3 s(float x,float y){vec3 c=texture2D(tC,u+vec2(x,y)*px).rgb;return e>.5?c/(1.+max(c.r,max(c.g,c.b))*.18):c;}
 void main(){vec3 c=s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(-2.,0.)+s(2.,0.)+s(0.,2.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125;gl_FragColor=vec4(max(c,0.),1.);}`);
const upU={tC:{value:null},tB:{value:null},px:{value:new T.Vector2},w:{value:1}};
const upM=fs(upU,`varying vec2 u;uniform sampler2D tC,tB;uniform vec2 px;uniform float w;vec3 s(float x,float y){return texture2D(tC,u+vec2(x,y)*px).rgb;}
 void main(){vec3 c=(s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,-1.)+s(1.,1.)+s(-1.,1.)+s(1.,-1.))/16.;gl_FragColor=vec4(texture2D(tB,u).rgb+c*w,1.);}`);
export const endU={tC:{value:null},tB:{value:null},ex:{value:1},lift:{value:V(0,0,0)},gam:{value:V(1,1,1)},gain:{value:V(1,1,1)},sat:{value:1},kon:{value:1},t:c0.t,rs:c0.rs,tD:c0.tD,tr:{value:0},bl:{value:.085}};
const endM=fs(endU,`varying vec2 u;uniform sampler2D tC,tB;uniform sampler2D tD;uniform float ex,sat,kon,t,bl,tr;uniform vec3 lift,gam,gain;uniform vec2 rs;
 vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t*3.7)*43758.5453);}
 float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
	 vec2 tropf(vec2 c,float s,float n){vec2 p=c*vec2(rs.x/rs.y,1.)*s,i=floor(p),f=fract(p)-.5;float a=hh(i+n),b=hh(i+n+7.),e=hh(i+n+13.),l=fract(t*.16*(.6+b)+a*9.);vec2 d=f-(vec2(b,e)-.5)*.62;d.y*=.85;float r=(.08+.17*a*a);return d/r*smoothstep(r,r*.75,length(d))*step(.42,b)*smoothstep(1.,.8,l);}
	 void main(){vec2 u=u;if(tr>.5&&texture2D(tD,u).x>.90){vec2 o=tropf(u,13.,1.)+tropf(u,24.,31.)*.7+tropf(u,46.,77.)*.5;vec2 n=clamp(u-o*vec2(.035,.06),.001,.999);if(texture2D(tD,n).x>.90)u=n;}
	  vec2 q=u-.5;float r2=dot(q,q);vec2 ca=q*r2*.0045;vec3 c=vec3(texture2D(tC,u-ca).r,texture2D(tC,u).g,texture2D(tC,u+ca).b);
  vec3 b=texture2D(tB,u).rgb;c=mix(c,b,bl);c*=ex*(1.-r2*.62);c=aces(c*1.25);
  c=pow(c,vec3(1./2.2));c=pow(max(c*gain+lift*(1.-c),0.),1./gam);float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,sat);c=mix(c,c*c*(3.-2.*c),(kon-1.)*3.);c+=mix(vec3(-.008,.0,.014),vec3(.012,.003,-.012),smoothstep(.1,.75,l));
  c+=(h(gl_FragCoord.xy)-.5)*.028*(1.-l*.6);gl_FragColor=vec4(c,1.);}`);
let W=4,HH=4,rs=1;
export function groesse(scale=rs){rs=scale;const q=Q(),dpr=min(devicePixelRatio||1,2),k=min(q.px,dpr)*scale;W=max(2,floor2(innerWidth*k));HH=max(2,floor2(innerHeight*k));R.setPixelRatio(1);R.setSize(W,HH,false);
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();main?.depthTexture?.dispose();main?.dispose();main=new T.WebGLRenderTarget(W,HH,{type:T.HalfFloatType,samples:q.ms,depthTexture:new T.DepthTexture(W,HH,T.UnsignedIntType)});
  const hw=W>>1,hh=HH>>1;aoRT.setSize(hw,hh);fogRT.setSize(hw,hh);compRT.setSize(W,HH);compU.hs.value.set(hw,hh);let a=W,b=HH;mips.forEach((m,i)=>{a=max(2,a>>1);b=max(2,b>>1);m.setSize(a,b);if(i<5)ups[i].setSize(a,b)});c0.rs.value.set(W,HH);
  fogM.defines.STEPS=q.st;fogM.needsUpdate=true;ssrM.defines.SSR=q.ssr;ssrM.defines.RAYS=g.stufe==2?4:g.stufe+1;ssrM.needsUpdate=true;ssrA.setSize(hw,hh);ssrB.setSize(hw,hh);fogB.setSize(hw,hh);aoB.setSize(hw,hh);compU.ao.value=q.ao;
  if(sun.shadow.mapSize.x!=q.sh){sun.shadow.mapSize.setScalar(q.sh);sun.shadow.map?.dispose();sun.shadow.map=null}head.castShadow=g.stufe==2}
const floor2=x=>Math.floor(x/2)*2;
/** Eigene Szene (Garage, Karte) mit Bloom und Farbabstimmung, ohne Nebel und Regen */
export function zeichneSzene(sc,c,o={}){const nw=U.nass.value;U.nass.value=0;R.info.reset();R.setRenderTarget(main);R.setClearColor(0,1);R.clear();R.render(sc,c);const alt=[endU.ex.value,endU.sat.value,endU.kon.value,endU.bl.value,endU.tr.value];c0.t.value=g.t%600;c0.tD.value=main.depthTexture;
  let s=main;mips.forEach((m,i)=>{dnU.tC.value=s.texture;dnU.px.value.set(1/s.width,1/s.height);dnU.e.value=i?0:1;pass(dnM,m);s=m});s=mips[5];for(let i=4;i>=0;i--){upU.tC.value=s.texture;upU.tB.value=mips[i].texture;upU.px.value.set(1/s.width,1/s.height);upU.w.value=.92;pass(upM,ups[i]);s=ups[i]}
  endU.tC.value=main.texture;endU.tB.value=ups[0].texture;endU.ex.value=o.ex??1.1;endU.sat.value=o.sat??1.05;endU.kon.value=1.08;endU.bl.value=o.bl??.045;endU.tr.value=0;pass(endM,null);[endU.ex.value,endU.sat.value,endU.kon.value,endU.bl.value,endU.tr.value]=alt;U.nass.value=nw}
export function zeichne(){const t=g.t%600;c0.t.value=t;U.zeit.value=t;skyU.t.value=t;skyMesh.position.copy(cam.position);cam.updateMatrixWorld();R.info.reset();
  R.setRenderTarget(main);R.setClearColor(0,1);R.clear();R.render(scene,cam);
  c0.tD.value=main.depthTexture;c0.P.value.copy(cam.projectionMatrix);c0.iP.value.copy(cam.projectionMatrixInverse);c0.iV.value.copy(cam.matrixWorld);c0.Vw.value.copy(cam.matrixWorldInverse);
  if(Q().ao){pass(aoM,aoRT);compU.tS.value=aoRT.texture;compU.dr.value.set(.8/aoRT.width,0);pass(blurM,aoB);compU.tS.value=aoB.texture;compU.dr.value.set(0,.8/aoRT.height);pass(blurM,aoRT)}
  fogU.cw.value.copy(cam.position);fogU.gy.value=ground(cam.position.x,cam.position.z);fogU.sd.value.copy(z.s).normalize();fogU.so.value=sun.shadow.map&&g.zeit<2?1:0;if(sun.shadow.map){fogU.sm.value=sun.shadow.map.texture;fogU.sM.value.copy(sun.shadow.matrix)}
  g.lampen.slice(0,LN).forEach((l,i)=>fogU.lp.value[i].set(l[0],l[1],l[2],l[3]));for(let i=g.lampen.length;i<LN;i++)fogU.lp.value[i].w=0;fogU.li.value=z.lamp*(g.regen?17:17);fogU.hp.value.copy(g.head);fogU.hd.value.copy(g.headDir);fogU.hi.value=g.innen?0:g.headI*(g.regen?6:5);fogU.rp.value.copy(g.rueck);fogU.ri.value=g.rueckI;
  pass(fogM,fogRT);compU.tS.value=fogRT.texture;compU.dr.value.set(1/fogRT.width,0);pass(blurM,fogB);compU.tS.value=fogB.texture;compU.dr.value.set(0,1/fogRT.height);pass(blurM,fogRT);compU.tC.value=main.texture;compU.tA.value=aoRT.texture;compU.tF.value=fogRT.texture;compU.nass.value=g.nass;if(g.nass){pass(ssrM,ssrA);compU.tS.value=ssrA.texture;compU.dr.value.set(0,1.6/ssrA.height);pass(blurM,ssrB);compU.tS.value=ssrB.texture;compU.dr.value.set(.7/ssrA.width,0);pass(blurM,ssrA);compU.tS.value=ssrA.texture}pass(compM,compRT);
  let s=compRT;mips.forEach((m,i)=>{dnU.tC.value=s.texture;dnU.px.value.set(1/s.width,1/s.height);dnU.e.value=i?0:1;pass(dnM,m);s=m});
  s=mips[5];for(let i=4;i>=0;i--){upU.tC.value=s.texture;upU.tB.value=mips[i].texture;upU.px.value.set(1/s.width,1/s.height);upU.w.value=.92;pass(upM,ups[i]);s=ups[i]}
  endU.tC.value=compRT.texture;endU.tB.value=ups[0].texture;endU.tr.value=g.innen&&g.regen?1:0;endU.bl.value=(z.lamp>.9?.052:.03);pass(endM,null)}

/* ---------- PBR-Material ---------- */
const TL=new T.TextureLoader(),laden=[];export const bereit=()=>Promise.all(laden);
const cache={};export function tx(f,srgb,rep=true){return cache[f]??=(()=>{let ok;laden.push(new Promise(r=>ok=r));const t=TL.load('tex/'+f+'.webp',ok,undefined,ok);if(srgb)t.colorSpace=T.SRGBColorSpace;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=mobile?4:8;return t})()}
export const pbr=(n,o={},ns=1)=>new T.MeshStandardMaterial({map:tx(n+'_c',1),normalMap:tx(n+'_n'),roughnessMap:tx(n+'_o'),aoMap:tx(n+'_o'),roughness:1,metalness:0,normalScale:new T.Vector2(ns,ns),...o});
/** Regennässe: dunkler, glatter, Pfützen; Alpha = Maske für die Spiegelung */
export const NASS=`uniform float nass;varying vec3 wP;${RAUSCH}
 float pf(vec2 p){return smoothstep(.46,.72,fbm(p*.16)+.10*vn(p*1.7));}`;
export function nassMat(m,{stark=1,maske=0,vor='',farbe='',vs='',vsk=''}={}){m.onBeforeCompile=s=>{s.uniforms.nass=U.nass;s.uniforms.zeitT=U.zeit;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wP;'+vsk).replace('#include <project_vertex>','#include <project_vertex>\n{vec4 q_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq_=instanceMatrix*q_;\n#endif\nwP=(modelMatrix*q_).xyz;}'+vs);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float zeitT;'+NASS+vor).replace('#include <map_fragment>','#include <map_fragment>\nfloat pfu=0.;'+(maske?'pfu=pf(wP.xz);':'')+farbe+`diffuseColor.rgb*=mix(1.,mix(.62,.40,pfu),nass*${stark.toFixed(2)});`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,mix(roughnessFactor*.52,.05,pfu),nass*${stark.toFixed(2)});`)
   .replace('#include <normal_fragment_maps>',maske?'#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,nass*pfu*.93));':'#include <normal_fragment_maps>')
   .replace('#include <opaque_fragment>','#include <opaque_fragment>'+(maske?`\ngl_FragColor.a=1.-nass*(.30+.70*pfu)*${maske.toFixed(2)};`:''))};m.customProgramCacheKey=()=>'n'+stark+maske+vor.length+farbe+vs.length;return m}
export const additiv=o=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,...o});
