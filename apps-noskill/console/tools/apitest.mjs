// Unit test of the Lua API surface (Node). usage: node tools/apitest.mjs
import { Machine } from '../src/lib/machine.js';
import { newCart } from '../src/lib/cart.js';
import { Synth } from '../src/lib/synth.js';

const cart = newCart();
cart.gfx[8 * 128 + 0] = 5; // sprite 16 (row 1, col 0) top-left pixel colour 5
cart.gfx[0] = 7; // sprite 0 px
cart.gfx[1] = 3; cart.gfx[8] = 7;
cart.map[0] = 1; cart.map[1] = 16;
cart.flags[1] = 3;
cart.code = String.raw`
local fails = {}
local function check(c, msg) if not c then fails[#fails+1] = msg end end
function init()
  cls(0)
  px(3, 4, 9); check(px(3, 4) == 9, "px get/set")
  px(200, 200, 9); check(px(200, 200) == 0, "px off-screen read")
  camera(10, 10); px(15, 15, 8); camera(); check(px(5, 5) == 8, "camera offset")
  clip(0, 0, 4, 4); px(10, 10, 7); clip(); check(px(10, 10) == 0, "clip")
  pal(9, 12); px(20, 20, 9); pal(); check(px(20, 20) == 12, "pal remap")
  rectf(30, 30, 4, 4, 5); check(px(30, 30) == 5 and px(33, 33) == 5 and px(34, 34) == 0, "rectf")
  rect(40, 40, 5, 5, 6); check(px(40, 40) == 6 and px(42, 42) == 0 and px(44, 44) == 6, "rect outline")
  line(50, 50, 56, 50, 4); check(px(50, 50) == 4 and px(56, 50) == 4, "line")
  circf(70, 70, 4, 3); check(px(70, 70) == 3 and px(74, 70) == 3, "circf")
  circ(90, 90, 5, 2); check(px(95, 90) == 2 and px(90, 90) == 0, "circ")
  check(sget(0, 0) == 7, "sget")
  sset(5, 5, 11); check(sget(5, 5) == 11, "sset")
  spr(0, 100, 100); check(px(100, 100) == 7 and px(101, 100) == 3, "spr")
  spr(0, 100, 110, 1, 1, true); check(px(107, 110) == 7, "spr flipx")
  cls(); spr(16, 0, 0); check(px(0, 0) == 5, "spr index 16 uses sheet row 1")
  cls(1); palt(0, false); spr(2, 0, 0); check(px(0, 0) == 0, "palt opaque draws colour 0"); palt()
  cls(); map(0, 0, 0, 0, 2, 1); check(px(0, 0) == 7, "map tile 1 drawn"); check(px(8, 0) == 5, "map tile 16 drawn")
  check(mget(0, 0) == 1 and mget(1, 0) == 16, "mget")
  mset(5, 5, 9); check(mget(5, 5) == 9, "mset")
  check(fget(1) == 3 and fget(1, 0) == true and fget(1, 2) == false, "fget")
  fset(2, 4, true); check(fget(2) == 16, "fset bit")
  fset(2, 255); check(fget(2) == 255, "fset byte")
  check(textw("ABC") == 11, "textw " .. textw("ABC"))
  cls(); local nx = text("HI", 0, 0, 9); check(nx == 8, "text return " .. tostring(nx))
  check(mid(1, 5, 3) == 3 and mid(9, 1, 5) == 5, "mid")
  check(flr(2.7) == 2 and ceil(2.1) == 3 and abs(-3) == 3, "math aliases")
  check(clamp(5, 0, 3) == 3 and sgn(-4) == -1 and lerp(0, 10, .5) == 5, "clamp sgn lerp")
  check(dist(0, 0, 3, 4) == 5, "dist")
  local t = {1, 2, 3}; del(t, 2); add(t, 9); check(#t == 3 and t[2] == 3 and t[3] == 9, "add/del")
  local r = rnd(10); check(r >= 0 and r < 10, "rnd"); local ri = rndi(3, 5); check(ri >= 3 and ri <= 5, "rndi")
  check(time() == 0 and frames() == 0, "time/frames at init")
  check(btn(LEFT) == false and btnp(BTN_A) == false, "buttons idle")
  check(SCREEN_W == 128 and SNOW == 9 and BEAK == 10, "constants")
  check(io == nil and require == nil and os.execute == nil, "sandbox")
  dset(3, 42.5); check(dget(3) == 42.5, "dset/dget")
  sfx(0); music(0); sfx(-1); music(-1); stopsound(); check(musicpos() == -1, "sound calls")
  local a, b, c = mouse(); check(a == 0 and c == 0, "mouse")
  check(select('#', print("x")) == 0, "print returns nothing")
  _G.RESULT = #fails == 0 and "ok" or table.concat(fails, "; ")
end
function update() if btn(RIGHT) then _G.RIGHT_SEEN = true end end
function draw() cls(1) end
`;
const synth = new Synth(22050); synth.setCart(cart);
const logs = [];
const m = new Machine(cart, { synth, onLog: (l, t) => logs.push(t) });
if (!m.start()) { console.log('START ERROR', m.error); process.exit(1); }
m.setButtons(0, 2); // RIGHT
m.runFrame();
import fengari from 'fengari';
const { lua, to_luastring, to_jsstring } = fengari;
lua.lua_getglobal(m.L, to_luastring('RESULT'));
const res = to_jsstring(lua.lua_tostring(m.L, -1));
lua.lua_getglobal(m.L, to_luastring('RIGHT_SEEN'));
const seen = lua.lua_toboolean(m.L, -1);
console.log('API checks:', res, '| btn(RIGHT) seen in update:', !!seen, '| logs:', logs.join(','));
// error cases
const bad = newCart(); bad.code = 'function update() local t = nil; t.x = 1 end';
const m2 = new Machine(bad, {}); m2.start(); m2.runFrame();
console.log('runtime error:', JSON.stringify(m2.error));
const bad2 = newCart(); bad2.code = 'x = = 1';
const m3 = new Machine(bad2, {}); m3.start();
console.log('syntax error:', JSON.stringify(m3.error));
const bad3 = newCart(); bad3.code = 'function draw() px("a", 1) end';
const m4 = new Machine(bad3, {}); m4.start(); m4.runFrame();
console.log('bad arg error:', JSON.stringify(m4.error));
process.exit(res === 'ok' ? 0 : 1);
