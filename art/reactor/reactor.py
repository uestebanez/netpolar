"""Builds the reactor hall and renders it with the reactor stopped ("off") or running ("on"), from the same camera."""
import bpy,bmesh,math,random,sys
from mathutils import Vector,Matrix
STATE,OUT,RW,SAMPLES=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
ON=STATE=='on';random.seed(5);R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;col=sc.collection
CAM=Vector((1.0,-7.2,5.9));AIM=Vector((.05,1.35,-.35))
PR,DEPTH,WATER,CORE=3.3,5.2,-.45,-3.35   # pool radius and depth, height of the water and of the core
# ---------- materials ----------
def mat(name,build):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');r=build(t.nodes.new,t.links.new)
    t.links.new(r,o.inputs[1 if name=='volume' else 0]);return m
def noise(N,L,scale,det=8,rough=.6,stretch=None):
    c=N('ShaderNodeTexCoord');n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=det;n.inputs['Roughness'].default_value=rough
    g=N('ShaderNodeNewGeometry');v=g.outputs['Position']
    if stretch:
        p=N('ShaderNodeMapping');p.inputs['Scale'].default_value=stretch;L(v,p.inputs[0]);v=p.outputs[0]
    L(v,n.inputs['Vector']);return n.outputs[0]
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
def worn(c,r,m=0,scale=1.6,dirt=.4,bump=.01):
    def f(N,L):
        n=noise(N,L,scale,11,.7);k=noise(N,L,scale*5,8,.7)
        return bsdf(N,L,ramp(N,L,n,[(.32,tuple(v*dirt for v in c)),(.52,tuple(v*.85 for v in c)),(.7,c)]),ramp(N,L,k,[(.3,(max(r-.14,.05),)*3),(.7,(min(r+.16,1),)*3)]),m,[(k,bump,.5)])
    return f
def wall(N,L):
    n=noise(N,L,.8,12,.7);s=noise(N,L,1.4,9,.7,(2.2,2.2,.18))
    m=N('ShaderNodeMix');m.data_type='RGBA';m.blend_type='MULTIPLY';m.inputs[0].default_value=.8
    L(ramp(N,L,n,[(.3,(.19,.195,.19)),(.65,(.34,.345,.33))]),m.inputs[6]);L(ramp(N,L,s,[(.35,(.42,.36,.30)),(.55,(1,1,1))]),m.inputs[7])
    return bsdf(N,L,m.outputs[2],.8,0,[(noise(N,L,5,10,.7),.02,.6)])
def emit(c,s):
    def f(N,L):
        e=N('ShaderNodeEmission');e.inputs[0].default_value=(*c,1);e.inputs[1].default_value=s;return e.outputs[0]
    return f
def water(N,L):
    """Refracts what is seen through it and lets the light of the lamps pass, which would be too slow to calculate."""
    g=N('ShaderNodeBsdfRefraction');g.inputs['Color'].default_value=(.80,.95,1,1);g.inputs['Roughness'].default_value=0;g.inputs['IOR'].default_value=1.33
    q=N('ShaderNodeBsdfGlossy');q.inputs['Roughness'].default_value=.02
    b=N('ShaderNodeBump');b.inputs['Distance'].default_value=.012;b.inputs['Strength'].default_value=.55;L(noise(N,L,2.6,3,.5),b.inputs['Height'])
    fr=N('ShaderNodeFresnel');fr.inputs[0].default_value=1.33
    for x in (g,q,fr):L(b.outputs[0],x.inputs['Normal'])
    m=N('ShaderNodeMixShader');L(fr.outputs[0],m.inputs[0]);L(g.outputs[0],m.inputs[1]);L(q.outputs[0],m.inputs[2])
    lp=N('ShaderNodeLightPath');t=N('ShaderNodeBsdfTransparent');a=N('ShaderNodeMath');a.operation='MAXIMUM';L(lp.outputs['Is Shadow Ray'],a.inputs[0]);L(lp.outputs['Is Diffuse Ray'],a.inputs[1])
    z=N('ShaderNodeMixShader');L(a.outputs[0],z.inputs[0]);L(m.outputs[0],z.inputs[1]);L(t.outputs[0],z.inputs[2]);return z.outputs[0]
def volume(N,L):
    s=N('ShaderNodeVolumeScatter');s.inputs['Color'].default_value=(.35,.72,1,1);s.inputs['Density'].default_value=.075 if ON else .02;s.inputs['Anisotropy'].default_value=.25;return s.outputs[0]
BLUE=(.025,.22,1)
MT={k:mat(k,f) for k,f in dict(wall=wall,floor=worn((.23,.235,.225),.42,0,.9,.45,.006),kerb=worn((.42,.41,.38),.7,0,2.2,.5,.015),liner=worn((.42,.46,.48),.34,.55,1.3,.6,.004),
 steel=worn((.46,.47,.48),.33,.95,3,.55,.003),dark=worn((.045,.048,.052),.5,.5,3,.5,.004),paint=worn((.55,.38,.045),.5,.1,4,.4,.006),cab=worn((.20,.235,.225),.45,.3,2.2,.55,.004),
 clad=worn((.50,.51,.52),.28,.95,6,.6,.002),rod=emit((.10,.42,1),5) if ON else worn((.30,.31,.32),.35,.9,6,.6,.002),lamp=emit((1,.90,.74),14) if ON else worn((.35,.35,.33),.4),
 green=emit((.08,1,.34),22),red=emit((1,.05,.02),7),led=emit((.12,1,.35),12) if ON else worn((.03,.05,.03),.4),screen=emit((.10,.75,.32),2.2) if ON else worn((.012,.014,.014),.12),water=water,volume=volume).items()}
# ---------- shapes ----------
def obj(bm,m,smooth=False):
    me=bpy.data.meshes.new('o');bm.to_mesh(me);bm.free();o=bpy.data.objects.new('o',me);me.materials.append(MT[m]);col.objects.link(o)
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def box(m,c,s,rot=0,bev=.02):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bev,min(s)*.3),segments=2,affect='EDGES')
    o=obj(bm,m);o.matrix_world=Matrix.Translation(c)@Matrix.Rotation(rot,4,'Z');return o
def tube(m,a,b,r,seg=16):
    a,b=Vector(a),Vector(b);d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r,depth=d.length)
    o=obj(bm,m,seg>8);o.matrix_world=Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4();return o
def lathe(m,prof,seg=160,smooth=True,close=False):
    bm=bmesh.new();rings=[[bm.verts.new((r*math.cos(2*math.pi*i/seg),r*math.sin(2*math.pi*i/seg),z)) for i in range(seg)] for r,z in prof]
    pairs=list(zip(rings,rings[1:]))+([(rings[-1],rings[0])] if close else [])
    for a,b in pairs:
        for i in range(seg):bm.faces.new((a[i],a[(i+1)%seg],b[(i+1)%seg],b[i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);o=obj(bm,m,smooth)
    if smooth:
        o.data.set_sharp_from_angle(angle=math.radians(35))
    return o
def pipe(m,pts,r):
    P=[Vector(p) for p in pts]
    for a,b in zip(P,P[1:]):tube(m,a,b,r)
    for p in P[1:-1]:
        bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=r*1.12);obj(bm,m,True).location=p
    for a,b in zip(P,P[1:]):
        n=max(1,int((b-a).length/2.2))
        for i in range(n+1):
            q=a.lerp(b,i/n);k=(b-a).normalized()*.035;tube(m,q-k,q+k,r*1.45)
# ---------- hall ----------
floor=lathe('floor',[(PR+.42,0),(26,0)],160,False)
lathe('kerb',[(PR,-.9),(PR,.22),(PR+.05,.27),(PR+.40,.27),(PR+.45,.22),(PR+.45,-.05)])
lathe('liner',[(PR-.005,.10),(PR-.005,-DEPTH),(0.02,-DEPTH)])
for z in (-1.7,-2.9,-4.1):lathe('steel',[(PR-.01,z-.02),(PR-.035,z),(PR-.01,z+.02)])
W,B,H=9.5,8.6,8.5
box('wall',(0,B+.25,H/2),(2*W+1,.5,H),bev=0)
for x in (-1,1):box('wall',(x*(W+.25),0,H/2),(.5,2*B+6,H),bev=0)
for i in range(7):
    x=-W+.4+i*(2*W-.8)/6;box('wall',(x,B-.12,H/2),(.55,.5,H),bev=.03)
for z in (2.35,5.2):box('dark',(0,B-.1,z),(2*W,.34,.16))
# yellow warning ring on the floor
lathe('paint',[(PR+1.02,.004),(PR+1.14,.004)],160,False)
# railing
n=26;RR=PR+.72
for i in range(n):
    a=2*math.pi*i/n
    if abs(((a-math.radians(276)+math.pi)%(2*math.pi))-math.pi)<.42:continue
    p=(RR*math.cos(a),RR*math.sin(a));tube('paint',(*p,0),(*p,1.08),.024);box('dark',(*p,.012),(.13,.13,.024),a,.004)
def arc(m,r,z,rad,a0,a1,k=110):
    bm=bmesh.new();prev=None
    for i in range(k+1):
        a=a0+(a1-a0)*i/k;c=Vector((r*math.cos(a),r*math.sin(a),z));e=Vector((math.cos(a),math.sin(a),0));u=Vector((0,0,1))
        ring=[bm.verts.new(c+(e*math.cos(t)+u*math.sin(t))*rad) for t in (2*math.pi*j/10 for j in range(10))]
        if prev:
            for j in range(10):bm.faces.new((prev[j],prev[(j+1)%10],ring[(j+1)%10],ring[j]))
        prev=ring
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);obj(bm,m,True)
g=.43;c0=math.radians(276)
for z,rad in ((1.08,.027),(.62,.018)):arc('paint',RR,z,rad,c0+g,c0+2*math.pi-g)
# bridge over the pool, with the drives of the control rods
BY=1.0
for y in (BY-.42,BY+.42):
    box('steel',(0,y,.42),(2*PR+1.7,.07,.24),0,.01);tube('paint',(-PR-.8,y,1.42),(PR+.8,y,1.42),.022)
    for i in range(9):
        x=-PR-.7+i*(2*PR+1.4)/8;tube('paint',(x,y,.5),(x,y,1.42),.018,10)
for i in range(74):box('steel',(-PR-.8+i*(2*PR+1.6)/73,BY,.52),(.022,.80,.035),0,0)
CX,CY=0,.15
hexes=[(q,r) for q in range(-6,7) for r in range(-6,7) if abs(q+r)<=6]
ctrl={(0,0),(3,0),(-3,0),(0,3),(0,-3),(3,-3),(-3,3)};P=.165
pos=lambda q,r:(CX+P*(q+r/2),CY+P*r*.866)
for h in hexes:
    x,y=pos(*h)
    if h in ctrl:continue
    tube('clad',(x,y,CORE-.62),(x,y,CORE-.36),.058);tube('rod',(x,y,CORE-.36),(x,y,CORE+.36),.056);tube('clad',(x,y,CORE+.36),(x,y,CORE+.52),.056);tube('clad',(x,y,CORE+.52),(x,y,CORE+.62),.024,10)
up=1.0 if ON else .15
for h in ctrl:
    x,y=pos(*h);tube('dark',(x,y,CORE-.4+up*.6),(x,y,CORE+.5+up*.6),.05);tube('steel',(x,y,CORE+.4),(x,y,.55),.021)
    tube('steel',(x,y,.5),(x,y,.98+.1*(h[0]%2)),.055);tube('dark',(x,y,.98),(x,y,1.22),.07)
bmr=1.16
lathe('steel',[(bmr,CORE-.7),(bmr,CORE+.30),(bmr+.05,CORE+.30),(bmr+.05,CORE-.7)],96,True,True).location=(CX,CY,0)
lathe('dark',[(0.01,CORE-.66),(bmr+.22,CORE-.66),(bmr+.22,CORE-.76),(0.01,CORE-.76)],96,True).location=(CX,CY,0)
for i in range(4):
    a=math.pi/4+i*math.pi/2;x,y=CX+1.3*math.cos(a),CY+1.3*math.sin(a);tube('steel',(x,y,-DEPTH),(x,y,.4 if y>CY else CORE-.7),.045)
for i in range(5):
    a=math.radians(200+i*8);r=PR-.32;x,y=r*math.cos(a),r*math.sin(a);tube('clad',(x,y,-DEPTH),(x,y,-2.9),.07)
pipe('steel',[(-PR+.35,-.4,.5),(-PR+.35,-.4,CORE+.1),(-1.35,.05,CORE+.1)],.10);pipe('steel',[(PR-.35,.5,.5),(PR-.35,.5,CORE-.35),(1.35,.2,CORE-.35)],.10)
pipe('steel',[(-PR+.35,-.4,.5),(-PR-1.3,-.4,.5),(-PR-1.3,B-.75,.5),(-PR-1.3,B-.75,5.6)],.10)
pipe('steel',[(PR-.35,.5,.5),(PR+1.5,.5,.5),(PR+1.5,B-.75,.5),(PR+1.5,B-.75,5.6)],.10)
# machinery along the back wall
for i in range(5):
    x=-2.6+i*1.02;box('cab',(x,B-.85,1.0),(.98,.7,2.0),0,.025);box('dark',(x,B-1.215,1.45),(.78,.03,.62),0,.008);box('screen',(x-.12,B-1.235,1.52),(.42,.01,.30),0,0)
    for k in range(6):box('led' if (k*7+i*3)%4 else 'red',(x+.20+.05*(k%3),B-1.236,1.36+.07*(k//3)),(.018,.01,.018),0,0)
    for k in range(6):box('dark',(x,B-1.205,.28+k*.075),(.62,.012,.028),0,0)
for x in (-6.7,6.9):
    lathe('cab',[(.01,2.75),(.45,2.68),(.80,2.42),(.86,2.2),(.86,.3),(.80,.12),(.80,0)],72).location=(x,B-1.8,0)
    for z in (.6,1.3,2.0):lathe('dark',[(.86,z-.03),(.885,z-.03),(.885,z+.03),(.86,z+.03)],72,True,True).location=(x,B-1.8,0)
    pipe('steel',[(x,B-1.8,2.7),(x,B-1.8,3.5),(x*.45,B-.55,3.5),(x*.45,B-.55,2.2)],.075)
for z,r in ((3.05,.13),(3.42,.085),(3.68,.085)):pipe('steel' if r<.1 else 'cab',[(-W+.1,B-.6,z),(W-.1,B-.6,z)],r)
box('paint',(0,3.6,7.0),(2*W,.55,.6),0,.02);box('dark',(-1.7,3.6,6.55),(1,.8,.4));tube('dark',(-1.7,3.6,6.4),(-1.7,3.6,5.1),.02)
# ---------- light ----------
def light(kind,p,en,c,size=.3,to=None):
    l=bpy.data.lights.new('l',kind);l.energy=en;l.color=c;o=bpy.data.objects.new('l',l);col.objects.link(o);o.location=p
    if kind=='AREA':l.size=size
    elif kind=='POINT':l.shadow_soft_size=size
    o.visible_camera=o.visible_glossy=o.visible_transmission=False
    if to is not None:o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    return o
for x in (-7.0,-2.3,2.3,7.0):
    box('dark',(x,B-.62,4.6),(1.3,.22,.12));box('lamp',(x,B-.62,4.52),(1.2,.14,.05),0,.01)
    if ON:light('AREA',(x,B-.95,4.42),210,(1,.88,.70),.9,(x,B-1.9,0));light('AREA',(x*.8,-1,8.2),95,(1,.90,.76),.9,(x*.8,0,0))
for x,y in ((-8.7,3.2),(8.7,3.0),(0,B-.45)):
    z=2.75 if y<B-1 else 5.75
    box('dark',(x,y,z),(.5,.18,.24));box('green',(x-(.05 if x>0 else -.05 if x<0 else 0),y-.1,z),(.36,.05,.13),0,.01)
    light('POINT',(x*.94,y-.45,z-.1),26 if ON else 210,(.10,1,.36),.18)
light('AREA',(-3,-6.5,7.5),55 if ON else 75,(1,.93,.82) if ON else (.42,.78,.74),3,(0,1,0))
if ON:
    light('POINT',(CX,CY,CORE+.95),900,BLUE,.6);light('POINT',(CX,CY,CORE-1.1),200,(.03,.30,1),.4)
    light('AREA',(CX,CY,WATER+.05),420,(.05,.32,1),4.5,(CX,CY,9))
bm=bmesh.new();bmesh.ops.create_circle(bm,cap_ends=True,segments=160,radius=PR-.006);o=obj(bm,'water');o.location=(0,0,WATER)
bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=96,radius1=PR-.02,radius2=PR-.02,depth=DEPTH+WATER-.05);o=obj(bm,'volume');o.location=(0,0,(WATER-DEPTH)/2)
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;t=wd.node_tree;b=t.nodes.get('Background') or t.nodes.new('ShaderNodeBackground')
if not b.outputs[0].links:t.links.new(b.outputs[0],(t.nodes.get('World Output') or t.nodes.new('ShaderNodeOutputWorld')).inputs[0])
b.inputs[0].default_value=(.10,.16,.18,1);b.inputs[1].default_value=.10
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);col.objects.link(cam);cam.location=CAM;cam.rotation_euler=(AIM-CAM).to_track_quat('-Z','Y').to_euler();cd.lens=22;sc.camera=cam
# ---------- render ----------
sc.render.engine='CYCLES';cy=sc.cycles;cy.device='CPU';cy.samples=SAMPLES;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE'
cy.max_bounces=8;cy.diffuse_bounces=3;cy.glossy_bounces=4;cy.transmission_bounces=6;cy.volume_bounces=1;cy.sample_clamp_indirect=4;cy.caustics_reflective=False;cy.caustics_refractive=False
sc.render.threads_mode='FIXED';sc.render.threads=11;sc.render.resolution_x=RW;sc.render.resolution_y=RW*9//16
sc.view_settings.view_transform='AgX'
try:sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e:print(e)
sc.view_settings.exposure=0 if ON else .35
f=sc.render.image_settings;f.file_format='PNG';f.color_mode='RGBA';f.color_depth='16';sc.render.filepath=OUT;bpy.ops.render.render(write_still=True)
