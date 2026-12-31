# Sound library

`mix.py` cuts and layers the raw recordings into `sounds/` and writes `sounds/bank.json`; `recipes.py` says how each event is
made, how loud it is, how far it carries and which mix it belongs to. Change those, then run
`python3 -I art/sounds/mix.py RAW_FOLDER . -v`. The raw recordings are not in the repository; their pages are below.

- **Hear them:** open `/art/sounds/audition.html` on the local server. It is for development and the game never links to it.
- **In the game:** `src/foley.js` watches the world (feet, doors, bodies, guards, machines), `src/cues.js` answers what the
  player does, `src/bullets.js` sounds each round where it lands, and `src/sfx.js` plays them. A missing recording falls back to
  the game's older synthesised cue where there is one.
- **Guards** never hear any of this. They notice `ai.emitNoise`, which works the same with the sound off (`tests/sound.mjs`).
- **Status** in `bank.json`: `ready`, `placeholder` (a stand-in plays), `needed` (nothing plays), `derived` (made from a recording
  of something else, because no free one was found), `synth` (made by the game's own code).

Clips were chosen and cut by measurement and by picture, not by a person listening.

## Sources

Every page was opened on 28 December 2026.

| Recording | By | Licence | Events |
| --- | --- | --- | --- |
| [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) | rubberduck | CC0 1.0 | 18 |
| [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | rubberduck | CC0 1.0 | 19 |
| [100 CC0 metal and wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | rubberduck | CC0 1.0 | 20 |
| [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | rubberduck | CC0 1.0 | 5 |
| [30 CC0 SFX loops](https://opengameart.org/content/30-cc0-sfx-loops) | rubberduck | CC0 1.0 | 17 |
| [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx) | rubberduck | CC0 1.0 | 4 |
| [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) | Kenney | CC0 1.0 | 25 |
| [Interface Sounds](https://opengameart.org/content/interface-sounds) | Kenney | CC0 1.0 | 14 |
| [Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) | Kenney | CC0 1.0 | 7 |
| [Gunshots (22 Magnum)](https://opengameart.org/content/gunshots) | kurt | CC0 1.0 | 1 |
| [Gunshots (22 Pistol)](https://opengameart.org/content/gunshots) | kurt | CC0 1.0 | 2 |
| [grunts of male death and pain](https://opengameart.org/content/grunts-male-death-and-pain) | thebardofblasphemy | CC0 1.0 | 4 |
| [Synthesised live in src/audio.js](None) | this project | original | 5 |
| [Man Footsteps on the Wooden Floor](https://bigsoundbank.com/s0165.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Iron bar falling #1](https://bigsoundbank.com/s0234.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Iron bar falls #2](https://bigsoundbank.com/s0235.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Grinding Metal Gate #1](https://bigsoundbank.com/s0303.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Grinding metal gate #2](https://bigsoundbank.com/s0304.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Shot of Winchester Magnum XTR](https://bigsoundbank.com/s0397.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Shot Beretta M12 9mm](https://bigsoundbank.com/s0437.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Shot in .357 Magnum 9mm](https://bigsoundbank.com/s0438.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Steps in the Mud](https://bigsoundbank.com/s0495.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Footsteps, Shoe on Concrete](https://bigsoundbank.com/s0514.html) | Joseph SARDIN | CC0 1.0 | 4 |
| [Electric pump](https://bigsoundbank.com/s0709.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Short welds](https://bigsoundbank.com/s0952.html) | Joseph SARDIN | CC0 1.0 | 10 |
| [Electric circuit breaker](https://bigsoundbank.com/s1092.html) | Joseph SARDIN | CC0 1.0 | 10 |
| [Fast Steps on Concrete](https://bigsoundbank.com/s1318.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Cartridge case 9 mm on concrete #1](https://bigsoundbank.com/s1355.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Cartridge case 9 mm on concrete #2](https://bigsoundbank.com/s1356.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Cartridge case 9 mm on concrete #3](https://bigsoundbank.com/s1357.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Cartridge case 9 mm on concrete #4](https://bigsoundbank.com/s1358.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Cartridge case 9 mm on concrete #5](https://bigsoundbank.com/s1359.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Barn lock, unlocking](https://bigsoundbank.com/s1539.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Barn lock, locking](https://bigsoundbank.com/s1540.html) | Joseph SARDIN | CC0 1.0 | 5 |
| [Buzzer #4](https://bigsoundbank.com/s1586.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Falling sheet steel bar #1](https://bigsoundbank.com/s1771.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Falling sheet steel bar #3](https://bigsoundbank.com/s1773.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Fall 2 sheet steel bars #1](https://bigsoundbank.com/s1776.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Whoosh #3](https://bigsoundbank.com/s1795.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Whoosh #10](https://bigsoundbank.com/s1798.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Whoosh #6](https://bigsoundbank.com/s1799.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Whoosh #7](https://bigsoundbank.com/s1800.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Whoosh #8](https://bigsoundbank.com/s1801.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Walk on Pontoon](https://bigsoundbank.com/s1845.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Pistol, cocking #1](https://bigsoundbank.com/s1984.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Pistol, cocking #2](https://bigsoundbank.com/s1985.html) | Joseph SARDIN | CC0 1.0 | 4 |
| [Pistol, cocking #3](https://bigsoundbank.com/s1986.html) | Joseph SARDIN | CC0 1.0 | 6 |
| [Gun, loading #1](https://bigsoundbank.com/s1988.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Gun, loading #2](https://bigsoundbank.com/s1989.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Gun, loading #3](https://bigsoundbank.com/s1990.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Gun, loading #4](https://bigsoundbank.com/s1991.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Pistol, cocking hammer #1](https://bigsoundbank.com/s1992.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Pistol, disarming hammer #1](https://bigsoundbank.com/s1994.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Metal barrier: Closure #1](https://bigsoundbank.com/s2358.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Metal Barrier: Closure #2](https://bigsoundbank.com/s2359.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Body Fall #1](https://bigsoundbank.com/s2452.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Body Fall #2](https://bigsoundbank.com/s2453.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Body fall #3](https://bigsoundbank.com/s2454.html) | Joseph SARDIN | CC0 1.0 | 14 |
| [Body fall #4](https://bigsoundbank.com/s2455.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Body fall #5](https://bigsoundbank.com/s2456.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Punch #4](https://bigsoundbank.com/s2459.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Punch #5](https://bigsoundbank.com/s2460.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Punch #6](https://bigsoundbank.com/s2461.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Punch #8](https://bigsoundbank.com/s2463.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Punch #9](https://bigsoundbank.com/s2464.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Punch #10](https://bigsoundbank.com/s2465.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Typewriter, Key](https://bigsoundbank.com/s2842.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Rifle: Shot #1](https://bigsoundbank.com/s2853.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Rifle: Shot #2](https://bigsoundbank.com/s2854.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Industrial switch #1](https://bigsoundbank.com/s3061.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Industrial switch #2](https://bigsoundbank.com/s3062.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Industrial Switch #3](https://bigsoundbank.com/s3063.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Electric strike #1](https://bigsoundbank.com/s3442.html) | Joseph SARDIN | CC0 1.0 | 1 |
| [Electric strike #2](https://bigsoundbank.com/s3443.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Splash, small #2](https://bigsoundbank.com/s1530.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Splash, small #4](https://bigsoundbank.com/s1532.html) | Joseph SARDIN | CC0 1.0 | 2 |
| [Splash, small #5](https://bigsoundbank.com/s1533.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Splash, small #6](https://bigsoundbank.com/s1534.html) | Joseph SARDIN | CC0 1.0 | 3 |
| [Zipper #2](https://bigsoundbank.com/s0270.html) | Joseph SARDIN | CC0 1.0 | 1 |
