import bpy,bmesh,math,random,sys,numpy as np
from mathutils import Vector,Matrix
from scipy.ndimage import gaussian_filter,zoom
OUT,RW,SAMPLES=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])
random.seed(7);R=random.uniform;rng=np.random.default_rng(11)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;col=sc.collection
CAM=Vector((-4,-46,4.6));AIM=Vector((1.5,20,8.6))
# ---------- noise ----------
def fbm(x,y,f,octv=6,seed=0,ridge=False):
    out=np.zeros_like(x);amp=1;tot=0;g=np.random.default_rng(seed)
    for o in range(octv):
        T=g.random((256,256));u=x*f;v=y*f;i=np.floor(u).astype(int);j=np.floor(v).astype(int);a=u-i;b=v-j;a=a*a*a*(a*(a*6-15)+10);b=b*b*b*(b*(b*6-15)+10)
        n=(T[i%256,j%256]*(1-a)+T[(i+1)%256,j%256]*a)*(1-b)+(T[i%256,(j+1)%256]*(1-a)+T[(i+1)%256,(j+1)%256]*a)*b
        if ridge:n=1-np.sqrt((2*n-1)**2+.012);n=n*(.35+.65*(out/tot if tot else 1))
        out=out+n*amp;tot+=amp;amp*=.47;f*=2.03
    return out/tot
def height(x,y):
    c=8+25*np.sin(y/190);d=np.abs(x-c);base=1.6*(fbm(x,y,.03,5,1)-.5)+.5*(fbm(x,y,.25,4,2)-.5)
    side=np.clip((d-48-.10*np.clip(y,0,900))/230,0,None);m=fbm(x+300,y+500,.0062,9,3,True);k=np.clip(side*1.5,0,1);k=k*k*(3-2*k)
    far=np.clip((y-620)/700,0,1)**1.4
    return base+k*(8+205*m**1.5*np.clip(side*.95,0,1.35))+far*(170*fbm(x+77,y,.0050,9,5,True)**1.6)
# ---------- materials, all with haze ----------
def mat(name,build):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();N=t.nodes.new;L=t.links.new
    o=N('ShaderNodeOutputMaterial');s=build(N,L)
    cd=N('ShaderNodeCameraData');geo=N('ShaderNodeNewGeometry');sp=N('ShaderNodeSeparateXYZ');L(geo.outputs['Position'],sp.inputs[0])
    def M(op,a,b=None):
        n=N('ShaderNodeMath');n.operation=op
        for i,v in enumerate((a,b)):
            if v is None:continue
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            else:L(v,n.inputs[i])
        return n.outputs[0]
    hz=M('EXPONENT',M('DIVIDE',M('MAXIMUM',sp.outputs[2],0),-75.));dens=M('MULTIPLY',M('SUBTRACT',1.,M('EXPONENT',M('DIVIDE',cd.outputs['View Distance'],-620.))),M('ADD',M('MULTIPLY',hz,.62),.32))
    e=N('ShaderNodeEmission');e.inputs[0].default_value=(.25,.205,.185,1);e.inputs[1].default_value=.62
    lp=N('ShaderNodeLightPath');mx=N('ShaderNodeMixShader');L(M('MULTIPLY',dens,lp.outputs['Is Camera Ray']),mx.inputs[0]);L(s,mx.inputs[1]);L(e.outputs[0],mx.inputs[2]);L(mx.outputs[0],o.inputs[0]);return m
def noise(N,L,scale,det=8,rough=.6,src='Object'):
    c=N('ShaderNodeTexCoord');n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=det;n.inputs['Roughness'].default_value=rough;L(c.outputs[src],n.inputs['Vector']);return n.outputs[0]
def ramp(N,L,f,stops):
    r=N('ShaderNodeValToRGB');e=r.color_ramp.elements
    while len(e)<len(stops):e.new(.5)
    for x,(p,c) in zip(e,stops):x.position=p;x.color=(*c,1)
    L(f,r.inputs[0]);return r.outputs[0]
def bsdf(N,L,color,rough,metal=0,bumps=()):
    b=N('ShaderNodeBsdfPrincipled')
    for k,v in (('Base Color',color),('Roughness',rough),('Metallic',metal)):
        if hasattr(v,'node'):L(v,b.inputs[k])
        else:b.inputs[k].default_value=(*v,1) if isinstance(v,tuple) else v
    prev=None
    for h,d,s in bumps:
        u=N('ShaderNodeBump');u.inputs['Distance'].default_value=d;u.inputs['Strength'].default_value=s;L(h,u.inputs['Height'])
        if prev:L(prev,u.inputs['Normal'])
        prev=u.outputs[0]
    if prev:L(prev,b.inputs['Normal'])
    return b.outputs[0]
def snowmask(N,L,lo,hi,sc_,amt=.35):
    g=N('ShaderNodeNewGeometry');s=N('ShaderNodeSeparateXYZ');L(g.outputs['Normal'],s.inputs[0]);n=noise(N,L,sc_)
    a=N('ShaderNodeMath');a.operation='MULTIPLY_ADD';L(n,a.inputs[0]);a.inputs[1].default_value=amt*2;a.inputs[2].default_value=-amt
    b=N('ShaderNodeMath');L(s.outputs[2],b.inputs[0]);L(a.outputs[0],b.inputs[1])
    m=N('ShaderNodeMapRange');m.interpolation_type='SMOOTHSTEP';L(b.outputs[0],m.inputs[0]);m.inputs[1].default_value=lo;m.inputs[2].default_value=hi;return m.outputs[0]
def mixs(N,L,f,a,b):
    m=N('ShaderNodeMixShader');L(f,m.inputs[0]);L(a,m.inputs[1]);L(b,m.inputs[2]);return m.outputs[0]
def snow(N,L,s=1.):
    return bsdf(N,L,(.62,.67,.74),.62,0,[(noise(N,L,.35*s),1.2,.6),(noise(N,L,2.2*s),.16,.6),(noise(N,L,9*s),.04,.5),(noise(N,L,60*s),.008,.5)])
def ground(N,L):
    n=noise(N,L,.35,12,.7);rock=bsdf(N,L,ramp(N,L,n,[(.3,(.06,.052,.048)),(.55,(.15,.125,.11)),(.75,(.25,.21,.18))]),.9,0,[(noise(N,L,.12,12,.72),3.,.9),(noise(N,L,1.5,12,.7),.35,.9),(noise(N,L,14,8,.7),.04,.7)])
    return mixs(N,L,snowmask(N,L,.80,1.0,.16,.42),rock,snow(N,L))
def shell(N,L):
    a=N('ShaderNodeAttribute');a.attribute_name='pv';n=noise(N,L,1.1,10,.7);st=noise(N,L,6,8,.7)
    c1=ramp(N,L,a.outputs['Fac'],[(0,(.17,.175,.18)),(.6,(.27,.275,.275)),(1,(.36,.355,.34))]);c2=ramp(N,L,n,[(.42,(1,1,1)),(.60,(.55,.42,.32)),(.72,(.28,.17,.11))])
    m=N('ShaderNodeMix');m.data_type='RGBA';m.blend_type='MULTIPLY';m.inputs[0].default_value=.85;L(c1,m.inputs[6]);L(c2,m.inputs[7])
    met=bsdf(N,L,m.outputs[2],ramp(N,L,st,[(.3,(.32,)*3),(.7,(.62,)*3)]),.55,[(st,.01,.4)])
    return mixs(N,L,snowmask(N,L,.80,1.02,.9,.32),met,snow(N,L,3))
def plain(c,r,m=0,sn=True):
    def f(N,L):
        x=bsdf(N,L,ramp(N,L,noise(N,L,1.7,9,.7),[(.3,tuple(v*.45 for v in c)),(.65,c)]),r,m,[(noise(N,L,7,8,.7),.015,.5)])
        return mixs(N,L,snowmask(N,L,.75,.98,1.2,.3),x,snow(N,L,3)) if sn else x
    return f
def emit(c,s):
    def f(N,L):
        e=N('ShaderNodeEmission');e.inputs[0].default_value=(*c,1);e.inputs[1].default_value=s;return e.outputs[0]
    return f
MT={k:mat(k,f) for k,f in dict(ground=ground,shell=shell,rib=plain((.12,.125,.13),.5,.7),conc=plain((.30,.29,.27),.85),dark=plain((.035,.036,.04),.6,.3,False),hatch=plain((.26,.23,.17),.5,.5),weld=plain((.16,.11,.08),.45,.8,False),pipe=plain((.22,.21,.20),.45,.7),green=emit((.10,1,.38),26)).items()}
def obj(name,bm,m,smooth=False):
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(name,me);me.materials.append(MT[m]);col.objects.link(o)
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def box(m,c,s,rot=0,bev=.04,tilt=0):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bev,min(s)*.3),segments=2,affect='EDGES')
    o=obj('b',bm,m);o.matrix_world=Matrix.Translation(c)@Matrix.Rotation(rot,4,'Z')@Matrix.Rotation(tilt,4,'X');return o
def tube(m,a,b,r,seg=14):
    a,b=Vector(a),Vector(b);d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r,depth=d.length)
    o=obj('t',bm,m,seg>10);o.matrix_world=Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4();return o
def gz(x,y):return float(height(np.array([x*1.]),np.array([y*1.]))[0])
# ---------- terrain ----------
def grid(xs,ys):
    X,Y=np.meshgrid(xs,ys);Z=height(X,Y);n,m=X.shape;me=bpy.data.meshes.new('g');v=np.stack([X,Y,Z],-1).reshape(-1,3)
    i=np.arange((n-1)*m).reshape(n-1,m)[:,:-1].ravel();f=np.stack([i,i+1,i+m+1,i+m],1)
    me.from_pydata([],[],[]);me.vertices.add(len(v));me.vertices.foreach_set('co',v.ravel().astype(np.float32));me.loops.add(f.size);me.loops.foreach_set('vertex_index',f.ravel().astype(np.int32));me.polygons.add(len(f));me.polygons.foreach_set('loop_start',np.arange(0,f.size,4,dtype=np.int32));me.update(calc_edges=True);me.validate()
    me.polygons.foreach_set('use_smooth',np.ones(len(f),bool));me.materials.append(MT['ground']);o=bpy.data.objects.new('ground',me);col.objects.link(o)
u=np.linspace(-1,1,1300);xs=8+np.sign(u)*(np.abs(u)*70+np.abs(u)**3.2*900);w=np.linspace(0,1,1300);ys=-60+w*130+w**3*1500
grid(xs,ys)
# ---------- domes ----------
def dome(x,y,r,sub=3,face=None,ribs=True):
    z=gz(x,y)-.15;bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub+1,radius=r)
    bmesh.ops.rotate(bm,verts=bm.verts,cent=(0,0,0),matrix=Matrix.Rotation(R(0,6),3,'Z'))
    bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,0),plane_no=(0,0,1),clear_inner=True)
    bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.12);bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<.02],context='FACES')
    lay=bm.faces.layers.float.new('pv')
    for f in bm.faces:f[lay]=R(0,1)
    bmesh.ops.inset_individual(bm,faces=bm.faces[:],thickness=.045,depth=.05,use_even_offset=False)
    o=obj('dome',bm,'shell');o.location=(x,y,z+.9)
    if ribs:
        b2=bmesh.new();bmesh.ops.create_icosphere(b2,subdivisions=2,radius=r+.10);done=[(e.verts[0].co.copy(),e.verts[1].co.copy()) for e in b2.edges];b2.free()
        for a,b in done:
            if min(a.z,b.z)<-.2:continue
            p=None
            for i in range(6):
                q=a.lerp(b,i/5).normalized()*(r+.10)
                if p:tube('rib',Vector((x,y,z+.9))+p,Vector((x,y,z+.9))+q,.13,8)
                p=q
            for q in(a,b):
                k=Vector((x,y,z+.9))+q;tube('rib',k-q.normalized()*.2,k+q.normalized()*.16,.34,16)
    for rr,h0,h1 in((r+.9,-1.5,.55),(r+.35,.5,1.15)):
        bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=96,radius1=rr,radius2=rr,depth=h1-h0);bmesh.ops.bevel(bm,geom=[e for e in bm.edges if len(e.link_faces)==2 and abs(e.verts[0].co.z-e.verts[1].co.z)<1e-4],offset=.09,segments=2,affect='EDGES')
        q=obj('ring',bm,'conc');q.location=(x,y,z+(h0+h1)/2)
    n=int(r*1.5)
    for i in range(n):# anchors to the ground
        a=2*math.pi*i/n+.13;d=Vector((math.cos(a),math.sin(a),0))
        if face is not None and d.dot(Vector((math.cos(face),math.sin(face),0)))>.93:continue
        p=Vector((x,y,0))+d*(r+3.0);p.z=gz(p.x,p.y);box('conc',p+Vector((0,0,.15)),(1.5,1.5,.9),a,.08)
        q=Vector((x,y,z+.9))+(d*.93+Vector((0,0,.36)))*r;tube('pipe',p+Vector((0,0,.4)),q,.13);tube('rib',q-d*.2,q+d*.25,.3)
    if face is not None:# sealed airlock
        d=Vector((math.cos(face),math.sin(face),0));s=Vector((-d.y,d.x,0));c=Vector((x,y,z))+d*(r+1.2)
        k=.72 if r<7 else 1
        box('shell',c+Vector((0,0,1.9*k)),(4.4,4.6*k,3.9*k),face,.25);f=c+d*2.2
        box('dark',f+Vector((0,0,1.75*k)),(.12,3.1*k,3.1*k),face,.02);box('hatch',f+d*.08+Vector((0,0,1.7*k)),(.14,2.7*k,2.9*k),face,.05)
        for e in(-1,1):box('rib',f+s*e*1.65*k+Vector((0,0,1.8*k)),(.5,.3,3.6*k),face,.05)
        box('rib',f+Vector((0,0,3.5*k)),(.6,3.7*k,.3),face,.05)
        return f,d,s,k
    return None
big=dome(17,24,13,4,face=-1.95)
dome(43,46,10,3,face=-2.3);dome(-9,58,9,3,face=-1.2);dome(66,88,12,3)
bun=dome(1.6,-9.5,3.6,2,face=-1.80)
def welded(f,d,s,k):
    for h,t in((.75,.10),(1.7,-.07),(2.6,.05)):
        o=box('weld',f+d*.19+Vector((0,0,h*k)),(.07,3.5*k,.32),math.atan2(d.y,d.x),.015);o.matrix_world=o.matrix_world@Matrix.Rotation(t,4,'X')
welded(*big)
f,d,s,k=bun
o=box('green',f+d*.34+Vector((0,0,3.72*k)),(.16,.55,.14),math.atan2(d.y,d.x),.03)
def light(kind,loc,en,c,size=.3):
    l=bpy.data.lights.new('l',kind);l.energy=en;l.color=c;o=bpy.data.objects.new('l',l);o.location=loc;col.objects.link(o)
    if kind=='POINT':l.shadow_soft_size=size
    return o,l
light('POINT',f+d*.75+Vector((0,0,3.5*k)),150,(.12,1,.42),.15)
# corridors
def corridor(a,b,r=1.7):
    a,b=Vector((*a,0)),Vector((*b,0));dd=(b-a);n=max(2,int(dd.length/2.2));w=dd.normalized()
    za,zb=gz(*a.xy),gz(*b.xy);a.z=za+.9;b.z=zb+.9
    tube('shell',a,b,r,40)
    for i in range(n+1):
        p=a.lerp(b,i/n);tube('rib',p-w*.14,p+w*.14,r+.14,40);box('conc',Vector((p.x,p.y,p.z-1.2)),(1.0,3.7,1.6),math.atan2(w.y,w.x),.06)
corridor((28,32),(35.5,40));corridor((6.5,33),(-3,51))
# generator, tanks, mast
g=Vector((33.5,11));gzv=gz(*g);box('conc',(g.x,g.y,gzv+.1),(10,6.4,.9),.35,.08);box('hatch',(g.x,g.y,gzv+2.1),(7.4,3.6,3.2),.35,.12)
for i in range(7):
    p=Vector((g.x,g.y,0))+Matrix.Rotation(.35,3,'Z')@Vector((-3+i,-1.86,0));box('dark',(p.x,p.y,gzv+2.1),(.62,.1,2.2),.35,.02)
for i in(-2.2,0,2.2):
    p=Vector((g.x,g.y,0))+Matrix.Rotation(.35,3,'Z')@Vector((i,.6,0));tube('pipe',(p.x,p.y,gzv+3.4),(p.x,p.y,gzv+5.4),.32);tube('rib',(p.x,p.y,gzv+5.3),(p.x,p.y,gzv+5.65),.46)
for i in range(3):
    p=(-9.5+i*3.0,30+i*1.6);h=gz(*p);tube('hatch',(*p,h),(*p,h+4.6),1.25,40);tube('rib',(*p,h+4.5),(*p,h+4.75),1.33,40);tube('rib',(*p,h+2.2),(*p,h+2.4),1.31,40)
def pipeline(pts,r):
    P=[Vector((x,y,gz(x,y)+h)) for x,y,h in pts]
    for a,b in zip(P,P[1:]):
        tube('pipe',a,b,r);n=int((b-a).length/3)
        for i in range(n+1):
            q=a.lerp(b,i/max(n,1));tube('rib',q-(b-a).normalized()*.08,q+(b-a).normalized()*.08,r*1.4);tube('rib',(q.x,q.y,gz(q.x,q.y)-.2),q,.06,8)
pipeline([(29.5,11.5,.7),(26,14,.7),(25.5,16,.7)],.22);pipeline([(29.5,10.6,.7),(17,3,.7),(5.4,-8.6,.7)],.16);pipeline([(-5,31,.7),(2,28,.7),(4.5,27,.7)],.2)
def mast(x,y,h):
    z=gz(x,y)-.3
    for i in range(3):
        a=i*2.094;b=(i+1)*2.094;w=.75
        tube('rib',(x+w*math.cos(a),y+w*math.sin(a),z),(x+.16*math.cos(a),y+.16*math.sin(a),z+h),.055,8)
        n=int(h/1.1)
        for j in range(n):
            q=lambda t,an:(x+(w+(.16-w)*t)*math.cos(an),y+(w+(.16-w)*t)*math.sin(an),z+h*t)
            tube('rib',q(j/n,a),q((j+1)/n,b),.028,6)
    tube('rib',(x,y,z+h),(x,y,z+h+2.4),.03,8);tube('rib',(x-1,y,z+h*.9),(x+1,y,z+h*.9),.035,8)
mast(-17.5,47,20)
# rocks
proto=[]
for i in range(9):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=4,radius=1);P=np.array([v.co for v in bm.verts]);k=fbm(P[:,0]*3+i*9+50,P[:,1]*3+P[:,2]*2.3+50,.9,5,i)
    for v,q in zip(bm.verts,k):v.co*=.45+q*1.1
    bmesh.ops.scale(bm,vec=(1,R(.6,.95),R(.35,.62)),verts=bm.verts);proto.append(obj('rock',bm,'ground',True));proto[-1].location=(0,-300,0)
D=[(17,24,18),(43,46,15),(-9,58,14),(1.6,-9.5,7.5),(33.5,11,7)]
for i in range(1500):
    y=-43+120*random.random()**1.6;x=R(-1,1)*(26+abs(y+40)*.8)
    if any(math.hypot(x-a,y-b)<c for a,b,c in D):continue
    s=.05+.75*random.random()**5
    if y<-34:s=min(s,.32)
    o=proto[i%9].copy();o.location=(x,y,gz(x,y)+s*-.12);o.scale=(s,)*3;o.rotation_euler=(R(-.3,.3),R(-.3,.3),R(0,6.3));col.objects.link(o)
# ---------- light: the ringed planet, low, behind the base, and a trace of cold sky ----------
def sun(direction,en,c,ang):
    o,l=light('SUN',(0,0,0),en,c);l.angle=ang;o.rotation_euler=(-Vector(direction)).to_track_quat('-Z','Y').to_euler()
sun((-.95,.22,.46),3.6,(1,.84,.66),.02);sun((.42,1,.34),1.9,(1,.70,.44),.45);sun((-.4,-1,.55),.35,(.45,.62,1),.6)
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;b=wd.node_tree.nodes['Background'] if 'Background' in wd.node_tree.nodes else wd.node_tree.nodes.new('ShaderNodeBackground')
if not b.outputs[0].links:
    ow=wd.node_tree.nodes.new('ShaderNodeOutputWorld');wd.node_tree.links.new(b.outputs[0],ow.inputs[0])
b.inputs[0].default_value=(.20,.29,.42,1);b.inputs[1].default_value=.30
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);col.objects.link(cam);cam.location=CAM;cam.rotation_euler=(AIM-CAM).to_track_quat('-Z','Y').to_euler();cd.lens=30;cd.clip_end=5000;sc.camera=cam
sc.render.engine='CYCLES';cy=sc.cycles;cy.device='CPU';cy.samples=SAMPLES;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE'
cy.max_bounces=5;cy.diffuse_bounces=3;cy.glossy_bounces=3;cy.sample_clamp_indirect=4
sc.render.film_transparent=True;sc.render.threads_mode='FIXED';sc.render.threads=11
sc.render.resolution_x=RW;sc.render.resolution_y=RW*9//16;sc.view_settings.view_transform='AgX'
try:sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e:print(e)
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.image_settings.color_depth='16';sc.render.filepath=OUT;bpy.ops.render.render(write_still=True)
