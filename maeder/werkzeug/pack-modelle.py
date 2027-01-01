"""Packt ein glb (auch von build-autos.py) in ein kleines eigenes Format: 16-Bit-Punkte, 8-Bit-Normalen, Differenzen, gzip.
Aufruf: pack-modelle.py <quelle.glb|.json> <ziel.bin>"""
import sys,json,struct,gzip,base64,numpy as np
q,z=sys.argv[1:3];b=open(q,'rb').read()
if q.endswith('.json'):b=base64.b64decode(json.loads(b)['glb'])
n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);B=b[28+n:]
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'};NC=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];c=NC[a['type']];d=np.dtype(CT[a['componentType']]);o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride',0)
    if st and st!=c*d.itemsize:r=np.stack([np.frombuffer(B,d,c,o+k*st) for k in range(a['count'])])
    else:r=np.frombuffer(B,d,a['count']*c,o).reshape(-1,c)
    return r/np.iinfo(d).max if a.get('normalized') else r
teile=[];buf=[]
def ebenen(a,t):   # Differenzen, dann Bytes getrennt ablegen: packt deutlich besser
    a=a.astype(np.int64);d=np.diff(a,axis=0,prepend=np.zeros_like(a[:1])).astype(t);buf.append(d.T.reshape(-1).view('u1').reshape(-1,np.dtype(t).itemsize).T.tobytes())
ges=0
for k in j['nodes']:
    if 'mesh' not in k:continue
    for p in j['meshes'][k['mesh']]['primitives']:
        at=p['attributes'];ix=acc(p['indices']).ravel().astype(np.int64);P=acc(at['POSITION']).astype(float);N=acc(at['NORMAL']).astype(float);ao=acc(at['COLOR_0'])[:,0] if 'COLOR_0' in at else None
        lo=P.min(0);sp=max(1e-6,float((P.max(0)-lo).max()));pq=np.round((P-lo)/sp*65535).astype(np.int64);nq=np.round(N/np.maximum(1e-9,np.linalg.norm(N,axis=1))[:,None]*127).astype(np.int64);aq=np.round(np.clip(ao,0,1)*255).astype(np.int64) if ao is not None else np.zeros(len(P),np.int64)
        # gleiche Punkte zusammenlegen, dann in Reihenfolge der ersten Benutzung
        _,f,inv=np.unique(np.c_[pq,nq,aq],axis=0,return_index=True,return_inverse=True);ix=inv.ravel()[ix];pq,nq,aq=pq[f],nq[f],aq[f]
        t=ix.reshape(-1,3);t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])];ix=t.ravel();u,f=np.unique(ix,return_index=True);ord_=u[np.argsort(f)];neu=np.zeros(len(pq),np.int64);neu[ord_]=np.arange(len(ord_));ix=neu[ix];pq,nq,aq=pq[ord_],nq[ord_],aq[ord_]
        ebenen(pq,'<u2');ebenen(nq,'u1')
        if ao is not None:ebenen(aq[:,None],'u1')
        ebenen(ix[:,None],'<u4');ges+=len(ix)//3
        teile.append(dict(k=k['name'],m=j['materials'][p['material']]['name'],v=len(pq),i=len(ix),o=[round(float(x),5) for x in lo],s=round(sp,6),a=int(ao is not None),t=k.get('translation',[0,0,0]),r=k.get('rotation',[0,0,0,1])))
h=json.dumps(teile,separators=(',',':')).encode();h+=b' '*(-len(h)%4);d=gzip.compress(struct.pack('<I',len(h))+h+b''.join(buf),9,mtime=0);open(z,'wb').write(d);print(z,ges,'Dreiecke',len(d)//1024,'KB')
