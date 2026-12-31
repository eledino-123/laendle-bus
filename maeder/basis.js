// Kartendaten, Gelände, Straßennetz und Kollision
export const D=await (await fetch('data.json')).json();
export const {sin,cos,abs,min,max,hypot,PI,floor,sign,atan2,sqrt,ceil,round}=Math;
export const clamp=(v,a,b)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
export const zufall=s=>()=>(s=(s*16807)%2147483647)/2147483647;
export const [X0,Z0,X1,Z1]=D.box,[G,NX,NZ]=D.grid,H=D.h;
export const mobile=matchMedia('(pointer:coarse)').matches;
export function ground(x,z){
  const a=clamp((x-X0)/G,0,NX-1.001),b=clamp((z-Z0)/G,0,NZ-1.001),i=floor(a),j=floor(b),u=a-i,v=b-j,o=j*NX+i;
  const p=H[o],q=H[o+1],r=H[o+NX],s=H[o+NX+1];
  return u+v<=1?p+(q-p)*u+(r-p)*v:s+(r-s)*(1-u)+(q-s)*(1-v);
}
export const nx=i=>D.nodes[i*2],nz=i=>D.nodes[i*2+1],CELL=40,key=(x,z)=>floor(x/CELL)*4096+floor(z/CELL);
export const put=(m,k,v)=>{const a=m.get(k);a?a.push(v):m.set(k,[v])};
export const segGrid=new Map(),adj=new Map(),bGrid=new Map();
const LIM={motorway:130,motorway_link:80,trunk:100,service:30,living_street:20};
for(const w of D.ways){const lim=w.s||LIM[w.c]||50;if(!w.d)continue;
  for(let q=0;q<w.p.length-1;q++){const a=w.p[q],b=w.p[q+1],L=hypot(nx(b)-nx(a),nz(b)-nz(a));if(L<=.05)continue;const s={a,b,w,L,lim};
    for(let x=min(nx(a),nx(b))-CELL;x<=max(nx(a),nx(b))+CELL;x+=CELL)for(let z=min(nz(a),nz(b))-CELL;z<=max(nz(a),nz(b))+CELL;z+=CELL)put(segGrid,key(x,z),s);
    put(adj,a,{to:b,L,s,f:1});if(!w.o)put(adj,b,{to:a,L,s,f:0})}}
/** Punkt auf Kante a→b: [x, y, z, Höhe über Gelände] */
export function at(a,b,t,w){const x=nx(a)+(nx(b)-nx(a))*t,z=nz(a)+(nz(b)-nz(a))*t,la=D.lift[a],lb=D.lift[b],g=ground(x,z);
  if(w.b){const y=max(g,(ground(nx(a),nz(a))+la)*(1-t)+(ground(nx(b),nz(b))+lb)*t);return[x,y,z,max(y-g,.3)]}
  const l=la+(lb-la)*t;return[x,g+l,z,l]}
/** Nächste Straße; cy = aktuelle Höhe, damit man auf/unter Brücken richtig bleibt */
export function road(x,z,cy,far=30,ohne){let best=null,bd=far;for(const s of segGrid.get(key(x,z))||[]){if(ohne&&s.w===ohne)continue;
  const ax=nx(s.a),az=nz(s.a),bx=nx(s.b),bz=nz(s.b),t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/(s.L*s.L),0,1),d=hypot(x-ax-(bx-ax)*t,z-az-(bz-az)*t);
  if(d<bd+.01){const p=at(s.a,s.b,t,s.w);if(cy!=null&&abs(p[1]-cy)>2.4)continue;if(d<bd-.01||!best){bd=d;best={s,t,d,p}}}}return best}
export function surf(x,z,cy){let y=ground(x,z);for(const s of segGrid.get(key(x,z))||[]){if(!D.lift[s.a]&&!D.lift[s.b]&&!s.w.b)continue;
  const ax=nx(s.a),az=nz(s.a),bx=nx(s.b),bz=nz(s.b),t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/(s.L*s.L),0,1);
  if(hypot(x-ax-(bx-ax)*t,z-az-(bz-az)*t)>s.w.w/2+.4)continue;const p=at(s.a,s.b,t,s.w)[1];if(p<cy+1.3&&p>y)y=p}return y}
export function onRoad(x,z,r=.4,ohne){for(const s of segGrid.get(key(x,z))||[]){if(s.w===ohne)continue;const ax=nx(s.a),az=nz(s.a),bx=nx(s.b),bz=nz(s.b),t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/(s.L*s.L),0,1);if(hypot(x-ax-(bx-ax)*t,z-az-(bz-az)*t)<s.w.w/2+r)return true}return false}
D.buildings.forEach((b,id)=>{b.id=id;const p=b.p;b.bb=[1e9,1e9,-1e9,-1e9];for(let i=0;i<p.length;i+=2)b.bb=[min(b.bb[0],p[i]),min(b.bb[1],p[i+1]),max(b.bb[2],p[i]),max(b.bb[3],p[i+1])];b.cx=(b.bb[0]+b.bb[2])/2;b.cz=(b.bb[1]+b.bb[3])/2;
  if(b.x||b.k==4)return;for(let x=floor(b.bb[0]/CELL);x<=floor(b.bb[2]/CELL);x++)for(let z=floor(b.bb[1]/CELL);z<=floor(b.bb[3]/CELL);z++)put(bGrid,x*4096+z,b)});
export function nearHouse(x,z){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if(bGrid.has(key(x+i*CELL,z+j*CELL)))return true}
/** Kreis gegen Hausgrundrisse; liefert Verschiebung nach außen */
export function hit(x,z,r){for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=bGrid.get(key(x+i*r,z+j*r));if(l)for(const b of l){
  if(x<b.bb[0]-r||x>b.bb[2]+r||z<b.bb[1]-r||z>b.bb[3]+r)continue;const p=b.p,n=p.length;let inside=false,bd=1e9,qx=0,qz=0;
  for(let i=0,k=n-2;i<n;k=i,i+=2){const ax=p[k],az=p[k+1],bx=p[i],bz=p[i+1];if((az>z)!=(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
    const t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/((bx-ax)**2+(bz-az)**2||1),0,1),cx=ax+(bx-ax)*t,cz=az+(bz-az)*t,d=hypot(x-cx,z-cz);if(d<bd){bd=d;qx=cx;qz=cz}}
  if(inside||bd<r){const l=bd||1,s=inside?-(bd+r):r-bd;return[(x-qx)/l*s,(z-qz)/l*s]}}}return null}
