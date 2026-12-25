import bpy,math,sys,random
from mathutils import Vector,Euler
GLB='/home/user/khronosgroup/gltf-sample-assets/Models/CarConcept/GLB/CarConcept.glb'
OUT='/tmp/claude-0/s/562818171296/scratchpad/rc/shot/'
def h(c):
    c=c.lstrip('#'); return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 if int(c[i:i+2],16)>10 else int(c[i:i+2],16)/255/12.92 for i in(0,2,4))+(1,)
#        paint, second paint, room, seat, metallic
COL={'red':('#86060f','#0b0203','#2a2c31','#7a1a18',.25),'white':('#eceae6','#0c0d0e','#2a2c31','#b9a893',.0),'blue':('#0d2a5e','#05070b','#2a2c31','#c9b79c',.35),'black':('#050506','#020202','#2a2c31','#8a5a35',.1)}
def mat(m,base,rough=.5,metal=0,coat=0,**k):
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); p=nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(p.outputs[0],o.inputs[0])
    p.inputs['Base Color'].default_value=base; p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal; p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.02
    for a,b in k.items(): p.inputs[a.replace('_',' ')].default_value=b
    return p
def new(n,*a,**k): m=bpy.data.materials.new(n); mat(m,*a,**k); return m
def glass(m,tint):
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; o=N('ShaderNodeOutputMaterial'); mx=N('ShaderNodeMixShader'); t=N('ShaderNodeBsdfTransparent'); g=N('ShaderNodeBsdfGlossy'); f=N('ShaderNodeFresnel')
    t.inputs[0].default_value=(tint,tint,tint*1.02,1); g.inputs['Roughness'].default_value=.0; f.inputs[0].default_value=1.55
    nt.links.new(f.outputs[0],mx.inputs[0]); nt.links.new(t.outputs[0],mx.inputs[1]); nt.links.new(g.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o.inputs[0])
def scene(spp=64):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=GLB); s=bpy.context.scene
    s.render.engine='CYCLES'; c=s.cycles; c.samples=spp; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.adaptive_threshold=.03; c.max_bounces=7; c.transparent_max_bounces=12; c.caustics_reflective=False; c.caustics_refractive=False; s.render.use_persistent_data=True
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    s.render.image_settings.file_format='PNG'
    for o in list(bpy.data.objects):
        if o.name.startswith('License'): bpy.data.objects.remove(o)
    for n in('WheelFrontL','WheelFrontR'):
        o=bpy.data.objects[n]; r=bpy.data.objects['WheelRear'+n[-1]]; o.rotation_mode=r.rotation_mode='QUATERNION'; o.rotation_quaternion=r.rotation_quaternion
    root=bpy.data.objects.new('CAR',None); s.collection.objects.link(root)
    for o in bpy.data.objects:
        if o.parent is None and o is not root: o.parent=root
    bpy.context.view_layer.update()
    lo=min((o.matrix_world@v.co).z for o in bpy.data.objects if o.type=='MESH' for v in o.data.vertices); root.location.z=-lo
    M=bpy.data.materials
    for m in M:
        n=m.name
        if n.startswith('Glass'): glass(m,.34)
        elif n.startswith('Tire'): mat(m,(.012,.012,.012,1),.62)
        elif n.startswith('Rim1'): mat(m,(.55,.55,.56,1),.22,1)
        elif n.startswith('Rim2'): mat(m,(.03,.03,.032,1),.25,.9,.5)
        elif n.startswith('Material_2'): mat(m,(.012,.012,.013,1),.38)
        elif n.startswith('Interior 1') or n.startswith('Interior 2') or n.startswith('Panel') : mat(m,(.018,.017,.017,1),.55)
        elif n.startswith('Headlight'): mat(m,(1,1,1,1),.2,Emission_Color=(1,.97,.92,1),Emission_Strength=9)
        elif n.startswith('Brakelight'): mat(m,(.6,0,0,1),.2,Emission_Color=(1,.02,.02,1),Emission_Strength=5)
        elif n.startswith('Dashboard'): mat(m,(.01,.01,.01,1),.4)
        elif n.startswith('Disc'): mat(m,(.4,.4,.4,1),.3,1)
        elif n.startswith('Brake'): mat(m,h('#c8501a'),.3,0,.6)
    cc=bpy.data.collections.new('CARS')
    for o in bpy.data.objects:
        if o.type=='MESH': cc.objects.link(o)
    # seamless room
    pts=[(-30,0)]+[(9+4*math.sin(a),4-4*math.cos(a)) for a in[i*math.pi/2/24 for i in range(25)]]+[(13,26)]
    vs=[];fs=[]
    for x in(-40,40): vs+=[(x,y,z) for y,z in pts]
    k=len(pts); fs=[(i,i+1,k+i+1,k+i) for i in range(k-1)]
    me=bpy.data.meshes.new('room'); me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; ro=bpy.data.objects.new('ROOM',me); s.collection.objects.link(ro); me.materials.append(new('RoomWall',(1,1,1,1),1)); me.materials.append(new('RoomFloor',(1,1,1,1),.3)); me.polygons[0].material_index=1
    piv=bpy.data.objects.new('ROOMPIV',None); s.collection.objects.link(piv); ro.parent=piv
    fm=bpy.data.materials['RoomFloor']
    for i,(x,z0,z1) in enumerate(((-7.4,.5,6.6),(-5.6,.3,5.2),(-3.9,.7,6.9),(-2.5,.3,4.6),(-1.0,.5,6.2),(.7,.3,5.4),(2.2,.6,6.8),(3.8,.3,4.9),(5.5,.5,6.4),(7.3,.3,5.6))):
        m=bpy.data.materials.new('Tube%d'%i); mat(m,(0,0,0,1),.5,Emission_Color=(.90,.95,1,1),Emission_Strength=7)
        bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.032,depth=z1-z0,location=(x,9.6,(z0+z1)/2)); o=bpy.context.object; o.name='TUBE%d'%i; o.data.materials.append(m); o.parent=piv
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    cam=bpy.data.objects.new('CAM',bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera=cam
    return s
def light(n,loc,to,sx,sy,e,col=(1,1,1)):
    l=bpy.data.objects.get(n)
    if not l: l=bpy.data.objects.new(n,bpy.data.lights.new(n,'AREA')); bpy.context.scene.collection.objects.link(l)
    d=l.data; d.shape='RECTANGLE'; d.size=sx; d.size_y=sy; d.energy=e; d.color=col; l.location=loc; l.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); l.visible_camera=False; l.visible_glossy=n not in('wall','floor')
    if n not in('wall','floor'):
        if not l.light_linking.receiver_collection: l.light_linking.receiver_collection=bpy.data.collections['CARS']
    return l
def paint(k):
    a,b,r,seat,mt=COL[k]
    for m in bpy.data.materials:
        if m.name.startswith('Paint 1'): mat(m,h(a),.32,mt,1)
        elif m.name.startswith('Paint 2'): mat(m,h(b),.2,0,1)
        elif m.name.startswith('Interior 3'): mat(m,h(seat),.42)
        elif m.name.startswith('Room'): mat(m,h(r),1 if 'Wall' in m.name else .2,Specular_IOR_Level=.0 if 'Wall' in m.name else .5)
    bg=bpy.context.scene.world.node_tree.nodes['Background']; c=h(r); bg.inputs[0].default_value=c; WORLD[0]=k
WORLD=['red']
def lights(mode='day',g=1):
    w={'white':.5}.get(WORLD[0],1)*g; bg=bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value=(.5,.56,.66,1)
    on={'off':0,'one':.34,'two':.67,'day':1}[mode]; bg.inputs[1].default_value=.012+.05*on*w
    for i in range(10):
        k=1 if on==1 else (i in(1,5,8)) if mode=='one' else (i in(1,3,5,6,8,9)) if mode=='two' else 0
        bpy.data.materials['Tube%d'%i].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=7*k
    light('top',(0,.2,4.6),(0,.2,0),2.0,6.5,480*w*on**2+.01)
    light('side',(6,-2.5,2.6),(0,-.2,.6),1.0,6,190*w*on**2+.01)
    light('front',(-3.2,-7.5,2.4),(0,-1,.6),3,1.4,130*w*on**2+.01)
    light('wall',(0,5,8),(0,12,2),12,2.5,760*on+.01)
    light('floor',(-1,-2,7),(0,0,0),5,5,190*on+2)
    light('rim',(-4.6,3.2,2.0),(0,0,.7),.3,6,(70+40*on)*w)
    light('rim2',(1.6,4.6,2.6),(0,0,.8),4.5,.3,(90+10*on)*w)
def shoot(name,cam,to,lens,w,hh,shift=(0,0),dof=None,spp=None,turn=0):
    s=bpy.context.scene; c=s.camera; c.location=cam; c.rotation_euler=(Vector(to)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); c.data.lens=lens; c.data.sensor_fit='HORIZONTAL'; c.data.shift_x,c.data.shift_y=shift
    c.data.dof.use_dof=bool(dof)
    if dof: c.data.dof.focus_distance=(Vector(to)-Vector(cam)).length; c.data.dof.aperture_fstop=dof
    # room faces the camera
    a=math.atan2(to[0]-cam[0],to[1]-cam[1]); bpy.data.objects['ROOMPIV'].rotation_euler=(0,0,-a)
    bpy.data.objects['CAR'].rotation_euler=(0,0,turn)
    s.render.resolution_x=w; s.render.resolution_y=hh
    if spp: s.cycles.samples=spp
    for o in bpy.data.objects:
        n=o
        while n and not n.name.startswith('BodyDoorR'): n=n.parent
        if n: o.hide_render=name.endswith('cabin')
        if o.name.startswith('BodyWindshield'): o.hide_render=name.endswith('cabin')
        if o.name.startswith('b') and o.data and o.name[0:2] in('b','b.'): o.hide_render=not name.endswith('paint')
    s.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True)
SHOTS={'hero':((-4.7,-8.4,1.0),(.02,-.15,.6),80,(0,-.1)),'side':((-12,-.2,1.0),(0,-.2,.6),78,(0,-.05)),'paint':((-1.9,-3.5,1.75),(-.35,-1.7,.75),60,(0,0)),'wheel':((-3.1,-2.4,.75),(-1.0,-1.45,.45),62,(0,0)),'glass':((-2.3,-3.4,1.5),(-.1,-.9,.95),62,(0,0)),'cabin':((-3.0,-.75,1.45),(.15,-.35,.62),46,(0,0)),'rear':((-3.6,7.0,1.5),(0,.7,.65),62,(0,-.05))}

def strip(names,out):
    pass
SHOTS.update({'paint':((-1.75,-4.0,1.3),(-.5,-2.02,.7),92,(0,-.02),3.2),'wheel':((-3.3,-2.7,.62),(-1.0,-1.42,.42),66,(0,0),4),'glass':((-1.9,-4.1,1.72),(-.12,-.95,1.0),70,(0,0),5),'front':((-2.7,-4.3,.85),(-.5,-2.2,.62),72,(0,0),4),'cabin':((-3.1,-.2,1.35),(0,-.42,.58),50,(0,0)),'side':((-12,-.25,1.0),(0,-.25,.6),84,(0,-.06))})
def beads(n=2600):
    s=bpy.context.scene; dg=bpy.context.evaluated_depsgraph_get(); random.seed(4); m=bpy.data.materials.new('Water'); mat(m,(1,1,1,1),0,0,0,Transmission_Weight=1,IOR=1.33)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=1); q=bpy.context.object; q.data.materials.append(m); [setattr(p,'use_smooth',True) for p in q.data.polygons]; me=q.data; bpy.data.objects.remove(q); c=bpy.data.collections.new('BEADS'); s.collection.children.link(c); pts=[]
    tries=0
    while len(pts)<n and tries<n*9:
        tries+=1; x=random.uniform(-1.05,.75); y=random.uniform(-2.4,-1.35); ok,loc,no,i,o,mw=s.ray_cast(dg,(x,y,3),(0,0,-1))
        if not ok or not o.name.startswith('BodyHood') or no.z<.25: continue
        r=.0022+.0085*random.random()**3
        if any((loc-a).length<(r+b)*1.02 for a,b in pts): continue
        pts.append((loc.copy(),r)); e=bpy.data.objects.new('b',me); e.location=loc-no*r*.12; e.rotation_mode='QUATERNION'; e.rotation_quaternion=no.to_track_quat('Z','Y'); e.scale=(r,r*random.uniform(.9,1.12),r*.5); e.parent=bpy.data.objects['CAR']; e.matrix_parent_inverse=bpy.data.objects['CAR'].matrix_world.inverted(); c.objects.link(e); bpy.data.collections['CARS'].objects.link(e); e.visible_shadow=False
    return c
def imgmat(name,base,ink,rough=.3,metal=0,coat=0,box=(.1,.45,.9,.55)):
    m=bpy.data.materials.new(name); p=mat(m,base,rough,metal,coat); nt=m.node_tree; N=nt.nodes.new; t=N('ShaderNodeTexImage'); t.image=bpy.data.images.load('/tmp/claude-0/s/562818171296/scratchpad/rc/mark.png',check_existing=True); t.image.colorspace_settings.name='Non-Color'; t.extension='CLIP'; mp=N('ShaderNodeMapping'); uv=N('ShaderNodeTexCoord'); mx=N('ShaderNodeMix'); mx.data_type='RGBA'
    x0,y0,x1,y1=box; mp.inputs['Scale'].default_value=(1/(x1-x0),1/(y1-y0),1); mp.inputs['Location'].default_value=(-x0/(x1-x0),-y0/(y1-y0),0)
    nt.links.new(uv.outputs['UV'],mp.inputs[0]); nt.links.new(mp.outputs[0],t.inputs[0]); nt.links.new(t.outputs[0],mx.inputs[0]); mx.inputs[6].default_value=base; mx.inputs[7].default_value=ink; nt.links.new(mx.outputs[2],p.inputs['Base Color']); return m
def slab(n,w,hh,d,m,loc,rot,bev=.05):
    me=bpy.data.meshes.new(n); r=.09*w if bev else 0; pts=[]
    for cx,cy,a in((w/2-r,hh/2-r,0),(-w/2+r,hh/2-r,90),(-w/2+r,-hh/2+r,180),(w/2-r,-hh/2+r,270)): pts+=[(cx+r*math.cos(math.radians(a+i*9)),cy+r*math.sin(math.radians(a+i*9))) for i in range(11)]
    k=len(pts); V=[(x,y,d/2) for x,y in pts]+[(x,y,-d/2) for x,y in pts]; F=[tuple(range(k)),tuple(range(2*k-1,k-1,-1))]+[(i,k+i,k+(i+1)%k,(i+1)%k) for i in range(k)]
    me.from_pydata(V,[],F); uv=me.uv_layers.new(); [setattr(uv.data[l],'uv',(me.vertices[me.loops[l].vertex_index].co.x/w+.5,me.vertices[me.loops[l].vertex_index].co.y/hh+.5)) for p in me.polygons for l in p.loop_indices]
    o=bpy.data.objects.new(n,me); me.materials.append(m); o.location=loc; o.rotation_euler=rot; bpy.context.scene.collection.objects.link(o); bpy.data.collections['CARS'].objects.link(o); b=o.modifiers.new('b','BEVEL'); b.width=d*.3; b.segments=3; return o
def lathe(n,prof,m,loc,rz=0):
    k=72; V=[(r*math.cos(2*math.pi*i/k),r*math.sin(2*math.pi*i/k),z) for r,z in prof for i in range(k)]; F=[(j*k+i,j*k+(i+1)%k,(j+1)*k+(i+1)%k,(j+1)*k+i) for j in range(len(prof)-1) for i in range(k)]
    me=bpy.data.meshes.new(n); me.from_pydata(V,[],F); [setattr(p,'use_smooth',True) for p in me.polygons]; uv=me.uv_layers.new(); z0=min(z for _,z in prof); z1=max(z for _,z in prof)
    for p in me.polygons:
        i=p.index%k
        for q,l in enumerate(p.loop_indices): uv.data[l].uv=((i+(q in(1,2)))/k,(me.vertices[me.loops[l].vertex_index].co.z-z0)/(z1-z0))
    o=bpy.data.objects.new(n,me); me.materials.append(m); o.location=loc; o.rotation_euler=(0,0,rz); bpy.context.scene.collection.objects.link(o); bpy.data.collections['CARS'].objects.link(o); return o
def props(k):
    for o in list(bpy.data.objects):
        if o.name.startswith('P_'): bpy.data.objects.remove(o)
    tone=h('#8a3a08'); ink=h('#f6ece2'); gold=(.05,.05,.055,1)
    bot=lambda R,H:[(0,0),(R*.94,0),(R,.02*H),(R,.74*H),(R*.9,.8*H),(R*.42,.84*H),(R*.42,.86*H)]; cap=lambda R,H:[(R*.5,.86*H),(R*.52,.862*H),(R*.52,.995*H),(R*.48,H),(0,H)]
    out=[]
    for i,(x,y,R,H,rz) in enumerate(((-.42,0,.2,1.0,.0),(.12,-.1,.15,.72,.0))):
        out+=[lathe('P_b%d'%i,bot(R,H),imgmat('P_b%d'%i,tone,ink,.22,0,1,(.63,.3,.87,.3+.24*(2*math.pi*R)/H*.06)),(x,y,0),rz),lathe('P_c%d'%i,cap(R,H),new('P_c%d'%i,gold,.25,0,1),(x,y,0))]
    cl=new('P_t',h('#b8480c'),.95,0,0,Sheen_Weight=.6)
    for i in range(3): o=slab('P_f%d'%i,.62,.46,.07,cl,(.62,-.12,.045+.078*i),(0,0,.12+i*.03)); o.modifiers['b'].width=.032; o.modifiers['b'].segments=6; [setattr(p,'use_smooth',True) for p in o.data.polygons]; out.append(o)
    card=slab('P_card',1.0,.63,.014,imgmat('P_card',(.012,.012,.013,1),(.9,.5,.28,1),.3,.6,.5,(.14,.44,.86,.44+.72*1.0/.63*.0875)),(4,0,.36),(math.radians(80),0,math.radians(-22))); out.append(card); return out
