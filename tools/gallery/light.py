
# sky through the frosted glass, and the key light. The key passes the roof, as it does on the page
SUN=dict(az=-38, el=33, i=3.0)
def emit(n, col, s):
    nt=M[n].node_tree; nt.nodes.clear(); e=nt.nodes.new('ShaderNodeEmission'); o=nt.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value=(*col,1); e.inputs[1].default_value=s; nt.links.new(e.outputs[0],o.inputs[0]); return e
def lights(sky=1, sun=1):
    emit('glass',(.93,.98,1.0),SKYV*sky); emit('opal',(1,.93,.82),4*sky)
    if sun:
        a,e=math.radians(SUN['az']),math.radians(SUN['el']); d=Vector((sin(a)*cos(e),cos(a)*cos(e),sin(e))); L=bpy.data.lights.new('sun','SUN'); L.energy=SUN['i']*sun; L.angle=math.radians(4); L.color=(1,.955,.89); q=bpy.data.objects.new('sun',L); sc.collection.objects.link(q); q.rotation_euler=Vector((d.x,-d.z,d.y)).to_track_quat('Z','Y').to_euler(); 
    for n in O:
        if n not in ('oak','leg'): O[n].visible_shadow=False
SKYV=5.0
if 'NOLIGHT' not in globals(): lights()
