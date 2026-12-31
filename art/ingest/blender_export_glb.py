"""Blender 5.x headless converter: GLTF / GLB / USD / USDA -> compact WebP GLB.

Usage:
  blender --background --python blender_export_glb.py -- <input> <output.glb> [max_tris] [tex_size] [target_height_m]
"""
import math
import pathlib
import sys

import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" not in argv:
        raise SystemExit("Pass arguments after --")
    args = argv[argv.index("--") + 1 :]
    if len(args) < 2:
        raise SystemExit("Usage: blender_export_glb.py -- <in> <out.glb> [max_tris] [tex_size] [target_h]")
    src = pathlib.Path(args[0])
    dst = pathlib.Path(args[1])
    max_tris = int(args[2]) if len(args) > 2 else 6000
    tex_size = int(args[3]) if len(args) > 3 else 512
    target_h = float(args[4]) if len(args) > 4 else 0.0
    return src, dst, max_tris, tex_size, target_h


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_file(src: pathlib.Path):
    ext = src.suffix.lower()
    if ext in (".gltf", ".glb"):
        bpy.ops.import_scene.gltf(filepath=str(src))
    elif ext in (".usd", ".usda", ".usdc"):
        bpy.ops.wm.usd_import(filepath=str(src), import_materials=True, import_textures_mode="IMPORT_PACK")
    else:
        raise SystemExit(f"Unsupported input format: {ext}")


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and o.data and len(o.data.polygons) > 0]


def total_tris(objs):
    t = 0
    for o in objs:
        o.data.calc_loop_triangles()
        t += len(o.data.loop_triangles)
    return t


def normalize_transform(objs, target_h: float):
    # Remove non-mesh helpers after preserving world transforms
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")

    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)

    objs = mesh_objects()
    if not objs:
        raise SystemExit("No mesh objects after import")

    # Apply rotation and scale so bounding box is in world axes
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Combined bbox in Blender Z-up space
    xs, ys, zs = [], [], []
    for o in objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            xs.append(wc.x)
            ys.append(wc.y)
            zs.append(wc.z)
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cur_h = max(1e-5, max_z - min_z)
    scale_f = (target_h / cur_h) if target_h > 0 else 1.0

    for o in objs:
        o.location.x = (o.location.x - cx) * scale_f
        o.location.y = (o.location.y - cy) * scale_f
        o.location.z = (o.location.z - min_z) * scale_f
        o.scale.x *= scale_f
        o.scale.y *= scale_f
        o.scale.z *= scale_f

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return objs


def decimate_if_needed(objs, max_tris: int):
    tris = total_tris(objs)
    if tris <= max_tris or max_tris <= 0:
        return tris
    ratio = max(0.05, min(1.0, max_tris / float(tris)))
    for o in objs:
        if len(o.data.polygons) < 40:
            continue
        mod = o.modifiers.new(name="Decimate", type="DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return total_tris(objs)


def flatten_udim_and_clean_textures(src: pathlib.Path):
    """Resolve UDIM tiled textures (e.g. NVIDIA SimReady .1001.png) to single
    packed FILE images so Blender's glTF exporter never emits empty texture dicts."""
    tex_dirs = [src.parent / "Textures", src.parent / "source_assets", src.parent]
    for img in list(bpy.data.images):
        raw_fp = img.filepath_raw or img.filepath or ""
        is_udim = img.source == "TILED" or "<UDIM>" in raw_fp or "<udim>" in raw_fp
        if is_udim:
            resolved = None
            base_name = pathlib.Path(raw_fp.replace("<UDIM>", "1001").replace("<udim>", "1001")).name
            # Try exact resolved path first
            try:
                cand = pathlib.Path(bpy.path.abspath(raw_fp.replace("<UDIM>", "1001").replace("<udim>", "1001")))
                if cand.is_file():
                    resolved = cand
            except Exception:
                pass
            if not resolved and base_name:
                for td in tex_dirs:
                    cand = td / base_name
                    if cand.is_file():
                        resolved = cand
                        break
            if not resolved:
                # Fallback: pick any .1001.png matching stem prefix in Textures/
                stem = img.name.split(".")[0]
                for td in tex_dirs:
                    if not td.is_dir():
                        continue
                    hits = sorted(td.glob(f"{stem}*.1001.*"))
                    if hits:
                        resolved = hits[0]
                        break
            if resolved and resolved.is_file():
                try:
                    img.source = "FILE"
                    img.filepath = str(resolved)
                    img.reload()
                    img.pack()
                    print(f"UDIM flattened {img.name} -> {resolved.name} ({img.size[0]}x{img.size[1]})")
                except Exception as exc:
                    print(f"WARN UDIM flatten {img.name}: {exc}")
            else:
                print(f"WARN UDIM unresolved {img.name} ({raw_fp})")

    # Strip any broken/empty TEX_IMAGE nodes so glTF never writes empty texture entries.
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        for node in list(nt.nodes):
            if node.type != "TEX_IMAGE":
                continue
            im = node.image
            if im is None or im.size[0] <= 0 or im.size[1] <= 0:
                for sock in list(node.outputs):
                    for link in list(sock.links):
                        nt.links.remove(link)
                nt.nodes.remove(node)


def resize_images(tex_size: int):
    for img in bpy.data.images:
        if img.size[0] <= 0 or img.size[1] <= 0:
            continue
        # Ensure packed or loaded from disk cleanly
        w, h = img.size[0], img.size[1]
        max_dim = max(w, h)
        if max_dim > tex_size:
            s = tex_size / float(max_dim)
            nw = max(4, int(round(w * s)))
            nh = max(4, int(round(h * s)))
            try:
                img.scale(nw, nh)
            except Exception as exc:
                print(f"WARN resize {img.name}: {exc}")


def export_glb(dst: pathlib.Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    kwargs = dict(
        filepath=str(dst),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs, export_image_format="WEBP", export_image_quality=76)
    except TypeError:
        bpy.ops.export_scene.gltf(**kwargs, export_image_format="AUTO")


def main():
    src, dst, max_tris, tex_size, target_h = parse_args()
    clear_scene()
    import_file(src)
    objs = mesh_objects()
    if not objs:
        raise SystemExit(f"No meshes imported from {src}")
    before_tris = total_tris(objs)
    flatten_udim_and_clean_textures(src)
    objs = normalize_transform(objs, target_h)
    after_tris = decimate_if_needed(objs, max_tris)
    resize_images(tex_size)
    export_glb(dst)
    size_kb = dst.stat().st_size / 1024.0
    print(f"OK {dst.name}: meshes={len(objs)} tris={before_tris}->{after_tris} size={size_kb:.1f} KB")


if __name__ == "__main__":
    main()
