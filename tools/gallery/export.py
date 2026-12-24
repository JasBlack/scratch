import os; HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
# denoise, mix sky and sun, write the light map (webp), the panorama (hdr) and the room (glb)
import sys,subprocess
sys.path.insert(0,HERE + 'pylib')
exec(open(HERE + 'room.py').read())
import numpy as np, json
from PIL import Image
import pyoidn
from scipy import ndimage as nd
KS,KI=float(sys.argv[1]),float(sys.argv[2]); OUT=HERE + '../../assets/'
def den(a,lm=True):
    f=np.ascontiguousarray(a[...,:3].astype(np.float32)); return pyoidn.denoise(f,hdr=True) if DN else f
DN=1
sky,sun=np.load(G+'sky.npy').astype(np.float32),np.load(G+'sun.npy').astype(np.float32); cov=sky[...,3]>.5
def fill(a):   # outside the pieces: the nearest colour, so nothing dark bleeds in
    i=nd.distance_transform_edt(~cov,return_distances=False,return_indices=True); return a[i[0],i[1]]
L=KS*den(fill(sky))+KI*den(fill(sun)); L=fill(L.clip(0,None)); N=L.shape[0]
print('light', np.percentile(L[cov],[1,10,50,90,99,100]).round(3))
S_=float(np.percentile(L[cov].max(-1),99.7)); e=(L/S_).clip(0,1)**.5; rng=np.random.default_rng(3); e=(e*255+rng.random((N,N,1))-.5).round().clip(0,255).astype(np.uint8)
Image.fromarray(e[::-1]).save(OUT+'tex/gallery_light.webp',quality=92,method=6)
Z=np.load(G+'uv.blend.npz')
for n in ('wall','concrete','floor'):
    b=bmesh.new(); b.from_mesh(O[n].data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-4); b.to_mesh(O[n].data); b.free()
vs,vi=np.load(G+'vsky.npz'),np.load(G+'vsun.npz')
for n,o in O.items():
    l=o.data.uv_layers.new(name='lm')
    if n in Z: l.data.foreach_set('uv',Z[n].astype(np.float32).ravel())
    if n in vs:
        v=(KS*vs[n]+KI*vi[n]).clip(0,None); me=o.data
        # one value per corner position and face normal: noise out by averaging a few neighbours along the surface
        co=np.array([me.vertices[q.vertex_index].co[:] for q in me.loops]); from scipy.spatial import cKDTree; no=np.array([q.vector[:] for q in me.corner_normals]) if hasattr(me,'corner_normals') else np.zeros_like(co)
        if n in('zinc','white','red'): t=cKDTree(np.hstack([co,no*.15])); d,i=t.query(np.hstack([co,no*.15]),k=24); w=np.exp(-(d/.10)**2)[...,None]; v=(v[i]*w).sum(1)/w.sum(1)
        a=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); c=np.ones((len(v),4),np.float32); c[:,:3]=(v/S_).clip(0,1)**.5; a.data.foreach_set('color',c.ravel()); me.color_attributes.active_color=a
P=[]
import hdrw_ as W
def exr(p): im=bpy.data.images.load(p); a=np.array(im.pixels[:],np.float32).reshape(im.size[1],im.size[0],-1)[::-1,:,:3]; return a
E=KS*exr(G+'psky.exr')+KI*exr(G+'psun.exr'); h,w,_=E.shape; W.write(OUT+'env/gallery.hdr',E.astype(np.float64))
print('scale',S_,'pano mean',E.mean((0,1)).round(3),'max',E.max(),'towards the back wall',E[int(h*.35):int(h*.6),int(w*.2):int(w*.3)].mean((0,1)).round(3))
for o in O.values(): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=G+'gallery_raw.glb',export_format='GLB',use_selection=True,export_yup=True,export_normals=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_animations=False,export_skins=False)
json.dump(S_,open(G+'scale.json','w'))
