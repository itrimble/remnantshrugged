"""Varga's inspection rig. Use the facial FBX of the same actor as arms.py.

blender -b --factory-startup -P art/people/adjuster.py -- Male_Adult_07_facial.fbx body.glb
Run textures.sh on the matching m013 maps with size 2048.
"""
import sys
import bpy

src, dst = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
body, = (o for o in bpy.data.objects if o.type == "MESH")
for obj in list(bpy.data.objects):
    if obj.type not in ("ARMATURE", "MESH"):
        bpy.data.objects.remove(obj, do_unlink=True)
    else:
        obj.animation_data_clear()

# Keep one lid movement. Baking the rest of the expression before smoothing
# avoids carrying the actor's entire speech and face library in the game.
keys = body.data.shape_keys
keys.animation_data_clear()
bpy.context.view_layer.objects.active = body
def surface(blink):
    for k in keys.key_blocks:
        k.value = {"AA_VI_01_PP": .65, "AU_24_LipPressor": .22,
                   "AK_01_BrowDownLeft": .59, "AK_02_BrowDownRight": .84,
                   "AK_19_EyeSquintLeft": .48, "AK_20_EyeSquintRight": .45,
                   "AK_09_EyeBlinkLeft": .14 + .86 * blink,
                   "AK_10_EyeBlinkRight": .19 + .81 * blink}.get(k.name, 0)
    copy = body.copy()
    copy.data = body.data.copy()
    bpy.context.collection.objects.link(copy)
    bpy.context.view_layer.objects.active = copy
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    sub = copy.modifiers.new("Contour", "SUBSURF")
    sub.levels = sub.render_levels = 1
    bpy.ops.object.modifier_move_to_index(modifier=sub.name, index=0)
    bpy.ops.object.modifier_apply(modifier=sub.name)
    for poly in copy.data.polygons:
        poly.use_smooth = True
    return copy

open_eyes, shut = surface(0), surface(1)
bpy.data.objects.remove(body, do_unlink=True)
open_eyes.shape_key_add(name="Basis", from_mix=False)
blink = open_eyes.shape_key_add(name="Blink", from_mix=False)
for target, vertex in zip(blink.data, shut.data.vertices, strict=True):
    if (target.co - vertex.co).length > .00001:
        target.co = vertex.co
bpy.data.objects.remove(shut, do_unlink=True)
bpy.context.view_layer.objects.active = open_eyes
open_eyes.name = "Varga"
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True,
                          export_image_format="NONE", export_animations=False, export_skins=True,
                          export_materials="EXPORT", export_tangents=False, export_morph_normal=False,
                          export_try_sparse_sk=True)
