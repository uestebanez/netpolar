"""Builds the hangar of the spaceport with the automatic freighter and renders it asleep ("off") or awake ("on"), from the same camera."""
import bpy,bmesh,math,random,sys
from mathutils import Vector,Matrix
STATE,OUT,RW,SAMPLES=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
ON=STATE=='on';random.seed(11);R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;col=sc.collection
CAM=Vector((-6.8,-13.6,1.75));AIM=Vector((.1,-.6,3.3))
# ---------- materials ----------
def mat(name,build):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');r=build(t.nodes.new,t.links.new)
    t.links.new(r,o.inputs[1 if name=='haze' else 0]);return m
def noise(N,L,scale,det=8,rough=.6,stretch=None):
    c=N('ShaderNodeTexCoord');n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=det;n.inputs['Roughness'].default_value=rough
    v=N('ShaderNodeNewGeometry').outputs['Position']
    if stretch:
        p=N('ShaderNodeMapping');p.inputs['Scale'].default_value=stretch;L(v,p.inputs[0]);v=p.outputs[0]
    L(v,n.inputs['Vector']);return n.outputs[0]
def ramp(N,L,f,stops):
    r=N('ShaderNodeValToRGB');e=r.color_ramp.elements
    while len(e)<len(stops):e.new(.5)
    for x,(p,c) in zip(e,stops):x.position=p;x.color=(*c,1)
    L(f,r.inputs[0]);return r.outputs[0]
def worn(c,r,m=0,scale=1.6,dirt=.4,bump=.01,streak=0):
    def f(N,L):
        b=N('ShaderNodeBsdfPrincipled');n=noise(N,L,scale,11,.7);k=noise(N,L,scale*5,8,.7)
        color=ramp(N,L,n,[(.32,tuple(v*dirt for v in c)),(.52,tuple(v*.85 for v in c)),(.7,c)])
        if streak:
            x=N('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=streak;L(color,x.inputs[6])
            L(ramp(N,L,noise(N,L,2.2,8,.7,(1.6,1.6,.16)),[(.36,(.40,.33,.27)),(.56,(1,1,1))]),x.inputs[7]);color=x.outputs[2]
        L(color,b.inputs['Base Color']);L(ramp(N,L,k,[(.3,(max(r-.14,.05),)*3),(.7,(min(r+.16,1),)*3)]),b.inputs['Roughness']);b.inputs['Metallic'].default_value=m
        u=N('ShaderNodeBump');u.inputs['Distance'].default_value=bump;u.inputs['Strength'].default_value=.5;L(k,u.inputs['Height']);L(u.outputs[0],b.inputs['Normal']);return b.outputs[0]
    return f
def emit(c,s):
    def f(N,L):
        e=N('ShaderNodeEmission');e.inputs[0].default_value=(*c,1);e.inputs[1].default_value=s;return e.outputs[0]
    return f
def haze(N,L):
    s=N('ShaderNodeVolumeScatter');s.inputs['Color'].default_value=(.8,.9,1,1);s.inputs['Density'].default_value=.010;s.inputs['Anisotropy'].default_value=.45;return s.outputs[0]
glow=lambda c,s:emit(c,s) if ON else worn((.05,.055,.06),.15)
MT={k:mat(k,f) for k,f in dict(wall=worn((.17,.18,.18),.8,0,.5,.5,.03,.8),floor=worn((.15,.155,.155),.36,0,.5,.5,.006),door=worn((.20,.215,.22),.55,.3,.7,.5,.01,.8),
 hull=worn((.56,.57,.55),.42,.25,.9,.55,.006,.75),plate=worn((.40,.42,.43),.40,.4,1.5,.5,.006,.6),dark=worn((.045,.048,.055),.5,.5,3,.5,.006),steel=worn((.42,.43,.44),.32,.95,3,.5,.004),
 orange=worn((.60,.19,.03),.5,.1,1.8,.45,.006,.7),teal=worn((.07,.22,.24),.5,.15,1.6,.5,.006,.8),sand=worn((.42,.34,.20),.5,.15,1.6,.5,.006,.8),paint=worn((.58,.40,.05),.55,0,2,.35,.004),
 white=glow((.80,.93,1),16),eye=glow((.16,.85,1),12),amber=glow((1,.42,.05),14),red=glow((1,.04,.02),16),engine=glow((.10,.42,1),9),screen=glow((.15,1,.45),4),
 rest=emit((1,.05,.02),9) if not ON else emit((.1,1,.35),10),sky=emit((.45,.65,1),1.1),haze=haze).items()}
# ---------- shapes ----------
def obj(bm,m,smooth=False):
    me=bpy.data.meshes.new('o');bm.to_mesh(me);bm.free();o=bpy.data.objects.new('o',me);me.materials.append(MT[m]);col.objects.link(o)
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.set_sharp_from_angle(angle=math.radians(35))
    return o
def box(m,c,s,bev=.02,rot=None):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bev,min(s)*.3),segments=2,affect='EDGES')
    o=obj(bm,m);o.matrix_world=Matrix.Translation(c)@(rot or Matrix());return o
def tube(m,a,b,r,r2=None,seg=20):
    a,b=Vector(a),Vector(b);d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
    o=obj(bm,m,True);o.matrix_world=Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4();return o
def loft(m,sections,bev=.05):
    """Joins chamfered sections (y, half width, bottom, top, lower chamfer, upper chamfer) from the nose backwards."""
    bm=bmesh.new();rings=[]
    for y,w,z0,z1,c0,c1 in sections:
        rings.append([bm.verts.new((x,y,z)) for x,z in ((w,z0+c0),(w,z1-c1),(w-c1,z1),(-w+c1,z1),(-w,z1-c1),(-w,z0+c0),(-w+c0,z0),(w-c0,z0))])
    for a,b in zip(rings,rings[1:]):
        for i in range(8):bm.faces.new((a[i],a[(i+1)%8],b[(i+1)%8],b[i]))
    bm.faces.new(rings[0]);bm.faces.new(rings[-1]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.3],offset=bev,segments=2,affect='EDGES');return obj(bm,m)
def light(kind,p,en,c,size=.3,to=None,angle=50):
    l=bpy.data.lights.new('l',kind);l.energy=en;l.color=c;o=bpy.data.objects.new('l',l);col.objects.link(o)
    if kind=='AREA':l.size=size
    else:l.shadow_soft_size=size
    if kind=='SPOT':l.spot_size=math.radians(angle);l.spot_blend=.6
    o.visible_camera=o.visible_glossy=False
    o.matrix_world=Matrix.Translation(p)@((Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_matrix().to_4x4() if to is not None else Matrix());return o
# ---------- hangar ----------
W,B,H=15,13,12.5
box('floor',(0,-4,-.25),(2*W+2,44,.5),0);box('wall',(0,B+.3,H/2),(2*W+1,.6,H),0);box('wall',(0,-4,H+.2),(2*W+2,44,.4),0)
for x in (-1,1):
    box('wall',(x*(W+.3),-4,H/2),(.6,44,H),0)
    for y in range(-14,14,4):box('dark',(x*(W-.25),y,H/2),(.5,.5,H),.04);box('dark',(x*(W-1.5),y,H-1.1),(3.6,.4,.4),.04,Matrix.Rotation(x*.62,4,'Y'))
for y in range(-14,14,4):
    for z in (H-.5,H-1.5):box('dark',(0,y,z),(2*W,.26,.2),.02)
    for i in range(20):tube('dark',(-W+i*1.5,y,H-.5 if i%2 else H-1.5),(-W+(i+1)*1.5,y,H-1.5 if i%2 else H-.5),.06,seg=8)
# the closed door of the hangar, in leaves
for i in range(8):box('door',(-9.6+i*2.75,B-.1,4.9),(2.62,.5,9.8),.05);[box('dark',(-9.6+i*2.75,B-.4,z),(2.3,.14,.18),.02) for z in (1,3,5,7,9)]
for x in (-11.3,11):box('paint',(x,B-.25,4.9),(.45,.7,9.8),.03)
box('paint',(0,B-.25,10.05),(22.8,.7,.5),.03)
for i in range(3):box('sky',(-6+i*6,0,H-.02),(1.6,16,.05),0)
# marks on the floor
for s in (-1,1):box('paint',(s*4.9,-3,.004),(.16,26,.008),0)
for i in range(9):box('paint',(0,-15+i*1.5,.004),(.14,.8,.008),0)
# things left around
for x,y,m,s in ((7.6,2.2,'sand',1.5),(9.3,2.6,'teal',1.5),(8.3,2.3,'orange',1.3),(-9.6,7.5,'teal',1.7),(-11.5,7.1,'sand',1.5),(8.4,-4.6,'plate',1.1)):
    z=1.5+s/2 if m=='orange' else s/2;r=Matrix.Rotation(R(-.15,.15),4,'Z');box(m,(x,y,z),(s*1.1,s,s),.04,r)
    for k in (-.3,.3):box('dark',(x+k*s,y,z),(.09,s+.05,s+.05),.01,r)
# ---------- freighter ----------
before=set(col.objects)
loft('hull',[(-7.1,1.0,2.0,2.75,.25,.25),(-6.5,1.55,1.62,3.35,.45,.5),(-5.2,2.0,1.4,4.2,.55,.75),(-3.5,2.15,1.35,4.6,.55,.85),(-2.7,2.15,1.35,4.6,.55,.85)],.06)
loft('dark',[(-7.22,.72,2.14,2.6,.1,.1),(-7.0,.72,2.14,2.6,.1,.1)],.03);box('eye',(0,-7.24,2.38),(1.15,.03,.11),0)
for s in (-1,1):
    for k in range(3):box('white',(s*(1.02+k*.2),-6.86+k*.17,2.2+k*.02),(.13,.1,.13),.02)
    loft('orange',[(-5.1,.03,1.98,3.42,0.01,.01),(-2.9,.03,1.95,3.72,.01,.01)],0).location=(s*2.10,0,0)
    box('dark',(s*2.15,-4.2,2.15),(.1,1.5,.2),.02)
    for k in range(5):box('dark',(s*1.35,-4.9+k*.36,4.33+k*.055),(.7,.14,.12),.02)
loft('plate',[(-6.1,.8,3.35,3.72,.05,.16),(-4.6,1.0,4.1,4.62,.05,.2),(-3.0,1.0,4.3,4.92,.05,.2)],.03)
loft('dark',[(-6.16,.55,3.43,3.64,.03,.03),(-6.0,.55,3.43,3.64,.03,.03)],.01);box('eye',(0,-6.18,3.54),(.95,.02,.07),0)
# spine and the containers it carries
loft('dark',[(-2.8,.85,1.7,4.3,.2,.2),(5.3,.85,1.7,4.3,.2,.2)],.03)
mats=['teal','sand','orange','plate','sand','teal','plate','orange','teal','orange','sand','plate']
for i in range(3):
    for s in (-1,1):
        for j in range(2):
            m=mats[i*4+j*2+(s>0)];c=(s*1.62,-1.35+i*2.62,2.12+j*1.52);box(m,c,(1.5,2.42,1.42),.04)
            for k in range(9):box(m,(s*2.38,c[1]-1.04+k*.26,c[2]),(.07,.12,1.2),.015)
            for k in range(5):box(m,(c[0]-.6+k*.3,c[1],c[2]+.72),(.12,2.2,.05),.015)
        y=-2.66+i*2.62;box('steel',(s*1.68,y,2.9),(1.62,.14,3.1),.03);box('amber',(s*2.52,y,3.0),(.03,.07,.5),0)
box('steel',(0,5.2,2.9),(5.0,.14,3.1),.03)
# engines
loft('hull',[(5.25,2.3,1.35,4.8,.5,.8),(6.6,2.5,1.2,5.1,.6,.9),(8.6,2.3,1.35,4.9,.6,.9)],.06)
for s in (-1,1):
    loft('orange',[(5.5,.03,2.0,3.9,.01,.01),(6.9,.03,1.95,4.05,.01,.01)],0).location=(s*2.5,0,0)
    tube('plate',(s*3.25,4.9,3.0),(s*3.25,8.6,3.0),.92,1.0,40);tube('dark',(s*3.25,4.55,3.0),(s*3.25,4.95,3.0),.62,.90,40);tube('engine',(s*3.25,4.53,3.0),(s*3.25,4.58,3.0),.50,.50,40)
    for k in range(3):tube('steel',(s*3.25,5.5+k*1.0,3.0),(s*3.25,5.62+k*1.0,3.0),1.0,1.0,40)
    loft('hull',[(6.2,.09,4.7,5.3,.02,.02),(8.6,.09,4.7,7.0,.02,.02)],.02).location=(s*1.7,0,0);box('red',(s*1.7,8.4,7.06),(.12,.3,.1),.01)
# mast and aerials
tube('steel',(.35,-3.4,4.9),(.35,-3.4,6.2),.035,.02,8);tube('steel',(-.3,-3.1,4.9),(-.3,-3.1,5.7),.03,.02,8);box('red',(.35,-3.4,6.22),(.09,.09,.09),.02)
for k in range(26):
    y=R(-2.3,5);box('dark' if k%2 else 'plate',(R(-.55,.55),y,4.36+R(0,.1)),(R(.15,.5),R(.2,.7),R(.1,.35)),.02)
# landing gear
for y,w in ((-4.3,1.25),(1.2,1.1),(6.7,1.7)):
    for s in (-1,1):
        x=s*w;tube('steel',(x,y,1.6),(x*1.15,y,.28),.12);tube('dark',(x,y,1.7),(x*1.07,y,.95),.18);tube('steel',(x,y+.7,1.6),(x*1.12,y+.05,.6),.06)
        box('dark',(x*1.15,y,.13),(.75,1.0,.2),.06);box('steel',(x*1.15,y,.28),(.35,.5,.14),.03)
ship=[o for o in col.objects if o not in before]
lamps=[]
if ON:
    for s in (-1,1):
        lamps+=[light('SPOT',(s*1.25,-7.0,2.15),1500,(.80,.92,1),.12,(s*2.2,-16,0),44),light('POINT',(s*3.25,4.2,3.0),55,(.12,.42,1),.3)]
        for y in (-2.66,-.04,2.58):lamps.append(light('POINT',(s*2.75,y,3.0),26,(1,.45,.08),.12))
        lamps.append(light('POINT',(s*1.7,8.4,7.4),30,(1,.05,.02),.1))
    for y in (-4.5,-1,2.5,6):lamps.append(light('AREA',(0,y,1.25),85,(.70,.90,1),1.4,(0,y,0)))
    lamps.append(light('POINT',(0,-7.6,2.5),14,(.16,.85,1),.3))
    for y in (-4.5,-1,2.5,6):ship.append(box('white',(0,y,1.33),(.9,.12,.05),0))
T=Matrix.Translation((-.7,1.3,0))@Matrix.Rotation(math.radians(20),4,'Z')
bpy.context.view_layer.update()
for o in ship+lamps:o.matrix_world=T@o.matrix_world
# the post of the hangar: the only thing that was on
box('dark',(-6.9,-3.2,.65),(.5,.4,1.3),.04);box('screen',(-6.93,-3.41,1.05),(.34,.02,.24),0);box('rest',(-6.9,-3.2,1.36),(.1,.1,.1),.02)
light('POINT',(-6.9,-3.6,1.5),7,(1,.06,.03) if not ON else (.1,1,.4),.06)
# ---------- light ----------
for i in range(3):light('AREA',(-6+i*6,1,H-.4),330 if ON else 330,(.50,.68,1),3.4,(-6+i*6,1,0))
for x in (-10.9,10.6):
    box('dark',(x,B-.75,6.9),(.5,.3,.35),.03);box('rest',(x,B-.92,6.9),(.34,.05,.18),.01);light('POINT',(x*.97,B-1.6,6.8),60 if ON else 130,(.1,1,.35) if ON else (1,.07,.03),.2)
light('AREA',(-13,-9,8),420 if ON else 170,(.62,.80,1),5,(0,0,3))
if ON:light('AREA',(9,-9,9),320,(1,.72,.45),4,(1,0,3))
bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=(2*W-.1,34,H-.1),verts=bm.verts);obj(bm,'haze').location=(0,-4.2,H/2)
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;b=wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground')
if not b.outputs[0].links:wd.node_tree.links.new(b.outputs[0],(wd.node_tree.nodes.get('World Output') or wd.node_tree.nodes.new('ShaderNodeOutputWorld')).inputs[0])
b.inputs[0].default_value=(.10,.14,.2,1);b.inputs[1].default_value=.05
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);col.objects.link(cam);cam.location=CAM;cam.rotation_euler=(AIM-CAM).to_track_quat('-Z','Y').to_euler();cd.lens=26;sc.camera=cam
# ---------- render ----------
sc.render.engine='CYCLES';cy=sc.cycles;cy.device='CPU';cy.samples=SAMPLES;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE'
cy.max_bounces=6;cy.diffuse_bounces=3;cy.glossy_bounces=3;cy.volume_bounces=0;cy.sample_clamp_indirect=4;cy.caustics_reflective=False;cy.caustics_refractive=False
sc.render.threads_mode='FIXED';sc.render.threads=6;sc.render.resolution_x=RW;sc.render.resolution_y=RW*9//16
sc.view_settings.view_transform='AgX'
try:sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e:print(e)
sc.view_settings.exposure=.2
f=sc.render.image_settings;f.file_format='PNG';f.color_mode='RGBA';f.color_depth='16';sc.render.filepath=OUT;bpy.ops.render.render(write_still=True)
