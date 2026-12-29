"""Builds the south pole seen from orbit and renders one layer of it: "ground", "sites" (their lights) or "fibre" (the link)."""
import bpy,bmesh,math,random,sys,numpy as np
from mathutils import Vector
LAYER,OUT,RW,SAMPLES=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);THREADS=int(sys.argv[5]) if len(sys.argv)>5 else 11
random.seed(9);bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;col=sc.collection
R,ALT,PITCH,LENS=100.,30.,47.,46.          # radius, height of the camera, degrees it looks down and its lens
QUICK=RW<1200
# ---------- terrain, in distances over the surface from the point under the camera ----------
def fbm(x,y,f,octv,seed,ridge=False):
    out=np.zeros_like(x);amp=1;tot=0;g=np.random.default_rng(seed)
    for o in range(octv):
        T=g.random((256,256));u=x*f+91;v=y*f+91;i=np.floor(u).astype(int);j=np.floor(v).astype(int);a=u-i;b=v-j;a=a*a*a*(a*(a*6-15)+10);b=b*b*b*(b*(b*6-15)+10)
        n=(T[i%256,j%256]*(1-a)+T[(i+1)%256,j%256]*a)*(1-b)+(T[i%256,(j+1)%256]*(1-a)+T[(i+1)%256,(j+1)%256]*a)*b
        if ridge:n=1-np.sqrt((2*n-1)**2+.012);n=n*(.35+.65*(out/tot if tot else 1))
        out=out+n*amp;tot+=amp;amp*=.5;f*=2.03
    return out/tot
g=np.random.default_rng(12);CR=[]
for _ in range(330):
    r=.25+3.2*g.random()**6;CR.append((g.uniform(-62,62),g.uniform(3,80),r))
CR+=[(-15,33,4.2),(17,47,5.0),(9,19.5,1.5)]
SITES={'base':(-2.6,21.),'a':(9.5,27.),'b':(-14.5,27.5),'c':(3.,37.),'d':(21.,38.),'e':(-21.,43.),'f':(6.,54.)}
def height(x,y):
    wx=x+3*(fbm(x,y,.09,4,31)-.5);wy=y+3*(fbm(x,y,.09,4,32)-.5)
    zone=np.clip((fbm(wx,wy,.045,4,4)-.44)/.16,0,1);zone=zone*zone*(3-2*zone)
    h=.55*(fbm(wx,wy,.11,7,1)-.5)+zone*2.3*fbm(wx,wy,.13,11,2,True)**1.7+.05*fbm(x,y,1.6,6,3)
    for cx,cy,r in CR:
        m=(np.abs(x-cx)<r*2.4)&(np.abs(y-cy)<r*2.4)
        if not m.any():continue
        d=np.hypot(x[m]-cx,y[m]-cy)/r;d=d*(1+.10*(fbm(x[m],y[m],1.1/r,3,8)-.5));k=.16*r**.8
        h[m]=h[m]+k*np.where(d<1,1.55*d**2.6-1.0,.55*np.exp(-(d-1)*3.2))+(.35*k*np.exp(-(d/.14)**2) if r>1.4 else 0)
    for cx,cy in SITES.values():
        w=np.exp(-(np.hypot(x-cx,y-cy)/.95)**4);h=h*(1-w)+w*(.12*(fbm(x,y,.6,4,6)-.5)+.12)
    return h
def place(x,y,h):
    """From distances over the surface to a point in space, with the planet centred under the camera."""
    d=np.hypot(x,y);a=d/R;s=np.where(d>1e-6,np.sin(a)/np.maximum(d,1e-6),1/R);q=R+h
    return np.stack([x*s*q,y*s*q,np.cos(a)*q],-1)
def ground(x,y):return height(np.atleast_1d(np.asarray(x,float)),np.atleast_1d(np.asarray(y,float)))
NU,NV=(1100,1000) if QUICK else (2700,2400)
v=np.linspace(0,1,NV);dist=8.5*(82/8.5)**v;u=np.linspace(-1,1,NU);ang=u*math.radians(49)
D,A=np.meshgrid(dist,ang,indexing='ij');X=D*np.sin(A);Y=D*np.cos(A);H=height(X,Y);P=place(X,Y,H)
me=bpy.data.meshes.new('g');idx=np.arange(NU*NV).reshape(NV,NU);f=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
me.vertices.add(NU*NV);me.vertices.foreach_set('co',P.astype(np.float32).ravel());me.loops.add(f.size);me.loops.foreach_set('vertex_index',f.astype(np.int32).ravel())
me.polygons.add(len(f));me.polygons.foreach_set('loop_start',np.arange(0,f.size,4,dtype=np.int32));me.polygons.foreach_set('use_smooth',np.ones(len(f),bool));me.update()
gy,gx=np.gradient(H);slope=np.hypot(gy/np.gradient(D,axis=0),gx/(D*math.radians(98)/NU))
frost=np.clip(.62+.9*(fbm(X,Y,.16,7,14)-.5)+.55*(fbm(X,Y,1.3,6,15)-.5)-slope*1.0-np.clip(H-.5,0,2)*.30-np.clip((D-30)/60,0,1)*.38,0,1);frost=np.clip((frost-.30)/.34,0,1)
rock=np.array([.105,.068,.046])*(.55+.95*fbm(X,Y,.5,7,16))[...,None]+np.array([.05,.030,.018])*fbm(X,Y,.06,3,17)[...,None]
c=rock*(1-frost[...,None])+np.array([.56,.57,.60])*(.72+.4*fbm(X,Y,.8,6,18))[...,None]*frost[...,None]
at=me.color_attributes.new('c','FLOAT_COLOR','POINT');at.data.foreach_set('color',np.concatenate([c,np.ones((NV,NU,1))],-1).astype(np.float32).ravel())
o=bpy.data.objects.new('g',me);col.objects.link(o)
def mat(name,build):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();q=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(build(t.nodes.new,t.links.new),q.inputs[0]);return m
def soil(N,L):
    b=N('ShaderNodeBsdfPrincipled');b.inputs['Roughness'].default_value=.92;a=N('ShaderNodeAttribute');a.attribute_name='c';L(a.outputs['Color'],b.inputs['Base Color'])
    ge=N('ShaderNodeNewGeometry');n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=7;n.inputs['Detail'].default_value=9;n.inputs['Roughness'].default_value=.68;L(ge.outputs['Position'],n.inputs['Vector'])
    u=N('ShaderNodeBump');u.inputs['Distance'].default_value=.05;u.inputs['Strength'].default_value=.55;L(n.outputs[0],u.inputs['Height']);L(u.outputs[0],b.inputs['Normal']);return b.outputs[0]
def plain(c,r,m=0):
    def f(N,L):
        b=N('ShaderNodeBsdfPrincipled');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m;return b.outputs[0]
    return f
def emit(c,s):
    def f(N,L):
        e=N('ShaderNodeEmission');e.inputs[0].default_value=(*c,1);e.inputs[1].default_value=s;return e.outputs[0]
    return f
me.materials.append(mat('soil',soil));DOME=mat('dome',plain((.16,.165,.17),.45,.5));DARK=mat('dark',plain((.03,.03,.03),.7))
GREEN=mat('green',emit((.05,1,.30),34));WARM=mat('warm',emit((1,.52,.17),30));COLD=mat('cold',emit((.75,.88,1),26));FIBRE=mat('fibre',emit((.06,.62,1),26));NODE=mat('node',emit((.30,.85,1),60))
# ---------- what people built ----------
def frame(x,y,h=0.):
    p=Vector(place(np.array([x]),np.array([y]),ground(x,y)+h)[0]);return p,p.normalized()
def ball(x,y,r,m,lift=0.,parts=20):
    p,n=frame(x,y,lift);bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=parts,v_segments=parts//2,radius=r);q=bpy.data.meshes.new('b');bm.to_mesh(q);bm.free();q.materials.append(m);e=bpy.data.objects.new('b',q);e.location=p;col.objects.link(e)
def box(x,y,s,m,turn=0.):
    p,n=frame(x,y,s[2]/2);bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts);q=bpy.data.meshes.new('b');bm.to_mesh(q);bm.free();q.materials.append(m);e=bpy.data.objects.new('b',q);e.location=p
    e.rotation_mode='QUATERNION';e.rotation_quaternion=n.to_track_quat('Z','Y')@Vector((0,0,1)).rotation_difference(Vector((0,0,1)))
    e.rotation_quaternion=e.rotation_quaternion@__import__('mathutils').Quaternion((0,0,1),turn);col.objects.link(e)
bx,by=SITES['base']
for dx,dy,r in ((0,.13,.27),(-.48,.03,.155),(.45,.22,.16),(-.08,-.33,.10)):ball(bx+dx,by+dy,r,DOME,0,40)
box(bx+.46,by-.16,(.21,.12,.09),DARK)
if LAYER=='sites':
    ball(bx-.08,by-.45,.034,GREEN,.03);ball(bx-.08,by-.40,.020,GREEN,.12)
for name,(x,y) in SITES.items():
    if name=='base':continue
    big=1+max(0,(y-25)/45)
    for i in range(random.randint(5,9)):
        a=random.uniform(0,6.28);d=random.uniform(.1,.62)*big;px,py=x+d*math.cos(a),y+d*math.sin(a)
        if random.random()<.4:ball(px,py,random.uniform(.06,.15)*big,DOME,0,24)
        else:box(px,py,(random.uniform(.08,.3)*big,random.uniform(.08,.2)*big,random.uniform(.05,.16)*big),DOME,random.uniform(0,3))
    if LAYER=='sites':
        for i in range(13):
            a=random.uniform(0,6.28);d=random.uniform(.05,.8)*big;ball(x+d*math.cos(a),y+d*math.sin(a),random.uniform(.013,.024)*big,random.choice((WARM,WARM,COLD)),.07,8)
if LAYER=='fibre':
    def cable(p,q,seed):
        p,q=np.array(p,float),np.array(q,float);n=60;t=np.linspace(0,1,n*4);d=q-p;side=np.array([-d[1],d[0]]);gg=np.random.default_rng(seed)
        bend=gg.uniform(-.13,.13)*np.sin(np.pi*t)+.045*np.sin(2*np.pi*t*gg.uniform(1,1.8)+gg.uniform(0,6))*np.sin(np.pi*t)
        x=p[0]+d[0]*t+side[0]*bend;y=p[1]+d[1]*t+side[1]*bend;h=ground(x,y)
        for _ in range(3):h=np.maximum(h,np.convolve(np.pad(h,4,'edge'),np.ones(9)/9,'valid'))
        pts=place(x,y,h+.05);cu=bpy.data.curves.new('f','CURVE');cu.dimensions='3D';cu.bevel_depth=1;cu.bevel_resolution=2;s=cu.splines.new('POLY');s.points.add(len(pts)-1)
        for a,pt,yy in zip(s.points,pts,y):a.co=(*pt,1);a.radius=.0075*(1+max(0,yy-20)/24)
        cu.materials.append(FIBRE);col.objects.link(bpy.data.objects.new('f',cu))
    S={**SITES,'base':(bx+.46,by-.16)}   # the cable comes out of the small building next to the domes
    for i,(a,b) in enumerate((('base','a'),('base','b'),('base','c'),('a','d'),('c','a'),('c','f'),('b','e'),('d','f'),('e','f'))):cable(S[a],S[b],i+3)
    for i,(a,b) in enumerate((('d',(43,49)),('e',(-45,52)),('f',(19,76)),('f',(-14,77)))):cable(S[a],b,i+40)
    for n,(x,y) in S.items():ball(x,y,.026*(1+max(0,y-20)/24),NODE,.10,16)
# ---------- light, camera and render ----------
if LAYER=='ground':
    l=bpy.data.lights.new('s','SUN');l.energy=4.6;l.color=(1,.90,.77);l.angle=.006;s=bpy.data.objects.new('s',l);col.objects.link(s);s.rotation_euler=Vector((.80,-.18,-.30)).to_track_quat('-Z','Y').to_euler()
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;t=wd.node_tree;b=t.nodes.get('Background') or t.nodes.new('ShaderNodeBackground')
if not b.outputs[0].links:t.links.new(b.outputs[0],(t.nodes.get('World Output') or t.nodes.new('ShaderNodeOutputWorld')).inputs[0])
b.inputs[0].default_value=(.42,.34,.30,1);b.inputs[1].default_value=.035 if LAYER=='ground' else 0
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);col.objects.link(cam);cam.location=(0,0,R+ALT);a=math.radians(PITCH);cam.rotation_euler=Vector((0,math.cos(a),-math.sin(a))).to_track_quat('-Z','Y').to_euler();cd.lens=LENS;cd.clip_end=1000;sc.camera=cam
sc.render.engine='CYCLES';cy=sc.cycles;cy.device='CPU';cy.samples=SAMPLES;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.015;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=3;cy.sample_clamp_indirect=4
sc.render.film_transparent=True;sc.render.threads_mode='FIXED';sc.render.threads=THREADS;sc.render.resolution_x=RW;sc.render.resolution_y=RW*9//16
sc.view_settings.view_transform='Raw' if 'Raw' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else sc.view_settings.view_transform
f=sc.render.image_settings;f.file_format='OPEN_EXR';f.color_mode='RGBA';f.color_depth='32';sc.render.filepath=OUT;bpy.ops.render.render(write_still=True)
