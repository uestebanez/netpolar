"""Puts the layers of planet.py together over the sky, with the thin air of the planet, and saves two pictures for grade.py: without and with the link."""
import sys,math,numpy as np,bpy
from scipy.ndimage import gaussian_filter as gf
from pathlib import Path
SRC,DST=Path(sys.argv[1]),Path(sys.argv[2])
R,ALT,PITCH,LENS=100.,30.,47.,46.
def load(name):
    im=bpy.data.images.load(str(SRC/f'{name}.exr'));im.colorspace_settings.name='Non-Color';w,h=im.size;a=np.empty(w*h*4,np.float32);im.pixels.foreach_get(a);return a.reshape(h,w,4)[::-1]
gd=load('ground');h,w=gd.shape[:2];alpha=gd[...,3:4]
nz=lambda v:np.array(v,float)/np.linalg.norm(v)
# ---------- sky: stars and the ringed planet of the picture of the story ----------
def n1(x,seed,octv=7,f=6):
    g=np.random.default_rng(seed);o=0;am=1;t=0
    for i in range(octv):
        T=g.random(4096);u=x*f;k=np.floor(u).astype(int);v=u-k;v=v*v*(3-2*v);o=o+am*(T[k%4096]*(1-v)+T[(k+1)%4096]*v);t+=am;am*=.62;f*=2.1
    return o/t
def sky(CX=.775,CY=.13,RP=.105,q=2):
    H,W=h*q,w*q;Y,X=np.mgrid[0:H,0:W].astype(np.float32);x=(X-CX*W)/(RP*H);y=-(Y-CY*H)/(RP*H);rng=np.random.default_rng(6)
    o=np.zeros((H,W,3))+np.array([.0012,.0017,.0030]);st=np.zeros((H,W),np.float32);m=1700;st[(rng.random(m)*H).astype(int),(rng.random(m)*W).astype(int)]=rng.random(m)**9*5+.10
    o+=gf(st,.7)[...,None]*1.5*np.array([.9,.95,1])
    ax=nz((-.34,.90,.27));Lt=nz((-.86,.22,.42));r2=x*x+y*y;zs=np.sqrt(np.clip(1-r2,0,1));lat=ax[0]*x+ax[1]*y+ax[2]*zs
    pal=np.array([[.40,.27,.17],[.66,.48,.31],[.84,.68,.48],[.93,.83,.66]]);t=np.clip((n1(lat+2,21,6,7)*.75+n1(lat+2,22,5,40)*.24-.24)/.5,0,1)*3;i=np.clip(t.astype(int),0,2);fr=(t-i)[...,None];c=pal[i]*(1-fr)+pal[i+1]*fr
    def ring(r):
        u=(r-1.28)/1.02;d=.25+.95*n1(np.clip(r,0,5),5,8,16);d=np.where(u<.20,d*.35*np.clip(u/.2,0,1)**.6+.03,d);return np.clip(d*(1-np.exp(-((u-.70)/.022)**2)*.97),0,1)*np.clip(u/.02,0,1)*np.clip((1-u)/.012,0,1)
    soft=lambda v,s:1/(1+np.exp(-np.clip(v/s,-40,40)))
    ndl=x*Lt[0]+y*Lt[1]+zs*Lt[2];lit=soft(ndl-.03,.045)*np.clip(ndl,0,1)**.62;P=np.stack([x,y,zs],-1);k=-(P@ax)/(Lt@ax);rs=np.linalg.norm(P+k[...,None]*Lt,axis=-1);lit=lit*(1-np.where(k>0,ring(rs),0)*.82)
    planet=c*(lit*(.35+.65*zs**.55)*.55)[...,None];cov=np.clip((1-np.sqrt(r2))*RP*H/1.5+.5,0,1)
    zr=-(ax[0]*x+ax[1]*y)/ax[2];rr=np.sqrt(r2+zr*zr);dn=ring(rr);pr=np.stack([x,y,zr],-1);al=pr@Lt;ds=np.sqrt(np.clip((pr**2).sum(-1)-al*al,0,None));sh=np.where(al<0,soft(ds-1,.012),1)
    cr=n1(np.clip(rr,0,5),9,5,9)[...,None];rc=(np.array([.60,.47,.35])*(1-cr)+np.array([.97,.87,.72])*cr)*(.02+.42*sh)[...,None]*(.45+.75*dn)[...,None]
    over=lambda bg,c,a:bg*(1-a[...,None])+c*a[...,None];front=zr>0;ra=dn*.93
    o=over(o,rc,np.where(front,0,ra));o=over(o,planet,cov);o=over(o,rc,np.where(front,ra,0));return o.reshape(h,q,w,q,3).mean((1,3))
# ---------- air: how close each line of sight gets to the ground ----------
a=math.radians(PITCH);F=np.array([0,math.cos(a),-math.sin(a)]);U=np.array([0,math.sin(a),math.cos(a)]);Y,X=np.mgrid[0:h,0:w]
sx=(X+.5-w/2)/w*36/LENS;sy=-(Y+.5-h/2)/w*36/LENS;d=F+sx[...,None]*np.array([1.,0,0])+sy[...,None]*U;d/=np.linalg.norm(d,axis=-1,keepdims=True)
O=np.array([0,0,R+ALT]);b=d@O;near=np.sqrt(np.clip(O@O-b*b,0,None));out=near-R;hit=out<0
sun=np.clip(.62-.75*sx/ (18/LENS)*.62,.10,1.2)          # the light comes from the left
edge=np.where(hit,0,np.exp(-np.clip(out,0,None)/.55)*.62+np.exp(-np.clip(out,0,None)/1.7)*.16)
dist=-b-np.sqrt(np.clip(R*R-near*near,0,None));graze=1-np.sqrt(np.clip(1-(near/R)**2,0,1));veil=(.02+.20*np.where(hit,np.clip(graze,0,1)**4,1))*alpha[...,0]
air=np.array([.50,.62,.80]);warm=np.array([.95,.70,.50]);tint=air*(1-.35*sun[...,None])+warm*.35*sun[...,None]
def bloom(x,parts):return sum(np.stack([gf(x[...,c],s*w/1600) for c in range(3)],-1)*q for s,q in parts)
ground=sky()*(1-alpha)+gd[...,:3]*1.0;ground=ground*(1-veil[...,None])+tint*(veil*sun)[...,None]*.55+tint*(edge*sun)[...,None]*.60*(1-alpha)
sites=load('sites')[...,:3];fibre=load('fibre')[...,:3]
dark=ground+sites*.9+bloom(np.minimum(sites,30),((1.6,.40),(6,.16)))
bright=dark+fibre*.8+bloom(np.minimum(fibre,24),((1.6,.30),(6,.13),(24,.05)))
def film(x):
    x=np.clip(x*1.25,0,None);x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);x=np.clip(x,0,1);return np.where(x<=.0031308,12.92*x,1.055*np.clip(x,1e-9,1)**(1/2.4)-.055)
for name,p in (('off',dark),('on',bright)):
    img=bpy.data.images.new(name,w,h,alpha=False,float_buffer=True);img.colorspace_settings.name='Non-Color';img.pixels.foreach_set(np.dstack([film(p),np.ones((h,w))])[::-1].astype(np.float32).ravel());img.filepath_raw=str(DST/f'{name}.png');img.file_format='PNG';img.save()
