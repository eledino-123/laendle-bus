"""Erzeugt alle PBR-Texturen (Farbe, Normale, ORM = AO/Rauheit/Metall) rein rechnerisch, nahtlos kachelbar."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','tex'); N=1024; R=np.random.default_rng(6841)
yy,xx=np.mgrid[0:N,0:N]/N
def spec(beta,lo=1,hi=400,seed=0,an=(1,1)):          # Rauschen über das Spektrum: automatisch nahtlos
    r=np.random.default_rng(seed);f=np.fft.fftfreq(N)*N;fx,fy=np.meshgrid(f*an[0],f*an[1]);k=np.hypot(fx,fy);k[0,0]=1
    a=np.where((k>=lo)&(k<=hi),k**-beta,0);z=np.fft.ifft2(a*np.exp(2j*np.pi*r.random((N,N)))).real;z-=z.mean();return z/z.std()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def blur(a,s):
    f=np.fft.fftfreq(N);g=np.exp(-2*(np.pi*s)**2*(f[None]**2+f[:,None]**2));return np.fft.ifft2(np.fft.fft2(a)*g).real
def cells(n,seed):                                   # Worley: Abstand F1, F2, Zellwert
    r=np.random.default_rng(seed);p=r.random((n*n,2));gx,gy=np.meshgrid(np.arange(n),np.arange(n));P=np.stack([(gx.ravel()+p[:,0])/n,(gy.ravel()+p[:,1])/n],1);v=r.random(n*n)
    from scipy.spatial import cKDTree
    t=cKDTree(P,boxsize=1);d,i=t.query(np.stack([xx.ravel(),yy.ravel()],1)%1,k=2,workers=-1);return d[:,0].reshape(N,N)*n,d[:,1].reshape(N,N)*n,v[i[:,0]].reshape(N,N)
def save(name,col,h,rough,scale,ao=None,q=86):
    """h Höhe in Metern, scale = Kachelgröße in Metern"""
    px=scale/N;dx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*px);dy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*px)
    n=np.stack([-dx,dy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    if ao is None: ao=np.clip(1+(h-blur(h,10))/(np.abs(h).std()*3+1e-6)*.35,.35,1)
    I=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8'))
    I(col).save(f'{OUT}/{name}_c.webp',quality=q,method=6);I(n*.5+.5).save(f'{OUT}/{name}_n.webp',quality=90,method=6)
    I(np.stack([ao,np.clip(rough,.03,1),np.zeros_like(h)],-1)).resize((512,512),Image.LANCZOS).save(f'{OUT}/{name}_o.webp',quality=80,method=6);print(name)
def mix(a,b,t): return np.asarray(a)[None,None]*(1-t[...,None])+np.asarray(b)[None,None]*t[...,None] if np.ndim(a)==1 else a*(1-t[...,None])+np.asarray(b)*t[...,None]
srgb=lambda s:np.array([int(s[i:i+2],16)/255 for i in(0,2,4)])
# Asphalt, 4 m
f1,f2,v=cells(150,1);st=sm(.62,.25,f1);lo=spec(1.4,1,24,2);fine=spec(.3,60,500,3)
c1,c2,_=cells(5,4);w=spec(1.2,3,60,5)*.05;crk=sm(.035,.0,np.abs(c2-c1+w*.6))*sm(-.2,.9,spec(1.5,1,6,6))
g=.235+.05*(v-.5)*st*2+.022*lo*.6+.018*fine-.13*crk
col=np.stack([g*1.0,g*1.005,g*1.02],-1);bl=sm(1.35,1.6,spec(1.7,1,10,7));col=mix(col,srgb('2b2c2e'),bl*.75)
save('asphalt',col,st*.0022*(.6+.4*v)+fine*.00025-crk*.006,.86-.1*st*v+.05*lo*.4-bl*.12,4)
# Putz, 3 m
f1,f2,v=cells(130,11);p=blur(sm(.7,.1,f1)*(.4+v),1.2);lo=spec(1.6,1,14,12);st=spec(1.3,2,60,13,(.12,1))
g=.9+.022*lo+.05*(p-.35)-.02*np.clip(st,0,2);save('putz',np.stack([g,g*.995,g*.98],-1),p*.0021+spec(1.2,4,80,14)*.0004,.9+.03*lo,3)
# Dachziegel (Falzziegel), 2.4 m: 8 Spalten × 6 Reihen
C,Rw=8,6;u=xx*C;vv=yy*Rw;fu=u%1;fv=vv%1;iu,iv=u.astype(int)%C,vv.astype(int)%Rw;rnd=R.random((C,Rw))[iu,iv];r2=R.random((C,Rw))[iu,iv]
prof=.5+.5*np.cos((fu-.3)*2*np.pi);prof=prof**.8;h=prof*.03+fv*.028+(r2-.5)*.004;edge=sm(.0,.05,fv)*sm(.0,.05,1-fv)*.6+.4;lo=spec(1.3,2,80,21)
col=mix(srgb('b9563a'),srgb('8e3d2b'),rnd)*(.86+.2*fv+.05*lo)[...,None]*(sm(0,.06,fv)*.55+.45)[...,None];moss=sm(1.1,2.2,spec(1.2,3,90,22)+(1-fv)*.4);col=mix(col,srgb('5e6243'),moss*.55)
save('ziegel',col,h+lo*.0004,.78+.06*lo,2.4,ao=np.clip(.45+.55*sm(0,.16,fv),0,1)*(.75+.25*prof))
# Holzschindeln (typisch Rheintal), 1.6 m
Rw=10;iv=(yy*Rw).astype(int);fv=(yy*Rw)%1;h=np.zeros((N,N));tone=np.zeros((N,N));gap=np.zeros((N,N))
for r in range(Rw):
    b=np.sort(R.random(17)*.5+np.arange(17))/17;b=(b+R.random())%1;b=np.sort(b);x=xx[0];i=np.searchsorted(b,x)%17;lft=b[i-1];wd=(b[i]-lft)%1;t=((x-lft)%1)/wd;tn=R.random(17)[i];m=iv==r
    m2=np.where(m);tone[m2]=np.broadcast_to(tn,(N,N))[m2];gap[m2]=np.broadcast_to(sm(.0,.05,t)*sm(0,.05,1-t),(N,N))[m2]
gr=spec(1.0,4,400,31,(.05,1));h=fv*.011+gap*.004+tone*.003+gr*.0003
col=mix(srgb('8d7356'),srgb('b59b78'),tone)*(.92+.06*gr)[...,None]*(gap*.6+.4)[...,None]*(.5+.5*sm(0,.12,fv))[...,None];save('schindel',col,h,.84+.04*gr,1.6,ao=(gap*.4+.6)*(.5+.5*sm(0,.2,fv)))
# Holzbretter senkrecht, 1.6 m
P=10;fu=(xx*P)%1;iu=(xx*P).astype(int);tn=R.random(P)[iu];gr=np.take_along_axis(spec(1.0,3,400,41,(.03,1)),(np.mgrid[0:N,0:N][0]+(tn*997).astype(int))%N,0);gap=sm(0,.045,fu)*sm(0,.045,1-fu)
save('holz',mix(srgb('6b4a30'),srgb('94704c'),tn)*(.95+.1*gr)[...,None]*(gap*.75+.25)[...,None],gap*.012+gr*.0005,.72+.06*gr,1.6,ao=gap*.5+.5)
# Gras, 3 m: gemalte Halme
im=Image.new('RGB',(N,N),(52,62,28));hh=Image.new('L',(N,N),0);d=ImageDraw.Draw(im);dh=ImageDraw.Draw(hh)
for k in range(26000):
    x,y=R.random(2)*N;a=R.random()*6.283;l=R.uniform(14,40);z=k/26000;c=np.array([70,88,34])*(.5+.75*z)+R.normal(0,8,3)+(np.array([48,34,14]) if R.random()<.12 else 0);c=tuple(int(q) for q in np.clip(c,0,255));dx,dy=np.cos(a)*l,np.sin(a)*l
    for ox in(-N,0,N):
        for oy in(-N,0,N):
            if -60<x+ox<N+60 and -60<y+oy<N+60: d.line((x+ox,y+oy,x+ox+dx,y+oy+dy),c,2);dh.line((x+ox,y+oy,x+ox+dx,y+oy+dy),int(40+z*200),2)
a=np.asarray(im)/255.;h=blur(np.asarray(hh)/255.,.8);save('gras',np.clip(a*(1+.1*spec(1.5,1,10,51))[...,None],0,1),h*.022,.93-.1*h,3,ao=np.clip(.35+h*.85,0,1),q=80)
# Pflaster, 2 m
n=16;ox=((yy*n).astype(int)%2)*.5;fu=(xx*n/2+ox)%1;fv=(yy*n)%1;iu=((xx*n/2+ox).astype(int)%(n//2));iv=(yy*n).astype(int);tn=R.random((n,n))[iu,iv];j=sm(.0,.045,fu)*sm(0,.045,1-fu)*sm(0,.09,fv)*sm(0,.09,1-fv);no=spec(.8,10,400,61)
save('pflaster',mix(srgb('77736b'),srgb('a19c92'),tn)*(.96+.05*no)[...,None]*(j*.6+.4)[...,None],j*.007+tn*.0015+no*.0003,.82+.04*no,2,ao=j*.5+.5)
# Beton, 3 m
no=spec(.9,6,400,71);lo=spec(1.7,1,14,72);f1,_,v=cells(40,73);po=sm(.12,.03,f1)*(v>.7);g=.6+.035*lo+.02*no-.2*po;save('beton',np.stack([g,g*.99,g*.96],-1),no*.0003-po*.004,.82+.05*lo,3)
# Schotter/Weg, 3 m
f1,f2,v=cells(70,81);s=sm(.75,.15,f1);lo=spec(1.5,1,12,82);save('kies',mix(srgb('6d6250'),srgb('a89d88'),v)*(.55+.5*s+.05*lo)[...,None],s*.012*(.5+v),.93+0*lo,3)
# Rinde, 1.2 m
no=np.abs(spec(1.0,3,160,91,(.22,1)));save('rinde',mix(srgb('3a3027'),srgb('83776a'),np.clip(no*.7,0,1)),np.clip(no,0,1.6)*.012,.92+0*no,1.2)
# Trapezblech, 2 m
fu=(xx*10)%1;h=sm(.1,.2,fu)*sm(.1,.2,1-fu);no=spec(1.4,1,60,101);save('blech',np.stack([.8+.02*no]*3,-1)*(.8+.2*h)[...,None],h*.03,.42+.05*no,2)
# Hecke, 1.6 m
im=Image.new('RGB',(N,N),(14,20,9));hh=Image.new('L',(N,N),0);d=ImageDraw.Draw(im);dh=ImageDraw.Draw(hh)
for k in range(5200):
    x,y=R.random(2)*N;a=R.random()*6.283;l=R.uniform(26,46);w=l*.3;z=k/5200;b=.35+.8*z+R.normal(0,.08);ts=np.linspace(0,1,7);q=np.sin(ts*np.pi)*w
    for ox in(-N,0,N):
        for oy in(-N,0,N):
            X,Y=x+ox,y+oy
            if -60<X<N+60 and -60<Y<N+60:
                p=[(X+np.cos(a)*l*t-np.sin(a)*s,Y+np.sin(a)*l*t+np.cos(a)*s) for t,s in zip(ts,q)]+[(X+np.cos(a)*l*t+np.sin(a)*s,Y+np.sin(a)*l*t-np.cos(a)*s) for t,s in zip(ts[::-1],q[::-1])];d.polygon(p,tuple(int(np.clip(c*b,0,255)) for c in(52,80,32)));dh.polygon(p,int(30+z*220))
h=blur(np.asarray(hh)/255.,1);save('hecke',np.asarray(im)/255.,h*.03,.8-.2*h,1.6,ao=np.clip(.25+h*.9,0,1),q=80)
# Blattwerk mit Alpha: Laub und Fichte, 512 px
def leafs(name,conifer):
    M=1024;im=Image.new('RGBA',(M,M),(0,0,0,0));d=ImageDraw.Draw(im)
    if conifer:
        d.line((M/2,M-10,M/2,30),(74,58,40,255),9)
        for t in np.linspace(0,1,34):
            for sd in(-1,1):
                y=M-20-t*(M-70);l=(1-t*.82)*M*.46*R.uniform(.85,1.05);a=-.42*sd-np.pi/2*(1-sd) if 0 else 0;ex=M/2+sd*l*.9;ey=y-l*.42
                d.line((M/2,y,ex,ey),(66,56,36,255),4);k=int(l/6)
                for q in range(k):
                    u=q/k;px,py=M/2+(ex-M/2)*u,y+(ey-y)*u
                    for s2 in(-1,1):
                        an=np.arctan2(ey-y,ex-M/2)+s2*R.uniform(.6,1.0);ll=R.uniform(20,32);b=R.uniform(.65,1.15);d.line((px,py,px+np.cos(an)*ll,py+np.sin(an)*ll),(int(38*b),int(66*b),int(36*b),255),4)
    else:
        tw=[]
        for k in range(17):
            a=R.uniform(0,6.283);l=R.uniform(.2,.46)*M;tw.append((a,l));d.line((M/2,M/2,M/2+np.cos(a)*l,M/2+np.sin(a)*l),(70,54,36,255),5)
        for k in range(330):
            a,l=tw[R.integers(17)];u=R.uniform(.15,1.05);x=M/2+np.cos(a)*l*u+R.normal(0,30);y=M/2+np.sin(a)*l*u+R.normal(0,30);an=a+R.normal(0,.9);ll=R.uniform(38,62);w=ll*.33;b=.6+.55*k/330+R.normal(0,.07);yel=R.uniform(0,14)
            ts=np.linspace(0,1,9);sh=np.sin(ts*np.pi)**.8*w;p=[(x+np.cos(an)*ll*t-np.sin(an)*s,y+np.sin(an)*ll*t+np.cos(an)*s) for t,s in zip(ts,sh)]+[(x+np.cos(an)*ll*t+np.sin(an)*s,y+np.sin(an)*ll*t-np.cos(an)*s) for t,s in zip(ts[::-1],sh[::-1])]
            d.polygon(p,tuple(int(np.clip(q,0,255)) for q in(66*b+yel,92*b+yel*.6,36*b))+(255,));d.line((x,y,x+np.cos(an)*ll,y+np.sin(an)*ll),tuple(int(np.clip(q,0,255)) for q in(92*b,116*b,56*b))+(255,),2)
    im=im.resize((512,512),Image.LANCZOS);a=np.asarray(im).astype(float);w=a[...,3:]/255;bg=(a[...,:3]*w).sum((0,1))/w.sum();b=np.asarray(im.filter(ImageFilter.GaussianBlur(6))).astype(float)
    a[...,:3]=np.where(w>.02,a[...,:3],np.where(b[...,3:]>4,b[...,:3],bg));Image.fromarray(a.astype('uint8')).save(f'{OUT}/{name}.webp',quality=88,exact=True,method=6);print(name)
leafs('laub',0);leafs('fichte',1)
