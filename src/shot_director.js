// shot_director.js — Level 1 cinematography presets derived from the Master
// Shot List (C1-01 through C1-11). Zero per-frame allocations, zero new lights,
// zero shader compiles. DialogueStage reads a static profile object per
// (speaker, nodeId) and smoothly damps camera distance, lens FOV, and portrait
// key warmth while preserving wall-clamped ray checks and _clear() occlusion.

// Reused output object returned on every lookup (zero GC pressure).
const _out = {
  lens: 38,
  dist: 2.0,
  heightBias: -0.06,
  sideBias: 0.2,
  pitchBias: 0.09,
  keyColor: 0xffebd2,
  keyIntensity: 4.6,
  keyRight: 0.45,
  keyUp: 0.35,
  keyDist: 1.15,
};

const DEFAULT_SHOT = {
  lens: 38, dist: 2.0, heightBias: -0.06, sideBias: 0.20, pitchBias: 0.09,
  keyColor: 0xffebd2, keyIntensity: 4.6, keyRight: 0.45, keyUp: 0.35, keyDist: 1.15,
};

// Base speaker framing aligned with Shot List C1-01..C1-09.
const SPEAKERS = {
  npc_mara: {
    // C1-01: Low eye-level medium two-shot across the slick ferry ramp
    lens: 36, dist: 2.1, heightBias: -0.14, sideBias: 0.22, pitchBias: 0.07,
    keyColor: 0xffd7a4, keyIntensity: 4.8, keyRight: 0.50, keyUp: 0.40, keyDist: 1.25,
  },
  npc_nadia: {
    // C1-02: Cramped shoulder-height wheelhouse interior, amber hull gap key
    lens: 42, dist: 1.65, heightBias: -0.02, sideBias: 0.16, pitchBias: 0.10,
    keyColor: 0xffc688, keyIntensity: 4.4, keyRight: 0.35, keyUp: 0.28, keyDist: 1.0,
  },
  npc_kestrel: {
    // C1-03: Exterior causeway axis under sweeping sodium searchlight
    lens: 38, dist: 1.9, heightBias: -0.08, sideBias: 0.19, pitchBias: 0.09,
    keyColor: 0xffe2be, keyIntensity: 4.9, keyRight: 0.42, keyUp: 0.34, keyDist: 1.15,
  },
  npc_vance: {
    // C1-05: Floor-level angle facing Vance flat against breaker cabinet
    lens: 34, dist: 1.85, heightBias: -0.22, sideBias: 0.18, pitchBias: 0.04,
    keyColor: 0xd8ecff, keyIntensity: 4.2, keyRight: 0.48, keyUp: 0.30, keyDist: 1.1,
  },
  npc_oake: {
    // C1-07: Low-angle rising toward Oake on turbine-hall dais, warm votive key
    lens: 35, dist: 2.05, heightBias: -0.20, sideBias: 0.20, pitchBias: 0.06,
    keyColor: 0xffcb8c, keyIntensity: 4.7, keyRight: 0.40, keyUp: 0.32, keyDist: 1.2,
  },
  npc_osei: {
    // C1-09: Tight doorway angle opposite inner gate door
    lens: 44, dist: 1.62, heightBias: -0.04, sideBias: 0.15, pitchBias: 0.10,
    keyColor: 0xe6efff, keyIntensity: 4.5, keyRight: 0.38, keyUp: 0.30, keyDist: 1.05,
  },
};

// Beat-specific overrides matching inspection cues and emotional pivots.
const NODES = {
  // C1-01 / C1-10 Mara beats
  'npc_mara:riders2': { lens: 44, dist: 1.55, keyColor: 0xffe0b5 },
  'npc_mara:dark': { lens: 46, dist: 1.48, heightBias: -0.10, keyColor: 0xffaa6a, keyIntensity: 3.6 },
  // C1-02 Nadia recorder cut
  'npc_nadia:why': { lens: 48, dist: 1.42, keyColor: 0xffb878 },
  // C1-03 Kestrel palm / Calder letter
  'npc_kestrel:hands': { lens: 46, dist: 1.45, heightBias: -0.18, pitchBias: 0.16, keyColor: 0xffd09a },
  'npc_kestrel:word': { lens: 48, dist: 1.38, heightBias: -0.12, keyColor: 0xffe8c8 },
  'npc_kestrel:truth': { lens: 44, dist: 1.52, keyColor: 0xffdfb2 },
  'npc_kestrel:calder': { lens: 42, dist: 1.58, keyColor: 0xffd2a0 },
  // C1-05 Vance
  'npc_vance:signed': { lens: 40, dist: 1.60, keyColor: 0xcbe4ff },
  'npc_vance:toolate': { lens: 45, dist: 1.50, keyColor: 0xb8d4f0, keyIntensity: 3.8 },
  // C1-07 Oake pivots
  'npc_oake:tally': { lens: 40, dist: 1.72, heightBias: -0.05, keyColor: 0xffcf94 },
  'npc_oake:typed': { lens: 46, dist: 1.46, heightBias: -0.02, keyColor: 0xffe2bc },
  'npc_oake:nine': { lens: 42, dist: 1.68, keyColor: 0xffc47e },
  'npc_oake:threat': { lens: 48, dist: 1.40, heightBias: -0.14, keyColor: 0xff9b70, keyIntensity: 5.1 },
  // C1-09 Osei wrist / dead / post
  'npc_osei:wrist': { lens: 50, dist: 1.38, heightBias: -0.14, pitchBias: 0.15, keyColor: 0xf4eee0 },
  'npc_osei:dead': { lens: 48, dist: 1.36, heightBias: -0.08, keyColor: 0xffb8a0, keyIntensity: 4.8 },
  'npc_osei:post': { lens: 40, dist: 1.78, keyColor: 0xdde8f8 },
};

export function shotFor(npcId, nodeId) {
  const base = SPEAKERS[npcId] || DEFAULT_SHOT;
  const ov = nodeId ? NODES[npcId + ':' + nodeId] : null;
  _out.lens = (ov && ov.lens !== undefined) ? ov.lens : base.lens;
  _out.dist = (ov && ov.dist !== undefined) ? ov.dist : base.dist;
  _out.heightBias = (ov && ov.heightBias !== undefined) ? ov.heightBias : base.heightBias;
  _out.sideBias = (ov && ov.sideBias !== undefined) ? ov.sideBias : base.sideBias;
  _out.pitchBias = (ov && ov.pitchBias !== undefined) ? ov.pitchBias : base.pitchBias;
  _out.keyColor = (ov && ov.keyColor !== undefined) ? ov.keyColor : base.keyColor;
  _out.keyIntensity = (ov && ov.keyIntensity !== undefined) ? ov.keyIntensity : base.keyIntensity;
  _out.keyRight = (ov && ov.keyRight !== undefined) ? ov.keyRight : base.keyRight;
  _out.keyUp = (ov && ov.keyUp !== undefined) ? ov.keyUp : base.keyUp;
  _out.keyDist = (ov && ov.keyDist !== undefined) ? ov.keyDist : base.keyDist;
  return _out;
}
