"""Paints the sky with the ringed planet, puts the render on it and saves a 16-bit picture for grade.py."""
import sys,numpy as np,bpy
from scipy.ndimage import gaussian_filter as gf,zoom
im=bpy.data.images.load(sys.argv[1]);im.colorspace_settings.name='Non-Color';w,h=im.size;a=np.empty(w*h*4,np.float32);im.pixels.foreach_get(a);fg=a.reshape(h,w,4)[::-1]
CX,CY,RP=.655,.345,.262;q=2;W,H=w*q,h*q;rng=np.random.default_rng(4)
def n1(x,seed,octv=7,f=6):
    g=np.random.default_rng(seed);o=0;am=1;t=0
    for i in range(octv):
        T=g.random(4096);u=x*f;k=np.floor(u).astype(int);v=u-k;v=v*v*(3-2*v);o=o+am*(T[k%4096]*(1-v)+T[(k+1)%4096]*v);t+=am;am*=.62;f*=2.1
    return o/t
def n2(u,v,seed,octv=5):
    g=np.random.default_rng(seed);o=0;am=1;t=0
    for i in range(octv):
        T=g.random((256,256));a=np.floor(u).astype(int);b=np.floor(v).astype(int);x=u-a;y=v-b;x=x*x*(3-2*x);y=y*y*(3-2*y)
        o=o+am*((T[a%256,b%256]*(1-x)+T[(a+1)%256,b%256]*x)*(1-y)+(T[a%256,(b+1)%256]*(1-x)+T[(a+1)%256,(b+1)%256]*x)*y);t+=am;am*=.5;u=u*2.07;v=v*2.07
    return o/t
Y,X=np.mgrid[0:H,0:W].astype(np.float32);x=(X-CX*W)/(RP*H);y=-(Y-CY*H)/(RP*H);yy=Y/H
sky=np.array([.012,.018,.032])+np.exp(-((1-yy)/.34)**2)[...,None]*np.array([.20,.16,.135])*0
sky=np.array([.010,.015,.028])*(1-yy[...,None])+np.array([.165,.140,.130])*(np.clip(yy/.62,0,1)**2.4)[...,None]
st=np.zeros((H,W),np.float32);m=3000;st[(rng.random(m)*H*.7).astype(int),(rng.random(m)*W).astype(int)]=rng.random(m)**9*3+.10;st=gf(st,.62)*3.0;sky=sky+st[...,None]*np.array([.9,.95,1])*np.clip(1.15-yy*1.9,0,1)[...,None]
nz=lambda v:np.array(v,float)/np.linalg.norm(v)
ax=nz((-.34,.90,.27));Lt=nz((-.80,.34,.50))
r2=x*x+y*y;zs=np.sqrt(np.clip(1-r2,0,1));lat=ax[0]*x+ax[1]*y+ax[2]*zs
e1=nz(np.cross(ax,(0,0,1)));e2=np.cross(ax,e1);lon=np.arctan2(e1[0]*x+e1[1]*y+e1[2]*zs,e2[0]*x+e2[1]*y+e2[2]*zs)
warp=(n2(lon*5+60,lat*14+60,3)-.5)*.014;la=lat+warp;band=n1(la+2,21,6,7);fine=n1(la+2,22,6,40);tb=n2(lon*9+90,la*42+90,8)
pal=np.array([[.40,.27,.17],[.66,.48,.31],[.84,.68,.48],[.93,.83,.66]]);t=np.clip((band*.72+fine*.24+tb*.03-.24)/.5,0,1)*3;i=np.clip(t.astype(int),0,2);fr=(t-i)[...,None];c=pal[i]*(1-fr)+pal[i+1]*fr
pole=np.clip((np.abs(lat)-.6)/.4,0,1)[...,None];c=c*(1-pole*.45)+np.array([.42,.44,.45])*pole*.45
R0,R1=1.28,2.30
def ring(r):
    u=(r-R0)/(R1-R0);d=.25+.95*n1(np.clip(r,0,5),5,8,16);d=np.where(u<.20,d*.35*np.clip(u/.2,0,1)**.6+.03,d);gap=1-np.exp(-((u-.70)/.022)**2)*.97;gap*=1-np.exp(-((u-.905)/.007)**2)*.85
    return np.clip(d*gap,0,1)*np.clip(u/.02,0,1)*np.clip((1-u)/.012,0,1)
def soft(v,s):return 1/(1+np.exp(-np.clip(v/s,-40,40)))
ndl=x*Lt[0]+y*Lt[1]+zs*Lt[2];lit=soft(ndl-.03,.045)*np.clip(ndl,0,1)**.62
P=np.stack([x,y,zs],-1);k=-(P@ax)/(Lt@ax);hit=P+k[...,None]*Lt;rs=np.linalg.norm(hit,axis=-1);lit=lit*(1-np.where(k>0,ring(rs),0)*.82)
limb=(.35+.65*zs**.55);planet=c*(lit*limb*1.12)[...,None]+c*.006
edge=1/(RP*H);cov=np.clip((1-np.sqrt(r2))/edge/1.5+.5,0,1);planet+=np.array([.9,.7,.5])*(np.exp(-zs/.16)*lit*.18)[...,None]
zr=-(ax[0]*x+ax[1]*y)/ax[2];rr=np.sqrt(r2+zr*zr);dn=ring(rr);pr=np.stack([x,y,zr],-1);al=pr@Lt;dist=np.sqrt(np.clip((pr**2).sum(-1)-al*al,0,None));sh=np.where(al<0,soft(dist-1,.012),1)
col=n1(np.clip(rr,0,5),9,5,9)[...,None];rc=(np.array([.60,.47,.35])*(1-col)+np.array([.97,.87,.72])*col)*(.02+.80*sh)[...,None]*(.45+.75*dn)[...,None]
front=zr>0;ra=dn*.93
halo=np.exp(-np.clip(np.sqrt(r2)-1,0,None)*2.3)[...,None]*np.array([.12,.083,.05])*soft(-(x*.55-y*.3)+.4,.5)[...,None]
o=sky+halo
def over(bg,c,al):return bg*(1-al[...,None])+c*al[...,None]
o=over(o,rc,np.where(front,0,ra));o=over(o,planet,cov);o=over(o,rc,np.where(front,ra,0))
# thin air: the planet fades into the haze over the mountains
hz=np.clip((yy-.26)/.36,0,1)**1.7*.80;hc=np.array([.215,.180,.160]);cl=n2(X/H*2.2+40,yy*17+40,12,6);cl=np.clip((cl-.50)/.25,0,1)*np.clip((yy-.22)/.2,0,1)*.38
o=over(o,hc,hz);o=over(o,hc*1.15,cl)
o=o.reshape(h,q,w,q,3).mean((1,3));A=fg[...,3:4];out=np.clip(fg[...,:3]*A+o*(1-A),0,1)
img=bpy.data.images.new('o',w,h,alpha=False,float_buffer=True);img.colorspace_settings.name='Non-Color';img.pixels.foreach_set(np.dstack([out,np.ones((h,w))])[::-1].astype(np.float32).ravel());img.filepath_raw=sys.argv[2];img.file_format='PNG';img.save()
