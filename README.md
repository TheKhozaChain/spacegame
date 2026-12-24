# AI Space Defender

A 3D arcade shooter for the browser. Fight through eight levels, each with its own hazard and boss, while the Overmind studies how you fly and builds each wave to beat you.

It runs from static files with no build step. Ships, planet, nebulae, music and sound effects are all generated in code.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs a browser with WebGL 2.

## Controls

| Action | Keys |
| --- | --- |
| Move | Arrow keys, WASD, mouse, touch drag or gamepad stick |
| Ship's move | Q, F or C |
| Fire | Hold Space or the mouse button (automatic on touch) |
| Overclock (slow time) | Shift, E or right-click |
| Nova bomb | X or B |
| Pause / mute | P or Esc / M |

Flying close to enemy shots charges Overclock. Enemies that get past you damage Earth.

## The rival

The Overmind keeps a memory in the browser (`MEM` in `js/rival.js`): what destroyed you, which bosses you broke, how many ships you lost. It speaks from that, sends extra squads of whatever kills you most, and its grudge raises your score by 5% per point. Settings has a button to erase it.

## Ships

Stars unlock ships. Each has a special move on Q, F or C.

| Ship | Stars | Move |
| --- | --- | --- |
| Vanguard | 0 | Barrage: 14 seeking missiles |
| Dart | 5 | Dash through shots |
| Anvil | 11 | Hold to charge a beam |
| Mirage | 17 | Catch enemy shots and throw them back |

## Levels

Each level is three waves, a set piece after the second wave, and a boss that you finish off yourself, with three stars to earn. Upgrades are saved at the start of every level, and a retry starts from there with the score back at zero. Progress is stored in the browser.

| Level | Hazard | Boss |
| --- | --- | --- |
| 1 First Contact | None, a gentle start | DESCENT |
| 2 Boneyard | Asteroids that block shots | QUARRY |
| 3 Aurora Storm | Lightning | LATTICE |
| 4 Shatterglass | Ice and explosive crystals | LEVIATHAN |
| 5 Solar Fury | Solar flares | HALLUCINATION |
| 6 The Foundry | Laser gates | ASSEMBLER |
| 7 Event Horizon | A gravity well that bends shots | ECHO |
| 8 Overmind | All of them | OVERMIND |

## Files

| File | What it does |
| --- | --- |
| `js/render.js` | Sky, Earth, instanced models, sprites, GPU particles, bloom, colour grade |
| `js/models.js` | Every ship and boss, built from code |
| `js/audio.js` | Live synth score and sound effects |
| `js/game.js` | Player, enemies, waves, bosses, upgrades, adaptation |
| `js/levels.js` | Levels, difficulty, wave scripts, hazards, newer bosses, saved progress |
| `js/rival.js` | The Overmind's memory, lines, face and voice triggers |
| `js/ships.js` | Ships and their special moves |
| `js/events.js` | Set pieces and boss finishers |
| `js/ui.js` | Menus, HUD, input, start-up |
| `js/leaderboard.js` | Best scores, saved on the device |

Useful places to tune: `T` (enemy stats), `BOSS`, `UP` (upgrades), and `READS` (what the Overmind notices) in `js/game.js`; `LEVELS` (difficulty per level) and `writeWave` in `js/levels.js`.

Open `/?demo` to watch the autopilot play, or `/?demo&level=4&ship=dart` to choose the level and ship. Demo scores can't be saved.

## Scores

Best scores, progress and settings are stored in the player's browser (`localStorage`). There is no server or shared leaderboard.

## Credits

Rendering uses [three.js](https://threejs.org/) r160 (MIT), included in `js/vendor`. The original 2D version was built with p5.js for Vibe Jam 2025 and is in the git history.
