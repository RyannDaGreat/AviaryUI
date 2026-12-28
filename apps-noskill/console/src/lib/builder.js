// Helper to author carts in code (used by the built-in demos).
import { newCart } from './cart.js';
import { parsePitch } from './spec.js';

const hexv = (ch) => (ch === '.' || ch === ' ' ? 0 : parseInt(ch, 16));

export class CartBuilder {
  constructor(meta = {}) {
    this.cart = newCart();
    this.cart.title = meta.title || 'untitled';
    this.cart.author = meta.author || '';
    this.cart.description = meta.description || '';
    this.cart.code = '';
    this.meta = meta;
    this.lastInst = [0, 0, 0, 0];
  }
  code(s) { this.cart.code = s; return this; }

  // rows: array of strings; '.' = colour 0, '0'-'f' = colour index. Width/height multiples of 8 are
  // laid out as a block starting at the top-left of sprite n of the 16x16 sprite sheet.
  sprite(n, rows) {
    const ox = (n & 15) * 8, oy = (n >> 4) * 8;
    rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const px = ox + x, py = oy + y;
        if (px < 128 && py < 128) this.cart.gfx[py * 128 + px] = hexv(r[x]);
      }
    });
    return this;
  }
  flag(n, mask) { this.cart.flags[n] = mask; return this; }
  flags(list) { for (const k in list) this.cart.flags[+k] = list[k]; return this; }

  // rows: array of strings; legend: {char: tileIndex}. Placed at map tile (x,y).
  map(x, y, rows, legend = {}) {
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) {
        const ch = r[i];
        let t = legend[ch];
        if (t === undefined) t = ch === ' ' || ch === '.' ? 0 : parseInt(ch, 16) || 0;
        if (x + i < 128 && y + j < 64) this.cart.map[(y + j) * 128 + x + i] = t;
      }
    });
    return this;
  }
  mapSet(x, y, t) { this.cart.map[y * 128 + x] = t; return this; }
  mapFill(x, y, w, h, t) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.mapSet(x + i, y + j, t); return this; }

  // SFX: steps are 'C-3' or 'C-3,wave,vol,fx' strings (or [pitch,wave,vol,fx] arrays).
  sfx(n, o) {
    const s = this.cart.sfx[n];
    s.speed = o.speed || 6;
    if (o.loop) { s.loopStart = o.loop[0]; s.loopEnd = o.loop[1]; }
    const dw = o.wave ?? 3, dv = o.vol ?? 5, df = o.fx ?? 0;
    s.steps.fill(0);
    (o.steps || o.notes || []).slice(0, 32).forEach((st, i) => {
      let p, w = dw, v = dv, f = df;
      if (Array.isArray(st)) [p, w = dw, v = dv, f = df] = st;
      else if (typeof st === 'number') p = st;
      else {
        const parts = String(st).split(',');
        p = parts[0];
        if (parts[1] !== undefined && parts[1] !== '') w = +parts[1];
        if (parts[2] !== undefined && parts[2] !== '') v = +parts[2];
        if (parts[3] !== undefined && parts[3] !== '') f = +parts[3];
      }
      if (typeof p === 'string') {
        if (p === '--' || p === '..') { v = 0; p = 0; } else p = parsePitch(p);
      }
      if (p < 0) p = 0;
      s.steps.set([Math.min(63, p), w, v, f], i * 4);
    });
    return this;
  }

  instrument(i, o) { Object.assign(this.cart.song.instruments[i], { name: o.name || 'inst' + i }, o); return this; }

  // Pattern channel rows: 'C-4 1 F' (note, instrument, volume hex), 'C-4' (reuse last instrument), '...' empty, 'OFF' note-off
  pattern(p, o) {
    const pat = this.cart.song.patterns[p];
    pat.len = o.len || 32; pat.speed = o.speed || 15;
    pat.cells.fill(0);
    for (let i = 0; i < 32 * 4; i++) pat.cells[i * 3 + 2] = 15;
    (o.ch || []).forEach((rows, ch) => {
      let last = 0;
      rows.slice(0, 32).forEach((r, row) => {
        const t = String(r).trim().split(/\s+/);
        const nm = t[0].toUpperCase();
        const off = (row * 4 + ch) * 3;
        if (nm === '...' || nm === '---' || nm === '') {
          if (t[2] !== undefined) pat.cells[off + 2] = parseInt(t[2], 16);
          return;
        }
        if (nm === 'OFF' || nm === '===') { pat.cells[off] = 127; return; }
        const pitch = parsePitch(nm);
        if (pitch < 0) throw new Error('bad note "' + r + '" in pattern ' + p);
        if (t[1] !== undefined) last = parseInt(t[1], 10);
        pat.cells[off] = pitch + 1;
        pat.cells[off + 1] = last;
        pat.cells[off + 2] = t[2] !== undefined ? parseInt(t[2], 16) : 15;
      });
    });
    return this;
  }
  order(list, loop = 0) { this.cart.song.order = list.slice(); this.cart.song.loop = loop; return this; }
  build() { return this.cart; }
}
