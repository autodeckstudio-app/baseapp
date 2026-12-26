# python stage.py <car glb> <prefix> <spp> <what,..>: the customer app's studio scenes of one real car.
# hero, side: lit and dark, each in white and in black paint (any colour is mixed later). cover: the orange cover coming off.
import sys,os; S='/tmp/claude-0/s/562818171296/scratchpad/rc'
car,pre,spp,what=sys.argv[1:5]; K=float(os.environ.get('K','1')); sys.argv=['render.py',car,pre,spp,'']
src=open(S+'/render.py').read(); src=src[:src.index("V={'three'")]; exec(src)
from bpy_extras.object_utils import world_to_camera_view as wv
import json,time
room.visible_camera=True
for i in range(10): bpy.data.objects['TUBE%d'%i].visible_camera=True
s.render.film_transparent=False
def paint_all(c,tag):
    for m in paints: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=c
    for tx,ims in swaps: tx.image=ims[0 if tag=='w' else 1]
BASE={o.name:(o.data.energy) for o in bpy.data.objects if o.type=='LIGHT'}; BG=s.world.node_tree.nodes['Background'].inputs[1].default_value
def mode(on):
    for n,e in BASE.items():
        if n in bpy.data.objects: bpy.data.objects[n].data.energy=e if on else {'rim':80,'rim2':55,'fill':16}.get(n,.6 if n in('top','side','front') else 0)
    s.world.node_tree.nodes['Background'].inputs[1].default_value=BG if on else .008
    for i in range(10): bpy.data.materials['Tube%d'%i].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=7 if on else 0
bpy.context.view_layer.update()
PT=[o.matrix_world@v.co for o in ms for v in list(o.data.vertices)[::max(1,len(o.data.vertices)//400)]]
def frame(cam,w,h,wide,ground,lens=80):
    """Camera that shows the whole car `wide` of the frame, centred, its tyres on the line `ground` from the top."""
    c=s.camera; s.render.resolution_x=w; s.render.resolution_y=h; c.data.sensor_fit='HORIZONTAL'; sx=sy=0; to=(0,0,H*.45)
    for _ in range(6):
        c.location=cam; c.rotation_euler=(Vector(to)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); c.data.lens=lens; c.data.shift_x=sx; c.data.shift_y=sy; bpy.context.view_layer.update()
        q=[wv(s,c,p) for p in PT]; X=[a.x for a in q]; Y=[1-a.y for a in q]
        lens*=wide/(max(X)-min(X)); sx+=(max(X)+min(X))/2-.5; sy+=(ground-max(Y))*h/w
    return cam,to,lens,(sx,sy),[round(min(X),3),round(min(Y),3),round(max(X),3),round(max(Y),3)]
studio.OUT=S+'/stage/'; os.makedirs(studio.OUT,exist_ok=True); k=lambda v:int(v*K)
SC={'hero':((-4.7,-8.4,1.15),780,1040,.86,.565),'side':((-14,0,1.0),780,860,.9,.56)}
FR={n:frame(c,w,h,wd,g) for n,(c,w,h,wd,g) in SC.items()}
def shoot2(name,n,w,h,spp): c=FR[n]; shoot(name,c[0],c[1],c[2],k(w),k(h),c[3],None,int(spp))
if 'pic' in what:
    for n,(c,w,h,_,_) in SC.items():
        for m in('lit','dark'):
            mode(m=='lit')
            for tag,col in(('w',(1,1,1,1)),('b',(0,0,0,1))): paint_all(col,tag); shoot2(f'{pre}_{n}-{m}_{tag}',n,w,h,int(spp) if m=='lit' else int(spp)*.75)
    c=FR['hero']; s.camera.location=c[0]; s.camera.rotation_euler=(Vector(c[1])-Vector(c[0])).to_track_quat('-Z','Y').to_euler(); s.camera.data.lens=c[2]; s.camera.data.shift_x,s.camera.data.shift_y=c[3]; s.render.resolution_x=780; s.render.resolution_y=1040; bpy.context.view_layer.update()
    T={'cabin':(-W/2,.25,H*.76),'glass':(-.05,-L*.17,H*.78),'engine':(.25,-L*.36,H*.57),'paint':(-W/2*.98,-L*.1,H*.45),'wheels':(-W/2,-L*.31,H*.2)}
    json.dump({'box':c[4],**{a:[round(wv(s,s.camera,Vector(p)).x*100,1),round(100-wv(s,s.camera,Vector(p)).y*100,1)] for a,p in T.items()}},open(f'{studio.OUT}{pre}.json','w'))
if 'cover' in what:
    exec(open(S+'/cover.py').read())
print('OK',pre,FR['hero'][4],FR['side'][4])
