# Authoring a Penguin Console demo cart

Penguin Console is a fantasy 8-bit computer ("PENGUIN-16"). A cart = Lua 5.3 code (fengari VM) + 128x128 sprite sheet
(256 sprites of 8x8, 16 colours) + 128x64 tile map + 64 SFX + a 4-channel tracker song.
Demos are JavaScript modules in `src/demos/<name>.js` that use `CartBuilder` (`src/lib/builder.js`) to assemble a cart.
They are *original* games: all art/music/names must be original; no trademarked names.

## Screen / hardware
* Screen 128x128, 16 colours, fixed palette (index: name): 0 INK(near-black, **transparent by default for sprites**), 1 DUSK, 2 PLUM, 3 TEAL, 4 KELP,
  5 LIME, 6 OCEAN, 7 SKY, 8 ICE, 9 SNOW, 10 BEAK(yellow), 11 EMBER(orange), 12 CORAL(red), 13 BLUSH(pink), 14 WOOD(brown), 15 SLATE.
  Global Lua constants with these names exist (INK, DUSK, ... SLATE).  Colours are palette indices 0..15.
* Sprite colour 0 is transparent by default (`palt(0,false)` makes it opaque; `palt()` resets). Use colour 1 (DUSK) as outline / dark colour in sprites.
* Fixed 60 fps. Lua globals `init()`, `update()`, `draw()` are called (all optional). `update` then `draw` every frame.
* Fonts: built-in 3x5 font in 4x6 cells, UPPERCASE look (lowercase renders as caps). Byte codes 128-137 are symbols:
  "\128" heart, "\129" star, "\130" up, "\131" down, "\132" left, "\133" right, "\134" solid block, "\135" ring, "\136" smiley-ish, "\137" note.
* Lua 5.3 via fengari: integers are **32-bit** (watch out for hash/LCG overflow; use floats / math.random). `//` is floor-div. No `io`, `os` (only time/clock/date), `require`, `debug`.
* Scripts that run >1.5 s in a single callback are killed with an error, so never busy-wait.
* print(...)/log(...)/warn(...) write to the in-app console (use sparingly; never print every frame).

## Lua API
Graphics (all coordinates may be floats; they are floored; `c` = colour 0-15; if omitted uses the pen set by `color(c)`, default 9):
`cls([c=0])`, `color(c)`, `px(x,y[,c])` (get pixel colour if c omitted), `line(x0,y0,x1,y1[,c])`, `rect(x,y,w,h[,c])`, `rectf(x,y,w,h[,c])`,
`circ(x,y,r[,c])`, `circf(x,y,r[,c])`, `spr(n,x,y[,w=1,h=1,flipx,flipy])` (n = sprite index 0-255, w/h in sprites),
`sspr(sx,sy,sw,sh,dx,dy[,dw,dh,flipx,flipy])` (sheet pixel rect, stretched), `map(cellx,celly,sx,sy,cw,ch[,flagmask])` draws map tiles
(tile 0 = empty and not drawn; if flagmask given only tiles whose flags contain all those bits), `mget(x,y)`, `mset(x,y,t)`,
`fget(n[,bit])` (no bit -> whole byte; bit 0-7 -> boolean), `fset(n,bit,bool)` or `fset(n,byte)`, `sget(x,y)`, `sset(x,y,c)`,
`text(str,x,y[,c])` -> returns x after the text (any value is tostring'ed, "\n" = new line, line height 6), `textw(str)` -> pixel width,
`camera([x,y])` (offsets all drawing; `camera()` resets), `clip([x,y,w,h])` (`clip()` resets), `pal(a,b)` remap colour a->b when drawing,
`pal(a,b,true)` remap on the *display* (post-process), `pal()` reset all, `palt(c,bool)` set transparency of colour c, `palt()` reset.
Note `cls()` also resets clip.

Input: `btn(i[,player])` held, `btnp(i[,player])` pressed this frame, `btnr(i[,player])` released this frame. Buttons: `LEFT=0 RIGHT=1 UP=2 DOWN=3 BTN_A=4 BTN_B=5 START=6`.
Player 0 = arrows + Z/X (A/B) + Enter, or gamepad 1. Player 1 = WASD + F/G or gamepad 2. `mouse()` -> x, y, buttons (bitmask 1=left,2=right,4=middle) in screen pixels.
(Games should work with the keyboard/gamepad; mouse optional.)

Sound: `sfx(n[,channel=-1,offset=0])` play SFX slot 0-63 (auto channel when -1), `sfx(-1[,channel])` stop, `music(pos[,fade_ms])` start song at order position
(music(-1) stops), `stopsound()`, `musicpos()` current order position or -1.

System: `time()` seconds since start (frames/60), `frames()`, `quit()`, `dget(i)`/`dset(i,v)` 64 persistent numbers (saved per cart in browser storage; use for high scores).

Helpers (Lua prelude): `flr ceil abs min max sqrt sin cos atan2(y,x) pi` (radians, standard Lua semantics), `rnd([n=1])` float in [0,n), `rndi(a[,b])` integer in [a,b] (or [1,a]),
`srand(seed)`, `mid(a,b,c)` median, `clamp(x,lo,hi)`, `sgn(x)`, `lerp(a,b,t)`, `dist(x1,y1,x2,y2)`, `add(tbl,v)`, `del(tbl,v)`, `chance(p)`. Plus the full Lua standard library (`string`, `table`, `math`).

## SFX and music model
* SFX slot (0-63): 32 steps; each step = pitch (0-63; 0 = C-2 ~65Hz, 12 = C-3, 24 = C-4, 36 = C-5, 48 = C-6), wave (0 sine,1 tri,2 saw,3 square,4 pulse25,5 pulse12,6 noise,7 organ),
  volume 0-7, fx (0 none,1 slide from previous step's pitch,2 vibrato,3 drop(pitch falls through the step),4 fade in,5 fade out,6 arp major,7 arp minor).
  `speed` = ticks per step (1 tick = 1/120 s). Optional loop [start,end) in steps. A step with volume 0 is silent. Sounds end after step 31 (or when the loop never ends — loops run until stopped).
* Song: 16 instruments (wave, vol 0-15, ADSR a/d/s/r each 0-15 (a/d/r are times 0.003*1.6^v seconds, s is level), vib 0-15), 64 patterns (4 channels x up to 32 rows; each cell note/instrument/vol),
  an order list (up to 64 pattern ids) and a loop-back position (`-1` = play once). Pattern `speed` = ticks per row (15 => 8 rows/s = 120bpm at 4 rows/beat). `music(pos)` plays from order position pos.
* Music uses all 4 channels; an `sfx()` call temporarily takes over a channel (the music voice on it is muted for the sound's duration), so keep SFX short, and leave music channel 3 (the 4th) sparse (e.g. percussion) if you want fewer clashes.

## CartBuilder (src/lib/builder.js)
```js
import { CartBuilder } from '../lib/builder.js';
export function buildShmup() {
  const b = new CartBuilder({ title: 'Aurora Raid', author: 'Penguin Suite', description: 'one line' });
  b.code(String.raw`...lua...`);                 // ALWAYS String.raw so Lua backslashes survive. Don't use backticks or ${ inside the Lua.
  b.sprite(n, ['..1111..', ...]);                 // rows of chars: '.'=0 (transparent), '0'-'f' = colour hex. Block of any size (multiples of 8) laid out from sprite n's top-left on the 16-wide sheet,
                                                   // e.g. sprite(32, 16 rows of 16 chars) = a 2x2 block using sprite ids 32,33,48,49.
  b.flags({ 1: 1, 2: 1 });                        // sprite flag bytes (bit 0 = 1, bit1 = 2, ...), read by fget() in Lua.
  b.map(0, 0, ['#####', '#...#'], { '#': 3, '.': 0 });  // tile rows at map cell (x,y); legend char -> tile index. Unlisted ' ' or '.' = 0, hex digit = that value.
  b.mapSet(x,y,t); b.mapFill(x,y,w,h,t);
  b.sfx(0, { speed: 4, wave: 3, vol: 5, fx: 0, loop: [s,e] /*optional*/, notes: ['C-4', 'E-4,3,6,0' /* note,wave,vol,fx */, '--' /* silent step */] });
  b.instrument(0, { name: 'lead', wave: 3, vol: 12, a: 0, d: 6, s: 8, r: 5, vib: 0 });
  b.pattern(0, { speed: 15, len: 32, ch: [ ['C-3 0', '...', 'E-3', 'OFF', ...], ch1rows, ch2rows, ch3rows ] }); // row 'C-4 2 F' = note, instrument (decimal), volume (hex 0-F); instrument sticks per channel if omitted; '...' empty; 'OFF' note-off. Max 32 rows.
  b.order([0, 1, 2, 1], 1);                       // order list, loop-back order index (-1 = play once)
  return b.build();
}
```
The Lua source lives in the same file. Keep it well structured and commented, ~300-700 lines for a rich game is fine.

## Registering and testing
`src/demos/index.js` already imports your builder function; do **not** edit it (the lead owns it). Only edit your own files.
Test headless in Node (no browser needed):

    node tools/run.mjs <demoId> 1800 --shots 60,300,900 --out scratch/shots/<id>   # runs 1800 frames with random input, prints timing/errors, writes x4 PNG screenshots
    node tools/run.mjs <demoId> 600 --keys none     # no input (title screens / idle)
    node tools/run.mjs <demoId> 600 --keys hold:4   # hold button index 4 (A) etc.

Then **look at the PNGs** (Read tool on the png) and fix what looks wrong: sprites that read as nothing, clipped text, wrong colours, bad spacing. Make the art charming
and readable (8x8 sprites with an outline in colour 1, shading with 2-3 tones; 16x16 hero/boss sprites welcome). The random-input run must not error. Aim for <4 ms average frame time.
Since the random input only exercises some paths, ALSO add temporary debug scripting in the Lua (or write your own small node script using `Machine` from `src/lib/machine.js`:
`m.setButtons(player, bitmask)` where bit i = button i) to drive the game deliberately (e.g. start the game from the title screen with START/A, then play) and confirm gameplay works. Remove debug code afterwards.

## Quality bar ("astonishing")
Each demo should feel like a finished mini-game: title screen (with instructions: which keys), game-over / win flow, score or progress, juicy effects (particles, screen shake, parallax, easing),
sound effects on every important action, looping background music (2-4 patterns, bass + lead + drums using noise), difficulty progression, `dget/dset` high score where it makes sense.
Games start on a title screen and begin on A / START (btnp(BTN_A) or btnp(START)). Show a small controls hint. Everything must be original.
