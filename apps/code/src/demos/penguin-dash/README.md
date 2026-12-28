# Penguin Dash

A small endless runner, written in plain JavaScript with no libraries. A penguin slides down an icy slope at dusk:
jump the ice blocks and rocks, belly-slide under the glacier ledges, leap the crevasses, and catch fish for points.
Catch fish quickly one after another to build a combo: each fish in a combo is worth more than the last.

The game is running in the **live preview** next to this file. Click it, then press **Space**.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Start / jump | Space, Up or W (hold for a higher jump) | Tap |
| Belly-slide (and dive while in the air) | Down or S | Hold the left side of the screen |
| Pause | P or Esc | |
| Sound on / off | M | |

## How it is built

Everything is drawn in code on one `<canvas>`: the penguin, the mountains, the aurora, the fish. Sound effects come from a tiny
WebAudio synthesizer, so there are no image or audio files at all.

| File | What it does |
| --- | --- |
| `index.html` | The page: one canvas and one script tag |
| `style.css` | Makes the canvas fill the window |
| `src/main.js` | Sizes the canvas (sharp on high-DPI screens) and runs the fixed-step game loop |
| `src/game.js` | Title, playing, paused and game-over states; scoring, collisions, camera shake, the HUD |
| `src/player.js` | Penguin physics (jump buffering, coyote time, short hops), squash and stretch, drawing |
| `src/world.js` | Sky, aurora, parallax mountains, the slope, and the obstacle and fish patterns |
| `src/particles.js` | Snow spray, sparkles, floating score text and falling snow |
| `src/audio.js` | The synthesizer: jump, land, fish chime, crash |
| `src/input.js` | Keyboard, mouse and touch controls |

## Things to try

The preview reloads as you type, so tweaks show up right away.

- In `src/player.js`, raise `JUMP_SPEED` to jump higher, or lower `GRAVITY` for a floaty moon jump.
- In `src/game.js`, change `TOP_SPEED` or `RAMP_DISTANCE` to make the game harder or gentler.
- In `src/world.js`, edit the `SKY` colours for a different time of day, or add a new pattern to `spawnPattern`.
- Put the cursor on a function name and press F12 to jump to where it is defined.

Your best score is kept for this session.
