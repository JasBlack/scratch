import os; HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
import sys,time
exec(open(HERE + 'room.py').read())
NOLIGHT=1; exec(open(G+'light.py').read())
import numpy as np
job,N,SPP=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])      # uv | sky | sun | psky | psun
ATLAS=['floor','back','wall','concrete','door','oak']; VERT=['zinc','white','black','red','green','leg']
sc.render.engine='CYCLES'; sc.cycles.samples=SPP; sc.cycles.max_bounces=10; sc.cycles.diffuse_bounces=8; sc.cycles.use_adaptive_sampling=False; sc.cycles.sample_clamp_indirect=6; sc.cycles.caustics_reflective=False
BL=G+'uv.blend.npz'
def uvs():
    for n in ('wall','concrete','floor'):
        b=bmesh.new(); b.from_mesh(O[n].data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-4); b.to_mesh(O[n].data); b.free()
uvs()
for n in ATLAS: O[n].data.uv_layers.new(name='lm')
if job=='uv':
    for o in O.values(): o.select_set(False)
    for n in ATLAS: O[n].select_set(True)
    bpy.context.view_layer.objects.active=O['floor']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(40),island_margin=0,correct_aspect=False,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    W=dict(floor=1.25,back=1.0,wall=1.0,concrete=.62,door=.8,oak=2.5)
    for n in ATLAS:
        me=O[n].data; l=me.uv_layers['lm'].data
        for p in me.polygons:
            k=W[n]*(.45 if p.center.x>X+T-.01 and n!='oak' else 1)
            for i in p.loop_indices: l[i].uv=l[i].uv*k
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,rotate_method='CARDINAL',scale=True,margin_method='FRACTION',margin=.003,shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    np.savez(BL,**{n:np.array([d.uv[:] for d in O[n].data.uv_layers['lm'].data]) for n in ATLAS})
    from PIL import Image,ImageDraw
    im=Image.new('RGB',(1024,1024)); d=ImageDraw.Draw(im); a=0
    for n,c in zip(ATLAS,['gray','white','cyan','brown','green','orange']):
        me=O[n].data; l=me.uv_layers['lm'].data
        for p in me.polygons: q=[tuple(l[i].uv) for i in p.loop_indices]; d.polygon([(u*1024,1024-v*1024) for u,v in q],fill=c,outline='black'); a+=abs(sum(q[i][0]*q[(i+1)%len(q)][1]-q[(i+1)%len(q)][0]*q[i][1] for i in range(len(q)))/2)
    im.save(G+'uv.png'); print('fill',a); sys.exit()
Z=np.load(BL)
for n in ATLAS: O[n].data.uv_layers['lm'].data.foreach_set('uv',Z[n].astype(np.float32).ravel())
kind=job.lstrip('pv'); lights(sky=1 if kind=='sky' else 0, sun=0 if kind=='sky' else 1)
if job[0]=='p':
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.type='PANO'; cam.panorama_type='EQUIRECTANGULAR'; co.location=(0,-4.8,1.7); co.rotation_euler=(pi/2,0,-pi/2); sc.cycles.use_denoising=True
    sc.render.resolution_x,sc.render.resolution_y=N,N//2; sc.render.image_settings.file_format='OPEN_EXR'; sc.view_settings.view_transform='Raw'; sc.render.filepath=G+job+'.exr'; bpy.ops.render.render(write_still=True); sys.exit()
for o in O.values(): o.select_set(False)
B_=sc.render.bake; B_.use_pass_color=False; B_.use_pass_indirect=True; B_.use_pass_direct=kind=='sky'; B_.margin=8; B_.use_clear=False
t=time.time()
if job[0]=='v':
    for n in VERT:
        a=O[n].data.color_attributes.new('Col','FLOAT_COLOR','CORNER'); O[n].data.color_attributes.active_color=a; O[n].select_set(True)
    bpy.context.view_layer.objects.active=O[VERT[0]]; B_.target='VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE')
    np.savez(G+job+'.npz',**{n:np.array([d.color[:3] for d in O[n].data.color_attributes['Col'].data]) for n in VERT}); print('baked',time.time()-t); sys.exit()
im=bpy.data.images.new('lm',N,N,float_buffer=True,alpha=True); im.generated_color=(0,0,0,0)
for n in ATLAS:
    nt=M[n].node_tree; q=nt.nodes.new('ShaderNodeTexImage'); q.image=im; nt.nodes.active=q; O[n].select_set(True)
bpy.context.view_layer.objects.active=O['floor']; bpy.ops.object.bake(type='DIFFUSE')
a=np.array(im.pixels[:],np.float32).reshape(N,N,4); np.save(G+job+'.npy',a.astype(np.float16)); print('baked',time.time()-t,a[...,:3].max(),a[...,3].mean())
