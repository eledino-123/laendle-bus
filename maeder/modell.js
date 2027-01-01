// Lädt die gepackten Modelle (siehe werkzeug/pack-modelle.py)
import * as T from 'three';
export async function modell(url){
  const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);
  const b=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),u8=new Uint8Array(b),n=new DataView(b).getUint32(0,true),kopf=JSON.parse(new TextDecoder().decode(u8.subarray(4,4+n)));
  let o=4+n;
  const ebenen=(zahl,komp,bytes)=>{const N=zahl*komp,a=new Uint32Array(N);for(let k=0;k<bytes;k++)for(let i=0;i<N;i++)a[i]|=u8[o+k*N+i]<<(8*k);o+=N*bytes;const m=bytes==4?0xffffffff:(1<<8*bytes)-1;for(let c=0;c<komp;c++){let s=0;for(let i=c*zahl,e=i+zahl;i<e;i++)a[i]=s=(s+a[i]&m)>>>0}return a};
  const raus=new Map;
  for(const t of kopf){const v=t.v,P=ebenen(v,3,2),N=ebenen(v,3,1),A=t.a?ebenen(v,1,1):null,I=ebenen(t.i,1,4),p=new Float32Array(v*3),q=new Int8Array(v*3);
    for(let c=0;c<3;c++)for(let i=0;i<v;i++){p[i*3+c]=t.o[c]+P[c*v+i]/65535*t.s;q[i*3+c]=N[c*v+i]}
    const ge=new T.BufferGeometry;ge.setAttribute('position',new T.BufferAttribute(p,3));ge.setAttribute('normal',new T.BufferAttribute(q,3,true));
    if(A){const c=new Uint8Array(v*3);for(let i=0;i<v;i++)c[i*3]=c[i*3+1]=c[i*3+2]=A[i];ge.setAttribute('color',new T.BufferAttribute(c,3,true))}
    ge.setIndex(new T.BufferAttribute(v<65536?new Uint16Array(I):I,1));
    let gr=raus.get(t.k);if(!gr){raus.set(t.k,gr=new T.Group);gr.name=t.k;gr.position.fromArray(t.t);gr.quaternion.fromArray(t.r)}
    const m=new T.Mesh(ge);m.userData.stoff=t.m;gr.add(m)}
  return Object.fromEntries(raus)}
