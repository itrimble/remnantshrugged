"""Turn Microsoft Rocketbox FBX files into the small files the game loads.

Blender -b --factory-startup -P convert.py -- person <in.fbx> <out.glb>
Blender -b --factory-startup -P convert.py -- crowd <in.fbx> <out.glb>   (40% of the triangles)
Blender -b --factory-startup -P convert.py -- clip <in.fbx> <out.glb>
"""
import sys
import bpy

kind, src, dst = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
for o in list(bpy.data.objects):
    keep = o.type == "ARMATURE" or (kind != "clip" and o.type == "MESH")
    if not keep:
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
options = dict(filepath=dst, export_format="GLB", export_yup=True, export_image_format="NONE")
if kind != "clip":
    if kind == "crowd":
        for o in [o for o in bpy.data.objects if o.type == "MESH"]:
            m = o.modifiers.new("fewer", "DECIMATE")
            m.ratio = 0.4
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
            bpy.ops.object.modifier_apply(modifier=m.name)
    arm.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    # keep the material slots, so the game can match textures by name
    options.update(export_animations=False, export_skins=True, export_materials="EXPORT", export_tangents=False)
else:
    for a in list(bpy.data.actions):
        if not a.name.startswith("Bip01|"):
            bpy.data.actions.remove(a)
    end = int(next(iter(bpy.data.actions)).frame_range[1])
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, end
    options.update(export_animations=True, export_animation_mode="ACTIVE_ACTIONS", export_frame_step=2, export_force_sampling=True)
bpy.ops.export_scene.gltf(**options)
