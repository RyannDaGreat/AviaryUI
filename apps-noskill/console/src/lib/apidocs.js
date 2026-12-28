// API reference used by the in-editor help panel, autocomplete and the highlighter.
export const API = [
  // group, name, signature, description
  ['Callbacks', 'init', 'function init() ... end', 'Optional. Called once when the cart starts, after your main chunk ran.'],
  ['Callbacks', 'update', 'function update() ... end', 'Optional. Called 60 times per second before draw(). Put game logic here.'],
  ['Callbacks', 'draw', 'function draw() ... end', 'Optional. Called after update() every frame. Draw the frame here.'],

  ['Graphics', 'cls', 'cls([c=0])', 'Clear the screen with colour c and reset the clip rectangle.'],
  ['Graphics', 'color', 'color(c)', 'Set the default pen colour used when a drawing call omits c.'],
  ['Graphics', 'px', 'px(x, y [, c])', 'Set a pixel; with no c it returns the colour at (x,y).'],
  ['Graphics', 'line', 'line(x0, y0, x1, y1 [, c])', 'Draw a line.'],
  ['Graphics', 'rect', 'rect(x, y, w, h [, c])', 'Rectangle outline.'],
  ['Graphics', 'rectf', 'rectf(x, y, w, h [, c])', 'Filled rectangle.'],
  ['Graphics', 'circ', 'circ(x, y, r [, c])', 'Circle outline centred on x,y.'],
  ['Graphics', 'circf', 'circf(x, y, r [, c])', 'Filled circle.'],
  ['Graphics', 'spr', 'spr(n, x, y [, w=1, h=1, flipx, flipy])', 'Draw sprite n (0-255). w,h count 8x8 sprites for bigger blocks.'],
  ['Graphics', 'sspr', 'sspr(sx, sy, sw, sh, dx, dy [, dw, dh, flipx, flipy])', 'Stretch-blit a pixel rectangle from the sprite sheet.'],
  ['Graphics', 'text', 'text(str, x, y [, c])', 'Draw text in the 4x6 font (returns the x after the text). Lowercase shows as capitals; "\\n" starts a new line.'],
  ['Graphics', 'textw', 'textw(str)', 'Pixel width of a string.'],
  ['Graphics', 'camera', 'camera([x, y])', 'Offset all drawing by -x,-y. camera() resets.'],
  ['Graphics', 'clip', 'clip([x, y, w, h])', 'Restrict drawing to a rectangle. clip() resets.'],
  ['Graphics', 'pal', 'pal([a, b [, display]])', 'Remap colour a to b while drawing (or on the display if display is true). pal() resets all.'],
  ['Graphics', 'palt', 'palt([c, transparent])', 'Make colour c transparent (or opaque) for sprites. Colour 0 is transparent by default. palt() resets.'],
  ['Graphics', 'sget', 'sget(x, y)', 'Read a pixel from the sprite sheet.'],
  ['Graphics', 'sset', 'sset(x, y [, c])', 'Write a pixel into the (runtime copy of the) sprite sheet.'],

  ['Map', 'map', 'map(cx, cy, sx, sy, cw, ch [, flagmask])', 'Draw cw x ch map cells starting at cell cx,cy at screen position sx,sy. Tile 0 is empty. flagmask draws only tiles with those flag bits.'],
  ['Map', 'mget', 'mget(cx, cy)', 'Tile index at a map cell (0 outside the map).'],
  ['Map', 'mset', 'mset(cx, cy, tile)', 'Change a map cell at runtime.'],
  ['Map', 'fget', 'fget(n [, bit])', 'Sprite flags: whole byte, or one bit (0-7) as boolean.'],
  ['Map', 'fset', 'fset(n, bit, bool) / fset(n, byte)', 'Set a sprite flag bit, or the whole flag byte.'],

  ['Input', 'btn', 'btn(i [, player=0])', 'True while button i is held. LEFT=0 RIGHT=1 UP=2 DOWN=3 BTN_A=4 BTN_B=5 START=6.'],
  ['Input', 'btnp', 'btnp(i [, player=0])', 'True only on the frame button i was pressed.'],
  ['Input', 'btnr', 'btnr(i [, player=0])', 'True only on the frame button i was released.'],
  ['Input', 'mouse', 'mouse()', 'Returns x, y, buttons (1 left, 2 right, 4 middle) in screen pixels.'],

  ['Sound', 'sfx', 'sfx(n [, channel=-1, offset=0])', 'Play SFX slot n (0-63). channel -1 picks a free one. sfx(-1) stops all, sfx(-1, ch) stops one channel.'],
  ['Sound', 'music', 'music(pos [, fade_ms])', 'Start the song at order position pos. music(-1) stops.'],
  ['Sound', 'stopsound', 'stopsound()', 'Silence every channel and the music.'],
  ['Sound', 'musicpos', 'musicpos()', 'Current order position of the song, or -1 when stopped.'],

  ['System', 'time', 'time()', 'Seconds since the cart started (frames / 60).'],
  ['System', 'frames', 'frames()', 'Number of frames run so far.'],
  ['System', 'dget', 'dget(i)', 'Read persistent number i (0-63), saved in this browser per cart title.'],
  ['System', 'dset', 'dset(i, v)', 'Store persistent number i. Great for high scores.'],
  ['System', 'quit', 'quit()', 'Stop the cart after this frame.'],
  ['System', 'print', 'print(...)', 'Write values to the console panel (does not draw on screen; use text()).'],
  ['System', 'warn', 'warn(...)', 'Write a highlighted warning to the console.'],

  ['Math', 'rnd', 'rnd([n=1])', 'Random float in [0, n).'],
  ['Math', 'rndi', 'rndi(a [, b])', 'Random integer in [a, b] (or [1, a]).'],
  ['Math', 'srand', 'srand(seed)', 'Seed the random generator.'],
  ['Math', 'flr', 'flr(x)', 'Round down (math.floor).'],
  ['Math', 'ceil', 'ceil(x)', 'Round up.'],
  ['Math', 'abs', 'abs(x)', 'Absolute value.'],
  ['Math', 'min', 'min(a, b, ...)', 'Smallest argument.'],
  ['Math', 'max', 'max(a, b, ...)', 'Largest argument.'],
  ['Math', 'mid', 'mid(a, b, c)', 'The median of three numbers (handy for clamping).'],
  ['Math', 'clamp', 'clamp(x, lo, hi)', 'Limit x to the range lo..hi.'],
  ['Math', 'sgn', 'sgn(x)', '-1 for negative numbers, 1 otherwise.'],
  ['Math', 'lerp', 'lerp(a, b, t)', 'Linear interpolation.'],
  ['Math', 'dist', 'dist(x1, y1, x2, y2)', 'Distance between two points.'],
  ['Math', 'sqrt', 'sqrt(x)', 'Square root.'],
  ['Math', 'sin', 'sin(radians)', 'Sine (standard Lua, radians).'],
  ['Math', 'cos', 'cos(radians)', 'Cosine (radians).'],
  ['Math', 'atan2', 'atan2(y, x)', 'Angle of a vector in radians.'],
  ['Math', 'chance', 'chance(p)', 'True with probability p (0-1).'],
  ['Tables', 'add', 'add(tbl, v)', 'Append v to a list and return it.'],
  ['Tables', 'del', 'del(tbl, v)', 'Remove the first occurrence of v from a list.'],
];

export const CONSTANTS = ['LEFT', 'RIGHT', 'UP', 'DOWN', 'BTN_A', 'BTN_B', 'START', 'SCREEN_W', 'SCREEN_H',
  'INK', 'DUSK', 'PLUM', 'TEAL', 'KELP', 'LIME', 'OCEAN', 'SKY', 'ICE', 'SNOW', 'BEAK', 'EMBER', 'CORAL', 'BLUSH', 'WOOD', 'SLATE', 'pi'];

export const API_NAMES = new Set(API.map((a) => a[1]));
export const CONST_NAMES = new Set(CONSTANTS);
export const GROUPS = [...new Set(API.map((a) => a[0]))];
export const SIGS = Object.fromEntries(API.map((a) => [a[1], a[2]]));
