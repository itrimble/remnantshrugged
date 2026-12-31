// Entities: doors, breakers, pickups, notes and terminals placed from
// level_data.js. Owns the low-poly meshes, the per-frame camera focus raycast
// (occluded against the world Octree), and the interact dispatch that feeds
// the UI. Closed doors publish THREE.Box3 colliders to engine.dynamicBoxes so
// the capsule physics resolves them without rebuilding the static Octree.
import * as THREE from 'three';
import { LEVEL, ITEMS } from './level_data.js';
import { shake } from './prompts.js';

const STATUS = { locked: 0xe03c92, ready: 0xffb054, open: 0x7fe08a };
import { rbox, sbox, makeLOD } from './lod.js';
import { crateStack } from './real_props.js';
import { buildPickupMesh, buildTerminalMesh } from './entity_meshes.js';
import { noteTexture } from './papers.js';
import { stairwell } from './opening/hall_sound.js';

const _meshScratch = []; // G2: the focus raycast list is reused, not rebuilt

export class Entities {
  constructor(scene, tex, world) {
    this.scene = scene;
    this.tex = tex;
    this.world = world;
    this.items = [];       // { type, def, pick, ... }
    this.doors = [];
    this.doorBoxes = [];   // live list shared with engine.dynamicBoxes
    this.secTargets = [];  // security.js interactables (disarm / kill-switch)
    this.npcTargets = [];  // ai.js talkable contacts (conversation focus)
    this.crates = [];      // Ballast-liftable heavy crates
    this.skills = null;    // wired by main (crate hold state)
    this.onPickup = null;  // (def, state, ui) -> bool, set by main (items.js)
    this.onTerminal = null; // (def, state, ui) -> hacking login, set by main
    this.onDialogue = null; // (def, state, ui) -> Brother Oake, set by main
    this.onCrate = null;   // (entry, state, ui) -> skills.crateAction, set by main
    this.onLedger = null;  // (state, ui) -> dialogue.talk('shrine'), set by main (S1)
    this.onSwitch = null;  // (def, state, ui) -> storyEngine.performAct('pull_b2'), set by main
    this.onSwitchPrompt = null; this.onSwitchDispatch = null;   // S2: story_world breaker prompts + dispatch
    this.audio = null;     // wired by main (M5 one-shot SFX)
    this.focused = null;
    this._ray = new THREE.Raycaster();
    this._dir = new THREE.Vector3();
    this._build();
  }

  _build() {
    for (const def of LEVEL) {
      if (def.type === 'door') this._spawnDoor(def);
      else if (def.type === 'switch') this._spawnSwitch(def);
      else if (def.type === 'pickup') this._spawnPickup(def);
      else if (def.type === 'note') this._spawnNote(def);
      else if (def.type === 'terminal') this._spawnTerminal(def);
      else if (def.type === 'speaker') this._spawnSpeaker(def);
      else if (def.type === 'crate') this._spawnCrate(def);
    }
  }

  _spawnSpeaker(def) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], def.pos[1] - 1.1, def.pos[2]);
    this.scene.add(g);
    // Oake's robed figure is already static world geometry on the dais
    // (areas_inner.js); this spawn only adds the invisible pick volume.
    const pick = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 1.5), new THREE.MeshBasicMaterial({ visible: false }));
    pick.position.y = 1.2;
    g.add(pick);
    const entry = { type: 'speaker', def, group: g, pick };
    pick.userData.ent = entry;
    this.items.push(entry);
  }

  _spawnCrate(def) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], def.pos[1], def.pos[2]);
    this.scene.add(g);
    const wood = this._mat({ map: this.tex.timber, roughness: 0.9 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), wood);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 1.14), this._steel());
    box.castShadow = true; box.receiveShadow = true;
    band.castShadow = true;
    const nearG = new THREE.Group(), stack = crateStack(1.1);
    const nearMesh = stack || new THREE.Mesh(rbox(1.1, 1.1, 1.1, 0.055, 1), wood);
    nearMesh.castShadow = true; nearMesh.receiveShadow = true;
    nearG.add(nearMesh);
    g.add(makeLOD(nearG, box, stack ? 45 : 18), band);
    const entry = { type: 'crate', def, group: g, pick: box, home: g.position.clone(), _box: new THREE.Box3() };
    box.userData.ent = entry;
    this.items.push(entry);
    this.crates.push(entry);
  }

  _mat(o) { return this.world._mat(o); }

  _steel() {
    return this._mat({ map: this.tex.sheet, roughness: 0.65, metalness: 0.55 });
  }

  // ---------- doors ----------
  _spawnDoor(def) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], def.pos[1], def.pos[2]);
    g.rotation.y = def.yaw || 0;
    this.scene.add(g);
    const frameMat = this._mat({ color: 0x23272e, roughness: 0.7, metalness: 0.5 });
    const post = new THREE.BoxGeometry(0.18, def.h + 0.2, 0.26);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(post, frameMat);
      m.position.set(s * (def.w / 2 + 0.09), def.h / 2, 0);
      g.add(m);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.54, 0.2, 0.26), frameMat);
    lintel.position.set(0, def.h + 0.1, 0);
    g.add(lintel);
    const barMat = new THREE.MeshBasicMaterial({ color: STATUS.ready });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.8, 0.07, 0.05), barMat);
    bar.position.set(0, def.h + 0.28, 0.1);
    g.add(bar);
    const panelMat = this._steel();
    const panels = [];
    const addPanel = (pw, px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.04, def.h - 0.06, 0.14), panelMat);
      p.position.set(px, def.h / 2, 0);
      p.userData.ent = null; // set below
      g.add(p);
      panels.push(p);
      return p;
    };
    if (def.slide === 'x2') {
      addPanel(def.w / 2, -def.w / 4);
      addPanel(def.w / 2, def.w / 4);
    } else if (def.slide === 'y') {
      addPanel(def.w, 0);
    } else {
      addPanel(def.w, 0);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const entry = { type: 'door', def, group: g, panels, picks: panels, barMat, openAmt: 0, target: 0, unlocked: !def.lock, at: new THREE.Vector3(def.pos[0], def.pos[1] + 1.2, def.pos[2]), base: panels.map((p) => p.position.clone()), _box: new THREE.Box3() };
    for (const p of panels) p.userData.ent = entry;
    this.items.push(entry);
    this.doors.push(entry);
  }

  _doorBox(door, out) {
    const { def } = door;
    const x = def.pos[0], y = def.pos[1], z = def.pos[2];
    const hw = def.w / 2, h = def.h, t = 0.14;
    if ((def.yaw || 0) === 0) {
      out.min.set(x - hw, y, z - t);
      out.max.set(x + hw, y + h, z + t);
    } else {
      out.min.set(x - t, y, z - hw);
      out.max.set(x + t, y + h, z + hw);
    }
    return out;
  }

  // ---------- switches ----------
  _spawnSwitch(def) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], def.pos[1], def.pos[2]);
    g.rotation.y = def.yaw || 0;
    this.scene.add(g);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.5), this._steel());
    ped.position.y = 0.55;
    ped.userData.ent = null;
    g.add(ped);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.8, 0.06),
      this._mat({ color: 0x11151b, roughness: 0.5, metalness: 0.4 }));
    face.position.set(0, 0.62, 0.28);
    g.add(face);
    const lever = new THREE.Group();
    lever.position.set(0, 0.42, 0.32);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07),
      this._mat({ color: 0xc8443c, roughness: 0.5, metalness: 0.3, emissive: 0x40100c, emissiveIntensity: 0.6 }));
    arm.position.y = 0.21;
    lever.add(arm);
    g.add(lever);
    const lampMat = new THREE.MeshBasicMaterial({ color: STATUS.locked });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lampMat);
    lamp.position.set(0.22, 0.95, 0.3);
    g.add(lamp);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    pick.position.y = 0.9;
    if (def.id === 'sw_breaker_b2') { pick.geometry = new THREE.BoxGeometry(0.9, 1.8, 0.54); pick.position.z = 0.18; }
    g.add(pick);
    const entry = { type: 'switch', def, group: g, pick, lever, lampMat, thrown: false, leverAmt: 0 };
    pick.userData.ent = entry;
    this.items.push(entry);
  }

  // ---------- pickups ----------
  // Extra 9: resting pose and surface height come from entity_meshes.js; the
  // spawner only places the group on the supporting surface (ground-resolved
  // for mudflat pickups) and wires the focus pick.
  _spawnPickup(def) {
    const surfY = def.ground ? this.world.groundHeight(def.pos[0], def.pos[2]) : def.pos[1];
    const { group, pick } = buildPickupMesh(def, ITEMS[def.item], (o) => this._mat(o), this.world);
    // Extra 20: story-anchored pickups (e.g. the ferry locker canister) copy
    // their anchor transform like _spawnNote does; the group stays parented to
    // the scene so save.js pickup restore works unchanged
    const anch = this.world.anchors && this.world.anchors[def.id];
    if (anch) { group.position.copy(anch.pos); if (anch.quat) group.quaternion.copy(anch.quat); }
    else group.position.set(def.pos[0], surfY, def.pos[2]);
    this.scene.add(group);
    const entry = { type: 'pickup', def, group, pick };
    pick.userData.ent = entry;
    this.items.push(entry);
  }

  // ---------- notes ----------
  _spawnNote(def) {
    const g = new THREE.Group();
    const anch = this.world.anchors && this.world.anchors[def.id];
    if (anch) { g.position.copy(anch.pos); g.quaternion.copy(anch.quat); }
    else {
      g.position.set(def.pos[0], def.pos[1], def.pos[2]);
      if (def.yaw != null) g.rotation.set(-0.5, def.yaw, 0, 'YXZ');
      else g.rotation.set(-0.5, (def.pos[0] * 3 + def.pos[2]) % 1.2 - 0.6, 0);
    }
    this.scene.add(g);
    const page = noteTexture(def);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.03),
      this._mat({ color: 0x3a3226, roughness: 0.9 }));
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5),
      this._mat({ map: page, roughness: 0.85, emissive: 0x2c2a22, emissiveMap: page, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    paper.position.z = 0.02;
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.03), this._mat({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.85 }));
    clip.position.set(0, 0.262, 0.028); clip.castShadow = true; g.add(clip);
    paper.userData.ent = null;
    g.add(board, paper);
    board.castShadow = true; board.receiveShadow = true; paper.receiveShadow = true;
    // volumetric pick with aim forgiveness: notes must be focusable from the
    // angles a player actually walks in at, not just dead-on
    const pick = new THREE.Mesh(anch ? new THREE.BoxGeometry(1.0, 1.0, 0.55) : new THREE.BoxGeometry(1.0, 1.2, 0.6),
      new THREE.MeshBasicMaterial({ visible: false }));
    if (anch) pick.position.set(0, 0, 0.22);
    pick.userData.noAO = true; pick.userData.noShadow = true;
    pick.castShadow = false; pick.receiveShadow = false;
    g.add(pick);
    const entry = { type: 'note', def, group: g, pick };
    pick.userData.ent = entry;
    this.items.push(entry);
  }

  // ---------- terminals ----------
  _spawnTerminal(def) {
    const { group, pick, screenMat } = buildTerminalMesh(def, this.tex, (o) => this._mat(o));
    group.position.set(def.pos[0], def.pos[1], def.pos[2]);
    group.rotation.y = def.yaw != null ? def.yaw : Math.atan2(156 - def.pos[0], -40 - def.pos[2]) * 0.15;
    this.scene.add(group);
    const entry = { type: 'terminal', def, group, pick, screenMat, phase: (def.pos[0] + def.pos[2]) % 3 };
    pick.userData.ent = entry;
    this.items.push(entry);
  }

  // ---------- per-frame ----------
  update(dt, elapsed, engine, state, ui) {
    this.doorBoxes.length = 0;
    for (const d of this.doors) {
      const rate = 1.5 * dt;
      if (d.openAmt < d.target) d.openAmt = Math.min(d.target, d.openAmt + rate);
      else if (d.openAmt > d.target) d.openAmt = Math.max(d.target, d.openAmt - rate);
      const { def } = d;
      for (let pi = 0; pi < d.panels.length; pi++) {
        const p = d.panels[pi], base = d.base[pi];
        if (def.slide === 'y') p.position.y = base.y + d.openAmt * def.travel;
        else if (def.slide === 'x2') {
          const s = pi === 0 ? -1 : 1;
          p.position.x = base.x + s * d.openAmt * def.travel;
        } else p.position.x = base.x + d.openAmt * def.travel;
      }
      const col = !d.unlocked ? STATUS.locked : (d.openAmt > 0.5 ? STATUS.open : STATUS.ready);
      d.barMat.color.setHex(col);
      if (d.openAmt < 0.75) this.doorBoxes.push(this._doorBox(d, d._box));
    }
    for (const c of this.crates) {
      if (this.skills && this.skills.held === c) continue;
      const cb = c._box;
      cb.min.set(c.group.position.x - 0.55, c.group.position.y - 0.55, c.group.position.z - 0.55);
      cb.max.set(c.group.position.x + 0.55, c.group.position.y + 0.55, c.group.position.z + 0.55);
      this.doorBoxes.push(cb);
    }
    for (const s of this.items) {
      if (s.type === 'switch') {
        const target = s.thrown ? -0.9 : 0.5;
        s.leverAmt += (target - s.leverAmt) * Math.min(1, 8 * dt);
        s.lever.rotation.x = s.leverAmt;
        s.lampMat.color.setHex(s.lampHex != null ? s.lampHex : (s.thrown ? STATUS.open : STATUS.locked));
      } else if (s.type === 'terminal' && s.screenMat) {
        // Extra 9: bloom-safe CRT shimmer, no arcade bob or spin on pickups
        s.screenMat.emissiveIntensity = 0.90 + 0.04 * Math.sin(elapsed * 11 + s.phase);
      }
    }
    this._focus(engine, ui);
  }

  _focus(engine, ui) {
    this.focused = null;
    if (!engine.active || engine.paused || ui.modal || ui.menu) {
      ui.setPrompt('');
      ui.setReticle(false);
      return;
    }
    const cam = engine.camera;
    this._ray.set(cam.position, cam.getWorldDirection(this._dir));
    // NPCs get conversation range (3.6 m); world items stay at 3.0 m
    this._ray.far = 3.6;
    const meshes = _meshScratch;
    meshes.length = 0;
    for (const it of this.items) {
      if (it.type === 'pickup' && it.taken) continue;
      if (it.picks) { for (const m of it.picks) meshes.push(m); }
      else if (it.pick) meshes.push(it.pick);
    }
    for (const st of this.secTargets) {
      if (st.active()) meshes.push(st.pick);
    }
    for (const st of this.npcTargets) {
      if (st.active()) meshes.push(st.pick);
    }
    const hits = this._ray.intersectObjects(meshes, false);
    for (const h of hits) {
      const ent = h.object.userData.ent;
      if (!ent) continue;
      if (h.distance > (ent.type === 'npc' ? 3.6 : 3.0)) continue;
      const occ = engine.octree ? engine.octree.rayIntersect(this._ray.ray) : null;
      if (!occ || occ.distance > h.distance - 0.08) this.focused = ent;
      break;
    }
    ui.setPrompt(this.focused ? this.promptFor(this.focused, engine, ui) : '');
    ui.setReticle(!!this.focused);
  }

  promptFor(it, engine, ui) {
    if (it.type === 'npc') return it.label;
    const def = it.def;
    if (it.type === 'door') {
      if (!it.unlocked) {
        if (def.key && ui.hasItem(def.key)) return 'Unlock ' + def.label;
        if (def.lock === 'code' || def.lock === 'keypad') {
          const st = ui.opts.getState && ui.opts.getState();
          let hint = '';
          if (def.note && st && st.flags['note_' + def.note]) hint = ' (code ' + def.code + ' known)';
          else if (this.skills && st && this.skills.lvl(st, 'locks') > 0) hint = ' · or try to pick it';
          return 'Enter code — ' + def.label + hint;
        }
        return 'Locked — ' + def.label;
      }
      return it.openAmt > 0.5 ? 'Close ' + def.label : 'Open ' + def.label;
    }
    if (it.type === 'pickup') return 'Take ' + ITEMS[def.item].name;
    if (it.type === 'note') {
      const st = ui.opts.getState && ui.opts.getState();
      if (def.ledger && st && !st.ending) {
        return st.story && st.story.met === 'yes' ? 'Decide the last entry' : 'The Tally terminal — last entry';
      }
      return def.ledger ? 'Read the last entry' : 'Read note';
    }
    if (it.type === 'switch') return this.onSwitchPrompt ? this.onSwitchPrompt(it) : (it.thrown ? def.label + ' (pulled)' : 'Flip ' + def.label);
    if (it.type === 'terminal') return 'Use terminal';
    if (it.type === 'sec') return typeof it.label === 'function' ? it.label() : it.label;
    if (it.type === 'speaker') return def.label;
    if (it.type === 'crate') {
      if (this.skills && this.skills.held === it) return 'Set the crate down';
      const st = ui.opts && ui.opts.getState ? ui.opts.getState() : null;
      return st && this.skills && this.skills.riderOn(st, 'ballast') ? 'Lift crate' : 'Too heavy to lift without Ballast';
    }
    return 'Interact';
  }

  // ---------- interaction ----------
  interact(engine, state, ui) {
    // holding a Ballast crate: F sets it down without needing to aim at it
    if (this.skills && this.skills.held && this.onCrate) {
      this.onCrate(this.skills.held, state, ui);
      return;
    }
    const it = this.focused;
    if (!it) return;
    const def = it.def;
    if (it.type === 'door') {
      if (!it.unlocked) {
        if (def.key && ui.hasItem(def.key)) {
          this.unlockDoor(def.id);
          if (this.audio) this.audio.doorUnlock();
          engine.rumble('door');
          state.flags['unlock_' + def.id] = true;
          ui.toast('Your card works. The ' + def.label.toLowerCase() + ' slides open.');
          return;
        }
        if (def.lock === 'code' || def.lock === 'keypad') {
          if (this.audio) this.audio.locked(it.at);
          ui.showKeypad(def, state);
          return;
        }
        if (this.audio) this.audio.locked(it.at);
        shake('interact', engine);
        ui.toast('It\'s locked, and you can\'t open it from here.');
        return;
      }
      it.target = it.target > 0.5 ? 0 : 1;
      if (this.audio) this.audio.door(it.target === 1);
      engine.rumble('door');
      return;
    }
    if (it.type === 'pickup') {
      if (this.onPickup && !this.onPickup(def, state, ui)) { this.focused = null; return; }
      if (this.audio) this.audio.pickup(def.item);
      it.taken = true;
      it.group.parent.remove(it.group);
      state.flags['pickup_' + def.id] = true;
      this.focused = null;
      return;
    }
    if (it.type === 'sec') {
      it.act(engine, state, ui);
      this.focused = null;
      return;
    }
    if (it.type === 'note') {
      if (def.id === 'note_harrow' && !state.flags['note_' + def.id] && this.audio) stairwell(this.audio, .6);
      state.flags['note_' + def.id] = true;
      if (def.ledger) state.flags.foundLedger = true;
      // S4: the shrine opens the script's finale itself, never the M2 note modal
      if (def.ledger && !state.ending && this.onLedger) { this.onLedger(state, ui); return; }
      ui.showNote(def);
      return;
    }
    if (it.type === 'switch') {
      if (this.onSwitchDispatch && this.onSwitchDispatch(it, state, ui)) return;
      if (it.thrown) { ui.toast(def.label + ' is already pulled.'); return; }
      it.thrown = true;
      if (this.audio) this.audio.switchFlip();
      if (def.action === 'pumpPower') {
        if (this.onSwitch) this.onSwitch(def, state, ui);
        else {
          state.flags.pumpPowerOff = true;
          this.world.setPumpPower(true);
          ui.toast('You pull Breaker B-2. The channel goes dark, and the water is safe to cross.', true);
        }
      }
      return;
    }
    if (it.type === 'terminal') {
      if (this.onTerminal) this.onTerminal(def, state, ui);
      else ui.toast(def.status, true);
    }
    if (it.type === 'npc') {
      if (this.onDialogue) this.onDialogue(it.npc, state, ui);
      return;
    }
    if (it.type === 'speaker') {
      if (this.onDialogue) this.onDialogue(def, state, ui);
    }
    if (it.type === 'crate') {
      if (this.onCrate) this.onCrate(it, state, ui);
    }
  }

  getDoor(id) { return this.doors.find((d) => d.def.id === id) || null; }

  // keep the physical breaker lever in sync when a node cuts the channel
  syncBreaker(state) {
    const sw = this.items.find((i) => i.type === 'switch' && i.def.id === 'sw_breaker_b2');
    if (sw) sw.thrown = !!state.flags.pumpPowerOff;
    this.world.setPumpPower(!!state.flags.pumpPowerOff);
  }

  unlockDoor(id) {
    const d = this.doors.find((x) => x.def.id === id);
    if (!d) return false;
    d.unlocked = true;
    d.target = 1;
    return true;
  }
}
