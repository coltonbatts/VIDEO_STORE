"""Build an editable video object and animate it. Run via mix.py."""
import bpy, sys, math, json
from pathlib import Path
from mathutils import Vector

folder, movie = map(Path, sys.argv[sys.argv.index("--")+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = 5
s.cycles.use_denoising = True
s.render.film_transparent = True
s.render.resolution_x, s.render.resolution_y = 576, 384
s.render.resolution_percentage = 100
s.render.fps = 24
settings = json.loads((folder/'sources.json').read_text())['settings']
asset = settings.get('asset','Receiver')
portal = asset == 'Portal'
effect = settings.get('effect', 50)/100
s.frame_end = settings['seconds']*24 if settings else 73
s.render.image_settings.color_mode = 'RGBA'
s.render.filepath = str(folder/'passes'/'tv-')
s.world = bpy.data.worlds.new('Dusk')
s.world.color = (.16,.23,.37)
bpy.ops.object.camera_add(location=(0,0,12))
s.camera = bpy.context.object
s.camera.data.type = 'ORTHO'
s.camera.data.ortho_scale = 12
bpy.ops.object.empty_add()
rig = bpy.context.object
rig.name = asset
def material(name, color, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color,1)
    m.metallic, m.roughness = metal, .32
    return m

shell = material('Ivory plastic', (.63,.54,.39))
black = material('Charcoal', (.016,.018,.019))
steel = material('Chrome', (.55,.55,.54), .8)
def part(name, loc, size, mat, bevel=0, dial=False):
    if dial:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, location=loc)
    else:
        bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.name, o.parent, o.dimensions = name, rig, size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new('Rounded edges','BEVEL')
        mod.width, mod.segments = bevel, 5
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    o.data.materials.append(mat)
    return o

if portal:
    gold = material('Brass', (.84,.49,.13), .74)
    part('Outer moulding',(0,0,.77),(3.2,2.25,.28),gold,.09)
    part('Inset',(0,0,.9),(3.01,2.06,.08),black,.035)
    part('Lip',(0,0,.96),(2.87,1.94,.08),gold,.03)
elif asset in ('Receiver','Feedback'):
    part('Case',(0,0,0),(3.2,2.04,1.65),shell,.15)
    part('Face',(0,0,.82),(3,1.84,.14),black,.06)
    part('Trim',(-.29,0,.9),(2.32,1.73,.1),steel,.048)
    part('Bezel',(-.29,0,.95),(2.26,1.67,.12),black,.055)
    for y in (.54,.09):
        part('Tuner',(1.13,y,.96),(.39,.39,.16),steel,.03,True)
        part('Grip',(1.13,y,1.06),(.075,.32,.07),black,.02).rotation_euler.z = y*4
    for i in range(9):
        part('Speaker',(1.13,-.23-i*.07,.9),(.45,.022,.02),shell)
    for sign in (-1,1):
        part('Foot',(sign*1.21,-1.06,0),(.36,.15,1),black,.04)
        part('Aerial',(sign*.52,1.51,-.38),(.032,1.46,.032),steel).rotation_euler.z = -sign*.72

m = material('Broadcast',(1,1,1))
m.use_nodes = True
tree = m.node_tree
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(str(movie))
tex.image_user.frame_duration = s.frame_end
tex.image_user.use_auto_refresh = True
emit = tree.nodes.new('ShaderNodeEmission')
emit.inputs['Strength'].default_value = 1.65
tree.links.new(tex.outputs[0],emit.inputs[0])
tree.links.new(emit.outputs[0],tree.nodes.get('Material Output').inputs[0])
def panel(parent, loc, scale, uv=(0,1)):
    bpy.ops.mesh.primitive_plane_add(location=loc)
    screen = bpy.context.object
    screen.name, screen.parent, screen.scale = 'Picture', parent, (*scale,1)
    screen.data.materials.append(m)
    for loop in screen.data.uv_layers.active.data:
        loop.uv.y = uv[0]+loop.uv.y*(uv[1]-uv[0])
    return screen


def oscillate(obj, prop, base, amplitude, phase=0):
    for frame in range(1,s.frame_end+1):
        angle = 2*math.pi*(frame-1)/s.frame_end if settings['motion'] != 'Still' else 0
        getattr(obj,prop)[1] = base+amplitude*math.sin(angle+phase)
        obj.keyframe_insert(data_path=prop,index=1,frame=frame)


if portal:
    panel(rig,(0,0,1.015),(1.38,.92))
elif asset in ('Receiver','Feedback'):
    panel(rig,(-.29,0,1.015),(1.045,.705))
    if asset == 'Feedback':
        # Linked copies nest in the previous set, retaining live moving pictures.
        original = list(rig.children)
        parent = rig
        for i in range(1+int(3*effect+.5)):
            bpy.ops.object.empty_add(location=(-.29,0,1.46))
            inner = bpy.context.object
            inner.parent, inner.scale = parent, (.49,)*3
            inner.name = 'Echo '+str(i+1)
            for child in original:
                if child.name.startswith(('Foot','Aerial')):
                    continue
                copy = child.copy()
                bpy.context.collection.objects.link(copy)
                copy.parent = inner
            oscillate(inner,'rotation_euler',0,.17,i*1.2)
            parent = inner
elif asset == 'Mercury':
    # A mirrored moving image on a corrugated silver membrane.
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=80,y_subdivisions=56)
    sheet = bpy.context.object
    sheet.parent, sheet.name = rig, 'Quicksilver'
    for v in sheet.data.vertices:
        x,y,_ = v.co
        v.co = (1.52*x*(1-.16*y*y+.05*math.sin(6*y)),
                1.1*y*(1-.17*x*x+.05*math.cos(7*x)),0)
    for uv in sheet.data.uv_layers.active.data:
        uv.uv.x = 1-uv.uv.x
    sheet.shape_key_add(name='Flat')
    for i in range(2):
        key = sheet.shape_key_add(name='Ripple '+str(i))
        key.slider_min = -1
        for v in key.data:
            x,y,_ = v.co
            a = 8*math.hypot(x-.28,y+.15)+i*math.pi/2
            v.co.z += (.02+.09*effect)*math.cos(a)
            v.co.x += .14*effect*math.sin(a)
            v.co.y += .09*effect*math.cos(a)
        for frame in range(1,s.frame_end+1):
            t = (frame-1)/s.frame_end if settings['motion']!='Still' else 0
            key.value = math.cos(2*math.pi*t+i*math.pi/2)
            key.keyframe_insert(data_path='value',frame=frame)
    for f in sheet.data.polygons:
        f.use_smooth = True
    sheet.data.materials.append(m)
    sheet.data.materials.append(steel)
    solid = sheet.modifiers.new('Silver edge','SOLIDIFY')
    solid.thickness, solid.material_offset = .13,1
    rim = sheet.modifiers.new('Liquid lip','BEVEL')
    rim.width, rim.segments, rim.material = .06,4,1
    bsdf = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    bsdf.inputs['Metallic'].default_value = 1
    bsdf.inputs['Roughness'].default_value = .16
    mix = tree.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value = .35
    tree.links.new(emit.outputs[0],mix.inputs[1])
    tree.links.new(bsdf.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],tree.nodes.get('Material Output').inputs[0])
elif asset == 'Atrium':
    concrete = material('Travertine',(.65,.60,.52))
    part('Lift shaft',(-.42,0,-.48),(.59,3.14,.68),concrete,.04)
    for i in range(3):
        x,y = (-1)**i*(.08+.38*effect),(i-1)*.94
        part('Cantilever',(x,y-.42,0),(2.5,.13,1.61),concrete,.024)
        part('Roof',(x,y+.38,0),(2.5,.1,1.61),concrete,.018)
        part('Interior',(x,y,-.26),(2.22,.76,.91),black,.015)
        panel(rig,(x,y,.21),(1.08,.34), (i/3,(i+1)/3))
        for col in range(5):
            part('Pier',(x+(col-2)*.55,y,.57),(.065,.78,.16),concrete,.01)
        for step in range(6):
            part('Open tread',(x-1.1+step*.16,y-.49-step*.09,.9),(.18,.058,.48),concrete,.008)
elif asset == 'Coil':
    # Horizontal UV bands preserve the image as the strips twist apart.
    for i in range(17):
        h = (i-8)/8
        y = 1.32*h
        w = 1.54-.31*h*h
        blade = part('Ribbon',(0,y,0),(2*w,.13,.17),steel,.022)
        # Parenting to an unscaled pivot keeps the video and chrome aligned.
        bpy.ops.object.empty_add(location=(0,y,0))
        pivot = bpy.context.object
        pivot.parent = rig
        blade.parent, blade.location = pivot,(0,0,0)
        panel(pivot,(0,0,.087),(w-.02,.06),(i/17,(i+1)/17))
        oscillate(pivot,'rotation_euler',h*(.22+effect*1.9),.46,h*2.7)
for pos, color, power in [((1,-3,1), (1,.21,.035),520),((-4,5,4),(.52,.71,1),350)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    lamp.data.color, lamp.data.energy, lamp.data.size = color,power,4
if settings:
    motion = settings['motion']
    for frame in range(1,s.frame_end+1):
        t = (frame-1)/(s.frame_end-1)
        wave = math.sin(2*math.pi*t) if motion != 'Still' else 0
        rise = min(1,t*2.3) if motion == 'Rise' else 1
        rise = rise*rise*(3-2*rise)
        rig.location = ((settings['x']-50)*.12,(50-settings['y'])*.08+.21*wave-1.4*(1-rise),0)
        rig.scale = (rise*settings['size']/100,)*3
        rig.rotation_euler = ((.23 if asset == 'Atrium' else -.09),(.35 if asset == 'Atrium' else 0)+.33*wave,-math.radians(settings['tilt']))
        for prop in ('location','scale','rotation_euler'):
            rig.keyframe_insert(data_path=prop,frame=frame)
    s.frame_set(s.frame_end//2)
else:
    for frame, y, scale, yaw in [(1,-.1,0,-1),(18,-.1,0,-1),(38,1.13,.79,-.45),(54,1.28,.87,-.22),(73,1.09,.92,.22)]:
        rig.location = (.69,y,0)
        rig.scale = (scale,)*3
        rig.rotation_euler = (-.14,yaw,.055*math.sin(frame/12))
        for prop in ('location','scale','rotation_euler'):
            rig.keyframe_insert(data_path=prop,frame=frame)
    s.frame_set(54)
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'scene'/(asset+'.blend')),relative_remap=True)
bpy.ops.render.render(animation=True)
