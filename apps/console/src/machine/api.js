// The FLOE-8 Lua API, as data: one entry per function. Drives the API help pane, the editor's completion and hover help,
// and the binding check in machine.js (every entry must have an implementation and the other way round).
// SEMANTIC BINDING: floe8-spec

/** Each entry: name, args (signature text), returns, group, help (one or two short sentences), example. */
export const API = [
  {group: "Callbacks", name: "init", args: "", returns: "", help: "You define it. Runs once when the cart starts.", example: "function init()\n  x, y = 80, 60\nend", callback: true},
  {group: "Callbacks", name: "update", args: "", returns: "", help: "You define it. Runs 60 times per second: move things here.", example: "function update()\n  if btn(1) then x = x + 1 end\nend", callback: true},
  {group: "Callbacks", name: "draw", args: "", returns: "", help: "You define it. Runs after each update: draw the frame here.", example: "function draw()\n  cls(1)\n  circf(x, y, 4, 10)\nend", callback: true},

  {group: "Graphics", name: "cls", args: "[c]", returns: "", help: "Clears the screen to colour c (default 0).", example: "cls(1)"},
  {group: "Graphics", name: "pix", args: "x, y, c", returns: "", help: "Sets one pixel.", example: "pix(10, 20, 7)"},
  {group: "Graphics", name: "pget", args: "x, y", returns: "c", help: "Colour of a screen pixel.", example: "if pget(x, y + 1) == 3 then on_grass = true end"},
  {group: "Graphics", name: "line", args: "x0, y0, x1, y1, c", returns: "", help: "Draws a line.", example: "line(0, 0, 159, 119, 8)"},
  {group: "Graphics", name: "rect", args: "x, y, w, h, c", returns: "", help: "Rectangle outline, w by h pixels.", example: "rect(4, 4, 20, 10, 7)"},
  {group: "Graphics", name: "rectf", args: "x, y, w, h, c", returns: "", help: "Filled rectangle, w by h pixels.", example: "rectf(0, 110, 160, 10, 3)"},
  {group: "Graphics", name: "circ", args: "x, y, r, c", returns: "", help: "Circle outline of radius r.", example: "circ(80, 60, 20, 12)"},
  {group: "Graphics", name: "circf", args: "x, y, r, c", returns: "", help: "Filled circle of radius r.", example: "circf(80, 60, 6, 10)"},
  {group: "Graphics", name: "oval", args: "x, y, rx, ry, c", returns: "", help: "Ellipse outline with radii rx and ry.", example: "oval(80, 60, 30, 12, 13)"},
  {group: "Graphics", name: "ovalf", args: "x, y, rx, ry, c", returns: "", help: "Filled ellipse.", example: "ovalf(80, 100, 40, 6, 1)"},
  {group: "Graphics", name: "tri", args: "x0, y0, x1, y1, x2, y2, c", returns: "", help: "Triangle outline.", example: "tri(80, 10, 60, 40, 100, 40, 9)"},
  {group: "Graphics", name: "trif", args: "x0, y0, x1, y1, x2, y2, c", returns: "", help: "Filled triangle.", example: "trif(80, 10, 60, 40, 100, 40, 9)"},
  {group: "Graphics", name: "text", args: "str, x, y, [c], [scale]", returns: "width", help: "Draws text in the 4x6 font; returns its width in pixels.", example: "text(\"score \" .. score, 2, 2, 7)"},
  {group: "Graphics", name: "textw", args: "str, [scale]", returns: "width", help: "Width of text in pixels, without drawing it.", example: "text(msg, 80 - textw(msg) / 2, 56)"},
  {group: "Graphics", name: "spr", args: "n, x, y, [w], [h], [flipx], [flipy], [scale]", returns: "", help: "Draws tile n (w by h tiles from it). Colour 0 is transparent.", example: "spr(1, x, y, 1, 1, facing < 0)"},
  {group: "Graphics", name: "sspr", args: "sx, sy, sw, sh, dx, dy, [dw], [dh], [flipx], [flipy]", returns: "", help: "Draws any region of the sprite sheet, stretched to dw by dh.", example: "sspr(0, 8, 16, 16, 40, 30, 64, 64)"},
  {group: "Graphics", name: "map", args: "[cx], [cy], [sx], [sy], [cw], [ch], [layer]", returns: "", help: "Draws map cells from (cx, cy) at screen (sx, sy). With layer, only tiles whose flags match.", example: "map(0, 0, -camx % 8, 0, 21, 15)"},
  {group: "Graphics", name: "camera", args: "[x], [y]", returns: "", help: "Offsets every later draw by -x, -y. No arguments resets.", example: "camera(px - 80, 0)"},
  {group: "Graphics", name: "clip", args: "[x], [y], [w], [h]", returns: "", help: "Draws only inside a screen rectangle. No arguments resets.", example: "clip(10, 10, 140, 100)"},
  {group: "Graphics", name: "pal", args: "[a], [b]", returns: "", help: "Draws colour a as colour b. No arguments resets all palettes.", example: "pal(8, 12) spr(5, x, y) pal()"},
  {group: "Graphics", name: "palt", args: "[c], [transparent]", returns: "", help: "Sets which colours spr and map skip. No arguments: only colour 0.", example: "palt(0, false) palt(14, true)"},
  {group: "Graphics", name: "swap", args: "[a], [b]", returns: "", help: "Shows colour a as b on the whole screen, for fades and flashes.", example: "swap(7, 8)"},
  {group: "Graphics", name: "dither", args: "[pattern], [alt]", returns: "", help: "4x4 fill pattern for shapes (16 bits); set bits draw alt, or nothing.", example: "dither(0x5a5a) rectf(0, 0, 160, 120, 0) dither()"},

  {group: "Sprites and map", name: "mget", args: "x, y", returns: "n", help: "Tile number in a map cell.", example: "if fget(mget(cx, cy), 0) then solid = true end"},
  {group: "Sprites and map", name: "mset", args: "x, y, n", returns: "", help: "Sets a map cell to tile n.", example: "mset(cx, cy, 0)"},
  {group: "Sprites and map", name: "sget", args: "x, y", returns: "c", help: "Colour of a sprite sheet pixel.", example: "c = sget(8, 0)"},
  {group: "Sprites and map", name: "sset", args: "x, y, c", returns: "", help: "Sets a sprite sheet pixel.", example: "sset(8, 0, 10)"},
  {group: "Sprites and map", name: "fget", args: "n, [bit]", returns: "flags", help: "Flags of tile n, or one flag bit (0-7) as true/false.", example: "if fget(tile, 0) then -- solid"},
  {group: "Sprites and map", name: "fset", args: "n, bit, value | n, flags", returns: "", help: "Sets one flag bit of tile n, or all eight.", example: "fset(12, 0, true)"},

  {group: "Input", name: "btn", args: "b, [player]", returns: "down", help: "Is button b held? 0 left, 1 right, 2 up, 3 down, 4 A, 5 B, 6 X, 7 Y.", example: "if btn(0) then x = x - 1 end"},
  {group: "Input", name: "btnp", args: "b, [player]", returns: "pressed", help: "Was button b pressed this frame (repeats while held)?", example: "if btnp(4) then jump() end"},
  {group: "Input", name: "key", args: "name", returns: "down", help: "Is a keyboard key held? Names like \"a\", \"space\", \"shift\".", example: "if key(\"space\") then fire() end"},
  {group: "Input", name: "keyp", args: "name", returns: "pressed", help: "Was a keyboard key pressed this frame?", example: "if keyp(\"q\") then note(60, 0, 20) end"},
  {group: "Input", name: "mouse", args: "", returns: "x, y, left, right, wheel", help: "Pointer position on the screen, buttons, and wheel steps this frame.", example: "mx, my, down = mouse()"},

  {group: "Sound", name: "sfx", args: "n, [channel], [offset]", returns: "", help: "Plays sound effect n (-1 stops). Channel -1 picks a free one.", example: "sfx(3)"},
  {group: "Sound", name: "music", args: "[n], [order]", returns: "", help: "Plays song n from an order position. music(-1) or no argument stops.", example: "music(0)"},
  {group: "Sound", name: "note", args: "midi, [instrument], [ticks], [channel]", returns: "", help: "Plays one note on an instrument (ticks of 1/120 s; 0 holds).", example: "note(60 + step, 2, 30)"},
  {group: "Sound", name: "stop", args: "[channel]", returns: "", help: "Silences one channel, or all sound.", example: "stop()"},

  {group: "Math", name: "rnd", args: "[n] | table", returns: "value", help: "Random number in [0, n) (default 1), or a random element of a table.", example: "x = rnd(160)"},
  {group: "Math", name: "rndi", args: "a, b", returns: "n", help: "Random integer from a to b inclusive.", example: "lane = rndi(1, 3)"},
  {group: "Math", name: "seed", args: "n", returns: "", help: "Seeds the random generator, for repeatable levels.", example: "seed(42)"},
  {group: "Math", name: "flr", args: "x", returns: "n", help: "Rounds down.", example: "cx = flr(x / 8)"},
  {group: "Math", name: "ceil", args: "x", returns: "n", help: "Rounds up.", example: "n = ceil(len / 8)"},
  {group: "Math", name: "abs", args: "x", returns: "n", help: "Absolute value.", example: "if abs(dx) < 4 then hit() end"},
  {group: "Math", name: "sgn", args: "x", returns: "n", help: "-1, 0 or 1.", example: "dir = sgn(target - x)"},
  {group: "Math", name: "min", args: "a, b, ...", returns: "n", help: "Smallest argument.", example: "hp = min(hp + 1, 5)"},
  {group: "Math", name: "max", args: "a, b, ...", returns: "n", help: "Largest argument.", example: "speed = max(speed - 0.1, 0)"},
  {group: "Math", name: "mid", args: "a, b, c", returns: "n", help: "Middle of three values: clamps b between a and c.", example: "x = mid(0, x, 152)"},
  {group: "Math", name: "lerp", args: "a, b, t", returns: "n", help: "Blends from a to b by t (0 to 1).", example: "camx = lerp(camx, px - 80, 0.1)"},
  {group: "Math", name: "sin", args: "t", returns: "n", help: "Sine of t turns (1 = a full circle).", example: "y = 60 + sin(time() / 2) * 20"},
  {group: "Math", name: "cos", args: "t", returns: "n", help: "Cosine of t turns.", example: "x = 80 + cos(a) * r"},
  {group: "Math", name: "atan2", args: "dx, dy", returns: "t", help: "Angle of a direction, in turns from 0 to 1.", example: "a = atan2(tx - x, ty - y)"},
  {group: "Math", name: "sqrt", args: "x", returns: "n", help: "Square root.", example: "d = sqrt(dx * dx + dy * dy)"},

  {group: "System", name: "time", args: "", returns: "seconds", help: "Seconds since the cart started (pauses with it).", example: "blink = flr(time() * 2) % 2 == 0"},
  {group: "System", name: "frame", args: "", returns: "n", help: "Frames since the cart started.", example: "if frame() % 30 == 0 then spawn() end"},
  {group: "System", name: "trace", args: "...", returns: "", help: "Prints values to the console under the screen.", example: "trace(\"x\", x, \"y\", y)"},
  {group: "System", name: "store", args: "slot, value", returns: "", help: "Saves a number (slots 0-63) that persists for this cart.", example: "store(0, best)"},
  {group: "System", name: "recall", args: "slot", returns: "value", help: "Reads a stored number (0 if never stored).", example: "best = recall(0)"},
];

/** Pure function. The API grouped for the help pane. @returns {Map<string, object[]>} @example groupedApi().get("Sound")[0].name // "sfx" */
export function groupedApi() {
  const groups = new Map();
  for (const entry of API) {
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group).push(entry);
  }
  return groups;
}

/** Pure function. The signature line of an entry. @example signature(API.find(e => e.name === "rect")) // "rect(x, y, w, h, c)" */
export const signature = entry => `${entry.name}(${entry.args})${entry.returns ? " → " + entry.returns : ""}`;
