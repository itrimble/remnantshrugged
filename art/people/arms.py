"""Cut the two arms out of a Rocketbox person for the first-person view.

Blender -b --factory-startup -P arms.py -- <in.fbx> <out.glb> <uvbox.txt>
Writes the arms with their bones, smoothed once, and the part of the picture they use.
"""
import sys
import bpy
import bmesh

src, dst, box = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
for o in list(bpy.data.objects):
    if o.type not in ("ARMATURE", "MESH"):
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.animation_data_clear()
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
KEEP = ("UpperArm", "Forearm", "Hand", "Finger")
uv = [9, 9, -9, -9]
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    names = {g.index: g.name for g in o.vertex_groups}
    bm = bmesh.new()
    bm.from_mesh(o.data)
    d = bm.verts.layers.deform.verify()
    def share(v):
        return sum(w for i, w in v[d].items() if any(k in names[i] for k in KEEP))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(share(v) for v in f.verts) < 0.55], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    if len(bm.faces) < 200:
        bm.free()
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    for m, s in enumerate(o.material_slots):
        print("PART", o.name, s.material.name, sum(f.material_index == m for f in bm.faces))
    layer = bm.loops.layers.uv.active
    for f in bm.faces:
        f.smooth = True
        for l in f.loops:
            u, v = l[layer].uv
            uv = [min(uv[0], u), min(uv[1], v), max(uv[2], u), max(uv[3], v)]
    uv = [max(0, uv[0] - 0.004), max(0, uv[1] - 0.004), min(1, uv[2] + 0.004), min(1, uv[3] + 0.004)]
    for f in bm.faces:
        for l in f.loops:
            u, v = l[layer].uv
            l[layer].uv = ((u - uv[0]) / (uv[2] - uv[0]), (v - uv[1]) / (uv[3] - uv[1]))
    bm.to_mesh(o.data)
    bm.free()
    sub = o.modifiers.new("smooth", "SUBSURF")
    sub.levels = sub.render_levels = 1
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_move_to_index(modifier=sub.name, index=0)
    bpy.ops.object.modifier_apply(modifier=sub.name)
    print("ARMS", len(o.data.polygons), "faces, picture", uv)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for b in list(arm.data.edit_bones):
    if not any(k in b.name for k in KEEP):
        arm.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
open(box, "w").write(" ".join(f"{v:.5f}" for v in uv))
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True, export_image_format="NONE",
                          export_animations=False, export_skins=True, export_materials="EXPORT", export_tangents=False)
