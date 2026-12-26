# python closeups.py <car glb> <prefix> <spp>: the close-ups on the Services pages of one real car, in white and in black paint.
import sys,os; S='/tmp/claude-0/s/562818171296/scratchpad/rc'
car,pre,spp=sys.argv[1:4]; sys.argv=['stage.py',car,pre,spp,'']
src=open(S+'/stage.py').read(); src=src[:src.index("if 'pic' in what")]; exec(src)
mode(True)
import random; from collections import defaultdict
# The camera places were found on the Punch (length, width, height); every other car scales them to its own body.
P0=(3.83,1.95,1.9); q=(W/P0[1],L/P0[0],H/P0[2]); at=lambda p:tuple(a*b for a,b in zip(p,q))
SCN={'paint':((-1.45,-4.0,1.75),(-.1,-1.62,.74),84),'front':((-3.6,-5.6,1.15),(0,-.35,.4),58),'wheel':((-4.3,-3.3,.8),(-.3,-1.3,.33),66),'glass':((-2.4,-5.2,1.9),(0,-.7,.72),66)}
if car=='maruti_swift_2024': SCN.update(paint=((-2.5,-6.0,1.7),(0,-.8,.55),62),glass=((-3.0,-5.4,2.3),(0,-.4,.5),54),wheel=((-5.2,-3.0,.9),(-.2,-.7,.5),54))  # this model's paint is a photo, soft when near
swapm=[m for m in nm if m.node_tree and any(n == tx for n in m.node_tree.nodes for tx,_ in swaps)]; own={m.name for m in list(paints)+swapm}
if car=='honda_city_rs':  # the trim's picture keeps a thin line of the maker's red paint along its edges
    for im in {n.image for m in nm if m.node_tree for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and not any(n==tx for tx,_ in swaps)}:
        a=np.empty(im.size[0]*im.size[1]*4,dtype=np.float32); im.pixels.foreach_get(a); a=a.reshape(-1,4); g=np.maximum(a[:,1],a[:,2]); red=a[:,0]-g>.04; print('REDLINE',im.name,round(float(red.mean()),3)); a[red,0]=g[red]; im.pixels.foreach_set(a.ravel()); im.update()
def water(T=2500):
    dg=bpy.context.evaluated_depsgraph_get(); random.seed(4); m=bpy.data.materials.new('Water'); mat(m,(1,1,1,1),0,0,0,Transmission_Weight=1,IOR=1.33)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=1); o_=bpy.context.object; o_.data.materials.append(m); [setattr(p_,'use_smooth',True) for p_ in o_.data.polygons]; me=o_.data; bpy.data.objects.remove(o_)
    grid=defaultdict(list); got=[]; n=0; made=[]
    while len(got)<T and n<T*10:
        n+=1; x=random.uniform(lo[0]+.1,hi[0]-.1); y0=random.uniform(lo[1]+.1,lo[1]+L*.32); ok,loc,no,i_,o,_=s.ray_cast(dg,Vector((x,y0,3)),Vector((0,0,-1)))
        if not ok or no.z<.35 or o.type!='MESH' or o.name=='ROOM': continue
        e_=o.evaluated_get(dg).data
        if i_>=len(e_.polygons) or not e_.materials: continue
        mt=e_.materials[e_.polygons[i_].material_index]
        if not mt or mt.name not in own: continue
        r=.0022+.0085*random.random()**3; c_=(int(loc.x/.03),int(loc.y/.03))
        if any((loc-a).length<(r+b)*1.05 for dx in(-1,0,1) for dy in(-1,0,1) for a,b in grid[(c_[0]+dx,c_[1]+dy)]): continue
        grid[c_].append((loc.copy(),r)); got.append((loc.copy(),no.copy(),r))
    for loc,no,r in got:
        e=bpy.data.objects.new('drop',me); e.location=loc-no*r*.12; e.rotation_mode='QUATERNION'; e.rotation_quaternion=no.to_track_quat('Z','Y'); e.scale=(r,r*random.uniform(.9,1.12),r*.5); s.collection.objects.link(e); cc.objects.link(e); e.visible_shadow=False; made.append(e)
    print('BEADS',len(got)); return made
w_,h_=int(780*K),int(700*K); tags=(('w',(1,1,1,1)),('b',(0,0,0,1)))[:int(os.environ.get('TAGS','2'))]
for v in os.environ.get('ONLY','front,wheel,glass,paint').split(','):
    c_,t_,ln=SCN[v]; wet=[]
    for tag,col in tags: paint_all(col,tag); shoot(f'{pre}_svc-{v}_{tag}',at(c_),at(t_),ln,w_,h_,(0,0),None,int(spp))
print('OK',pre,[round(x,2) for x in (L,W,H)])
