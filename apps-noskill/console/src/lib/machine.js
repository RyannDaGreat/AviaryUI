// The Penguin-16 virtual machine: framebuffer, memory, Lua runtime and the console API.
import fengari from 'fengari';
import { W, H, FONT, PALETTE_U32, PALETTE_NAMES } from './spec.js';

const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;

const PRELUDE = `
flr=math.floor ceil=math.ceil abs=math.abs min=math.min max=math.max sqrt=math.sqrt
sin=math.sin cos=math.cos pi=math.pi
function atan2(y,x) return math.atan(y,x) end
function rnd(n) return math.random()*(n or 1) end
function rndi(a,b) if b==nil then a,b=1,a end return math.random(flr(a),flr(b)) end
function srand(s) math.randomseed(s) end
function mid(a,b,c) if a>b then a,b=b,a end if b>c then b=c end if a>b then return a end return b end
function clamp(x,a,b) if x<a then return a elseif x>b then return b end return x end
function sgn(x) if x<0 then return -1 end return 1 end
function lerp(a,b,t) return a+(b-a)*t end
function dist(x1,y1,x2,y2) local dx,dy=x2-x1,y2-y1 return math.sqrt(dx*dx+dy*dy) end
function add(t,v) t[#t+1]=v return v end
function del(t,v) for i=1,#t do if t[i]==v then table.remove(t,i) return v end end end
function chance(p) return math.random()<p end
math.randomseed(os.time())
`;

const KEYS = { LEFT: 0, RIGHT: 1, UP: 2, DOWN: 3, BTN_A: 4, BTN_B: 5, START: 6 };

export class Machine {
  constructor(cart, opts = {}) {
    this.cart = cart;
    this.synth = opts.synth || null;
    this.onLog = opts.onLog || (() => {});
    this.store = opts.store || null;
    this.timeLimit = opts.timeLimit || 1500;
    this.fb = new Uint8Array(W * H);
    this.gfx = Uint8Array.from(cart.gfx);
    this.flags = Uint8Array.from(cart.flags);
    this.mapData = Uint8Array.from(cart.map);
    this.dpal = new Uint8Array(16); this.spal = new Uint8Array(16); this.trans = new Uint8Array(16);
    this.resetPal();
    this.camx = 0; this.camy = 0;
    this.clipx0 = 0; this.clipy0 = 0; this.clipx1 = W; this.clipy1 = H;
    this.pen = 9;
    this.btnNow = [new Uint8Array(8), new Uint8Array(8)];
    this.btnPrev = [new Uint8Array(8), new Uint8Array(8)];
    this.btnDown = [new Uint8Array(8), new Uint8Array(8)];
    this.btnUp = [new Uint8Array(8), new Uint8Array(8)];
    this.mouseState = { x: 0, y: 0, b: 0 };
    this.frames = 0;
    this.t0 = 0;
    this.ok = false;
    this.error = null;
    this.quitRequested = false;
    this.deadline = Infinity;
    this.data = new Array(64).fill(0);
    this.version = 0;
  }

  resetPal() {
    for (let i = 0; i < 16; i++) { this.dpal[i] = i; this.spal[i] = i; this.trans[i] = i === 0 ? 1 : 0; }
  }

  // ---------- lifecycle ----------
  start() {
    this.error = null;
    this.quitRequested = false;
    if (this.store) { try { const d = this.store.load(); if (Array.isArray(d)) this.data = d.slice(0, 64).concat(new Array(Math.max(0, 64 - d.length)).fill(0)); } catch (e) { /* ignore */ } }
    const L = (this.L = lauxlib.luaL_newstate());
    lualib.luaL_openlibs(L);
    this.sandbox();
    this.bindAll();
    lua.lua_sethook(L, () => {
      if (performance.now() > this.deadline) {
        this.deadline = Infinity;
        lauxlib.luaL_error(L, to_luastring('script ran too long (infinite loop?) - stopped'));
      }
    }, lua.LUA_MASKCOUNT, 4000);
    this.t0 = performance.now();
    this.deadline = performance.now() + this.timeLimit * 2;
    if (this.runChunk(PRELUDE, 'prelude') !== 0) return false;
    this.deadline = performance.now() + this.timeLimit * 2;
    if (this.runChunk(this.cart.code, 'main') !== 0) return false;
    this.ok = true;
    this.callGlobal('init', 3);
    return this.ok;
  }

  stop() {
    this.ok = false;
    if (this.L) { try { lua.lua_close(this.L); } catch (e) { /* ignore */ } this.L = null; }
  }

  sandbox() {
    const L = this.L;
    for (const g of ['dofile', 'loadfile', 'require', 'io', 'package', 'debug']) { lua.lua_pushnil(L); lua.lua_setglobal(L, to_luastring(g)); }
    // keep only safe os functions
    lauxlib.luaL_dostring(L, to_luastring('local o=os os={time=o.time,clock=o.clock,date=o.date}'));
  }

  msgh(L) {
    const m = lua.lua_tostring(L, 1);
    const msg = m ? to_jsstring(m) : '(non-string error)';
    lauxlib.luaL_traceback(L, L, to_luastring(msg), 1);
    return 1;
  }

  runChunk(src, name) {
    const L = this.L;
    lua.lua_pushjsfunction(L, (L2) => this.msgh(L2));
    const b = to_luastring(src);
    const lr = lauxlib.luaL_loadbuffer(L, b, b.length, to_luastring('=' + name));
    if (lr !== 0) { this.fail(to_jsstring(lua.lua_tostring(L, -1)), false); lua.lua_pop(L, 2); return lr; }
    const r = lua.lua_pcall(L, 0, 0, -2);
    if (r !== 0) { this.fail(to_jsstring(lua.lua_tostring(L, -1)), true); lua.lua_pop(L, 2); return r; }
    lua.lua_pop(L, 1);
    return 0;
  }

  fail(text, hasTrace) {
    const lines = String(text).split('\n');
    const first = lines[0];
    const m = /^main:(\d+):\s*(.*)$/.exec(first);
    this.error = { message: m ? m[2] : first, line: m ? parseInt(m[1], 10) : 0, trace: lines.slice(1).filter((l) => /main:\d+/.test(l)).map((l) => l.trim()).slice(0, 6), text: first };
    this.ok = false;
    void hasTrace;
  }

  callGlobal(name, timeMult = 1) {
    const L = this.L;
    if (!L) return;
    lua.lua_pushjsfunction(L, (L2) => this.msgh(L2));
    const t = lua.lua_getglobal(L, to_luastring(name));
    if (t !== lua.LUA_TFUNCTION) { lua.lua_pop(L, 2); return; }
    this.deadline = performance.now() + this.timeLimit * timeMult;
    const r = lua.lua_pcall(L, 0, 0, -2);
    this.deadline = Infinity;
    if (r !== 0) {
      this.fail(to_jsstring(lua.lua_tostring(L, -1)), true);
      lua.lua_pop(L, 2);
    } else lua.lua_pop(L, 1);
  }

  setButtons(player, mask) {
    const n = this.btnNow[player];
    for (let i = 0; i < 8; i++) n[i] = (mask >> i) & 1;
  }

  runFrame() {
    if (!this.ok || !this.L) return false;
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < 8; i++) {
        const now = this.btnNow[p][i], prev = this.btnPrev[p][i];
        this.btnDown[p][i] = now && !prev ? 1 : 0;
        this.btnUp[p][i] = !now && prev ? 1 : 0;
        this.btnPrev[p][i] = now;
      }
    }
    this.callGlobal('update');
    if (this.ok) this.callGlobal('draw');
    this.frames++;
    this.version++;
    if (this.quitRequested) this.ok = false;
    return this.ok;
  }

  // writes the current screen (through the display palette) into a Uint32Array(W*H)
  toRGBA(out) {
    const fb = this.fb, sp = this.spal;
    for (let i = 0; i < W * H; i++) out[i] = PALETTE_U32[sp[fb[i]]];
  }
  snapshot() {
    const o = new Uint8Array(W * H);
    for (let i = 0; i < o.length; i++) o[i] = this.spal[this.fb[i]];
    return o;
  }

  // ---------- drawing primitives ----------
  pset(x, y, c) {
    x = Math.floor(x - this.camx); y = Math.floor(y - this.camy);
    if (x < this.clipx0 || x >= this.clipx1 || y < this.clipy0 || y >= this.clipy1) return;
    this.fb[y * W + x] = this.dpal[c & 15];
  }
  rawset(x, y, c) { // no camera
    if (x < this.clipx0 || x >= this.clipx1 || y < this.clipy0 || y >= this.clipy1) return;
    this.fb[y * W + x] = c;
  }
  cls(c) { this.fb.fill(this.dpal[c & 15]); this.clipx0 = 0; this.clipy0 = 0; this.clipx1 = W; this.clipy1 = H; }
  hspan(x0, x1, y, c) { // inclusive, screen coords
    if (y < this.clipy0 || y >= this.clipy1) return;
    if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
    if (x0 < this.clipx0) x0 = this.clipx0;
    if (x1 >= this.clipx1) x1 = this.clipx1 - 1;
    const row = y * W;
    for (let x = x0; x <= x1; x++) this.fb[row + x] = c;
  }
  rectf(x, y, w, h, c) {
    const x0 = Math.floor(x - this.camx), y0 = Math.floor(y - this.camy);
    const x1 = Math.floor(x - this.camx + w) - 1, y1 = Math.floor(y - this.camy + h) - 1;
    const col = this.dpal[c & 15];
    for (let yy = Math.max(y0, this.clipy0); yy <= Math.min(y1, this.clipy1 - 1); yy++) this.hspan(x0, x1, yy, col);
  }
  rect(x, y, w, h, c) {
    const x0 = Math.floor(x - this.camx), y0 = Math.floor(y - this.camy);
    const x1 = Math.floor(x - this.camx + w) - 1, y1 = Math.floor(y - this.camy + h) - 1;
    const col = this.dpal[c & 15];
    this.hspan(x0, x1, y0, col); this.hspan(x0, x1, y1, col);
    for (let yy = y0 + 1; yy < y1; yy++) { this.rawset(x0, yy, col); this.rawset(x1, yy, col); }
  }
  line(x0, y0, x1, y1, c) {
    x0 = Math.floor(x0 - this.camx); y0 = Math.floor(y0 - this.camy); x1 = Math.floor(x1 - this.camx); y1 = Math.floor(y1 - this.camy);
    const col = this.dpal[c & 15];
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    for (;;) {
      this.rawset(x0, y0, col);
      if ((x0 === x1 && y0 === y1) || n++ > 1000) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  circf(cx, cy, r, c) {
    cx = Math.floor(cx - this.camx); cy = Math.floor(cy - this.camy);
    const col = this.dpal[c & 15];
    r = Math.max(0, r);
    const ri = Math.floor(r);
    for (let dy = -ri; dy <= ri; dy++) {
      const dx = Math.floor(Math.sqrt((r + 0.4) * (r + 0.4) - dy * dy));
      this.hspan(cx - dx, cx + dx, cy + dy, col);
    }
  }
  circ(cx, cy, r, c) {
    cx = Math.floor(cx - this.camx); cy = Math.floor(cy - this.camy);
    const col = this.dpal[c & 15];
    r = Math.floor(r);
    let x = r, y = 0, err = 1 - r;
    if (r < 0) return;
    while (x >= y) {
      this.rawset(cx + x, cy + y, col); this.rawset(cx - x, cy + y, col); this.rawset(cx + x, cy - y, col); this.rawset(cx - x, cy - y, col);
      this.rawset(cx + y, cy + x, col); this.rawset(cx - y, cy + x, col); this.rawset(cx + y, cy - x, col); this.rawset(cx - y, cy - x, col);
      y++;
      if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
    }
  }
  spr(n, x, y, w, h, fx, fy) {
    const sx0 = (n & 15) * 8, sy0 = (n >> 4) * 8;
    this.blit(sx0, sy0, w * 8, h * 8, x, y, w * 8, h * 8, fx, fy);
  }
  blit(sx, sy, sw, sh, dx, dy, dw, dh, fx, fy) {
    dx = Math.floor(dx - this.camx); dy = Math.floor(dy - this.camy);
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return;
    const g = this.gfx, tr = this.trans, dp = this.dpal;
    const same = sw === dw && sh === dh;
    for (let j = 0; j < dh; j++) {
      const yy = dy + j;
      if (yy < this.clipy0 || yy >= this.clipy1) continue;
      let syy = same ? j : Math.floor((j * sh) / dh);
      if (fy) syy = sh - 1 - syy;
      const srow = (sy + syy) * 128;
      if (sy + syy < 0 || sy + syy >= 128) continue;
      for (let i = 0; i < dw; i++) {
        const xx = dx + i;
        if (xx < this.clipx0 || xx >= this.clipx1) continue;
        let sxx = same ? i : Math.floor((i * sw) / dw);
        if (fx) sxx = sw - 1 - sxx;
        if (sx + sxx < 0 || sx + sxx >= 128) continue;
        const c = g[srow + sx + sxx];
        if (tr[c]) continue;
        this.fb[yy * W + xx] = dp[c];
      }
    }
  }
  drawMap(cx, cy, sx, sy, cw, ch, mask) {
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const mx = cx + i, my = cy + j;
      if (mx < 0 || mx >= 128 || my < 0 || my >= 64) continue;
      const t = this.mapData[my * 128 + mx];
      if (t === 0) continue;
      if (mask && (this.flags[t] & mask) !== mask) continue;
      this.spr(t, sx + i * 8, sy + j * 8, 1, 1, false, false);
    }
  }
  text(str, x, y, c) {
    const col = this.dpal[c & 15];
    let cx = Math.floor(x - this.camx); const cy = Math.floor(y - this.camy);
    let px = cx;
    for (let k = 0; k < str.length; k++) {
      const code = str.charCodeAt(k) & 255;
      if (code === 10) { px = cx; y += 6; continue; }
      const gy0 = Math.floor(y - this.camy);
      const base = code * 15;
      for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) if (FONT[base + gy * 3 + gx]) this.rawset(px + gx, gy0 + gy, col);
      px += 4;
    }
    void cy;
    return px + this.camx;
  }

  // ---------- Lua bindings ----------
  bindAll() {
    const L = this.L;
    const self = this;
    const reg = (name, fn) => { lua.lua_pushjsfunction(L, fn); lua.lua_setglobal(L, to_luastring(name)); };
    const num = (i) => lauxlib.luaL_checknumber(L, i);
    const opt = (i, d) => lauxlib.luaL_optnumber(L, i, d);
    const flag = (i) => lua.lua_toboolean(L, i);
    const pen = (i) => { const v = lua.lua_isnoneornil(L, i) ? self.pen : lua.lua_tonumber(L, i); return Math.floor(v) & 15; };
    const str = (i) => {
      const s = lauxlib.luaL_tolstring(L, i); // pushes
      let o = '';
      for (let k = 0; k < s.length; k++) o += String.fromCharCode(s[k]);
      lua.lua_pop(L, 1);
      return o;
    };
    for (const k in KEYS) { lua.lua_pushinteger(L, KEYS[k]); lua.lua_setglobal(L, to_luastring(k)); }
    PALETTE_NAMES.forEach((n, i) => { lua.lua_pushinteger(L, i); lua.lua_setglobal(L, to_luastring(n.toUpperCase())); });
    lua.lua_pushinteger(L, W); lua.lua_setglobal(L, to_luastring('SCREEN_W'));
    lua.lua_pushinteger(L, H); lua.lua_setglobal(L, to_luastring('SCREEN_H'));

    reg('cls', () => { self.cls(opt(1, 0)); return 0; });
    reg('color', () => { self.pen = Math.floor(num(1)) & 15; return 0; });
    reg('px', () => {
      const x = num(1), y = num(2);
      if (lua.lua_isnoneornil(L, 3)) {
        const xi = Math.floor(x - self.camx), yi = Math.floor(y - self.camy);
        lua.lua_pushinteger(L, xi < 0 || yi < 0 || xi >= W || yi >= H ? 0 : self.fb[yi * W + xi]);
        return 1;
      }
      self.pset(x, y, pen(3)); return 0;
    });
    reg('line', () => { self.line(num(1), num(2), num(3), num(4), pen(5)); return 0; });
    reg('rect', () => { self.rect(num(1), num(2), num(3), num(4), pen(5)); return 0; });
    reg('rectf', () => { self.rectf(num(1), num(2), num(3), num(4), pen(5)); return 0; });
    reg('circ', () => { self.circ(num(1), num(2), num(3), pen(4)); return 0; });
    reg('circf', () => { self.circf(num(1), num(2), num(3), pen(4)); return 0; });
    reg('spr', () => { self.spr(Math.floor(num(1)) & 255, num(2), num(3), opt(4, 1), opt(5, 1), flag(6), flag(7)); return 0; });
    reg('sspr', () => {
      const sw = num(3), sh = num(4);
      self.blit(Math.floor(num(1)), Math.floor(num(2)), Math.floor(sw), Math.floor(sh), num(5), num(6), Math.floor(opt(7, sw)), Math.floor(opt(8, sh)), flag(9), flag(10));
      return 0;
    });
    reg('map', () => { self.drawMap(Math.floor(num(1)), Math.floor(num(2)), num(3), num(4), Math.floor(num(5)), Math.floor(num(6)), Math.floor(opt(7, 0))); return 0; });
    reg('mget', () => {
      const x = Math.floor(num(1)), y = Math.floor(num(2));
      lua.lua_pushinteger(L, x < 0 || y < 0 || x >= 128 || y >= 64 ? 0 : self.mapData[y * 128 + x]); return 1;
    });
    reg('mset', () => {
      const x = Math.floor(num(1)), y = Math.floor(num(2));
      if (x >= 0 && y >= 0 && x < 128 && y < 64) self.mapData[y * 128 + x] = Math.floor(num(3)) & 255;
      return 0;
    });
    reg('fget', () => {
      const n = Math.floor(num(1)) & 255;
      if (lua.lua_isnoneornil(L, 2)) lua.lua_pushinteger(L, self.flags[n]);
      else lua.lua_pushboolean(L, (self.flags[n] >> (Math.floor(num(2)) & 7)) & 1);
      return 1;
    });
    reg('fset', () => {
      const n = Math.floor(num(1)) & 255;
      if (lua.lua_isnoneornil(L, 3)) self.flags[n] = Math.floor(num(2)) & 255;
      else { const b = 1 << (Math.floor(num(2)) & 7); if (flag(3)) self.flags[n] |= b; else self.flags[n] &= ~b; }
      return 0;
    });
    reg('sget', () => {
      const x = Math.floor(num(1)), y = Math.floor(num(2));
      lua.lua_pushinteger(L, x < 0 || y < 0 || x >= 128 || y >= 128 ? 0 : self.gfx[y * 128 + x]); return 1;
    });
    reg('sset', () => {
      const x = Math.floor(num(1)), y = Math.floor(num(2));
      if (x >= 0 && y >= 0 && x < 128 && y < 128) self.gfx[y * 128 + x] = pen(3);
      return 0;
    });
    reg('text', () => {
      const s = str(1);
      lua.lua_pushnumber(L, self.text(s, num(2), num(3), pen(4)));
      return 1;
    });
    reg('textw', () => {
      const s = str(1);
      let best = 0, cur = 0;
      for (let k = 0; k < s.length; k++) { if (s.charCodeAt(k) === 10) { cur = 0; continue; } cur += 4; best = Math.max(best, cur); }
      lua.lua_pushinteger(L, Math.max(0, best - 1)); return 1;
    });
    reg('camera', () => { self.camx = Math.floor(opt(1, 0)); self.camy = Math.floor(opt(2, 0)); return 0; });
    reg('clip', () => {
      if (lua.lua_isnoneornil(L, 1)) { self.clipx0 = 0; self.clipy0 = 0; self.clipx1 = W; self.clipy1 = H; return 0; }
      const x = Math.floor(num(1)), y = Math.floor(num(2)), w = Math.floor(num(3)), h = Math.floor(num(4));
      self.clipx0 = Math.max(0, x); self.clipy0 = Math.max(0, y); self.clipx1 = Math.min(W, x + w); self.clipy1 = Math.min(H, y + h);
      return 0;
    });
    reg('pal', () => {
      if (lua.lua_isnoneornil(L, 1)) { self.resetPal(); return 0; }
      const a = Math.floor(num(1)) & 15, b = Math.floor(num(2)) & 15;
      if (flag(3)) self.spal[a] = b; else self.dpal[a] = b;
      return 0;
    });
    reg('palt', () => {
      if (lua.lua_isnoneornil(L, 1)) { for (let i = 0; i < 16; i++) self.trans[i] = i === 0 ? 1 : 0; return 0; }
      self.trans[Math.floor(num(1)) & 15] = flag(2) ? 1 : 0; return 0;
    });
    // input
    const player = (i) => (Math.floor(opt(i, 0)) === 1 ? 1 : 0);
    reg('btn', () => { lua.lua_pushboolean(L, self.btnNow[player(2)][Math.floor(num(1)) & 7]); return 1; });
    reg('btnp', () => { lua.lua_pushboolean(L, self.btnDown[player(2)][Math.floor(num(1)) & 7]); return 1; });
    reg('btnr', () => { lua.lua_pushboolean(L, self.btnUp[player(2)][Math.floor(num(1)) & 7]); return 1; });
    reg('mouse', () => {
      lua.lua_pushinteger(L, self.mouseState.x); lua.lua_pushinteger(L, self.mouseState.y); lua.lua_pushinteger(L, self.mouseState.b); return 3;
    });
    // sound
    reg('sfx', () => {
      if (self.synth) {
        const n = Math.floor(num(1));
        if (n < 0) self.synth.stopChannel(Math.floor(opt(2, -1)));
        else self.synth.playSfx(n, Math.floor(opt(2, -1)), Math.floor(opt(3, 0)));
      }
      return 0;
    });
    reg('music', () => {
      if (self.synth) {
        const n = Math.floor(num(1));
        if (n < 0) self.synth.stopMusic(); else self.synth.playMusic(n, opt(2, 0));
      }
      return 0;
    });
    reg('stopsound', () => { if (self.synth) self.synth.stopAll(); return 0; });
    reg('musicpos', () => { lua.lua_pushinteger(L, self.synth ? self.synth.musicPos : -1); return 1; });
    // system
    reg('time', () => { lua.lua_pushnumber(L, self.frames / 60); return 1; });
    reg('frames', () => { lua.lua_pushinteger(L, self.frames); return 1; });
    reg('quit', () => { self.quitRequested = true; return 0; });
    reg('dget', () => { lua.lua_pushnumber(L, self.data[Math.floor(num(1)) & 63] || 0); return 1; });
    reg('dset', () => {
      self.data[Math.floor(num(1)) & 63] = num(2);
      if (self.store) { try { self.store.save(self.data); } catch (e) { /* ignore */ } }
      return 0;
    });
    const logfn = (level) => () => {
      const n = lua.lua_gettop(L);
      const parts = [];
      for (let i = 1; i <= n; i++) { const s = lauxlib.luaL_tolstring(L, i); parts.push(to_jsstring(s)); lua.lua_pop(L, 1); }
      self.onLog(level, parts.join('\t'));
      return 0;
    };
    reg('print', logfn('log'));
    reg('log', logfn('log'));
    reg('warn', logfn('warn'));
  }
}

export function runHeadless(cart, frames, inputFn) {
  const m = new Machine(cart, { onLog: () => {} });
  if (!m.start()) return { machine: m, error: m.error };
  for (let f = 0; f < frames; f++) {
    if (inputFn) { inputFn(f, m); }
    if (!m.runFrame()) break;
  }
  return { machine: m, error: m.error };
}

// Syntax-only check (used by the editor's live linter). Returns null or { line, message }.
export function checkSyntax(code) {
  const L = lauxlib.luaL_newstate();
  try {
    const b = to_luastring(code);
    const r = lauxlib.luaL_loadbuffer(L, b, b.length, to_luastring('=main'));
    if (r === 0) return null;
    const msg = to_jsstring(lua.lua_tostring(L, -1));
    const m = /^main:(\d+):\s*(.*)$/.exec(msg);
    return { line: m ? parseInt(m[1], 10) : 0, message: m ? m[2] : msg };
  } finally {
    lua.lua_close(L);
  }
}
