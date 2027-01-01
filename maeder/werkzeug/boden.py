"""Boden, Bäume, Hecken, Pools aus Orthofoto, Infrarotbild und Oberflächenmodell.
Aufruf: python3 boden.py <vog> <tex-ordner> <data.json mit ways, water, areas>  ->  gruen.json + belag.webp, boden.webp, platz.webp"""
import sys,json,math,numpy as np,cv2
from scipy import ndimage as ni
sys.path.insert(0,sys.argv[1]);V,TEX=sys.argv[1:3]
from lokal import X0,Z0,X1,Z1
D=json.load(open(sys.argv[3]))
K=4;ef=np.load(V+'/L_ef.npy').astype('f4');ir=np.load(V+'/L_ir.npy').astype('f4');h,w=ef.shape[:2]
px=lambda p,k:((np.array(p,dtype=float).reshape(-1,2)-[X0,Z0])*k).round().astype('i4')
haus=json.load(open(V+'/haus.json'));bm=np.zeros((h,w),'u1');
for o in haus:cv2.fillPoly(bm,[px(o['p'],K)],1)
wm=np.zeros((h,w),'u1')
for r in D['water']:
    m=np.zeros((h,w),'u1');cv2.fillPoly(m,[px(q,K) for q in r],1);wm|=m
rd=np.zeros((h,w),'u1')
for a in D['ways']:
    if a['d']:cv2.polylines(rd,[px([D['nodes'][i*2+j] for i in a['p'] for j in(0,1)],K)],False,1,max(1,int(a['w']*K)))
nir,red,gr=ir[...,2],ir[...,1],ir[...,0];nd=cv2.GaussianBlur((nir-red)/(nir+red+1),(0,0),1.6);lum=ef.mean(2);sat=ef.max(2)-ef.min(2)
print('NDVI',np.quantile(nd,[.1,.3,.5,.7,.9]),'lum',np.quantile(lum,[.05,.5,.95]))
dunkel=cv2.GaussianBlur(lum,(0,0),1)<62
# --- Oberflächenmodell: Höhe über Boden
ds=np.load(V+'/L_dsm.npy');gueltig=ds>100;d0=np.where(gueltig,ds,999.);lo=ni.minimum_filter(d0[::2,::2],size=25);lo=np.where(lo>900,np.nan,lo);lo=ni.median_filter(np.nan_to_num(lo,nan=999),9);lo=cv2.resize(lo.astype('f4'),(ds.shape[1],ds.shape[0]));nh=np.where(gueltig&(lo<900),ds-lo-.15,0)
nd2=cv2.resize(nd,(nh.shape[1],nh.shape[0]),interpolation=cv2.INTER_AREA);b2=cv2.resize(bm,(nh.shape[1],nh.shape[0]),interpolation=0);b2=cv2.dilate(b2,np.ones((3,3),'u1'));e2=cv2.resize(ef,(nh.shape[1],nh.shape[0]),interpolation=cv2.INTER_AREA)
veg=(nd2>.02)&(b2==0);B=[]
c=np.where(veg&(nh>2.3),nh,0);g=cv2.GaussianBlur(c.astype('f4'),(0,0),1.8);mx=(g==ni.maximum_filter(g,size=7))&(g>1.7);js,is_=np.nonzero(mx);o=np.argsort(-g[js,is_]);js,is_=js[o],is_[o];occ=np.zeros(nh.shape,bool);dist=ni.distance_transform_edt(c>0)
yy,xx=np.mgrid[-20:21,-20:21]
for j,i in zip(js,is_):
    if occ[j,i]:continue
    H=float(nh[max(0,j-2):j+3,max(0,i-2):i+3].max());
    if H<2.4 or H>38:continue
    r=float(np.clip(max(dist[j,i]*.5,H*.17),.9,7));q=int(r*2*.8);m=(xx**2+yy**2<=q*q);a,b=j+yy[m],i+xx[m];k=(a>=0)&(a<occ.shape[0])&(b>=0)&(b<occ.shape[1]);occ[a[k],b[k]]=True
    f=e2[max(0,j-2):j+3,max(0,i-2):i+3].reshape(-1,3).mean(0)[::-1];t=2 if f[0]>f[1]*1.06 and f[1]<95 else 1 if (H/r>3.6 and f.mean()<88) else 0
    B.append([X0+(i+.5)/2,Z0+(j+.5)/2,H,r,t]+[float(v) for v in f])
print('Bäume im Ort',len(B),'Nadel',sum(b[4]==1 for b in B),'rot',sum(b[4]==2 for b in B))
# außerhalb der Höhenkacheln: Kronen aus dem Foto (dunkles, unruhiges Grün)
s=2;e1=cv2.resize(lum,(w//s,h//s),interpolation=cv2.INTER_AREA);n1=cv2.resize(nd,(w//s,h//s),interpolation=cv2.INTER_AREA);va=cv2.GaussianBlur(e1*e1,(0,0),4)-cv2.GaussianBlur(e1,(0,0),4)**2;gl=cv2.GaussianBlur(e1,(0,0),4)
gu=cv2.resize(gueltig.astype('u1'),(w//s,h//s),interpolation=0);bb=cv2.dilate(cv2.resize(bm|rd|wm,(w//s,h//s),interpolation=0),np.ones((5,5),'u1'));T=(va>170)&(gl<100)&(cv2.GaussianBlur(n1,(0,0),3)>.02)&(gu==0)&(bb==0);T=ni.binary_opening(T,iterations=4)
sc=cv2.GaussianBlur(np.where(T,e1+20,0).astype('f4'),(0,0),3.5);mx=(sc==ni.maximum_filter(sc,size=13))&T;js,is_=np.nonzero(mx);print('Kronen außerhalb',len(js),'Fläche ha',T.sum()/4/1e4);F=[[X0+(i+.5)/2,Z0+(j+.5)/2] for j,i in zip(js,is_)]
# --- Hecken
hm=(veg&(nh>.7)&(nh<2.6)).astype('u1');hm=cv2.morphologyEx(hm,cv2.MORPH_CLOSE,np.ones((3,3),'u1'));dt=cv2.distanceTransform(hm,cv2.DIST_L2,3);n_,lab=cv2.connectedComponents(hm);HE=[];js,is_=np.nonzero(hm);key=(lab[js,is_].astype('i8')*100000000+(js//12)*10000+is_//12);od=np.argsort(key);key,js,is_=key[od],js[od],is_[od]
for idx in np.split(np.arange(len(key)),np.nonzero(np.diff(key))[0]+1):
    if len(idx)<8:continue
    P=np.column_stack([is_[idx],js[idx]])*.5;m=P.mean(0);u,sv,vt=np.linalg.svd(P-m,full_matrices=False);a=(P-m)@vt.T;L,W=np.ptp(a[:,0])+.5,np.ptp(a[:,1])+.5;fuell=len(idx)*.25/(L*W)
    if L>2.4 and L/W>1.9 and W<2.6 and fuell>.45:HE.append([X0+m[0]+.25,Z0+m[1]+.25,float(vt[0,0]),float(vt[0,1]),float(L/2),float(np.median(nh[js[idx],is_[idx]])),float(min(W*fuell,1.4)/2)])
print('Hecken',len(HE))
# --- Pools: kräftiges Türkis
bl=ef[...,0]-ef[...,2];pm=((bl>38)&(ef[...,1]-ef[...,2]>18)&(lum>105)&(bm==0)&(wm==0)&(rd==0)).astype('u1');pm=cv2.morphologyEx(pm,cv2.MORPH_OPEN,np.ones((3,3),'u1'));pm=cv2.morphologyEx(pm,cv2.MORPH_CLOSE,np.ones((5,5),'u1'));cs,_=cv2.findContours(pm,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);PO=[]
for c in cs:
    A=cv2.contourArea(c)/16
    if not 5<A<110:continue
    (cx,cy),(a,b),an=cv2.minAreaRect(c);a/=4;b/=4;rund=A/(a*b)
    if min(a,b)<1.8 or rund<.68 or max(a,b)/min(a,b)>3.4:continue
    ro=int(max(a,b)/min(a,b)<1.2 and rund<.86);PO.append([X0+cx/4,Z0+cy/4,a/2,b/2,math.radians(an),ro])
print('Pools',len(PO))
# --- abgestellte Autos: 1,1 bis 2,2 m hoch, Maße eines Pkw
am=((nh>1.0)&(nh<2.3)&gueltig&(nd2<.05)&(b2==0)).astype('u1');am=cv2.morphologyEx(am,cv2.MORPH_OPEN,np.ones((2,2),'u1'));cs,_=cv2.findContours(am,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);AU=[]
for c in cs:
    if len(c)<8:continue
    (cx,cy),(a,b_),an=cv2.minAreaRect(c);a=(a+1)/2;b_=(b_+1)/2
    if a<b_:a,b_=b_,a;an+=90
    if 3.4<a<5.7 and 1.4<b_<2.6:AU.append([X0+(cx+.5)/2,Z0+(cy+.5)/2,math.radians(an)])
print('Autos',len(AU))
json.dump(dict(auto=AU,baum=B,fern=F,hecke=HE,pool=PO),open(V+'/gruen.json','w'))
# ab hier in Zielauflösung (spart Speicher)
del ir,nir,red,gr,d0,ds,lo,dt,lab,key,sc,T,va,n1,e1
Wm=8192;Hm=round(Wm*h/w);R=lambda a,i=cv2.INTER_AREA:cv2.resize(a,(Wm,Hm),interpolation=i)
ef=R(ef);nd=R(nd);sat=ef.max(2)-ef.min(2);dunkel=R(dunkel.astype('u1'),0)>0;bm=R(bm,0);wm=R(wm,0);rd=R(rd,0);h,w=Hm,Wm;K=w/(X1-X0)
# --- Belag und Farben
hoch=cv2.resize(((nh>1.2)&gueltig).astype('u1'),(w,h),interpolation=0);fest=(nd<-.035)&(bm==0);grau=sat<44
soil=(nd<-.035)&~grau
kl=np.full((h,w),.5,'f4');ok=(~dunkel)&(bm==0)&(hoch==0)&(wm==0);kl[ok&fest&grau]=1;kl[ok&~(fest&grau)]=0;wt=ok.astype('f4')+.02
acker=np.zeros((h,w),'u1')
for t,p in D['areas']:
    if t in'fmow':cv2.fillPoly(acker,[px(p,K)],1)
hn=cv2.dilate(cv2.resize(bm,(w//8,h//8),interpolation=cv2.INTER_AREA if 0 else 1),np.ones((17,17),'u1'));hn=cv2.resize(hn,(w,h),interpolation=0);kl[(acker>0)&(hn==0)&(rd==0)]=0
def nk(a,g,s):return cv2.GaussianBlur(a*g,(0,0),s)/(cv2.GaussianBlur(g,(0,0),s)+1e-4)
be=nk(kl,wt,.9);be=np.where(cv2.GaussianBlur(wt,(0,0),.9)<.12,nk(kl,wt,5.5),be);be=np.where(be>.5,1,0).astype('u1');be=cv2.medianBlur(be*255,5);be=cv2.morphologyEx(be,cv2.MORPH_OPEN,np.ones((3,3),'u1'));be=cv2.GaussianBlur(be,(0,0),1.);cv2.imwrite(TEX+'/belag.webp',be,[cv2.IMWRITE_WEBP_QUALITY,62]);print('Belag Anteil',(be>127).mean())
def farbe(gew,W,s1,s2,n,q):
    k=W/w;H_=round(h*k);sm=cv2.resize(gew,(W,H_),interpolation=cv2.INTER_AREA);e=cv2.resize(ef*gew[...,None],(W,H_),interpolation=cv2.INTER_AREA);o=None
    for s in s2[::-1]+[s1]:
        a=np.dstack([cv2.GaussianBlur(e[...,c],(0,0),s) for c in range(3)]);b=cv2.GaussianBlur(sm,(0,0),s)[...,None];r=a/(b+1e-3);t=np.clip(b*4,0,1);o=r if o is None else o*(1-t)+r*t
    cv2.imwrite(TEX+'/'+n,np.clip(o,0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,q])
rk=cv2.dilate(rd,np.ones((5,5),'u1'));wi=(ok&(be<90)&(rk==0)).astype('f4');farbe(wi,3072,.8,[3,12,60],'boden.webp',70);farbe((ok&(be>170)).astype('f4'),1024,.8,[4,16,80],'platz.webp',70)
