"""Echte Häuser: amtliche Grundrisse + Dachform aus dem Oberflächenmodell + Dachfarbe aus dem Orthofoto + echte Solarflächen.
Aufruf: python3 haus.py <vog> <overture>  ->  <vog>/haus.json"""
import sys,json,math,re,collections,numpy as np,cv2,shapely
from multiprocessing import Pool
from shapely import wkb
from shapely.geometry import shape,Polygon,Point,box
from shapely.strtree import STRtree
sys.path.insert(0,sys.argv[1]);V,OV=sys.argv[1:3]
from lokal import P,X0,Z0,X1,Z1
import pyarrow.parquet as pq
BOX=box(X0,Z0,X1,Z1)
dsm=np.load(V+'/L_dsm.npy',mmap_mode='r');ef=np.load(V+'/L_ef.npy',mmap_mode='r');ir=np.load(V+'/L_ir.npy',mmap_mode='r')
loc=lambda g:shapely.transform(g,lambda a:np.column_stack([(a[:,0]-LO)*KX,(LA-a[:,1])*KY]))
from lokal import LO,LA,KX,KY
def H(x,z):
    i=np.clip(((np.asarray(x)-X0)*2).astype(int),0,dsm.shape[1]-1);j=np.clip(((np.asarray(z)-Z0)*2).astype(int),0,dsm.shape[0]-1);v=dsm[j,i].astype(float);v[v<100]=np.nan;return v
def FARBE(x,z,a=ef):
    i=np.clip(((np.asarray(x)-X0)*4).astype(int),0,a.shape[1]-1);j=np.clip(((np.asarray(z)-Z0)*4).astype(int),0,a.shape[0]-1);return a[j,i].astype(float)
def richtung(p):
    """Hauptrichtung (längengewichtet, modulo 90 Grad)"""
    c=np.array(p.exterior.coords);d=np.diff(c,axis=0);l=np.hypot(*d.T);w=np.arctan2(d[:,1],d[:,0]);s=(l**2*np.exp(4j*w)).sum();return np.angle(s)/4
def lsq(M,z,n=4):
    ok=np.isfinite(z)
    for _ in range(n):
        if ok.sum()<M.shape[1]+3:return None
        c=np.linalg.lstsq(M[ok],z[ok],rcond=None)[0];r=np.abs(M@c-z);t=max(.12,np.nanquantile(r,.8));ok=np.isfinite(z)&(r<=t)
    r=np.where(np.isfinite(r),r,3);return c,float(np.minimum(r,1.2).mean())
def modelle(u,v,z,l,h):
    """u längs (halbe Länge l), v quer (halbe Breite h). Liefert bestes Dachmodell [typ,Parameter], Fehler"""
    E=np.ones_like(u);bk=[]
    m=np.nanmedian(z);e=np.minimum(np.abs(z-m),1.2);bk.append((np.nanmean(e),['f',m]))
    r=lsq(np.column_stack([u,v,E]),z)
    if r and np.hypot(*r[0][:2])<1.2 and np.hypot(*r[0][:2])>.04:bk.append((r[1]+.02,['p',*r[0]]))
    for a,b,L,B,ax in((u,v,l,h,0),(v,u,h,l,1)):   # First längs a
        if B<1.6:continue
        for c in np.linspace(-.35,.35,8 if B<4 else 15)*B:
            r=lsq(np.column_stack([-np.abs(b-c),E]),z,3)
            if r and .1<r[0][0]<2.2:bk.append((r[1]+.03+.03*abs(c)/B,['g',ax,c,r[0][1],r[0][0],0]))
        best=min((q for q in bk if q[1][0]=='g' and q[1][1]==ax),default=None,key=lambda q:q[0])
        if best and L>2.2:
            c=best[1][2]
            for d in(.35,.6,.85,1.):
                hd=min(B*d,L*.98)
                t=np.maximum(np.abs(b-c),(np.abs(a)-(L-hd))*B/hd);r=lsq(np.column_stack([-t,E]),z,3)
                if r and .1<r[0][0]<2.2:bk.append((r[1]+.05,['g',ax,c,r[0][1],r[0][0],hd]))
    return min(bk,key=lambda q:q[0])
def rechtecke(q):
    """Grundriss im gedrehten System in möglichst große Rechtecke zerlegen"""
    c=np.array(q.exterior.coords)[:-1]
    def achse(w):
        w=np.sort(w);o=[[w[0]]]
        for k in w[1:]:
            (o[-1].append(k) if k-o[-1][0]<.7 else o.append([k]))
        return [min(o[0])]+[float(np.mean(k)) for k in o[1:-1]]+[max(o[-1])] if len(o)>1 else [w[0],w[-1]]
    xs,ys=achse(c[:,0]),achse(c[:,1])
    if len(xs)>16 or len(ys)>16:return [],1
    n,m=len(xs)-1,len(ys)-1;A=np.array([[(xs[i+1]-xs[i])*(ys[j+1]-ys[j]) for j in range(m)] for i in range(n)])
    I=np.array([[q.intersection(box(xs[i],ys[j],xs[i+1],ys[j+1])).area for j in range(m)] for i in range(n)])/np.maximum(A,1e-6)>.6
    frei=I.copy();out=[]
    while frei.any() and len(out)<7:
        b=(0,)
        for i in range(n):
            for k in range(i,n):
                zeile=I[i:k+1].all(0)
                for j in range(m):
                    for t in range(j,m):
                        if not zeile[t]:break
                        s=(A[i:k+1,j:t+1]*frei[i:k+1,j:t+1]).sum();w=min(xs[k+1]-xs[i],ys[t+1]-ys[j]);s*=1.15 if w>4 else .8 if w<2 else 1
                        if s>b[0]+1e-6:b=(s,i,k,j,t)
        if b[0]<3:break
        _,i,k,j,t=b;out.append((xs[i],ys[j],xs[k+1],ys[t+1]));frei[i:k+1,j:t+1]=False
    G=shapely.union_all([box(*r) for r in out]) if out else Polygon();return out,G.symmetric_difference(q).area/q.area
def passe(r,rot,tiefe=0):
    """Dach auf ein Rechteck einpassen; bei großem Restfehler quer teilen"""
    x0,y0,x1,y1=r;l,h=(x1-x0)/2,(y1-y0)/2;cx,cy=(x0+x1)/2,(y0+y1)/2;e=min(.6,l*.25,h*.25)
    nu,nv=max(3,int((2*l-2*e)/.5)+1),max(3,int((2*h-2*e)/.5)+1);U,W=np.meshgrid(np.linspace(-l+e,l-e,nu),np.linspace(-h+e,h-e,nv),indexing='ij');u,v=U.ravel(),W.ravel()
    X,Z=rot(cx+u,cy+v);z=H(X,Z)
    if np.isfinite(z).mean()<.6:return None
    err,mo=modelle(u,v,z,l,h);res=dict(r=[cx,cy,l,h],m=mo,e=err,n=len(u))
    if tiefe<2 and err>.22:
        best=None
        for ax,(L,B) in enumerate(((l,h),(h,l))):
            if L<2.6:continue
            Zq=z.reshape(nu,nv) if ax==0 else z.reshape(nu,nv).T;med=np.nanmedian(Zq,axis=1);st=np.abs(np.diff(med,prepend=med[0]));w=np.linspace(-L+e,L-e,len(med))
            kand=[k for k in np.argsort(-st)[:3] if st[k]>.25 and abs(w[k])<L-1.2]
            for k in kand:
                s=w[k]-.25;a=(x0,y0,cx+s,y1) if ax==0 else (x0,y0,x1,cy+s);b=(cx+s,y0,x1,y1) if ax==0 else (x0,cy+s,x1,y1)
                A,B_=passe(a,rot,tiefe+1),passe(b,rot,tiefe+1)
                if A is None or B_ is None:continue
                T=A+B_;q=sum(t['e']*t['n'] for t in T)/sum(t['n'] for t in T)+.05*(len(T)-1)
                if best is None or q<best[0]:best=(q,T)
        if best and best[0]<err*.72:return best[1]
    # Reste: Gauben und Kamine
    f=modell(mo,u,v);d=(z-f).reshape(nu,nv);d=np.nan_to_num(d);res['g']=[];res['k']=[]
    if err<.5 and tiefe<3:
        n_,lab,st,ce=cv2.connectedComponentsWithStats((d>.45).astype('u1'),connectivity=4)
        for i in range(1,n_):
            a,b,wa,wb,ar=st[i];hh=float(np.median(d[lab==i]));uu=U[a if 0 else 0,0]
            m=lab==i;uc,vc=U[m].mean(),W[m].mean();wu,wv=np.ptp(U[m])+.5,np.ptp(W[m])+.5
            if ar<=6:
                if hh>.5:res['k'].append([uc,vc,min(2.5,float(d[m].max()))])
            elif ar<120 and wu<2*l*.8 and wv<2*h*.8 and m.sum()*.25/(wu*wv)>.5 and hh<3.2:res['g'].append([uc,vc,wu/2,wv/2,float(np.quantile(z.reshape(nu,nv)[m],.8))])
    return [res]
def modell(m,u,v):
    if m[0]=='f':return np.full_like(u,m[1])
    if m[0]=='p':return m[1]*u+m[2]*v+m[3]
    return None
def _modell(m,u,v,l,h):pass
def main1(a):
    i,geo,hatH=a;p=wkb.loads(geo)
    o=dict(i=i)
    ring=p.buffer(2.2).difference(p.buffer(.8));bx=ring.bounds;gx,gz=np.meshgrid(np.arange(bx[0],bx[2],.5),np.arange(bx[1],bx[3],.5));gx,gz=gx.ravel(),gz.ravel();k=shapely.contains_xy(ring,gx,gz);zz=H(gx[k],gz[k]) if k.any() else np.array([np.nan])
    k=shapely.contains_xy(p.buffer(-.5),gx,gz)
    if k.sum()>3:
        c=FARBE(gx[k],gz[k]);z=H(gx[k],gz[k]);c=c[c.sum(1)>120] if (c.sum(1)>120).sum()>4 else c;o['c']=[float(t) for t in np.median(c,0)[::-1]];o['cs']=float(np.std(c.mean(1)))
        ic=FARBE(gx[k],gz[k],ir);o['veg']=float(np.median(ic[:,2]-ic[:,1]))
    if not hatH or np.isfinite(zz).sum()<8:return o
    g=float(np.nanquantile(zz,.12));o['g']=g
    w=richtung(p);co,si=math.cos(w),math.sin(w);rot=lambda x,y:(x*co-y*si,x*si+y*co);q=shapely.transform(p,lambda a:np.column_stack([a[:,0]*co+a[:,1]*si,-a[:,0]*si+a[:,1]*co]))
    R,fe=rechtecke(q.simplify(.35));T=[]
    if R and fe<.16:
        for r in R:
            t=passe(r,rot)
            if t:T+=t
    o['w']=w;o['fe']=fe
    # Hauptmaß: mittlerer Fehler; schlecht passende oder krumme Bauten als flache Stufen
    e=sum(t['e']*t['n'] for t in T)/max(1,sum(t['n'] for t in T)) if T else 9
    o['e']=e;o['T']=T
    if not T or e>(.85 if sum(t['m'][0]=='g' for t in T)*2>=len(T) else .42) or (all(t['m'][0]=='f' for t in T) and len(T)>1):
        o['st']=stufen(p,g,w);
    return o
def stufen(p,g,w):
    """Flachdächer als gestapelte Höhenstufen, aus dem Raster vektorisiert"""
    x0,z0,x1,z1=p.bounds;s=.5;nx,nz=int((x1-x0)/s)+3,int((z1-z0)/s)+3;gx,gz=np.meshgrid(x0-s+np.arange(nx)*s,z0-s+np.arange(nz)*s)
    ins=shapely.contains_xy(p.buffer(-.4),gx.ravel(),gz.ravel()).reshape(gx.shape);z=H(gx,gz);ins&=np.isfinite(z)
    if ins.sum()<6:return None
    v=z[ins]-g;hi,ed=np.histogram(v,bins=np.arange(1.5,40,.5));n=ins.sum();L=[];k=0
    while k<len(hi):
        if hi[k]>max(8,.06*n):
            j=k
            while j+1<len(hi) and hi[j+1]>max(5,.035*n):j+=1
            m=(v>=ed[k])&(v<ed[j+1]);L.append(float(np.median(v[m])));k=j+1
        else:k+=1
    if not L:L=[float(np.median(v))]
    M=[L[0]]
    for t in L[1:]:
        if t-M[-1]>.9:M.append(t)
        else:M[-1]=max(M[-1],t)
    out=[[round(M[0],2),[list(c) for c in p.simplify(.25).exterior.coords][:-1]]]
    for a,b in zip(M,M[1:]):
        m=(ins&(z-g>(a+b)/2)).astype('u1');m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3),'u1'));cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        for c in cs:
            if cv2.contourArea(c)*s*s<9:continue
            c=c[:,0].astype(float)*s+[x0-s,z0-s];q=Polygon(c).buffer(.25,join_style=2).buffer(0)
            if q.geom_type!='Polygon':continue
            r=q.minimum_rotated_rectangle
            if q.area/r.area>.84:q=r
            else:q=q.simplify(.9)
            q=q.intersection(p.buffer(-.15))
            if q.geom_type=='Polygon' and q.area>8:out.append([round(b,2),[list(c) for c in q.simplify(.2).exterior.coords][:-1]])
    return out
_old=modell
def modell(m,u,v):
    if m[0]!='g':return _old(m,u,v)
    _,ax,c,r,s,hd=m;a,b=(u,v) if ax==0 else (v,u);L=np.abs(a).max()+.6;B=np.abs(b).max()+.6
    t=np.abs(b-c)
    if hd:t=np.maximum(t,(np.abs(a)-(L-hd))*B/hd)
    return r-s*t
if __name__=='__main__':
    dat=pq.read_table(OV+'/building.parquet').to_pylist();ov=[];og=[]
    for r in dat:
        g=loc(wkb.loads(r['geometry']))
        if BOX.contains(g.centroid):
            for q in getattr(g,'geoms',[g]):
                if q.geom_type=='Polygon':ov.append(r);og.append(q)
    ot=STRtree(og);L=[];am=[]
    for f in json.load(open(V+'/gebaeudeflaechen.json'))['features']:
        g=loc(shape(f['geometry']))
        for q in getattr(g,'geoms',[g]):
            q=Polygon(q.exterior).simplify(.12)
            if q.geom_type=='Polygon' and q.area>9 and BOX.contains(q.centroid) and q.is_valid:am.append(q)
    at=STRtree(am);
    # sich überdeckende amtliche Flächen: die kleinere fällt weg
    weg=set()
    for i,q in enumerate(am):
        for j in at.query(q):
            if j!=i and i not in weg and j not in weg and q.intersection(am[j]).area>.6*min(q.area,am[j].area):weg.add(i if q.area<am[j].area else j)
    am=[q for i,q in enumerate(am) if i not in weg];at=STRtree(am);print('amtlich',len(am),'doppelt',len(weg))
    for q in am:
        b=max(((og[j].intersection(q).area,j) for j in ot.query(q)),default=(0,-1));r=ov[b[1]] if b[0]>.35*q.area else None;L.append((q,r,1))
    zus=0
    for j,q in enumerate(og):
        if q.area<9 or sum(am[i].intersection(q).area for i in at.query(q))>.15*q.area:continue
        L.append((q.simplify(.25),ov[j],0));zus+=1
    print('aus Overture ergänzt',zus)
    if len(sys.argv)>3:
        x,z,rr=map(float,sys.argv[3:6]);L=[t for t in L if t[0].distance(Point(x,z))<rr]
    with Pool(4) as p:R=p.map(main1,[(i,wkb.dumps(q),1) for i,(q,r,a) in enumerate(L)],chunksize=20)
    aus=[]
    for (q,r,a),o in zip(L,R):
        o.update(p=[list(c) for c in q.exterior.coords][:-1],am=a)
        if r:o['ov']={k:r[k] for k in('class','subtype','height','num_floors','roof_shape')};o['n']=(r['names'] or {}).get('primary') or ''
        aus.append(o)
    json.dump(aus,open(V+'/haus.json','w'));print(len(aus),'mit Höhe',sum('g' in o for o in aus),'Teile',collections.Counter(t['m'][0]+('w' if t['m'][0]=='g' and t['m'][5] else '') for o in aus for t in o.get('T',[])));e=[o['e'] for o in aus if o.get('T')];print('Fehler',np.quantile(e,[.25,.5,.75,.9]),'Stufen',sum(bool(o.get('st')) for o in aus))
