# python render.py <car> <prefix> <spp> <view,view..> : each view twice (white, black paint) as linear EXR; any colour is mixed afterwards
import sys,os; S='/tmp/claude-0/s/562818171296/scratchpad/rc'
car,pre,spp,views=sys.argv[1:5]; sys.argv=['real.py',car,'#ffffff','x','480','300',spp]
os.environ.setdefault('SOFT','.5,.13,.18,1')
src=open(S+'/real.py').read(); src=src[:src.index('y=math.radians(yaw)')]
src=src.replace("'kia_seltos_2021':[]","'kia_seltos_2021':os.environ.get('PN','').split(',') if os.environ.get('PN') else []")
exec(src)
extra=os.environ.get('PN'); 
if extra: names=extra.split(',')
s=bpy.context.scene; s.render.film_transparent=True; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='16'; s.render.image_settings.color_mode='RGBA'
room=bpy.data.objects['ROOM']; room.visible_camera=False
for i in range(10): bpy.data.objects['TUBE%d'%i].visible_camera=False
bpy.context.view_layer.update(); lo,hi=bb(); H=hi[2]-lo[2]; L=hi[1]-lo[1]; W=hi[0]-lo[0]; print('DIM',car,round(L,2),round(W,2),round(H,2))
paints=[m for m in nm if any(m.name.startswith(n) for n in names)]; 
import numpy as np
swaps=[]
def lin(a): return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def closing(g,n):
    from numpy.lib.stride_tricks import sliding_window_view as W
    f=lambda x,op:op(op(W(np.pad(x,((n,n),(0,0)),'edge'),2*n+1,0),-1) if 0 else op(W(np.pad(op(W(np.pad(x,((n,n),(0,0)),'edge'),2*n+1,0),axis=-1),((0,0),(n,n)),'edge'),2*n+1,1),axis=-1),axis=None) if 0 else None
    mx=lambda x,op:op(W(np.pad(op(W(np.pad(x,((n,n),(0,0)),'edge'),2*n+1,0),axis=-1),((0,0),(n,n)),'edge'),2*n+1,1),axis=-1)
    return mx(mx(g,np.max),np.min)
TH=.04 if car=='maruti_swift_2022' else .12
if car in('maruti_swift_2024','honda_city_rs'):
    done={}
    for m in nm:
        q=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
        if not q or not q.inputs['Base Color'].links: continue
        st=[q.inputs['Base Color'].links[0].from_node]; tx=None
        while st:
            k_=st.pop()
            if k_.type=='TEX_IMAGE': tx=k_; break
            st+=[l.from_node for i in k_.inputs for l in i.links]
        if not tx: continue
        im=tx.image; W0,H0=im.size
        if im.name not in done:
            a=np.empty(W0*H0*4,dtype=np.float32); im.pixels.foreach_get(a); a=lin(a.reshape(H0,W0,4)[:,:,:3]); g=np.maximum(a[...,1],a[...,2]); rho=np.clip(a[...,0]-g,0,None); red=(rho>TH).mean(); print('RED',m.name,round(float(red),2))
            if red<(.05 if car.startswith('maruti') else .3): done[im.name]=None; continue
            if car=='maruti_swift_2024':
                gy=a.min(-1)
                for x,y,r in((95,183,17),(152,88,18),(503,312,13),(510,390,13),(583,440,15)):
                    yy=H0-1-y; sl=(slice(yy-r,yy+r),slice(x-r,x+r)); c_=closing(gy[sl],5); hit=(c_>.55)&(gy[sl]<.5)&(rho[sl]<.12); t_=a[sl]; t_[hit]=.75; a[sl]=t_
                g=np.maximum(a[...,1],a[...,2]); rho=np.clip(a[...,0]-g,0,None)
            ref=np.percentile(rho[rho>TH],70); sh=np.clip(rho/ref,0,1.15); base=np.where(rho[...,None]>.02,np.minimum(a[...,1],a[...,2])[...,None]*np.clip(1-sh,0,1)[...,None],a); ims=[]
            for tag,v in(('w',base+sh[...,None]),('b',base)):
                n_=bpy.data.images.new(im.name+tag,W0,H0,float_buffer=True); n_.colorspace_settings.name='Non-Color'; z=np.ones((H0,W0,4),dtype=np.float32); z[...,:3]=np.clip(v,0,1); n_.pixels.foreach_set(z.ravel()); n_.pack(); ims.append(n_)
            done[im.name]=ims
        if done[im.name]:
            swaps.append((tx,done[im.name]))
            for k_,v_ in(('Metallic',.2),('Roughness',.42),('Coat Weight',.5),('Coat Roughness',.13)):
                for l in list(q.inputs[k_].links): m.node_tree.links.remove(l)
                q.inputs[k_].default_value=v_
print('SWAPS',len(swaps))
if car in('tata_punch','mahindra_scorpio','toyota_innova_crysta'):
    for o in ms:
        if any(m and m.name.startswith(('BodyPaint','Attitude_Black_pbr_shader53')) for m in o.data.materials):
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0006/max(o.matrix_world.to_scale())); bm.to_mesh(o.data); bm.free()
            if o.data.has_custom_normals: bpy.context.view_layer.objects.active=o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
            [setattr(p,'use_smooth',True) for p in o.data.polygons]; o.data.set_sharp_from_angle(angle=math.radians(28)); w_=o.modifiers.new('wn','WEIGHTED_NORMAL'); w_.keep_sharp=True; w_.weight=80

BY={'honda_city':{'paint':['BodyPaint'],'glass':['Glass'],'tyre':['Tyre'],'dark':['Black','Carbon'],'chrome':['Chrome','Brakes']},
'mahindra_thar_roxx':{'paint':['BodyPaint'],'glass':['Black_Tinted_Glass','Glass'],'dark':['Color_M07','Color_M08','Color_M06','Color_M05'],'chrome':['Silver','Color_M04']},
'maruti_fronx':{'paint':['Color_M00'],'glass':['Translucent_Glass_Gray'],'dark':['Color_M07','Color_M08','auto_23','dashboard_7','dashboard_8','interior_2','seats_5','bump_front_ok_8'],'chrome':['power_4','chassis_10']},'tata_harrier':{'paint':['BodyPaint']},'maruti_alto':{'paint':['BodyPaint']},'toyota_innova_crysta':{'paint':['Attitude_Black_pbr_shader53'],'tyre':['Attitude_Black_pbr_shader70','Attitude_Black_pbr_shader71','Attitude_Black_pbr_shader72']},'mahindra_xuv7xo':{'paint':['BodyPaint']},'maruti_swift_2022':{'paint':['material_16']}}
for kind,ns in BY.get(car,{}).items():
    for m in nm:
        if any(m.name.startswith(n) for n in ns):
            if kind=='paint': mat(m,(1,1,1,1),.42,.3,CW); m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value=CR; m in paints or paints.append(m)
            elif kind=='glass': mat(m,(.012,.013,.015,1),.55 if car=='maruti_fronx' else .08,0,0 if car=='maruti_fronx' else 1)
            elif kind=='tyre': mat(m,(.014,.014,.015,1),.6)
            elif kind=='dark': mat(m,(.016,.016,.017,1),.38)
            else: mat(m,(.6,.6,.61,1),.22,1)
if car=='kia_seltos_2021':
    for m in paints: mat(m,(1,1,1,1),.42,.3,CW); m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value=CR
if car=='mahindra_thar_roxx':  # the maker's name is modelled on the plate: cover it with a blank one
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-2.2,.595)); o=bpy.context.object; o.name='PLATE'; o.scale=(.46,.05,.115); m=bpy.data.materials.new('PLATE'); m.use_nodes=True; mat(m,(.78,.78,.78,1),.45); o.data.materials.append(m)
if car=='toyota_innova_crysta':  # the lips of the wheel arches carry the black of the trim in torn patches: give them the paint
    pm=next(m for m in nm if m.name.startswith('Attitude_Black_pbr_shader53'))
    for o in ms:
        if not any(m and m.name=='Attitude_Black_pbr_shader55' for m in o.data.materials): continue
        o.data.materials.append(pm); k_=len(o.data.materials)-1; n_=0; mw=o.matrix_world
        for q_ in o.data.polygons:
            c_=mw@q_.center
            if abs(c_.x)>.8 and any(math.hypot(c_.y-y0,c_.z-.337)<.56 for y0 in(-1.4625,1.385)): q_.material_index=k_; n_+=1
        print('LIPS',o.name,n_)
print('PAINTS',[m.name for m in paints],'ALL',[m.name for m in nm])
# Cars whose tyres are many-sided: a round tyre of the same size around the same wheel. (front axle, rear axle, radius, outer side, width)
RND={'toyota_innova_crysta':(-1.4625,1.385,.337,.872,.222),'maruti_swift_2022':(-1.118,1.317,.346,.846,.19),'kia_seltos_2021':(-1.33,1.267,.334,.872,.226)}
if car in RND:
    yf,yr,R_,xo,wd=RND[car]; pr=[(.655 if car=='maruti_swift_2022' else .72,.004),(.9,0),(.965,.012),(.99,.03),(1,.055),(1,wd-.055),(.99,wd-.03),(.965,wd-.012),(.9,wd),(.72,wd)]; N_=96
    tm=bpy.data.materials.new('ROUND'); tm.use_nodes=True; mat(tm,(.014,.014,.015,1),.62)
    for sx_ in(-1,1):
        for y0 in(yf,yr):
            vs=[(sx_*(xo-dx),y0+R_*r*math.cos(2*math.pi*i/N_),R_+R_*r*math.sin(2*math.pi*i/N_)) for i in range(N_) for r,dx in pr]; n_=len(pr)
            fs=[(i*n_+j,((i+1)%N_)*n_+j,((i+1)%N_)*n_+(j+1)%n_,i*n_+(j+1)%n_) for i in range(N_) for j in range(n_)]
            me_=bpy.data.meshes.new('ROUND'); me_.from_pydata(vs,[],fs); me_.validate(); bm=bmesh.new(); bm.from_mesh(me_); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me_); bm.free()
            [setattr(q_,'use_smooth',True) for q_ in me_.polygons]; me_.materials.append(tm); o=bpy.data.objects.new('ROUND',me_); cc.objects.link(o); s.collection.objects.link(o); ms.append(o)
exec(open(S+'/fix.py').read()); FIX('x')
V={'three':((-4.7,-8.4,1.15),(0,-.1,H*.47),62,760,440,(0,0)),'side':((-14,0,.95),(0,0,H*.5),86,840,330,(0,0)),'top':((0,0,14),(0,0,0),84,330,660,(0,0))}

if os.environ.get('RAY'):
    dg=bpy.context.evaluated_depsgraph_get(); hit={}
    for zz in np.arange(.4,.95,.03):
        for xx in np.arange(-.36,.37,.03):
            ok,loc,n,i,o,_=s.ray_cast(dg,Vector((xx,-6,zz)),Vector((0,1,0)))
            if ok: k_=(o.name,o.data.materials[o.data.polygons[i].material_index].name); hit.setdefault(k_,[]).append((round(xx,2),round(loc.y,3),round(zz,2)))
    for k_,v_ in hit.items(): a_=np.array(v_); print('RAY',k_,len(v_),a_.min(0),a_.max(0))
    sys.exit()
import numpy as np
for v in views.split(','):
    cam,to,lens,w_,h_,sh=V[v]
    for tag,c in(('w',(1,1,1,1)),('b',(0,0,0,1))):
        for m in paints:
            p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=c
        for tx,ims in swaps: tx.image=ims[0 if tag=='w' else 1]
        s.camera.data.sensor_fit='AUTO'
        k=float(os.environ.get('K','1')); studio.OUT=S+'/fleet/'
        shoot(f'{pre}_{v}_{tag}',cam,to,lens,int(w_*k),int(h_*k),sh,None,int(spp))
print('OK',car)
