# The orange cover falls on this car and is pulled off. Every frame is stored as: the picture, and what belongs to the cover.
t0=time.time(); FR_=os.environ.get('FRAMES'); FRAMES=[int(x) for x in FR_.split(',')] if FR_ else [50]+list(range(54,93,2))
mode(True); dgc=s.collection; GREY=(.16,.16,.16,1); paint_all(GREY,'w')
if swaps: paint_all(GREY,'b')
V_=[];F_=[]
for o in ms:
    if o.hide_render: continue
    b_=len(V_); V_+=[o.matrix_world@v.co for v in o.data.vertices]; F_+=[[b_+i for i in p.vertices] for p in o.data.polygons]
# What the cover lies on: the height of the car from above, with gaps in the model closed. Cars built from open sheets let the cloth through.
from mathutils.bvhtree import BVHTree
tree=BVHTree.FromPolygons(V_,F_); st_=.04; gx=int((hi[0]-lo[0])/st_)+5; gy=int((hi[1]-lo[1])/st_)+5; ox,oy=lo[0]-2*st_,lo[1]-2*st_
Z_=np.zeros((gy,gx))
for j in range(gy):
    for i in range(gx):
        h_t=tree.ray_cast(Vector((ox+i*st_,oy+j*st_,6)),Vector((0,0,-1)))
        if h_t[0] is not None: Z_[j,i]=max(h_t[0].z,0)
pad=np.pad(Z_,8); Z_=closing(pad,5)[8:-8,8:-8]
vs_=[(ox+i*st_,oy+j*st_,Z_[j,i]) for j in range(gy) for i in range(gx)]
me2=bpy.data.meshes.new('px'); me2.from_pydata(vs_,[],[(j*gx+i,j*gx+i+1,(j+1)*gx+i+1,(j+1)*gx+i) for j in range(gy-1) for i in range(gx-1)])
px=bpy.data.objects.new('PROXY',me2); dgc.objects.link(px); px.hide_render=True
px.modifiers.new('c','COLLISION'); px.collision.thickness_outer=.05; px.collision.cloth_friction=4
fl=bpy.data.meshes.new('fl'); fl.from_pydata([(-14,-14,0),(14,-14,0),(14,14,0),(-14,14,0)],[],[(0,1,2,3)]); f_=bpy.data.objects.new('FLOOR',fl); dgc.objects.link(f_); f_.hide_render=True; f_.modifiers.new('c','COLLISION'); f_.collision.thickness_outer=.015; f_.collision.cloth_friction=12
SW,SL,Z0=W+2*H*.97,L+2*H*.95,H+.25; ny=76; nx=int(ny*SW/SL); yc=(lo[1]+hi[1])/2; ye=yc+SL/2
vs=[(-SW/2+SW*i/nx,yc-SL/2+SL*j/ny,Z0+.03*math.sin(i*.9)*math.cos(j*.7)) for j in range(ny+1) for i in range(nx+1)]
cm=bpy.data.meshes.new('cl'); cm.from_pydata(vs,[],[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]); [setattr(p,'use_smooth',True) for p in cm.polygons]
c_=bpy.data.objects.new('COVER',cm); dgc.objects.link(c_); bpy.data.collections['CARS'].objects.link(c_)
g_=c_.vertex_groups.new(name='pin'); g_.add([ny*(nx+1)+i for i in range(nx//2-7,nx//2+8)],1,'REPLACE')
h_=bpy.data.objects.new('HOOK',None); dgc.objects.link(h_); h_.location=(0,ye,Z0); bpy.context.view_layer.update()
hk=c_.modifiers.new('h','HOOK'); hk.object=h_; hk.vertex_group='pin'; hk.matrix_inverse=h_.matrix_world.inverted(); back=hi[1]
for fr,l_ in((1,(0,ye,Z0)),(22,(0,back+.42,.25)),(52,(0,back+.38,.2)),(66,(0,back+2.2,Z0+.1)),(80,(0,back+5.8,Z0+.5)),(96,(0,back+10,Z0+.2))): h_.location=l_; h_.keyframe_insert('location',frame=fr)
cl=c_.modifiers.new('cl','CLOTH'); q_=cl.settings; q_.quality=7; q_.mass=.25; q_.tension_stiffness=q_.compression_stiffness=18; q_.shear_stiffness=6; q_.bending_stiffness=.06; q_.air_damping=1.2; q_.vertex_group_mass='pin'; cl.collision_settings.collision_quality=3; cl.collision_settings.distance_min=.015; cl.collision_settings.use_self_collision=False; cl.point_cache.frame_end=96
sm=c_.modifiers.new('s','SUBSURF'); sm.levels=sm.render_levels=2; s.frame_end=96
silk=bpy.data.materials.new('Silk'); mat(silk,studio.h('#812504'),.62,0,0,Specular_IOR_Level=.22); cm.materials.append(silk)
SEEN=[o for o in bpy.data.objects if o.name=='ROOM' or o.name.startswith('TUBE')]; MB=s.cycles.max_bounces
def mask(name,cloth):
    for o in SEEN: o.visible_camera=False
    for o in ms: o.is_holdout=cloth
    c_.hide_render=not cloth; s.render.film_transparent=True; s.cycles.max_bounces=0; s.cycles.use_denoising=False
    shoot2(name,'hero',MW,MH,16)
    for o in SEEN: o.visible_camera=True
    for o in ms: o.is_holdout=False
    c_.hide_render=False; s.render.film_transparent=False; s.cycles.max_bounces=MB; s.cycles.use_denoising=True
FA,TS,HM=[float(x) for x in os.environ.get('TUNE','.3,40,1').split(',')]
for k_,v_ in((50,4),(54,FA)): px.collision.cloth_friction=v_; px.collision.keyframe_insert('cloth_friction',frame=k_)
for k_,v_ in((50,12),(54,1)): f_.collision.cloth_friction=v_; f_.collision.keyframe_insert('cloth_friction',frame=k_)
q_.tension_stiffness=TS; q_.compression_stiffness=TS
# The whole fall and pull is worked out first and each shape kept; the pictures are taken of those shapes, so taking one cannot change the next.
SHAPE={}
for f in range(1,max(FRAMES)+1):
    s.frame_set(f)
    if f in FRAMES:
        e_=c_.evaluated_get(bpy.context.evaluated_depsgraph_get()); m_=bpy.data.meshes.new_from_object(e_); [setattr(p,'use_smooth',True) for p in m_.polygons]; SHAPE[f]=m_
        co=np.array([v.co[:] for v in m_.vertices]); print('SIM',pre,f,'over car',round(float((co[:,1]<hi[1]).mean()),2),'front y',round(float(co[:,1].min()),2),'back',round(float(hi[1]),2),flush=True)
c_.modifiers.clear()
if os.environ.get('SIM'): sys.exit()
MW,MH=360,480; print('BUILT',pre,round(time.time()-t0,1),len(me2.vertices),flush=True)
mask(f'{pre}_cv_car',False); c_.hide_render=True; shoot2(f'{pre}_cv_bare','hero',MW,MH,int(spp)); c_.hide_render=False
for f in FRAMES:
        c_.data=SHAPE[f]; bpy.context.view_layer.update()
        shoot2(f'{pre}_cv{f}_f','hero',MW,MH,int(spp)); mask(f'{pre}_cv{f}_m',True)
        if f==50 and not FR_: shoot2(f'{pre}_covered','hero',780,1040,int(spp))
        print(pre,f,round(time.time()-t0,1),flush=True)
