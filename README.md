# Remnant Shrugged — Low Water (Chapter 1 Demo)

![Remnant Shrugged — Low Water](images/og-card.jpg)

Eleven nights ago, the machine that runs Osmere stopped answering. Tonight the
sea is coming in. You're Varga, the adjuster sent to put a price on the flood.
When you reach the barrier, your signature is already on the report.

**[Play Chapter 1: Low Water in your browser →](https://itrimble.github.io/remnantshrugged/)**

This repository hosts the standalone, zero-build **WebGL / Three.js Level 1 (*Low Water*) demo** —
featuring the **Script Doctor Draft dialogue and 45 newly recorded voice lines**,
the **Osmere Actuarial Choice Ledger**, and **adaptive controller reticles**.
No bundler, no install step, and **zero outside network requests** by default.

## Run Locally

```sh
npx serve -l 127.0.0.1 .
# or: python3 -m http.server 8000 --bind 127.0.0.1
```

Open the printed URL (add `?autostart=1` to skip the title screen).

## Controls

- **Keyboard & mouse:** `WASD` move · Mouse look (click canvas to capture pointer) · `Shift` run · `Ctrl` crouch · `Space` jump · `Q/E` lean · `F` interact · `LMB` fire/swing/throw · `RMB` aim · `R` reload · `Tab` ledger · `V` toggle rider · `B` next rider · `F5/F9` quick save/load · `Esc` pause.
- **Controller (DualShock 4 / Xbox, hot-plug):** Left stick move · Right stick look · `Cross/A` jump/confirm · `Circle/B` crouch/back · `Square/X` interact/reload · `Triangle/Y` ledger · `L1/R1` lean · `L2/R2` analog aim/fire · `L3` sprint · `R3` toggle rider · D-pad cycle tools & navigate menus · `Options/Menu` pause.
- **Adaptive controller reticle:** Automatically switches to brass directional ticks with gentle stick slowdown over hostile targets when playing on a gamepad (`Controller reticle & assist` toggle in Settings).

## Osmere Actuarial Choice Ledger (Privacy)

At the end of Chapter 1, the shift summary compares **all 17 of Varga's choices** (10 pivotal Shift Record rows + 7 additional choices under *Also on your file*) against a bundled **offline baseline snapshot** (`data/choice_stats.json`, `n = 4,812`).

- **Zero outside requests by default:** anonymous sharing (`Share anonymous choices` in Settings or the ledger footer) is **off** by default.
- When opted in (and connected to a live stats endpoint), only a random run UUID and the 17 enum choice keys are sent — never your IP, account, or save file.

## Performance (1920×1080, Headless Chrome, M4 Max)

After 1024 WebP PBR surfaces, 15 hero GLBs (Poly Haven CC0, Khronos CC0, NVIDIA SimReady CC BY 4.0), night-harbour IBL, Radio Aporee field-recording loops, static geometry batching, 5-area culling, and hero prop decimation (**0 mid-play shader compiles**, `153 → 153`):

| preset | avg fps | 1% low | 0.1% low | worst frame | draw calls | triangles |
|---|---:|---:|---:|---:|---:|---:|
| low | 136 | 59 | 32 | 95.9 ms | 2,538 | 1,101,390 |
| medium | 69 | 24 | 16 | 143.8 ms | 4,071 | 1,967,765 |
| high | 41 | 14 | 7 | 190.5 ms | 6,356 | 3,375,845 |
| ultra | 25 | 9 | 5 | 229.9 ms | 6,513 | 3,624,085 |

## Chapter 2: High Water

Chapter 1 ends at `05:20 · LOWSIDE` with eleven thousand yellow eviction notices already dry on brick — printed three hours before you stepped off the ferry — and a voice you pulled out from under a flooded ramp on your dead earpiece.

**Chapter 2: High Water** and the full multi-chapter game are currently in private development (Godot 4.7 Forward+ first, followed by a private Unreal Engine 5 port).

## Asset Credits

- **Props & PBR surfaces:** Poly Haven (CC0), ambientCG (CC0), Khronos Group (CC0), NVIDIA SimReady (CC BY 4.0).
- **Ambience field recordings:** Radio Aporee / Internet Archive (PD Mark / CC0).
- **Voices & characters:** Fish Audio · Microsoft Rocketbox.
