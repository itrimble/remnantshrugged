"""Every sound event in the game: what it is mixed from and how it is played.
A clip is a list of layers; a layer is (recording, how to cut it). See mix.py."""
OGA = 'https://opengameart.org/content/'
def _p(title, by, page): return {'title': title, 'author': by, 'page': page, 'licence': 'CC0 1.0', 'checked': '2026-12-28'}
SOURCES = {
    'sfx100': _p('100 CC0 SFX', 'rubberduck', OGA + '100-cc0-sfx'),
    'sfx100b': _p('100 CC0 SFX #2', 'rubberduck', OGA + '100-cc0-sfx-2'),
    'woodmetal': _p('100 CC0 metal and wood SFX', 'rubberduck', OGA + '100-cc0-metal-and-wood-sfx'),
    'water': _p('40 CC0 water / splash / slime SFX', 'rubberduck', OGA + '40-cc0-water-splash-slime-sfx'),
    'loops': _p('30 CC0 SFX loops', 'rubberduck', OGA + '30-cc0-sfx-loops'),
    'bang': _p('25 CC0 bang / firework SFX', 'rubberduck', OGA + '25-cc0-bang-firework-sfx'),
    'rpg': _p('50 RPG sound effects', 'Kenney', OGA + '50-rpg-sound-effects'),
    'ui': _p('Interface Sounds', 'Kenney', OGA + 'interface-sounds'),
    'scifi': _p('Sci-Fi Sounds', 'Kenney', OGA + 'sci-fi-sounds'),
    'magnum22': _p('Gunshots (22 Magnum)', 'kurt', OGA + 'gunshots'),
    'pistol22': _p('Gunshots (22 Pistol)', 'kurt', OGA + 'gunshots'),
    'grunts': _p('grunts of male death and pain', 'thebardofblasphemy', OGA + 'grunts-male-death-and-pain'),
    'own': {'title': 'Synthesised live in src/audio.js', 'author': 'this project', 'page': None, 'licence': 'original', 'checked': '2026-12-28'},
}
for n in ('0165 0234 0235 0303 0304 0397 0437 0438 0495 0514 0709 0952 1092 1318 1355 1356 1357 1358 1359 1539 1540 1586 1771 1773 1776 1795 1798 '
          '1799 1800 1801 1845 1984 1985 1986 1988 1989 1990 1991 1992 1994 2358 2359 2452 2453 2454 2455 2456 2459 2460 2461 2462 2463 2464 2465 2842 2853 2854 '
          '3061 3062 3063 3442 3443 1530 1531 1532 1533 1534').split():
    SOURCES['bsb/' + n] = _p('BigSoundBank recording ' + n, 'Joseph SARDIN', 'https://bigsoundbank.com/s%s.html' % n)

# How loud each family is against the others, in decibels.
ABOUT = 'Clips were chosen and cut by measurement and by picture (loudness, pitch, length, spectrum), not by a person listening. Change them in art/sounds/recipes.py.'
# Which family of sounds a door uses. Anything not named here is a powered door.
DOORS = {'default': 'power', 'door_mudflat_gate': 'gate', 'door_guardhouse': 'manual', 'door_camp_upper': 'manual'}
# The name a floor or wall gives in the game -> the sounds it uses.
SURFACES = {'default': 'concrete', 'step': {'mud': 'mud', 'water': 'water', 'grate': 'grate', 'steel': 'plate', 'timber': 'wood', 'concrete': 'concrete'},
            'impact': {'mud': 'mud', 'water': 'water', 'grate': 'metal', 'steel': 'metal', 'timber': 'wood', 'concrete': 'concrete', 'cloth': 'cloth'}}
BUSES = {'steps': -9, 'weapons': -1, 'impacts': -4, 'doors': -4, 'props': -5, 'machines': -11, 'body': -3, 'stealth': -6, 'gear': -8, 'ui': -14}

def b(n): return 'bsb/%s.ogg' % n
def s1(n): return 'sfx100/x/%s.ogg' % n
def s2(n): return 'sfx100b/x/sfx100v2_%s.ogg' % n
def wm(n): return 'woodmetal/x/%s.ogg' % n
def rp(n): return 'rpg/x/OGG/%s.ogg' % n
def ui(n): return 'ui/x/Audio/%s.ogg' % n
def L(src, **k): return (src, k)
E = {}
def ev(id, cat, make=(), **k): E[id] = dict(cat=cat, make=[list(m) for m in make], **k)

# ---------- movement ----------
WALK = [0.74, 1.12, 1.44, 0.40]; RUN = [0.67, 1.93, 4.38, 13.96, 24.57, 25.14]
body = lambda t, g=0, lp=900: L(b('0514'), at=t, dur=0.26, g=g, lp=lp, fo=0.12)
S = dict(range=[2.2, 26], pitch=[0.94, 1.06], vary=2, max=6)
ev('step.concrete.walk', 'steps', [[body(t, 0, 2600), L(b('1318'), at=r, dur=0.2, g=-9, fo=0.1)] for t, r in zip(WALK, RUN)], gain=-3, **S)
ev('step.concrete.sprint', 'steps', [[L(b('1318'), at=r, dur=0.3, fo=0.14), L(b('2454'), at=0.17, dur=0.2, g=-8, lp=260, fo=0.1)] for r in RUN], gain=1, **S)
MUD = [0.57, 2.49, 3.33, 6.5, 7.87, 8.5]
ev('step.mud.walk', 'steps', [[L(b('0495'), at=t, dur=0.36, fo=0.14, lp=6000), L(b('0514'), at=0.74, dur=0.2, g=-10, lp=300)] for t in MUD], gain=-3, **S)
ev('step.mud.sprint', 'steps', [[L(b('0495'), at=t, dur=0.3, r=1.12, fo=0.1, lp=7500), L(b('2454'), at=0.17, dur=0.22, g=-6, lp=260)] for t in MUD], gain=1, **S)
WET = ['1530', '1532', '1533', '1534']
ev('step.water.walk', 'steps', [[L(b(w), dur=0.5, fo=0.25, lp=5200), L('water/x/splash_%02d.ogg' % (i + 3), g=-7, dur=0.4, fo=0.2)] for i, w in enumerate(WET)], gain=-2, **S)
ev('step.water.sprint', 'steps', [[L(b(w), dur=0.7, fo=0.35, r=0.86), L('water/x/splash_%02d.ogg' % (i + 7), g=-3, dur=0.5, fo=0.25), L(b('2454'), at=0.17, dur=0.2, g=-9, lp=260)] for i, w in enumerate(WET)], gain=2, **S)
GR = [0.33, 0.98, 1.59, 2.23, 4.07]; SH = [1, 2, 4, 6, 3]
ev('step.grate.walk', 'steps', [[L(b('1845'), at=t, dur=0.3, fo=0.12), L(wm('metal_sheet_%02d' % n), g=-11, r=0.8, hp=500, lp=5500, fo=0.15), L(s2('metal_0%d' % (i + 1)), g=-19, d=0.015)] for i, (t, n) in enumerate(zip(GR, SH))], gain=-1, **S)
ev('step.grate.sprint', 'steps', [[L(b('1845'), at=t, dur=0.3, fo=0.12), L(wm('metal_sheet_%02d' % n), g=-4, r=0.72, hp=250, lp=6500, fo=0.18), L(b('2454'), at=0.17, dur=0.2, g=-7, lp=260), L(s2('metal_0%d' % (i + 1)), g=-12, d=0.02)] for i, (t, n) in enumerate(zip(GR, SH))], gain=2, **S)
PL = ['metal_01', 'metal_03', 'metal_08', 'metal_09']
ev('step.plate.walk', 'steps', [[body(t, 0, 1500), L(s1(m), g=-11, r=0.9, lp=2600, dur=0.35, fo=0.2)] for t, m in zip(WALK, PL)], gain=-5, **S)
ev('step.plate.sprint', 'steps', [[L(b('1318'), at=r, dur=0.26, fo=0.12), L(s1(m), g=-4, r=0.86, lp=3400, dur=0.42, fo=0.24)] for r, m in zip(RUN, PL)], gain=1, **S)
WD = [1.11, 1.74, 2.32, 3.49, 4.83]
ev('step.wood.walk', 'steps', [[L(b('0165'), at=t, dur=0.27, fo=0.1), L(s2('footstep_wood_0%d' % (i % 4 + 1)), g=-9)] for i, t in enumerate(WD)], gain=-2, **S)
ev('step.wood.sprint', 'steps', [[L(b('0165'), at=t, dur=0.27, fo=0.1), L(s1('wooden_0%d' % (i % 3 + 1)), g=-9, r=0.8, lp=3000)] for i, t in enumerate(WD)], gain=1, **S)
ev('move.gear', 'steps', [[L(rp('beltHandle2'), g=-6, lp=6000), L(rp('cloth2'))], [L(rp('clothBelt'), dur=0.4, lp=6000, fo=0.2)], [L(rp('cloth3')), L(rp('beltHandle1'), g=-9, d=0.05, lp=6000)]], gain=-11, pitch=[0.9, 1.1], vary=3, range=[1.5, 12], max=2)
ev('move.jump', 'steps', [[L(rp('cloth1')), L(b('0514'), at=0.74, dur=0.2, g=-6)], [L(rp('cloth3')), L(b('0514'), at=1.12, dur=0.2, g=-6)]], gain=-4, pitch=[0.95, 1.05], range=[2, 18], max=2)
ev('move.land', 'steps', [[L(b(n), at=t, dur=0.34, fo=0.15, lp=1800), L(rp('beltHandle2'), g=-16, d=0.05)] for n, t in (('2454', 0.16), ('2453', 0.15), ('2455', 0.13))], gain=-1, pitch=[0.95, 1.05], range=[3, 26], max=2)
ev('move.land.hard', 'steps', [[L(b(n), at=t, dur=0.7, fo=0.3), L(b('2454'), at=0.16, dur=0.5, g=-2, r=0.8, lp=300), L(rp('clothBelt'), g=-14, d=0.06)] for n, t in (('2452', 0.09), ('2456', 0.57))], gain=6, pitch=[0.94, 1.02], range=[4, 34], max=2)

# ---------- weapons and tools ----------
W = dict(range=[7, 110], pitch=[0.97, 1.03], vary=1, max=8)
P22 = [0.135, 0.585, 1.39, 1.745]
ev('rivet.fire', 'weapons', [[L('pistol22/dl.wav', at=t, dur=0.3, fo=0.2), L(b('2853'), g=-5, r=1.12, dur=0.5, lp=1400, fo=0.35), L(b('0438'), at=0.05, dur=1.0, g=-10, hp=250, fo=0.7), L(s2('air_03'), g=-15, d=0.03, hp=1500), L(wm('metal_hit_01'), g=-14, d=0.012, r=0.9)] for t in P22], gain=3, **W)
ev('rivet.action', 'weapons', [[L(b('1994'), at=0.03, g=-2), L(b('1985'), at=0.07, dur=0.3, r=1.25, g=-5, d=0.03)], [L(b('1992'), at=0.07, g=-2), L(b('1986'), at=0.05, dur=0.32, r=1.25, g=-5, d=0.03)], [L(s1('metal_11'), at=0.05, r=0.9, g=-3), L(b('1985'), at=0.3, dur=0.17, g=-5, d=0.05)]], gain=-8, pitch=[0.96, 1.05], range=[2, 14], max=2)
ev('rifle.line.fire', 'weapons', [[L('magnum22/dl.wav', at=t, dur=0.4, fo=0.3), L(b('2854'), g=-2, dur=0.6, lp=1800, fo=0.4), L(b('0437'), at=0.04, dur=1.6, g=-9, fo=1.1)] for t in (0.225, 0.93, 1.65)], gain=1, **W)
ev('rifle.survey.fire', 'weapons', [[L(b('0397'), at=1.01, dur=1.7, fo=1.0), L(b('2853'), g=-2, r=r, dur=0.7, fo=0.4), L('bang/x/cannon_01.ogg', g=-9, lp=500)] for r in (0.8, 0.86, 0.75)], gain=2, **W)
ev('rifle.bolt', 'weapons', [[L(b('1984'), at=0.1, dur=0.5, fo=0.1), L(b('1989'), at=0.09, dur=0.35, g=-1, d=0.38)], [L(b('1986'), at=0.05, dur=0.3), L(b('1991'), at=0.24, dur=0.4, d=0.36)]], gain=-3, pitch=[0.96, 1.03], range=[2, 16], max=1)
ev('flare.fire', 'weapons', [[L('bang/x/cannon_02.ogg'), L(s2('air_03'), g=-6, d=0.02, r=0.7)], [L('bang/x/cannon_04.ogg'), L(s2('air_03'), g=-6, d=0.02, r=0.62)]], gain=0, **W)
ev('gun.dry', 'weapons', [[L(b('1992'), at=0.07)], [L(b('1994'), at=0.03)]], gain=-2, pitch=[0.97, 1.04], range=[1.5, 10], max=1, gap=0.12)
ev('gun.reload', 'weapons', [[L(b('1988'), at=0.31, dur=0.3), L(b('1984'), at=0.1, dur=0.35, g=-6, d=0.16)], [L(b('1990'), at=0.35, dur=0.35), L(b('1986'), at=0.05, dur=0.3, g=-6, d=0.16)]], gain=1, pitch=[0.97, 1.03], range=[2, 14], max=1)
ev('gun.ready', 'weapons', [[L(b('1989'), at=0.09, dur=0.4), L(b('1985'), at=0.07, dur=0.35, g=-3, d=0.14)], [L(b('1991'), at=0.24, dur=0.45), L(b('1986'), at=0.05, dur=0.3, g=-3, d=0.2)]], gain=-2, pitch=[0.97, 1.03], range=[2, 14], max=1)
ev('gun.casing', 'impacts', [[L(b(n), lp=9000)] for n in ('1355', '1356', '1357', '1358', '1359')], gain=-9, pitch=[0.92, 1.08], vary=3, range=[1.2, 10], max=4)
ev('gun.casing.water', 'impacts', [[L(s1('plop_01'))], [L(s1('plop_02'), at=0.05)]], gain=-8, pitch=[1.1, 1.4], range=[1.2, 8], max=3)
ev('bullet.pass', 'weapons', [[L('bang/x/shot_02.ogg', dur=0.05, hp=2500, g=-3, fo=0.04), L(b(n), at=t, dur=0.22, r=3.4, r1=1.7, hp=700, fo=0.07, fi=0.01)] for n, t in (('1795', 0.27), ('1800', 0.24), ('1801', 0.23), ('1798', 0.19))], gain=-2, pitch=[0.92, 1.1], range=[2.5, 14], max=3, status='derived', note='No free recording of a passing bullet was found: this is a whoosh recording sped up and bent down in pitch.')
ev('bullet.ricochet', 'impacts', [[L(wm('metal_hit_0%d' % h), g=-4, dur=0.12), L(b(n), at=t, dur=0.9, r=r, r1=r * 0.42, hp=900, g=-5, fi=0.01, fo=0.4)] for h, n, t, r in ((1, '0234', 0.02, 1.9), (4, '1773', 0.05, 2.3), (5, '0235', 0.03, 1.7), (2, '1771', 0.05, 2.7))], gain=-3, pitch=[0.9, 1.15], range=[4, 45], max=3, status='derived', note='No free recording of a ricochet was found: these are falling metal bars bent down in pitch.')
I = dict(range=[4, 55], pitch=[0.93, 1.08], vary=2, max=8)
ev('impact.concrete', 'impacts', [[L(s1('hit_01'), hp=300), L(s2('stones_0%d' % n), g=-7, d=0.02), L(b('2454'), at=0.17, dur=0.12, g=-9, lp=400)] for n in (1, 2, 3)] + [[L(s1('hit_02')), L(s2('stones_02'), g=-7, r=1.2, d=0.02)]], gain=2, **I)
ev('impact.metal', 'impacts', [[L(wm('metal_hit_0%d' % n)), L(s1(m), g=-6, dur=0.5, fo=0.3)] for n, m in ((1, 'metal_01'), (4, 'metal_03'), (5, 'metal_06'), (2, 'metal_09'))], gain=0, **I)
ev('impact.wood', 'impacts', [[L(wm('wood_hit_0%d' % n)), L(wm('wood_cracking_0%d' % c), g=-6)] for n, c in ((1, 1), (3, 2), (4, 3), (8, 4))], gain=1, **I)
ev('impact.mud', 'impacts', [[L('water/x/slime_%02d.ogg' % n, dur=0.35, r=0.9), L(b('2454'), at=0.17, dur=0.14, g=-5, lp=350)] for n in (1, 2, 3)], gain=-4, **I)
ev('impact.water', 'impacts', [[L(b(n), dur=0.6, r=1.35, fo=0.3)] for n in ('1530', '1533', '1534')], gain=-1, **I)
ev('impact.cloth', 'impacts', [[L(rp('dropLeather')), L(s1('hit_04'), g=-6)], [L(rp('cloth2'), r=1.2), L(s1('hit_03'), g=-6)]], gain=-5, **I)
ev('bullet.flesh', 'impacts', [[L(b(n), at=t, dur=0.22, lp=3800), L('water/x/slime_%02d.ogg' % m, g=-9, dur=0.25), L(b('2454'), at=0.17, dur=0.16, g=-4, lp=300)] for n, t, m in (('2463', 0.04, 4), ('2465', 0.09, 5), ('2460', 0.06, 6))], gain=2, **I)
ev('pry.swing', 'weapons', [[L(b(n), at=t, dur=0.4, r=r, fo=0.1)] for n, t, r in (('1795', 0.2, 0.92), ('1800', 0.18, 0.95), ('1801', 0.18, 0.9))], gain=-9, pitch=[0.95, 1.06], range=[2, 14], max=2)
ev('pry.contact', 'impacts', [[L(wm('metal_falling_02'), dur=0.6, r=0.8, g=-4, fo=0.3), L(wm('metal_slam_01'), g=-5), L(b('0234'), dur=0.6, g=-10, r=0.85)], [L(wm('hammer_01'), r=0.7), L(s1('metal_06'), g=-3), L(b('0235'), dur=0.7, g=-11, r=0.9)], [L(wm('hammer_04'), r=0.7), L(s1('metal_08'), g=-4), L(b('0234'), dur=0.6, g=-11, r=0.95)]], gain=-1, pitch=[0.95, 1.05], range=[4, 40], max=3)
ev('pry.flesh', 'impacts', [[L(b(n), at=t, dur=0.25), L(b('2454'), at=0.17, dur=0.2, g=-2, lp=350), L(wm('metal_hit_01'), g=-20)] for n, t in (('2459', 0.09), ('2460', 0.06), ('2461', 0.05))], gain=1, pitch=[0.93, 1.05], range=[3, 26], max=2)
ev('baton.swing', 'weapons', [[L(b('1798'), at=0.12, dur=0.3), L(b('0952'), at=5.36, dur=0.28, g=-16, hp=1200, fi=0.08, fo=0.1)], [L(b('1799'), at=0.1, dur=0.3), L(b('0952'), at=5.5, dur=0.28, g=-16, hp=1200, fi=0.08, fo=0.1)]], gain=-8, pitch=[0.97, 1.05], range=[2, 14], max=2)
ev('baton.impact', 'impacts', [[L(b('2461'), at=0.05, dur=0.2), L(s2('metal_hit_02'), g=-8)], [L(b('2464'), at=0.02, dur=0.2), L(wm('metal_hit_04'), g=-10)]], gain=2, pitch=[0.96, 1.05], range=[3, 22], max=2)
ev('baton.discharge', 'weapons', [[L(b('0952'), at=t, dur=0.42, hp=350, fo=0.2), L(b('3443'), at=0.03, dur=0.2, g=-10, r=0.6)] for t in (2.8, 5.36, 8.0)], gain=1, pitch=[0.95, 1.08], range=[3, 30], max=2)
ev('explosion', 'weapons', [[L('scifi/x/Audio/explosionCrunch_000.ogg'), L('scifi/x/Audio/lowFrequency_explosion_001.ogg', g=-3), L('bang/x/cannon_02.ogg', g=-5), L(s2('stones_03'), g=-14, d=0.25)], [L('scifi/x/Audio/explosionCrunch_001.ogg'), L('scifi/x/Audio/lowFrequency_explosion_001.ogg', g=-3, r=0.9), L('bang/x/cannon_01.ogg', g=-5), L(s2('stones_01'), g=-14, d=0.3)]], gain=4, pitch=[0.95, 1.04], range=[10, 140], max=3)
ev('throw', 'weapons', [[L(b('1800'), at=0.2, dur=0.35, r=0.9), L(rp('cloth2'), g=-6)], [L(b('1801'), at=0.2, dur=0.35, r=0.9), L(rp('cloth3'), g=-6)]], gain=-12, pitch=[0.95, 1.05], range=[2, 12], max=1)
ev('canister.smoke', 'impacts', [[L(wm('metal_falling_02'), dur=0.4, g=-8), L(s2('air_01'), d=0.08, fo=1.2)]], gain=-4, pitch=[0.96, 1.04], range=[4, 40], max=2)
ev('canister.foam', 'impacts', [[L(wm('metal_falling_02'), dur=0.4, g=-8), L(s2('air_02'), d=0.08, r=0.7, lp=3500), L('water/x/slime_08.ogg', d=0.3, g=-6)]], gain=-4, pitch=[0.96, 1.04], range=[4, 40], max=2)
ev('canister.jammer', 'impacts', [[L(wm('metal_falling_02'), dur=0.4, g=-6), L(b('0952'), at=5.36, dur=0.5, d=0.1, r=0.7, fo=0.3), L('scifi/x/Audio/forceField_001.ogg', d=0.1, g=-6)]], gain=-4, pitch=[0.96, 1.04], range=[4, 40], max=2)

# ---------- doors ----------
D = dict(range=[4, 45], pitch=[0.97, 1.03], max=3)
ev('door.manual.handle', 'doors', [[L(b('1540'), at=1.27, dur=0.3)], [L(b('1539'), at=1.59, dur=0.3)]], gain=-4, **D)
ev('door.manual.slide', 'doors', [[L(b('0303'), dur=0.62, hp=120, fo=0.15)], [L(b('0304'), dur=0.62, hp=120, lp=6000, fo=0.15)]], gain=-7, **D)
ev('door.manual.latch', 'doors', [[L(rp('doorClose_4')), L(rp('metalLatch'), g=-5, d=0.09)], [L(s1('door_close_04')), L(wm('metal_close_01'), g=-7, d=0.05)]], gain=0, **D)
ev('door.power.start', 'doors', [[L(b('1092'), at=0.28, dur=0.2), L(s2('air_03'), g=-8, d=0.03, lp=5000), L(s1('door_01'), dur=0.34, g=-4, d=0.04, fo=0.15)], [L(b('1092'), at=4.03, dur=0.2), L(s2('air_03'), g=-8, d=0.03, lp=4500), L(s1('door_01'), at=0.1, dur=0.34, g=-4, d=0.04, fo=0.15)]], gain=2, **D)
ev('door.power.motor', 'doors', [[L(s1('door_01'), at=1.05, dur=0.9), L(s2('loop_machine_02'), at=2, dur=3, g=-8, lp=2500), L('loops/x/machine_10.ogg', g=-9, r=0.6, lp=2500)]], gain=-6, loop=True, range=[4, 40], max=3)
ev('door.power.stop', 'doors', [[L(b('1092'), at=6.97, dur=0.2, g=-3), L(s1('slam_02'), g=-7), L(s2('air_03'), g=-12, d=0.05)], [L(b('1092'), at=9.38, dur=0.2, g=-3), L(s1('slam_03'), g=-7), L(s2('air_03'), g=-12, d=0.05)]], gain=-1, **D)
ev('door.power.latch', 'doors', [[L(wm('metal_slam_01')), L(b('3063'), dur=0.6, g=-6, fo=0.4), L(b('1540'), at=1.27, dur=0.2, g=-6, d=0.06)], [L(s1('metal_08')), L(b('3062'), dur=0.7, g=-6, fo=0.4), L(b('1540'), at=0.7, dur=0.2, g=-6, d=0.06)]], gain=1, **D)
ev('door.gate.start', 'doors', [[L(b('3061'), dur=0.5, g=-2, fo=0.35), L('loops/x/machine_06.ogg', dur=0.45, g=-6, fi=0.1, fo=0.2)]], gain=0, range=[6, 60], pitch=[0.97, 1.02], max=2)
ev('door.gate.motor', 'doors', [[L('loops/x/machine_06.ogg'), L(b('0303'), g=-10, r=0.6, lp=2500), L(s2('loop_machine_01'), dur=3.1, g=-5)]], gain=-3, loop=True, range=[6, 60], max=2)
ev('door.gate.stop', 'doors', [[L(b('2358'), at=1.55, dur=1.6, g=0, fo=1.0), L('scifi/x/Audio/impactMetal_003.ogg', g=-5)]], gain=2, range=[7, 70], pitch=[0.96, 1.02], max=2)
ev('door.gate.latch', 'doors', [[L(b('2359'), at=1.05, dur=1.7, fo=1.0), L('scifi/x/Audio/impactMetal_000.ogg', g=-3), L(b('1540'), at=1.27, dur=0.25, g=-8, d=0.12)]], gain=3, range=[7, 70], pitch=[0.96, 1.02], max=2)
ev('door.locked', 'doors', [[L(b('1540'), at=0.68, dur=0.3), L(rp('metalClick'), g=-6, d=0.1), L(s1('slam_03'), g=-12, lp=700)], [L(b('1539'), at=1.23, dur=0.18), L(b('1539'), at=1.23, dur=0.18, r=0.92, d=0.16), L(s1('slam_03'), g=-12, lp=700)]], gain=0, gap=0.25, **D)
ev('door.accepted', 'doors', [[L(ui('confirmation_002'), g=-8, lp=5000), L(b('3442'), g=-2, d=0.12, lp=7000), L(b('1540'), at=1.27, dur=0.2, g=-3, d=0.55)]], gain=-4, gap=0.3, **D)
ev('door.denied', 'doors', [[L(b('1586'), at=0.09, dur=0.17, r=0.62, lp=2600, fo=0.02), L(b('1586'), at=0.09, dur=0.26, r=0.55, lp=2600, d=0.24, fo=0.03)]], gain=-7, gap=0.3, **D)

# ---------- props and machinery ----------
ev('crate.lift', 'props', [[L(wm('wood_squeak_01')), L(rp('cloth1'), g=-6)], [L(rp('creak1')), L(rp('cloth1'), g=-6)]], gain=-1, pitch=[0.9, 1.02], range=[2.5, 20], max=1)
ev('crate.set', 'props', [[L(wm('wood_close_01')), L(b('2454'), at=0.17, dur=0.3, g=-4, lp=400)], [L(wm('wood_close_02')), L(b('2454'), at=0.17, dur=0.3, g=-4, lp=400)]], gain=0, pitch=[0.86, 0.98], range=[4, 30], max=1)
ev('crate.impact', 'props', [[L(wm('wood_slam_0%d' % n), r=0.8), L(wm('wood_falling_0%d' % f), g=-6, d=0.05), L(b('2454'), at=0.17, dur=0.4, g=-2, lp=300)] for n, f in ((1, 1), (3, 3), (4, 5))], gain=4, pitch=[0.92, 1.04], range=[6, 60], max=2)
ev('crate.break', 'props', status='needed', note='No crate can break in this version of the game, so nothing plays this. Two wood-breaking recordings are already in the library (woodmetal wood_breaking_01 and 02).')
ev('switch.small', 'props', [[L(b('1092'), at=2.36, dur=0.18)], [L(b('1092'), at=6.97, dur=0.18)]], gain=-3, pitch=[0.96, 1.05], range=[2.5, 20], max=2)
ev('breaker.off', 'props', [[L(b('3061'), dur=2.4, fo=1.4), L(b('0952'), at=0.2, dur=0.35, g=-10, d=0.03), L('loops/x/machine_02.ogg', g=-10, r=1.0, r1=0.25)]], gain=2, pitch=[0.98, 1.02], range=[6, 60], max=1)
ev('breaker.on', 'props', [[L(b('3062'), dur=2.4, fo=1.4), L(b('0952'), at=5.36, dur=0.4, g=-9, d=0.05), L('loops/x/machine_02.ogg', g=-12, r=0.3, r1=1.0, d=0.1)]], gain=2, pitch=[0.98, 1.02], range=[6, 60], max=1)
ev('hum.electric', 'machines', [[L('loops/x/machine_02.ogg'), L('loops/x/machine_10.ogg', g=-14, r=0.5, dur=0.62)]], gain=-1, loop=True, range=[3, 24], max=2, note='The live water in the pump gallery. Stops when Breaker B-2 is pulled.')
ev('pump.run', 'machines', [[L(b('0709'), at=0.6, dur=8), L(s2('loop_machine_01'), g=-3)]], gain=2, loop=True, range=[4, 36], max=2)
ev('pump.stop', 'machines', [[L(b('0709'), at=0.6, dur=2.6, r=1.0, r1=0.25, fo=1.4), L(b('1092'), at=0.28, dur=0.2, g=-4)]], gain=2, range=[4, 36], max=2)
ev('drone.run', 'machines', [[L('loops/x/machine_09.ogg', r=1.2, lp=6000), L('loops/x/machine_10.ogg', g=-7, r=0.8)]], gain=-2, loop=True, range=[2.5, 22], max=3)
ev('turret.servo', 'machines', [[L(s1('door_02'), at=0.3, dur=0.9, r=1.3, lp=5000)]], gain=-3, loop=True, range=[2.5, 18], max=3, note='While a turret is tracking you.')
ev('device.lock', 'machines', [[L(ui('tick_002'), r=1.2)], [L(ui('tick_004'), r=1.2)]], gain=1, pitch=[1, 1], range=[5, 30], max=2)
ev('turret.fire', 'weapons', [[L('pistol22/dl.wav', at=t, dur=0.25, r=0.85), L(b('2854'), g=-4, r=1.2, dur=0.35, fo=0.2), L(wm('metal_hit_02'), g=-12, d=0.02)] for t in (0.135, 0.585, 1.745)], gain=0, **W)
ev('drone.fire', 'weapons', [[L(b('0952'), at=t, dur=0.16, hp=500, fo=0.08), L(s2('air_03'), g=-4, r=1.3), L(s1('shot_01'), at=0.05, dur=0.2, g=-6)] for t in (2.8, 5.36)], gain=-3, **W)
ev('device.down', 'props', [[L(b('0952'), at=2.8, dur=0.5, fo=0.2), L('loops/x/machine_09.ogg', dur=1.2, r=1.0, r1=0.15, g=-3, fo=0.5), L(b('1776'), dur=1.0, g=-8, d=0.25)]], gain=-1, pitch=[0.95, 1.05], range=[5, 45], max=2)
ev('device.stun', 'props', [[L(b('0952'), at=5.36, dur=0.55, hp=300, fo=0.3), L('loops/x/machine_09.ogg', dur=0.8, r=0.9, r1=0.3, g=-8, fo=0.4)]], gain=1, pitch=[0.95, 1.05], range=[4, 35], max=2)
ev('device.friendly', 'props', [[L(b('1092'), at=0.28, dur=0.15, g=-6), L(ui('confirmation_001'), d=0.12, lp=5000)]], gain=-7, range=[4, 30], max=1)
ev('device.disarm', 'props', [[L(rp('metalClick')), L(b('1092'), at=9.38, dur=0.2, g=-5, d=0.2)]], gain=-1, range=[2.5, 20], max=1)
ev('alarm.tripwire', 'machines', [[L('loops/x/alarm_03.ogg', r=0.8), L('loops/x/alarm_03.ogg', r=0.8, d=1.28)]], gain=11, range=[8, 80], max=1, gap=0.9)
ev('alarm.camera', 'machines', [[L('loops/x/alarm_02.ogg', r=0.75), L('loops/x/alarm_02.ogg', r=0.75, d=0.9)]], gain=6, range=[8, 80], max=1, gap=0.9)
ev('alarm.drone', 'machines', [[L('loops/x/alarm_01.ogg', dur=0.5, r=0.7, lp=5000, fo=0.05), L('loops/x/alarm_01.ogg', dur=0.5, r=0.88, lp=5000, d=0.75, fo=0.05)]], gain=5, range=[6, 60], max=1, gap=0.9)
ev('terminal.open', 'props', [[L(b('1092'), at=2.36, dur=0.15, g=-4), L('scifi/x/Audio/computerNoise_003.ogg', dur=0.6, g=-10, d=0.06, lp=4000, fo=0.3)]], gain=-6, world=False, max=1)
ev('terminal.key', 'props', [[L(b('2842'), at=0.12, dur=0.2, lp=5000)], [L(b('2842'), at=0.12, dur=0.2, lp=4200, r=0.9)], [L(b('2842'), at=0.12, dur=0.18, lp=6000, r=1.1)]], gain=-1, pitch=[0.94, 1.08], world=False, max=2)
ev('terminal.accept', 'props', [[L(ui('confirmation_004'), lp=5000), L(b('2842'), at=0.12, dur=0.2, g=-4)]], gain=-10, world=False, max=1)

# ---------- being hurt ----------
ev('player.hit', 'body', [[L(b(n), at=t, dur=0.3), L(b('2454'), at=0.17, dur=0.35, lp=320)] for n, t in (('2463', 0.04), ('2460', 0.06), ('2465', 0.09))], gain=0, world=False, pitch=[0.92, 1.04], max=2)
ev('player.shock', 'body', [[L(b('0952'), at=t, dur=0.75, fo=0.3), L('loops/x/machine_02.ogg', g=-4)] for t in (2.8, 8.0)], gain=0, world=False, pitch=[0.95, 1.05], max=1)
GP = [(6.95, 0.45), (8.37, 0.85), (29.92, 0.5), (31.57, 1.0)]; GD = [(0.5, 1.4), (14.48, 1.65), (20.4, 1.55), (36.05, 1.35)]
G = lambda at, dur, r=1: [L('grunts/dl.wav', at=at, dur=dur, r=r, hp=70, fo=0.12)]
ev('player.pain', 'body', [G(a, d, 0.88) for a, d in GP], gain=-3, world=False, pitch=[0.96, 1.03], max=1, gap=0.7, voice='varga_pain', status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.")
ev('player.death', 'body', [G(36.05, 1.35, 0.84)], gain=-2, world=False, max=1, voice='varga_death', status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.")
V = dict(range=[4, 50], pitch=[0.96, 1.04], max=3)
ev('npc.pain.m', 'body', [G(a, d) for a, d in GP], gain=-2, voice='{v}_pain', gap=0.5, status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **V)
ev('npc.death.m', 'body', [G(a, d) for a, d in GD], gain=-3, voice='{v}_death', status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **V)
ev('npc.pain.f', 'body', status='ready', voice='{v}_pain', gap=0.5, gain=-2, note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **V)
ev('npc.death.f', 'body', status='ready', voice='{v}_death', gain=0, note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **V)
ev('body.fall', 'body', [[L(b(n), at=t, dur=1.0, fo=0.4), L(rp('clothBelt'), g=-15, d=0.08)] for n, t in (('2452', 0.09), ('2453', 0.15), ('2454', 0.16), ('2456', 0.57))], gain=-2, pitch=[0.93, 1.05], range=[4, 38], max=3)
ev('body.weapon', 'body', [[L(b('1773'), dur=0.9, r=0.85, g=-4), L(b('1985'), at=0.07, dur=0.35, g=-3)], [L(wm('metal_falling_01'), dur=1.0, r=0.85)]], gain=-6, pitch=[0.93, 1.05], range=[3, 28], max=2)

# ---------- being noticed ----------
R = dict(range=[6, 45], max=2)
ev('npc.suspect', 'stealth', [[L(rp('clothBelt2'), lp=5000), L(rp('beltHandle1'), g=-8, d=0.12, lp=6000)], [L(rp('clothBelt'), lp=5000)]], gain=1, voice='{v}_suspect', gap=1.2, status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **R)
ev('npc.spot', 'stealth', [[L(s2('air_03'), hp=900, lp=3600, r=0.8, g=-4), L(ui('glitch_002'), lp=3600, hp=700, d=0.05), L(b('1985'), at=0.07, dur=0.3, d=0.12, g=-2)]], gain=4, voice='{v}_spot', gap=1.2, **R)
ev('npc.search', 'stealth', [[L(b('1986'), at=0.05, dur=0.3, lp=6000), L(rp('beltHandle2'), g=-6, d=0.2, lp=6000)]], gain=0, voice='{v}_search', gap=2, status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **R)
ev('npc.calm', 'stealth', [[L(rp('cloth1')), L(b('1994'), at=0.03, g=-6, d=0.25)]], gain=-1, voice='{v}_calm', gap=2, status='ready', note="Recorded in the game's own voices with Fish Audio Drama 3 (see voices/README.md). Stock clips, where listed, are only the fallback.", **R)

# ---------- what he carries, and the implants ----------
N = dict(world=False, pitch=[0.98, 1.02], max=1)
ev('cell.use', 'gear', [[L(rp('metalLatch')), L('loops/x/machine_10.ogg', r=0.35, r1=1.3, g=-5, d=0.1, dur=0.8, fi=0.2, fo=0.2), L(b('1092'), at=0.28, dur=0.15, g=-4, d=0.75)]], gain=1, **N)
ev('cell.full', 'gear', [[L(rp('metalClick'), dur=0.25), L(rp('metalClick'), dur=0.25, r=0.8, d=0.18)]], gain=2, **N)
ev('med.use', 'gear', [[L(b('1984'), at=0.1, dur=0.3, r=1.4, g=-8), L(rp('cloth2')), L(s2('air_03'), g=-8, d=0.35, r=1.2)]], gain=0, **N)
ev('ammo.press', 'gear', [[L(b('1988'), at=0.31, dur=0.3), L(b('1990'), at=0.35, dur=0.3, d=0.22, g=-2)]], gain=9, **N)
ev('rider.prime', 'gear', [[L(ui('switch_002'), r=0.8), L(ui('tick_001'), g=-6, d=0.06)]], gain=-4, **N)
ev('rider.on', 'gear', [[L('scifi/x/Audio/forceField_001.ogg', r=0.55, r1=1.2, fi=0.05), L('loops/x/machine_02.ogg', g=-6, r=0.4, r1=1.1, fi=0.1), L(b('3443'), dur=0.12, g=-14, d=0.02)]], gain=-3, **N)
ev('rider.off', 'gear', [[L('scifi/x/Audio/forceField_001.ogg', r=1.1, r1=0.4), L('loops/x/machine_02.ogg', g=-7, r=1.0, r1=0.25)]], gain=-3, **N)
ev('rider.empty', 'gear', [[L('loops/x/machine_02.ogg', r=0.9, r1=0.12, fo=0.6), L(b('0952'), at=0.45, dur=0.2, g=-12), L(b('0952'), at=0.45, dur=0.15, g=-14, d=0.35), L(b('1092'), at=6.97, dur=0.2, g=-5, d=0.8)]], gain=2, **N)
ev('rider.denied', 'gear', [[L(ui('error_006'), r=0.7, lp=2500), L(b('1092'), at=9.38, dur=0.15, g=-6)]], gain=-5, gap=0.2, **N)
ev('pick.metal', 'gear', [[L(rp('handleSmallLeather')), L(wm('metal_hit_01'), g=-12, r=0.8), L(rp('beltHandle1'), g=-6, d=0.08)], [L(rp('handleSmallLeather2')), L(s2('items_01'), g=-6)]], gain=-1, **N)
ev('pick.weapon', 'gear', [[L(rp('dropLeather')), L(b('1986'), at=0.05, dur=0.32, d=0.1)]], gain=-4, **N)
ev('pick.card', 'gear', [[L(rp('bookPlace1'), r=1.5), L(ui('tick_002'), g=-10, d=0.1)]], gain=-1, **N)
ev('pick.chit', 'gear', [[L(rp('handleCoins'), dur=0.5, lp=8000)]], gain=0, **N)
ev('note.open', 'gear', [[L(rp('bookFlip1'))], [L(rp('bookFlip2'))], [L(s1('paper_01'))]], gain=2, **N)
U = dict(world=False, pitch=[0.99, 1.01])
ev('ui.move', 'ui', [[L(ui('tick_001'), lp=6000)]], gain=-1, max=2, **U)
ev('ui.confirm', 'ui', [[L(ui('click_002'), r=0.85, lp=6500)]], gain=0, max=2, **U)
ev('ui.back', 'ui', [[L(ui('back_001'), r=0.85, lp=5000)]], gain=3, max=1, **U)
ev('ui.error', 'ui', [[L(ui('error_004'), r=0.7, lp=2800)]], gain=0, max=1, gap=0.1, **U)
ev('ui.pack.open', 'ui', [[L(b('0270'), dur=0.55), L(rp('cloth2'), g=-6)]], gain=3, max=1, **U)
ev('ui.pack.close', 'ui', [[L(rp('cloth3')), L(rp('metalLatch'), g=-10, d=0.15)]], gain=1, max=1, **U)
ev('ui.tab', 'ui', [[L(ui('switch_003'), r=0.8, lp=6000)]], gain=-2, max=1, **U)
ev('ui.skill', 'ui', [[L(ui('confirmation_003'), r=0.7, lp=4500), L(rp('bookPlace2'), g=-6)]], gain=2, max=1, **U)
SOURCES['bsb/0270'] = _p('BigSoundBank recording 0270', 'Joseph SARDIN', 'https://bigsoundbank.com/s0270.html')
for id, m, note in (('talk.cues', 'dlgOpen', 'Conversation opens, moves and picks'), ('talk.outcome', 'consequence', 'The chord when a choice settles something'), ('ending.chord', 'ending', 'The chord under each ending'),
                    ('desk.alert', 'workOrderTick', 'Work-order printer tick, ear-line ring and tape click'), ('area.chime', 'areaChime', 'Entering a new area')):
    ev(id, 'ui', synth=m, src=['own'], world=False, note=note + '. Made by the game itself, kept as it was.')
import json, os
_t = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bsb_titles.json')   # the title each page gave when it was opened
for k, v in (json.load(open(_t)) if os.path.exists(_t) else {}).items(): SOURCES['bsb/' + k]['title'] = v
EVENTS = E
