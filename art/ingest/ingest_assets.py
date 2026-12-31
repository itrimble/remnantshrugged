#!/usr/bin/env python3
"""Ingest downloaded external-drive assets into compact Level 1 web assets.

Sources: /Volumes/2TB External/remnant-shrugged-assets/
Targets: <repo>/models/surfaces, <repo>/models/props, <repo>/models/env, <repo>/sounds/ambience
"""
from __future__ import annotations

import pathlib
import subprocess
import sys

EXT = pathlib.Path("/Volumes/2TB External/remnant-shrugged-assets")
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
REPO = SCRIPT_DIR.parent.parent
BLENDER_SCRIPT = SCRIPT_DIR / "blender_export_glb.py"


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=check, capture_output=True, text=True)


def convert_surfaces():
    out_dir = REPO / "models" / "surfaces"
    out_dir.mkdir(parents=True, exist_ok=True)
    # (out_name, color_src, normal_src, rough_src, size, q_color, q_normal, q_rough)
    jobs = [
        (
            "mud",
            EXT / "ambientcg/materials/Ground094A/Ground094A_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/Ground094A/Ground094A_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/Ground094A/Ground094A_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "concrete",
            EXT / "ambientcg/materials/Concrete047B/Concrete047B_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/Concrete047B/Concrete047B_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/Concrete047B/Concrete047B_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "boards",
            EXT / "ambientcg/materials/Planks026C/Planks026C_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/Planks026C/Planks026C_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/Planks026C/Planks026C_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "wood",
            EXT / "ambientcg/materials/Planks038/Planks038_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/Planks038/Planks038_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/Planks038/Planks038_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "plate",
            EXT / "ambientcg/materials/CorrugatedSteel006A/CorrugatedSteel006A_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/CorrugatedSteel006A/CorrugatedSteel006A_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/CorrugatedSteel006A/CorrugatedSteel006A_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "asphalt",
            EXT / "ambientcg/materials/PavingStones094/PavingStones094_2K-JPG_Color.jpg",
            EXT / "ambientcg/materials/PavingStones094/PavingStones094_2K-JPG_NormalGL.jpg",
            EXT / "ambientcg/materials/PavingStones094/PavingStones094_2K-JPG_Roughness.jpg",
            1024, 78, 78, 72,
        ),
        (
            "rust",
            EXT / "polyhaven/textures/rust_coarse_01/rust_coarse_01_diff_2k.jpg",
            EXT / "polyhaven/textures/rust_coarse_01/rust_coarse_01_nor_gl_2k.jpg",
            EXT / "polyhaven/textures/rust_coarse_01/rust_coarse_01_rough_2k.jpg",
            1024, 78, 78, 72,
        ),
        (
            "worn",
            EXT / "polyhaven/textures/cobblestone_floor_08/cobblestone_floor_08_diff_2k.jpg",
            EXT / "polyhaven/textures/cobblestone_floor_08/cobblestone_floor_08_nor_gl_2k.jpg",
            EXT / "polyhaven/textures/cobblestone_floor_08/cobblestone_floor_08_rough_2k.jpg",
            1024, 78, 78, 72,
        ),
    ]
    print("Converting PBR surfaces -> 1024x1024 WebP...", flush=True)
    for name, c_src, n_src, r_src, sz, qc, qn, qr in jobs:
        for kind, src, q in (("color", c_src, qc), ("normal", n_src, qn), ("rough", r_src, qr)):
            if not src.exists():
                print(f"  SKIP missing {src}")
                continue
            dst = out_dir / f"{name}_{kind}.webp"
            run(["cwebp", "-quiet", "-q", str(q), "-resize", str(sz), str(sz), str(src), "-o", str(dst)])
        total_kb = sum((out_dir / f"{name}_{k}.webp").stat().st_size for k in ("color", "normal", "rough") if (out_dir / f"{name}_{k}.webp").exists()) / 1024.0
        print(f"  {name:10} OK ({total_kb:.0f} KB total)", flush=True)


def convert_env_ibl():
    out_dir = REPO / "models" / "env"
    out_dir.mkdir(parents=True, exist_ok=True)
    src = EXT / "polyhaven/hdris/cobblestone_street_night/cobblestone_street_night_2k.exr"
    if not src.exists():
        print(f"  SKIP missing HDRI {src}")
        return
    # Blender AgX tone-maps linear EXR to balanced sRGB equirectangular map
    res = run([
        "blender", "--background", "--factory-startup", "--python-exit-code", "1",
        "--python-expr",
        (
            "import bpy;"
            "bpy.ops.wm.read_factory_settings(use_empty=True);"
            f"img=bpy.data.images.load({str(src)!r});"
            "img.scale(1024,512);"
            "s=bpy.context.scene;"
            "s.view_settings.view_transform='AgX';"
            "s.view_settings.exposure=-0.3;"
            "s.render.image_settings.file_format='WEBP';"
            "s.render.image_settings.quality=82;"
            f"img.save_render({str(dst)!r},scene=s)"
        ),
    ], check=False)
    print(f"  env IBL docklands_night.webp OK ({dst.stat().st_size / 1024:.0f} KB)", flush=True)


def convert_props():
    out_dir = REPO / "models" / "props"
    out_dir.mkdir(parents=True, exist_ok=True)
    # (out_stem, src_path, max_tris, tex_size, target_height_m)
    jobs = [
        ("Lantern_01", EXT / "polyhaven/models/Lantern_01/Lantern_01_2k.gltf", 4500, 512, 0.36),
        ("caged_hanging_light", EXT / "polyhaven/models/caged_hanging_light/caged_hanging_light_2k.gltf", 4000, 512, 0.55),
        ("industrial_wall_sconce", EXT / "polyhaven/models/industrial_wall_sconce/industrial_wall_sconce_2k.gltf", 3500, 512, 0.38),
        ("metal_jerrycan", EXT / "polyhaven/models/metal_jerrycan/metal_jerrycan_2k.gltf", 3500, 512, 0.47),
        ("lifebuoy", EXT / "polyhaven/models/lifebuoy/lifebuoy_2k.gltf", 3500, 512, 0.72),
        ("wooden_barrels_01", EXT / "polyhaven/models/wooden_barrels_01/wooden_barrels_01_2k.gltf", 6000, 512, 0.92),
        ("industrial_storage_cart", EXT / "polyhaven/models/industrial_storage_cart/industrial_storage_cart_2k.gltf", 5500, 512, 1.05),
        ("desk_lamp_arm_01", EXT / "polyhaven/models/desk_lamp_arm_01/desk_lamp_arm_01_2k.gltf", 4000, 512, 0.58),
        ("industrial_microscope", EXT / "polyhaven/models/industrial_microscope/industrial_microscope_2k.gltf", 4500, 512, 0.42),
        ("vintage_grandfather_clock_01", EXT / "polyhaven/models/vintage_grandfather_clock_01/vintage_grandfather_clock_01_2k.gltf", 5000, 512, 2.05),
        ("khronos_lantern", EXT / "usdcraft/khronos/khronos-lantern/Lantern.glb", 4500, 512, 0.52),
        # NVIDIA SimReady USDs
        ("alarm_siren", EXT / "nvidia/equipment_alarm_siren_a01/simready_usd/sm_equipment_alarm_siren_a01_01.usd", 3500, 512, 0.36),
        ("wall_phone", EXT / "nvidia/appliance_phone_wallOld_a01/simready_usd/sm_appliance_phone_wallOld_a01_01.usda", 3500, 512, 0.34),
        ("old_radio", EXT / "nvidia/appliance_radio_old_a01/simready_usd/sm_appliance_radio_old_a01_01.usda", 3500, 512, 0.28),
        ("iron_bucket", EXT / "nvidia/cleaning_bucket_iron_a01/simready_usd/sm_cleaning_bucket_iron_a01_01.usd", 3500, 512, 0.34),
    ]
    print("Converting hero 3D props -> compact WebP GLB via Blender...", flush=True)
    ok = 0
    for stem, src, max_tris, tex_sz, target_h in jobs:
        if not src.exists():
            print(f"  SKIP missing {src}")
            continue
        dst = out_dir / f"{stem}.glb"
        res = run(
            [
                "blender", "--background", "--factory-startup",
                "--python-exit-code", "1",
                "--python", str(BLENDER_SCRIPT),
                "--", str(src), str(dst), str(max_tris), str(tex_sz), str(target_h),
            ],
            check=False,
        )
        line = next((ln for ln in reversed(res.stdout.splitlines()) if ln.startswith("OK ")), None)
        if res.returncode == 0 and dst.exists() and dst.stat().st_size > 1000:
            ok += 1
            print(f"  {line or ('OK ' + dst.name)}", flush=True)
        else:
            err = (res.stderr or res.stdout).strip().splitlines()[-3:]
            print(f"  FAIL {stem}: {' | '.join(err)}", flush=True)
    print(f"Props exported: {ok}/{len(jobs)}", flush=True)


def convert_ambience():
    out_dir = REPO / "sounds" / "ambience"
    out_dir.mkdir(parents=True, exist_ok=True)
    # (out_name, src, start_sec, vol_db)
    jobs = [
        ("mudflat_waves", EXT / "audio/harbour/aporee_37577_43022.mp3", 10, -2),
        ("causeway_wind", EXT / "audio/harbour/aporee_34111_39215.mp3", 4, -4),
        ("pump_engine", EXT / "audio/machinery/aporee_16930_19720.mp3", 12, -3),
        ("camp_hall", EXT / "audio/machinery/aporee_30409_34996.mp3", 6, -3),
        ("gate_hum", EXT / "audio/machinery/aporee_38444_43949.mp3", 8, -4),
    ]
    print("Converting Radio Aporee field recordings -> 15s seamless MP3 loops...", flush=True)
    for name, src, start, vol_db in jobs:
        if not src.exists():
            print(f"  SKIP missing {src}")
            continue
        dst = out_dir / f"{name}.mp3"
        # Grab 18s segment, crossfade 3s tail into head for seamless 15s loop, loudness-normalize gently
        fc = (
            "[0:a]atrim=0:15,asetpts=PTS-STARTPTS[a];"
            "[0:a]atrim=15:18,asetpts=PTS-STARTPTS[b];"
            "[a][b]acrossfade=d=3:c1=tri:c2=tri,"
            f"loudnorm=I=-24:TP=-2:LRA=11,volume={vol_db}dB[out]"
        )
        res = run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", str(start), "-t", "18", "-i", str(src),
            "-filter_complex", fc, "-map", "[out]",
            "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "64k",
            str(dst),
        ], check=False)
        if res.returncode != 0 or not dst.exists() or dst.stat().st_size < 5000:
            # Fallback if clip is shorter than 18s: take up to 12s with fade-in/out
            run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(src), "-t", "12",
                "-af", "afade=t=in:st=0:d=1.0,afade=t=out:st=10.5:d=1.5,loudnorm=I=-24:TP=-2:LRA=11",
                "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "64k",
                str(dst),
            ])
        print(f"  {dst.name:20} OK ({dst.stat().st_size / 1024:.0f} KB)", flush=True)


def main():
    if not EXT.exists():
        raise SystemExit(f"External asset root missing: {EXT}")
    convert_surfaces()
    convert_env_ibl()
    convert_props()
    convert_ambience()
    print("Ingestion complete.", flush=True)


if __name__ == "__main__":
    main()
