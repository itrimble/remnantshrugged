# blender -b --factory-startup --python art/props/build.py -- RAWDIR models/props
# One mesh and one material per prop, standing on its base, 512 px textures.
import bpy, sys, os
raw, out = [os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:][:2]]
KEEP = {'barrel_stove': .45, 'hand_truck': .45, 'life_jacket': .55, 'metal_stool_02': .6, 'wooden_bucket_01': .7, 'clipboard': .4, 'plastic_crate_02': .7}
for name in sorted(os.listdir(raw)):
    path = os.path.join(raw, name, name + '.gltf')
    if not os.path.exists(path): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in ms:
        m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m; o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    xs, ys, zs = zip(*[v.co for v in o.data.vertices])
    c = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs))
    for v in o.data.vertices: v.co.x -= c[0]; v.co.y -= c[1]; v.co.z -= c[2]
    if name in KEEP:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = KEEP[name]; bpy.ops.object.modifier_apply(modifier='d')
    for i in bpy.data.images:
        if i.size[0] > 512: i.scale(512, 512)
    o.name = name
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_animations=False)
    print('PROP', name, len(o.data.polygons), [round(max(a) - min(a), 2) for a in (xs, zs, ys)], len(o.data.materials))
