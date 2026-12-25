import sys; sys.argv=['x']; src=open('/work/cars/mix.py').read(); exec(src[:src.index("if __name__")])
for p in 'punch swift swift22 city creta seltos scorpio roxx innova'.split():
    a=load(f'/work/cars/stage/{p}_covered.exr'); a[...,3]=1
    i=bpy.data.images.new('t',a.shape[1],a.shape[0],alpha=True,float_buffer=True); i.pixels.foreach_set(a.ravel()); i.save_render(f'/work/cars/out/{p}-covered.png',scene=s); bpy.data.images.remove(i)
