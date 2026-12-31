# Remnant Shrugged: build brief, level one

Build a playable first-person immersive sim for the browser. Scope is ONE finished level, "Low Water".
This is an original game. Use only the names, places and story below, or new ones you invent. Do not use names,
characters, factions, maps, dialogue, logos, music or HUD layouts from any existing game, film or book.

## World
- The harbour city of Osmere was run for thirty years by a civic machine, the Tally. It set the tides, the trams, the
  rents. Eleven nights ago it stopped answering. Nothing is broken. It simply let go. People say it shrugged.
- You are Varga, a loss adjuster. Your job is to find out what a disaster cost and who pays. Your insurer has
  fitted you with "riders": implants that run on a charge meter.
- The Sluice Guard: tired municipal troops who still hold the barrier and have not been paid since the silence.
- The Kneeling: pilgrims who believe the Tally is a saint in retreat. Some are armed. Most are not.
- Level one is Saltgate, a storm-surge barrier across the harbour mouth, at night, at low tide.

## Level: Low Water
Goal: reach the gate-control hall and recover the Tally's last ledger entry. Then choose who gets it.
1. Mudflat landing: a beached ferry, wading water, the lit skyline across the harbour. Teaches movement.
2. Causeway checkpoint: Sluice Guard, one camera, one searchlight.
3. Pump gallery: narrow blue-lit service corridors, flooded lower path, electrified water that can be switched off.
4. Pilgrim camp in the turbine hall: unarmed people, a speaker named Brother Oake, a dialogue with real consequences.
5. Gate-control hall: a tall ribbed machine chamber with arcing light and a shrine built from server parts.
Every objective needs at least three working routes: force, stealth or non-lethal, and hacking or environment.

## Look and sound
- Chunky low-poly architecture, large plain shapes, hand-made canvas textures. Night exteriors nearly black, set
  against a dense burning skyline of sodium orange and magenta. Interiors cold blue with small warm lamps.
- Machine-as-saint motifs: halos made of cable trays, votive candles on racks, ribbed vaults like the inside of a hull.
- Fog, steam, wet ground, light bloom, ACES tone mapping. One shadow-casting main light; few point lights per room.
- HUD: original. Thin bone-white ledger lines and figures along the lower left, like an accounts book. No framed
  metal panels, no body silhouette, no numbered row of item boxes along the bottom.
- Rendering: PBR materials, 4096 PCFSoft shadows for the main light, PMREM reflections from a procedural scene, rain,
  instanced repeated geometry, optional CRT overlay.
- All sound synthesised with Web Audio. No external assets of any kind.

## Play
- Tools: rivet pistol, shock baton (non-lethal), pry bar, line rifle (automatic), survey rifle (long range), flare
  mortar (heavy), and three throwables: foam, smoke and jammer. Limited carrying space.
- Eight skills bought with points found in the level: Sidearms, Long Arms, Heavy Tools, Locks, Wiring, Systems,
  Swimming, Fieldwork. Aim steadiness follows the matching skill.
- Eight riders that drain charge: Surefoot (speed), Hush (quiet steps), Tidelung (breath), Second Look (see through
  walls briefly), Ballast (lift and throw heavy things), Mend (slow healing), Steady (aim), Bulwark (absorb damage).
- Hackable terminals with a text interface: mail, cameras, doors, pumps. Codes are written on notes in the level.
- Security: cameras, tripwire beams, one fixed turret, one walking barrier drone. All can be avoided, disabled or hacked.
- Guards: patrol, suspicious, alert, search, flee. Sight cones, hearing, and pilgrims who react to violence.
- Dialogue and endings come from the script in ./src/story/. See The script, below.
- Autosave at each area, plus manual save and load, in localStorage.

## Controls
- Keyboard and mouse: WASD, mouse look, Shift run, Ctrl crouch, Space jump, Q/E lean, F interact, left click use tool,
  R reload, number keys select, Tab inventory, Esc pause.
- DualShock 4 through the Gamepad API, standard mapping, usable from title screen to ending without a keyboard:
  sticks move and look (radial dead zone 0.15, adjustable sensitivity, invert option), Cross jump, Circle crouch,
  Square interact/reload, Triangle inventory, L1/R1 lean, L2 aim, R2 use tool, L3 run, R3 rider,
  D-pad select, Options pause. Hot-plug must work. Prompts switch to match the last device used.

## Technical rules
- three.js r160 and its addons are already in ./vendor/, mapped by the importmap in index.html. Plain ES modules in
  ./src/, one ./index.html, no build step, no network requests.
- File map: src/engine.js (loop, input, pointer lock, capsule collision), gamepad.js, world.js (level builder),
  entities.js, ai.js, items.js (inventory, tools), skills.js (skills and riders), dialogue.js, hacking.js,
  ui.js (HUD, menus), audio.js, save.js, main.js. Split any file that passes 600 lines.
- Make targeted edits; do not rewrite a file to change a few lines.
- Quality setting Low/Med/High. F3 shows fps, frame ms, draw calls, triangles and position. F4 toggles noclip and
  invulnerability.
- Expose `window.__rs = { state(), teleport(area), setInput(partial) }` for automated checks. `state()` returns
  area, position {x,y,z}, yaw, health, charge, objective, inventory, flags, guards (array), skills, riders and ending.
  Area ids, in order: mudflat, causeway, pump, camp, gate. Expose it as soon as the game can be driven. With
  `?autostart=1` in the address, skip the title screen.
- README.md: file map, controls, milestone checklist. No placeholders and no TODOs.
- Serve only on 127.0.0.1.

## Milestones
Work on ONE milestone per handoff. Do not commit: the harness commits after review.
- M1 movement, collision, gamepad, landing area
- M2 all five areas connected, pickups, doors, notes
- M3 tools, guards, security, damage, stealth
- M4 skills, riders, terminals, dialogue
- M5 endings, save/load, audio, menus, polish

- Then, in this order and with these ids: C1 controller feedback, G1 light and grounding, S1 script engine, G2 settings
  and smooth frames, S2 script in the world, S3 the job on screen, S4 endings and notes, G3 materials and density

M1 to M5 are finished. Keep them working.

### C1 Controller feedback
A person playing on a DualShock 4 must see its buttons, not keyboard keys, and feel the game answer.
- Draw the symbols yourself as crisp SVG: cross, circle, square, triangle, l1, r1, l2, r2, l3, r3, ls, rs, dpad-up,
  dpad-down, dpad-left, dpad-right, options. Use the shapes and colours players know, on a dark round or trigger-shaped
  key. Each one is an element with `data-glyph="<name>"`. A pad whose id says Xbox gets A, B, X, Y, LB, RB, LT, RT.
- They replace keyboard text everywhere at once: HUD hints, world prompts, pickups, conversations, terminals,
  inventory, skills, pause, title, endings. One function returns the right prompt for an action, and nothing else names
  a key. The last device used decides, within a tenth of a second. Stick drift never counts as use. In controller mode
  nothing on the screen says WASD, LMB or RMB; in keyboard mode no controller symbol is visible.
- The hint line on the HUD shows at least cross (jump), square (interact) and r2 (use tool).
- Symbols react. While its button is held an element has the class `pressed`: it sinks, brightens and glows, then
  springs back. Triggers fill with how far they are pulled. Holding to do something draws a ring around the symbol.
  An action that is not possible shakes it once. A prompt that has just become available pops in.
- Rumble through `gamepad.vibrationActuator` where it exists, different for a shot, a hit taken, a landing, a door, a
  shock, a hack finishing and a conversation that turns. Add an on/off setting. Never throw when it is missing.
- Respect prefers-reduced-motion.

### G1 Light and grounding
The game is too dark to play and nothing sits on the ground. This is presentation only: no new mechanics.
- Ambient occlusion with GTAOPass from ./vendor/addons, so corners, feet, crates and pipes meet the floor. Tune it to be
  soft and never dirty, and keep it off the tool in your hands, rain, glow and fog.
- Replace the flat fill with a designed rig for each area: a key with shadows, a sky or ceiling fill, warm bounce from
  the lamps, and a cool rim so people and things you can use stand out from what is behind them. Give each indoor
  area its own colour. Night stays night, but the floor ahead, the way on and every person can be read.
- Blacks keep detail and lamps keep colour: ACES, correct sRGB, bloom only above 1.0 and restrained, mist that deepens
  with distance and height. No chromatic aberration or heavy vignette.
- Edges are smooth: a multisampled composer target (`samples`), then SMAA. Every tiling texture at 16x anisotropy.
- The tools and throwables in your hand are lumps, and the canister fills the screen. Rebuild them with rounded
  forms, bevels, two or three materials, wear and a sensible size in the lower right corner.
- Hide the HUD and crosshair behind any menu. Today the status panel runs under the pause menu.
- Add to `window.__rs`: `graphics(partial)` merges and applies settings at once and returns them all (`preset` is low,
  medium, high or ultra; `ao` is true or false), `freeze(on)` stops time while drawing goes on, and `stats()` returns
  drawCalls, triangles, textures, programs, pixels (drawn per pass) and passes.

### G2 Settings and smooth frames
A steady frame time matters more than any effect.
- One settings schema drives everything, is saved, and applies live without a restart. Low must run on a weak laptop
  and still be readable; medium, high and ultra must each be a real step in cost, not a label. Per setting: shadow size,
  AO quality, bloom, antialiasing, texture size, draw distance, rain and clutter, reflections, render scale.
- One flat settings screen, no menus inside menus, for mouse, keyboard and controller, with the game visible behind it
  and one line on what each setting does and whether it costs GPU, CPU or memory. Also: field of view, frame rate cap
  (30, 60, 120, none), render scale with a sharpening slider, dynamic resolution on or off, texture memory apart from
  the preset, full screen, any window shape from 16:10 to 32:9.
- A browser cannot choose the refresh rate or V-sync, or use DLSS, FSR, XeSS or MetalFX. Leave those out; do not fake
  them. Dynamic resolution lowers the render scale when frames run long and raises it slowly.
- Compile every shader and upload every texture behind the loading screen with `renderer.compileAsync` and
  `initTexture`, for all five areas, every tool, effect and quality level. Nothing compiles during play.
- Fixed-step simulation at 60 a second, drawing interpolated between steps, camera look at full display rate.
- No allocation in anything that runs each frame. Instance what repeats.
- `npm run perf` prints average, 1% low, 0.1% low, worst frame, draw calls and triangles for each quality level. Put the
  table in README.md, with the date, and say plainly what is weak.

### The script
./src/story/ holds the finished script as data. Never edit those files; the check compares them with the originals.
It replaces src/dialogue_trees.js, Oake's conversation in src/dialogue.js, and the choices and epilogues in
src/endings.js. Delete what it replaces. Where older text in this brief or the game disagrees, the script is right.
- state.js: FLAGS (every fact the story keeps, '' to begin), SKILLS (a fact is 'yes' when that skill has a point),
  ACTS (things done by hand: allowed from area `from` to area `until` when `if` holds; doing one sets `do`),
  `test(cond, s)`, `text(say, s)`.
- mudflat.js, causeway.js, inner.js, gate.js: one export per conversation. Possible from `area` to `until` (or the end)
  while `alive` holds; `once` means one time. Begin at the first `start` whose `if` holds. Arriving at a node sets its
  `do`. Show `text(node.say, s)` and the options whose `if` holds, in order; leave out an option whose `need` item is
  not carried. Choosing sets `do`, applies `fx`, then goes to `go`; null ends the talk. `who` and `alt` say who speaks.
- `line: true` is a call in your ear, not a person. `auto: true` opens by itself the first time you enter its area.
- Text in [square brackets] is something seen or done, so style it apart from speech.
- endings.js: `epilogue(s)` gives title and paragraphs. `ending` being set ends the game.
- `s` is one object, kept in the save file. `area` in it follows the player.

### S1 Script engine
The conversation window runs entirely from the script. Add to `window.__rs`, each taking effect at once and through the
same code the player's own input uses:
- `story()` returns a copy of the facts. `talk(id)` opens a conversation and returns true, or false if not allowed.
- `line()` returns `{ id, node, who, text, options: [{ text }] }` for what is on screen, or null. `choose(i)` picks one.
- `act(id)` does one of ACTS, in the world as well as in the facts (a kill kills that person), and returns true, or
  false if not allowed. `epilogue()` returns the ending on screen, or null.
- `teleport(area)` sets `area`, and the call that belongs to that area opens.
The check plays random routes through these and compares every line, option, fact and ending with the script. A new game
starts with every fact ''. No conversation may open that the script would not open.

### S2 Script in the world
- Everyone in the script is in the level where the script says. Corporal Osei is new: young, armed, guarding the
  gate hall door. `nadia=sold` or a death removes the person. Mara, with two men and a lamp, is in the shrine doorway
  once `met` is set, unless `mara=dead`. She is not on the mudflat after you leave it.
- Every one of ACTS can be done by hand in its place, with a prompt, and its result is visible: the breaker handle,
  the plate behind it, the channel leads, the recorder on the ferry, the checkpoint terminal, the shut gate.
  `b2=cut` or `b2=iso` makes the channel safe. `thin_guard` happens when the fourth Sluice Guard dies.
- Every `fx` does what it says. "truce causeway" stands those guards down, "alert" readies the gate hall, "camp
  scatters" does that, "fight two men, no riders" is a fight the player can win or lose. `defied` turns the riders off.
- Shooting someone the script knows sets that act. Killing nobody must stay possible from start to finish, and so must
  finishing with every person dead.
- A player who has no idea what to do is still told: the objective always names the next place or person.

### S3 The job on screen
- A node's `hud` text is a work order. It arrives in the corner as the objective and stays readable in the ledger.
  Ticking it off prints ACCEPTED or SIGNED with I. VARGA and the time, small but always legible. It is meant to look
  harmless. Do not explain it, highlight it or hint at it anywhere.
- Conversations keep the person in view with the light on their face, let the player read at their own speed, and
  never show a fact, a score or a [CONSEQUENCE] tag. The player should notice results, not be told of them.

### S4 Endings and notes
- The final scene, the choice and the epilogue run from the script, with a slow, quiet presentation, one paragraph at a
  time, then what the player did, then a way back to the last autosave.
- Rewrite the notes, terminals and logs so that all of them agree with the script: the plate reads SUMP 1, SUMP 2, G3
  DRIVE (TEMP); nothing says the breaker does "nothing else"; three gates are shut by hand every night. Codes stay.
- Each objective keeps its three working routes.

### G3 Materials and density
- Nothing looks like plain plastic. Wet concrete, painted steel, rust, brass, canvas, glass and rubber each get their
  own roughness, metalness and fine normal detail, with wear on edges, stains under pipes and variation across large
  tiles so that no repeat shows. Puddles reflect.
- Fill the level with things that belong there, instanced: cables, valves, crates, sandbags, litter, cups, coats, signs,
  mooring rope. Do not block a route or hide something the player needs.
- Rounded silhouettes for what is near, simpler versions further away, without visible popping.
- A colour grade through LUTPass, gentle, one for outdoors and one for each indoor area.
- Judge your own before and after pictures harshly. Undo anything that costs more than it gives.

### Afterwards
Improve what a player would notice first. Do NOT remodel people or change how their bodies are built: finished
models are being made elsewhere and will replace them. Keep the code that builds a person behind one function.

`npm run check` takes three to ten minutes, so give the command a 15 minute limit and let it finish. It prints which
milestones it is checking. It reads the numbers it needs from the game, so never return made-up ones from a hook.

Run `npm run check` before you finish and fix every error. The harness supplies this check; do not edit it. It serves
the game, fails on console or page errors and on a software renderer, plays keyboard and simulated gamepad input, saves
a screenshot and prints fps and draw calls. A black, flat or broken frame is a failure.

Reviewer: the diff you are shown is cut off at 18,000 characters. Read the files in the working directory yourself, and
look at the newest pictures in ./shots/ (now-*.jpg shows all five areas), before giving a verdict.
