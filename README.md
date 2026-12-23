# AI Space Defender

A 3D arcade shooter for the browser. Hold off 20 waves and 4 bosses while the Overmind studies how you fly and builds each wave to beat you.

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
| Fire | Hold Space or the mouse button (automatic on touch) |
| Overclock (slow time) | Shift, E or right-click |
| Nova bomb | X or B |
| Pause / mute | P or Esc / M |

Flying close to enemy shots charges Overclock. Enemies that get past you damage Earth.

## Files

| File | What it does |
| --- | --- |
| `js/render.js` | Sky, Earth, instanced models, sprites, GPU particles, bloom, colour grade |
| `js/models.js` | Every ship and boss, built from code |
| `js/audio.js` | Live synth score and sound effects |
| `js/game.js` | Player, enemies, waves, bosses, upgrades, adaptation |
| `js/ui.js` | Menus, HUD, input, start-up |
| `js/leaderboard.js` | Online scores with an on-device fallback |

Useful places to tune: `T` (enemy stats), `BOSS`, `UP` (upgrades), `READS` (what the Overmind notices) and `writeWave` in `js/game.js`.

Open `/?demo` to watch the autopilot play, or `/?demo&wave=10` to start it at a given wave. Demo scores can't be posted.

## Leaderboard

Scores use the existing Supabase `leaderboard` table (`player_email`, `score`, `level_reached`, `enemies_destroyed`) with anonymous read and insert policies. Players enter a callsign, not an email. It is stored in `player_email` as `CALLSIGN@v2.example.com`, a reserved domain that can't receive mail. The suffix also keeps these scores separate from the first version of the game, which used a different points scale.

Scores are sent by the browser, so they can be faked.

## Credits

Rendering uses [three.js](https://threejs.org/) r160 (MIT), included in `js/vendor`. The original 2D version was built with p5.js for Vibe Jam 2025 and is in the git history.
