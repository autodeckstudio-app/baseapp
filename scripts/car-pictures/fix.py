SCAN=('maruti_swift_2024','maruti_fronx','honda_city_rs')
def weld(o,d,ang,weight=50,flip=True):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=d/max(o.matrix_world.to_scale()))
    if flip: bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    if o.data.has_custom_normals: bpy.context.view_layer.objects.active=o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    [setattr(p,'use_smooth',True) for p in o.data.polygons]; o.data.set_sharp_from_angle(angle=math.radians(ang))
    [o.modifiers.remove(x) for x in list(o.modifiers) if x.type=='WEIGHTED_NORMAL']
    w_=o.modifiers.new('wn','WEIGHTED_NORMAL'); w_.keep_sharp=True; w_.weight=weight
def clear(m):
    q=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    if not q: return True   # glass() makes its own nodes
    a=q.inputs['Alpha']
    return (not a.links and a.default_value<.95) or q.inputs['Transmission Weight'].default_value>.3
WIN={'mahindra_thar_roxx':('Black_Tinted_Glass','Glass'),'honda_city':('Glass',),'maruti_fronx':('Translucent_Glass',)}
def FIX(f):
    see={m for m in nm if clear(m) or any(m.name.startswith(n) for n in WIN.get(car,()))}
    print('SEE',[m.name for m in see])
    win=bpy.data.materials.new('WINDOW'); mat(win,(.006,.0065,.008,1),.11,0,1); win.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value=.03
    n=0
    for o in ms:
        M=o.data.materials
        if any(m in see for m in M) and o.visible_get() and max((o.matrix_world@v.co).z for v in o.data.vertices)>H*.72:
            M.append(win); k=len(M)-1; mw=o.matrix_world
            for q in o.data.polygons:
                if M[q.material_index] in see and (mw@q.center).z>H*.52: q.material_index=k; n+=1
            if not any(m in see for m in [M[q.material_index] for q in o.data.polygons]): weld(o,.0008,40)
        if car not in SCAN and o.name!='ROUND' and any(m and m in paints for m in M): weld(o,.0006,{'toyota_innova_crysta':55,'maruti_swift_2022':50}.get(car,30))
    print('WINDOWFACES',n)
def loft(bm,mw,o_mat):
    # the rounded side of the Roxx bonnet came with teeth: take them away and lay one smooth quarter-round skin in their place
    inv=mw.inverted(); ZT=((-2.04,1.106),(-1.94,1.131),(-1.84,1.152),(-1.74,1.18),(-1.64,1.19),(-1.54,1.194),(-1.44,1.197),(-1.24,1.201),(-1.0,1.202),(-.79,1.202))
    top=lambda y:float(np.interp(y,[q[0] for q in ZT],[q[1] for q in ZT])); out=lambda y:.608+(y+2.04)*.163
    for sg in(-1,1):
        kill=[]
        for f_ in bm.faces:
            if o_mat(f_) and all(-2.05<p.y<-.78 and .474<p.x*sg<out(p.y)+.02 and 1.012<p.z<top(p.y)+.012 for p in(mw@v.co for v in f_.verts)): kill.append(f_)
        mi=kill[0].material_index if kill else 0; bmesh.ops.delete(bm,geom=kill,context='FACES'); rows=[]
        for y in np.linspace(-2.045,-.785,40):
            zt=top(y); xo=out(y); rows.append([bm.verts.new(inv@Vector((sg*(.474+(xo-.474)*math.cos(t)),y,1.008+(zt-1.008)*math.sin(t)))) for t in np.linspace(0,math.pi/2,18)])
        for r,q in zip(rows,rows[1:]):
            for i in range(17):
                f_=bm.faces.new((r[i],r[i+1],q[i+1],q[i])); f_.material_index=mi; f_.smooth=True
        print('LOFT',sg,len(kill))
def single():
    # some makers left every panel twice in the same place: half the light is lost between them
    seen=set(); n=0
    for o in ms:
        if o.name.startswith('ROUND'): continue
        mw=o.matrix_world; bm=bmesh.new(); bm.from_mesh(o.data); kill=[]
        for q in bm.faces:
            k=frozenset(tuple(round(v,4) for v in mw@p.co) for p in q.verts)
            if k in seen: kill.append(q)
            else: seen.add(k)
        if kill: bmesh.ops.delete(bm,geom=kill,context='FACES'); bm.to_mesh(o.data); n+=len(kill)
        bm.free()
    print('TWICE',n)
_FIX=FIX
def FIX(f):
    single(); _FIX(f)
    # one calm colour all over: matte clear coat, and a wide soft light from every side the camera sees
    for m in paints:
        p=m.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=.55; p.inputs['Metallic'].default_value=0; p.inputs['Specular IOR Level'].default_value=.3; p.inputs['Coat Weight'].default_value=.32; p.inputs['Coat Roughness'].default_value=.24
    for m in nm:   # nothing on the car is a mirror: small mirrors turn into specks in a small picture
        q=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
        if not q or m in paints: continue
        r=q.inputs['Roughness']; c_=q.inputs['Coat Roughness']
        if not r.links: r.default_value=max(r.default_value,.3)
        c_.default_value=max(c_.default_value,.2)
    w=bpy.data.materials['WINDOW'].node_tree.nodes['Principled BSDF']; w.inputs['Base Color'].default_value=(.012,.013,.016,1); w.inputs['Roughness'].default_value=.34; w.inputs['Coat Weight'].default_value=0; w.inputs['Specular IOR Level'].default_value=.35
    light('top',(0,-.4,6),(0,-.2,.4),9,9,370); light('front',(-3.4,-8.5,2.6),(0,-.6,.6),9,5,200); light('side',(7,-3,3),(0,-.2,.6),7,5,150); light('fill',(-8.5,.2,2.6),(0,.1,.6),9,5,265)
    bpy.data.objects['fill'].visible_glossy=False; bpy.data.objects['front'].visible_glossy=True
    if car=='honda_city':
        for m in nm:
            if m.name.startswith('Chrome'): mat(m,(.05,.05,.053,1),.3,.6)
            elif m.name.startswith('Material__79'): mat(m,(.2,.2,.21,1),.32,.9)
            elif m.name.startswith('Material.'): mat(m,(.014,.014,.015,1),.45)
            elif m.name.startswith('Lamp.'): mat(m,(.32,.32,.32,1),.5)
            elif m.name.startswith('lamp_'): mat(m,(.5,.5,.5,1),.4)
        red=bpy.data.materials.new('TAIL'); mat(red,(.25,.006,.008,1),.35)
        for o in ms:
            for i,m in enumerate(o.data.materials):
                if m and m.name.startswith('lamp_') and sum((o.matrix_world@v.co).y for v in o.data.vertices)>0: o.data.materials[i]=red
    if car=='tata_punch':
        for o in list(ms):
            for i,m in enumerate(o.data.materials):
                if m and m.name.startswith(('EXT_COLORBODY_1','EXT_BODY')): print('PM',o.name,m.name)
        for m in nm:
            q=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
            if q and not q.inputs['Base Color'].links:
                b=q.inputs['Base Color'].default_value
                if b[2]>b[0]*1.6 and b[2]>.05: print('BLUE',m.name,[round(x,2) for x in b[:3]]); mat(m,(.01,.01,.011,1),.5)
    if car=='mahindra_thar_roxx':
        for o in ms:
            if not any(m in paints for m in o.data.materials): continue
            bm=bmesh.new(); bm.from_mesh(o.data); mw=o.matrix_world; b0=len(bm.faces)
            fs=[f_ for f_ in bm.faces if o.data.materials[f_.material_index] in paints]
            es={e for f_ in fs for e in f_.edges}; vs={v for f_ in fs for v in f_.verts}
            o_mat=lambda f_:o.data.materials[f_.material_index] in paints; loft(bm,mw,o_mat); fs=[f_ for f_ in bm.faces if o.data.materials[f_.material_index] in paints]; es={e for f_ in fs for e in f_.edges}; vs={v for f_ in fs for v in f_.verts}
            bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(9),verts=list(vs),edges=list(es)); bmesh.ops.triangulate(bm,faces=[f_ for f_ in bm.faces if len(f_.verts)>4],ngon_method='BEAUTY'); print('ROXX',b0,len(bm.faces))
            bm.to_mesh(o.data); bm.free(); weld(o,.0006,24)
def arch(yc,zc,ri,ro,m,x0,name='ARCH',proud=.012):
    # a smooth round lip that follows the body, over a wheel opening that was cut with straight lines
    dg=bpy.context.evaluated_depsgraph_get()
    for sg in(-1,1):
        T=np.linspace(math.radians(-8),math.radians(188),73); X=[]
        for t in T:
            hs=[]
            for r in(ro+.01,ro+.03):
                ok,loc,*_=s.ray_cast(dg,Vector((sg*3,yc+r*math.cos(t),zc+r*math.sin(t))),Vector((-sg,0,0)))
                if ok and abs(loc.x)>x0-.14: hs.append(abs(loc.x))
            X.append(max(hs) if hs else np.nan)
        X=np.array(X); g=~np.isnan(X); X=np.interp(T,T[g],X[g]); X=np.convolve(np.pad(X,6,'edge'),np.ones(13)/13,'valid')
        pr=((ro+.004,-.012),(ro,.004),(ro-.012,proud),(ri+.012,proud),(ri+.002,proud-.006),(ri,-.004),(ri,-.09)); vs=[]; n_=len(pr)
        for t,x in zip(T,X): vs+=[(sg*(x+d),yc+r*math.cos(t),zc+r*math.sin(t)) for r,d in pr]
        fs=[(i*n_+j,(i+1)*n_+j,(i+1)*n_+j+1,i*n_+j+1) for i in range(len(T)-1) for j in range(n_-1)]
        me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); [setattr(q,'use_smooth',True) for q in me.polygons]
        me.materials.append(m); o=bpy.data.objects.new('ARCH',me); cc.objects.link(o); s.collection.objects.link(o); print('ARCH',sg,round(yc,2),X.round(2)[::9])
def box(name,loc,size,base,rough=.6):
    m=bpy.data.materials.new(name); mat(m,(*base,1),rough); bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name; o.scale=size; o.data.materials.append(m); cc.objects.link(o); return o
_FIX2=FIX
def FIX(f):
    _FIX2(f)
    if car=='toyota_innova_crysta': [arch(y,.35,.392,.45,paints[0],.88) for y in(-1.4625,1.385)]
    if car=='kia_seltos_2021':
        dk=bpy.data.materials.new('ARCHDARK'); mat(dk,(.016,.016,.017,1),.6); [arch(y,.345,.388,.45,dk,.88) for y in(-1.33,1.267)]
    if car=='maruti_swift_2022':
        w=bpy.data.materials['WINDOW']; [arch(y,.352,.4,.452,paints[0],.88,proud=.006) for y in(-1.118,1.317)]
        rd=bpy.data.materials['ROUND']
        for o in ms:
            nmz={m.name for m in o.data.materials if m}; mw=o.matrix_world
            if nmz&{'material_8','material_13'}:   # the old many-sided tyre and liner in front of the round tyre: out
                bm=bmesh.new(); bm.from_mesh(o.data); bad=[]
                for f in bm.faces:
                    c_=mw@f.calc_center_median()
                    if o.data.materials[f.material_index].name in('material_8','material_13') and abs(c_.x)>.70 and any(all(.205<math.hypot((mw@v.co).y-y0,(mw@v.co).z-.346)<.385 for v in f.verts) for y0 in(-1.118,1.317)): bad.append(f)
                    elif o.data.materials[f.material_index].name=='material_13' and abs(c_.x)>.62 and any(math.hypot(c_.y-y0,c_.z-.346)<.40 for y0 in(-1.118,1.317)): bad.append(f)
                if bad: print('OLDTYRE',o.name,len(bad)); bmesh.ops.delete(bm,geom=bad,context='FACES'); bm.to_mesh(o.data)
                bm.free()
            if 'material_8' in nmz:   # the black seam along the roof is crooked: it takes the colour of the roof
                k=None; nr=0
                for q in o.data.polygons:
                    c_=mw@q.center
                    if o.data.materials[q.material_index].name=='material_8' and c_.z>1.385 and abs(c_.x)>.3 and c_.y>-.75:
                        if k is None: o.data.materials.append(paints[0]); k=len(o.data.materials)-1
                        q.material_index=k; nr+=1
                if nr: print('ROOF',o.name,nr)
            if 'material_13' in nmz:   # a loose black sliver standing on the windscreen
                bm=bmesh.new(); bm.from_mesh(o.data); bad=[f for f in bm.faces if max((mw@v.co).z for v in f.verts)>1.04 and sum((mw@v.co).y for v in f.verts)/len(f.verts)<-.2]
                print('SLIVER',o.name,len(bad),[[round(x,2) for x in mw@f.calc_center_median()] for f in bad[:6]]); bmesh.ops.delete(bm,geom=bad,context='FACES'); bm.to_mesh(o.data); bm.free()
        for o in ms:
            for i,m in enumerate(o.data.materials):
                if m and m.name=='material_12': o.data.materials[i]=w; weld(o,.001,60)
        if os.environ.get('DBG'):
            import collections; cc_=collections.Counter(); 
            for o in ms:
                mw=o.matrix_world
                for q in o.data.polygons:
                    if o.data.materials[q.material_index] in paints: p=mw@q.center; cc_[(round(p.x,3),round(p.y,3),round(p.z,3))]+=1
            print('DUP',collections.Counter(cc_.values()))
            for m in paints: print('P',m.name,[(l.from_node.type,l.to_socket.name) for l in m.node_tree.links],[ (i.name,round(i.default_value,2)) for i in m.node_tree.nodes['Principled BSDF'].inputs if i.type=='VALUE' and i.default_value])
            for a in(H*.35,H*.45,H*.55):
                ok,loc,n,ix,o,_=s.ray_cast(bpy.context.evaluated_depsgraph_get(),Vector((-4,0,a)),Vector((1,0,0))); print('N',o.name,[round(v,2) for v in n],o.data.name, o.scale[:], o.visible_get(), [c.name for c in o.users_collection])
    if car=='hyundai_creta_2016':
        for o in ms:
            if not o.name.startswith('ROUND') and any(m and m.name.startswith('Plastico') for m in o.data.materials): weld(o,.001,40)
        [box('INSIDE',(0,.42,H*z),(W*w_,L*l_,H*h_),(.004,.004,.005),.9) for z,w_,l_,h_ in((.5,.66,.4,.2),(.76,.55,.34,.1),(.87,.44,.3,.14))]; box('INSIDE',(0,-.2,1.1),(W*.5,.3,.2),(.004,.004,.005),.9)
        for m in nm:
            if m.name.startswith('Plastico'): m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.75
        # the sill came as loose, crossing sheets: out with them, one straight strip instead
        for o in ms:
            if not any(m and m.name.startswith('Plastico') for m in o.data.materials): continue
            bm=bmesh.new(); bm.from_mesh(o.data); M=o.matrix_world
            bad=[f for f in bm.faces if o.data.materials[f.material_index] and o.data.materials[f.material_index].name.startswith('Plastico') and all(abs((M@v.co).y)<.86 and (M@v.co).z<.5 and abs((M@v.co).x)>.45 for v in f.verts)]
            print('SILLCUT',o.name,len(bad)); bmesh.ops.delete(bm,geom=bad,context='FACES'); bm.to_mesh(o.data); bm.free()
        bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); print('SIZE',round(W,3),round(L,3),round(H,3))
        # this body sits 4 degrees off its own axis, so the strip turns with it
        for sg in(-1,1):
            q=box('SILL',(.035+sg*.625,0,.385),(.2,1.5,.2),(.02,.02,.021),.7); q.rotation_euler[2]=-.075
            v=q.modifiers.new('b','BEVEL'); v.width=.03; v.segments=3
            bpy.context.view_layer.update()
    if car=='maruti_fronx': box('PLATE',(0,-1.99,.51),(.5,.03,.16),(.32,.32,.32),.5)
    if 0:
        dg=bpy.context.evaluated_depsgraph_get(); zs=[]
        for z in np.arange(.2,.75,.02):
            ok,loc,n,ix,o,_=s.ray_cast(dg,Vector((0,-6,z)),Vector((0,1,0))); zs.append((round(z,2),round(loc.y,3)))
        print('FRONT',zs)
