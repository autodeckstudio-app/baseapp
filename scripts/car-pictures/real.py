# real cars in the AutoDeck studio: python real.py <car> <paint hex> <out> [w h spp lens dist height yaw]
import bpy,bmesh,sys; sys.path.insert(0,'/tmp/claude-0/s/562818171296/scratchpad/rc'); import studio; from studio import *
from mathutils import Matrix
car,hexc,out=sys.argv[1:4]; a=[float(x) for x in sys.argv[4:]]; w,hh,spp,lens,dist,hgt,yaw,sy,turn=(a+[600,420,24,55,8.5,1.35,32,-.02,0][len(a):])
HIDE={'hyundai_creta_2016':['Vert_cromado_0','Plane.045_Plate A_0','Plane.045_Plate']}
PAINT={'maruti_swift_2024':['BodyPaint'],'honda_city_rs':['BodyPaint'],'mahindra_scorpio':['BodyPaint'],'tata_punch':['BodyPaint'],'hyundai_creta_2016':['BODYY'],'kia_seltos_2021':[],'maruti_swift_2022':['BodyPaint']}
import os
CW,CR,GL,SO=[float(x) for x in os.environ.get('SOFT','.35,.22,.25,1').split(',')]
scene(int(spp)); 
for o in [o for o in bpy.data.objects if o.type=='MESH' and o.name!='ROOM' and not o.name.startswith('TUBE')]: bpy.data.objects.remove(o)
cc=bpy.data.collections['CARS']; had=set(bpy.data.objects); mats=set(bpy.data.materials)
bpy.ops.import_scene.gltf(filepath=f'{S_}/glb/{car}.glb' if (S_:='/tmp/claude-0/s/562818171296/scratchpad/rc') else '')
nw=[o for o in bpy.data.objects if o not in had]; nm=[m for m in bpy.data.materials if m not in mats]
for o in list(nw):
    if o.type!='MESH' or not any(m and m.name.startswith('AD_GroundMat') for m in o.data.materials): continue
    if len(o.data.materials)==1: nw.remove(o); bpy.data.objects.remove(o); continue
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if o.data.materials[f.material_index].name.startswith('AD_GroundMat')],context='FACES'); bm.to_mesh(o.data); bm.free()  # the ground is part of the car's own mesh
for o in list(nw):
    if any(o.name.startswith(x) for x in HIDE.get(car,[])): nw.remove(o); bpy.data.objects.remove(o)
ms=[o for o in nw if o.type=='MESH']
import bmesh
for o in ms:
    if car=='hyundai_creta_2016' and any(m and m.name=='BODYY' for m in o.data.materials):
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004/max(o.matrix_world.to_scale())); bm.to_mesh(o.data); bm.free()
        if o.data.has_custom_normals: bpy.context.view_layer.objects.active=o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
        [setattr(p,'use_smooth',True) for p in o.data.polygons]; o.data.set_sharp_from_angle(angle=math.radians(32)); w_=o.modifiers.new('wn','WEIGHTED_NORMAL'); w_.keep_sharp=True
bpy.context.view_layer.update()
print('MATS',[(m.name) for m in nm])
def bb():
    v=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]; return [min(p[i] for p in v) for i in range(3)],[max(p[i] for p in v) for i in range(3)]
piv=bpy.data.objects.new('REAL',None); bpy.context.scene.collection.objects.link(piv)
for o in nw:
    if o.parent is None: mw=o.matrix_world.copy(); o.parent=piv; o.matrix_world=mw
lo,hi=bb(); print('SIZE',[round(hi[i]-lo[i],2) for i in range(3)])
if hi[0]-lo[0]>hi[1]-lo[1]: piv.rotation_euler=(0,0,math.pi/2)
if car=='maruti_fronx': piv.rotation_euler=(0,0,piv.rotation_euler[2]+math.pi)
bpy.context.view_layer.update(); lo,hi=bb(); piv.location=(-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2]); 
for o in ms: cc.objects.link(o)
names=PAINT.get(car) or []
if car=='hyundai_creta_2016':
    import numpy as np
    bpy.context.view_layer.update(); W=[o for o in ms if any(m and m.name.split('.')[0] in('TiresDecal','Rims','Brake_Disc','Brake_Cap','Chrome_Black','Matte') for m in o.data.materials) or o.name.split('_')[0] in('Plane.046','Plane.050','Plane.051','Plane.052','Plane.053')]
    cen=lambda o:sum(((o.matrix_world@Vector(c)) for c in o.bound_box),Vector())/8
    T=[o for o in W if o.data.materials[0].name.startswith('TiresDecal')]
    for q in T:
        c=cen(q); P=np.array([(q.matrix_world@v.co)[:] for v in q.data.vertices]); w_,V_=np.linalg.eigh(np.cov((P-P.mean(0)).T)); ax=V_[:,0]; ax=ax*(1 if ax[0]>0 else -1); a_=math.atan2(ax[1],ax[0]); print('WHEEL',q.name,[round(x,2) for x in c],round(math.degrees(a_)))
        if abs(a_)>.03 and c.y<0:
            R=Matrix.Translation(c)@Matrix.Rotation(-a_,4,'Z')@Matrix.Translation(-c)
            for o in W:
                if (cen(o)-c).length<.35: o.matrix_world=R@o.matrix_world
    bpy.context.view_layer.update(); rub=new('RUB',(.013,.013,.014,1),.62)
    for q in T:
        P=np.array([(q.matrix_world@v.co)[:] for v in q.data.vertices]); mid=(P[:,0].max()+P[:,0].min())/2; two=np.ptp(P[:,0])>.8
        for G in ([P[P[:,0]>mid],P[P[:,0]<=mid]] if two else [P]):
            c=(G.max(0)+G.min(0))/2; r=np.hypot(G[:,1]-c[1],G[:,2]-c[2]); R0=r.max(); r0=np.percentile(r,2); w2=np.ptp(G[:,0])/2; print('TYRE',q.name,np.round(c,2),round(R0,3),round(r0,3),round(w2,3))
            r0=max(r0,R0*.6); pr=[(r0,-w2*.8),(r0+(R0-r0)*.35,-w2),(R0*.9,-w2*.98),(R0*.965,-w2*.9),(R0*.99,-w2*.72)]+[(R0*(1 if i%2 else .985),-w2*.7+w2*1.4*i/12) for i in range(13)]+[(R0*.99,w2*.72),(R0*.965,w2*.9),(R0*.9,w2*.98),(r0+(R0-r0)*.35,w2),(r0,w2*.8)]
            o=lathe('RT_'+q.name,pr,rub,(0,0,0)); o.rotation_euler=(0,math.pi/2,0); o.location=c; o.parent=piv; o.matrix_parent_inverse=piv.matrix_world.inverted()
        q.hide_render=True
    for m in nm:
        if m.name.startswith('TiresDecal'): mat(m,(.012,.012,.012,1),.6)

for m in nm:
    if any(m.name.startswith(n) for n in names): p=mat(m,h(hexc),.42,.3,CW); p.inputs['Coat Roughness'].default_value=CR
if car=='tata_punch':
    for m in nm:
        if m.name=='EXT_COLORBODY_2': mat(m,(.008,.008,.009,1),.3,0,.6); m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value=.12
        elif m.name=='EXT_WINDOW_GLASS': glass(m,.3); [setattr(n_.inputs['Roughness'],'default_value',.16) for n_ in m.node_tree.nodes if n_.type=='BSDF_GLOSSY']
        elif m.name=='EXT_DRL_LIGHT_GLOW': mat(m,(1,1,1,1),.3,Emission_Color=(1,.98,.95,1),Emission_Strength=5)
    import bmesh
    lo_,hi_=bb(); front=min
    for o in ms:
        if o.type!='MESH': continue
        bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); seen=set(); kill=[]; W_=piv.matrix_world.inverted() if False else None
        for v in bm.verts:
            if v.index in seen: continue
            st=[v]; isl=[]; seen.add(v.index)
            while st:
                a_=st.pop(); isl.append(a_)
                for e in a_.link_edges:
                    b_=e.other_vert(a_)
                    if b_.index not in seen: seen.add(b_.index); st.append(b_)
            P=[o.matrix_world@q.co for q in isl]; X=[p[0] for p in P]; Z=[p[2] for p in P]; Y=[p[1] for p in P]
            cx=(lo_[0]+hi_[0])/2; zz=(min(Z)-lo_[2])
            if min(X)>cx-.13 and max(X)<cx+.13 and .02<max(X)-min(X) and .72<zz<1.0 and max(Z)-lo_[2]<1.02 and min(Y)<lo_[1]+.3: kill+=isl; print('ISLE',o.name,o.data.materials[0].name,round(min(X)-cx,3),round(max(X)-cx,3),round(zz,2),round(max(Z)-lo_[2],2),round(min(Y)-lo_[1],2),len(isl))
        if kill: bmesh.ops.delete(bm,geom=kill,context='VERTS'); bm.to_mesh(o.data)
        bm.free()
studio.WORLD[0]='blue'
for m in bpy.data.materials:
    if m.name.startswith('RoomWall'): mat(m,h('#2a2c31'),1,Specular_IOR_Level=0)
    elif m.name.startswith('RoomFloor'): mat(m,h('#2a2c31'),.2)
lights('day'); [setattr(bpy.data.objects['TUBE%d'%i],'scale',(1,1,3)) or setattr(bpy.data.objects['TUBE%d'%i].location,'z',bpy.data.objects['TUBE%d'%i].location.z*3-.6) for i in range(10)]; [setattr(bpy.data.objects[n].data,'energy',bpy.data.objects[n].data.energy*k) for n,k in(('front',2.2),('side',1.4))]; 
if SO:
    for i in range(10):
        o=bpy.data.objects['TUBE%d'%i]; c_=bpy.data.collections.get('FLOORONLY') or bpy.data.collections.new('FLOORONLY')
        if 'ROOM' not in c_.objects: c_.objects.link(bpy.data.objects['ROOM'])
        o.light_linking.receiver_collection=c_
    light('top',(0,-.6,5.2),(0,0,.4),5.5,8,620); light('side',(6.5,-3.5,3.2),(0,-.4,.6),5,5,170); light('front',(-4.2,-7.5,3.4),(0,-.8,.6),6,4,330)
    light('rim',(-5,3.6,2.8),(0,0,.8),3,5,60); light('rim2',(1.6,4.6,3.2),(0,0,.8),5,2.4,60)
for m in nm:
    n=m.name.lower()
    if 'glass' in n or m.name in('Material.002','Material.003'):
        q=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
        if q: q.inputs['Roughness'].default_value=max(q.inputs['Roughness'].default_value,GL)
y=math.radians(yaw); cam=(-math.sin(y)*dist,-math.cos(y)*dist,hgt); H=hi[2]-lo[2]
shoot(out,cam,(float(os.environ.get('AIM','0'))*math.cos(y),-float(os.environ.get('AIM','0'))*math.sin(y),H*.47),lens,int(w),int(hh),(0,sy),None,int(spp)); print('OK',out)
