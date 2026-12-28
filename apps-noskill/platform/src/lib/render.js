// Rendering shared by the editor and the player.
// A "view" is {x, y, z, w, h}: world pixel at the top-left, zoom, canvas size in device pixels.
import { TS, T, TILE_DEFS, ENT_DEFS, entSize } from './defs.js';
import { getTile, getSprite } from './art.js';
import { drawBackdrop } from './backdrops.js';

const flipCache = new WeakMap();
function flipped(img) {
  let f = flipCache.get(img);
  if (!f) {
    f = document.createElement('canvas'); f.width = img.width; f.height = img.height;
    const c = f.getContext('2d'); c.translate(img.width, 0); c.scale(-1, 1); c.drawImage(img, 0, 0);
    flipCache.set(img, f);
  }
  return f;
}
let scratch = null;
function tinted(img, color, alpha) {
  if (!scratch) { scratch = document.createElement('canvas'); }
  scratch.width = img.width; scratch.height = img.height;
  const c = scratch.getContext('2d');
  c.clearRect(0, 0, img.width, img.height);
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'source-atop'; c.globalAlpha = alpha; c.fillStyle = color;
  c.fillRect(0, 0, img.width, img.height);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  return scratch;
}

// draw an image whose world position is (wx,wy) with natural size (w,h)
export function blit(ctx, img, wx, wy, v, o) {
  if (!img) return;
  const w = (o && o.w) || img.width, h = (o && o.h) || img.height;
  const x0 = Math.round((wx - v.x) * v.z), y0 = Math.round((wy - v.y) * v.z);
  const x1 = Math.round((wx + w - v.x) * v.z), y1 = Math.round((wy + h - v.y) * v.z);
  if (x1 < 0 || y1 < 0 || x0 > v.w || y0 > v.h) return;
  if (o && o.flipX) img = flipped(img);
  if (o && o.flipY) {
    ctx.save(); ctx.translate(0, y0 + y1); ctx.scale(1, -1);
    ctx.drawImage(img, 0, 0, img.width, img.height, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  } else ctx.drawImage(img, 0, 0, img.width, img.height, x0, y0, x1 - x0, y1 - y0);
}
export function fillRectW(ctx, wx, wy, w, h, v, color) {
  const x0 = Math.round((wx - v.x) * v.z), y0 = Math.round((wy - v.y) * v.z);
  const x1 = Math.round((wx + w - v.x) * v.z), y1 = Math.round((wy + h - v.y) * v.z);
  ctx.fillStyle = color; ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
}

// ------------------------------------------------------------- tile layers
function connected(id, nid, W) {
  if (id === T.LAVA) return nid === T.LAVA;
  if (id === T.LADDER) return nid === T.LADDER;
  if (id === T.PILLAR || id === T.CHAIN || id === T.WALL) return nid === id;
  const d = TILE_DEFS[nid];
  return !!(d && d.solid);
}
export function tileMask(layer, W, H, x, y, id) {
  let m = 0;
  const at = (tx, ty) => (tx < 0 || tx >= W || ty < 0 || ty >= H) ? -1 : layer[ty * W + tx];
  const u = at(x, y - 1), r = at(x + 1, y), d = at(x, y + 1), l = at(x - 1, y);
  const oob = (n) => n === -1;
  if (oob(u) ? (id !== T.LADDER && id !== T.LAVA) : connected(id, u, W)) m |= 1;
  if (oob(r) ? true : connected(id, r, W)) m |= 2;
  if (oob(d) ? true : connected(id, d, W)) m |= 4;
  if (oob(l) ? true : connected(id, l, W)) m |= 8;
  return m;
}

export function drawLayer(ctx, layer, W, H, theme, v, frame, o = {}) {
  const x0 = Math.max(0, Math.floor(v.x / TS)), y0 = Math.max(0, Math.floor(v.y / TS));
  const x1 = Math.min(W - 1, Math.floor((v.x + v.w / v.z) / TS)), y1 = Math.min(H - 1, Math.floor((v.y + v.h / v.z) / TS));
  if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha = o.alpha;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const idx = y * W + x, id = layer[idx];
    if (!id) continue;
    const d = TILE_DEFS[id]; if (!d) continue;
    let ox = 0, oy = 0;
    if (o.crumbles && id === T.CRUMBLE) {
      const c = o.crumbles.get(idx);
      if (c) { if (c.state === 'gone') continue; ox = (Math.random() - 0.5) * 2; }
    }
    if (o.bumps) { const b = o.bumps.get(idx); if (b) oy = -Math.sin((b / 0.2) * Math.PI) * 4; }
    const mask = d.auto ? tileMask(layer, W, H, x, y, id) : 15;
    const img = getTile(theme, id, mask, d.anim ? frame : 0);
    blit(ctx, img, x * TS + ox, y * TS + oy, v);
  }
  if (o.alpha !== undefined) ctx.globalAlpha = 1;
}

// ------------------------------------------------------------- tiny digits
const GLYPH = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
  '+': '000010111010000', 'x': '000101010101000',
};
export function drawTinyText(ctx, text, wx, wy, v, color, alpha = 1) {
  const sc = Math.max(1, Math.round(v.z));
  let sx = Math.round((wx - v.x) * v.z - (text.length * 4 * sc) / 2), sy = Math.round((wy - v.y) * v.z);
  ctx.globalAlpha = alpha;
  for (const pass of [0, 1]) {
    let cx = sx;
    for (const ch of text) {
      const g = GLYPH[ch];
      if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') {
        const gx = i % 3, gy = (i / 3) | 0;
        ctx.fillStyle = pass === 0 ? '#101830' : color;
        ctx.fillRect(cx + gx * sc + (pass === 0 ? sc : 0), sy + gy * sc + (pass === 0 ? sc : 0), sc, sc);
      }
      cx += 4 * sc;
    }
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------- entities
function spriteFrame(name, t, fps) { return Math.floor(t * fps); }

export function drawPlatform(ctx, e, wx, wy, width, theme, v, prefix = 'plat', alpha = 1) {
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (width === 1) blit(ctx, getSprite(prefix + '_m', 0, theme), wx, wy, v);
  else for (let i = 0; i < width; i++) {
    const nm = i === 0 ? prefix + '_l' : i === width - 1 ? prefix + '_r' : prefix + '_m';
    blit(ctx, getSprite(nm, 0, theme), wx + i * TS, wy, v);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

function drawEnt(ctx, e, g, v, time) {
  const theme = g.level.theme;
  const t = e.t || 0;
  switch (e.type) {
    case 'coin': case 'gem': case 'fish': case 'feather': case 'orb': case 'star': case 'hourglass': {
      const bob = e.emerge > 0 ? 0 : Math.sin(time * 3 + e.x) * 1.5;
      const spr = getSprite(e.type, Math.floor(time * 8), theme);
      blit(ctx, spr, e.x - 2, e.y - 2 + bob, v);
      return;
    }
    case 'key': blit(ctx, getSprite('key_' + e.props.color, Math.floor(time * 4), theme), e.x - 2, e.y - 2 + Math.sin(time * 3 + e.x) * 1.5, v); return;
    case 'crab': {
      if (e.dead && e.deadHow === 'stomp') { blit(ctx, getSprite('crab_squash', 0, theme), e.x - 2, e.y + e.h - 16, v, { flipX: e.dir < 0 }); return; }
      blit(ctx, getSprite('crab_walk', Math.floor(t * 6), theme), e.x - 2, e.y + e.h - 16, v, { flipX: e.dir < 0, flipY: e.dead });
      return;
    }
    case 'urchin': blit(ctx, getSprite('urchin_walk', Math.floor(t * 5), theme), e.x - 2, e.y + e.h - 16, v, { flipX: e.dir < 0, flipY: e.dead }); return;
    case 'bat': blit(ctx, getSprite('bat_fly', Math.floor(t * 10), theme), e.x - 2, e.y - 3, v, { flipX: (e.fdir || e.dir) < 0, flipY: e.dead }); return;
    case 'hopper': blit(ctx, getSprite(e.onGround ? 'hopper_idle' : 'hopper_jump', 0, theme), e.x - 2, e.y + e.h - 16, v, { flipX: e.dir < 0, flipY: e.dead }); return;
    case 'drone': blit(ctx, getSprite('drone', Math.floor(t * 14), theme), e.x - 2, e.y - 2, v, { flipY: e.dead }); return;
    case 'slammer': {
      let ox = 0; if (e.state === 'fall' && e.timer > 0) ox = Math.sin(t * 90) * 1;
      blit(ctx, getSprite(e.state === 'idle' ? 'slammer_idle' : 'slammer_angry', 0, theme), e.x - 2 + ox, e.y - 2, v); return;
    }
    case 'walrus': {
      if (e.inv > 0 && Math.floor(t * 20) % 2 === 0 && !e.dead) return;
      let name = 'walrus_walk', fr = Math.floor(t * 4);
      if (e.state === 'charge' || e.state === 'wind') { name = 'walrus_charge'; fr = Math.floor(t * 12); }
      else if (e.state === 'hurt' || e.state === 'stun' || e.dead) name = 'walrus_hurt';
      blit(ctx, getSprite(name, fr, theme), e.x - 3, e.y + e.h - 32, v, { flipX: e.dir < 0 });
      return;
    }
    case 'cannon': blit(ctx, getSprite('cannon', 0, theme), e.x - (e.dir * (e.recoil || 0) * 2), e.y, v, { flipX: e.dir < 0 }); return;
    case 'ball': blit(ctx, getSprite('cannonball', 0, theme), e.x, e.y, v); return;
    case 'shot': blit(ctx, getSprite('snowball', 0, theme), e.x - 1, e.y - 1, v); return;
    case 'spring': blit(ctx, getSprite('spring', e.comp > 0.3 ? 0 : 1, theme), e.x, e.y + e.h - 16, v); return;
    case 'door': {
      const spr = getSprite('door_' + e.color, 0, theme);
      if (e.open > 0) {
        const h = Math.max(1, Math.round(32 * (1 - e.open)));
        const x0 = Math.round((e.x - v.x) * v.z), y0 = Math.round((e.y - v.y) * v.z);
        ctx.globalAlpha = 1 - e.open * 0.6;
        ctx.drawImage(spr, 0, 32 - h, 16, h, x0, y0 + Math.round((32 - h) * v.z), Math.round(16 * v.z), Math.round(h * v.z));
        ctx.globalAlpha = 1;
      } else blit(ctx, spr, e.x, e.y, v);
      return;
    }
    case 'checkpoint': blit(ctx, e.on ? getSprite('checkpoint_on', Math.floor(time * 5), theme) : getSprite('checkpoint_off', 0, theme), e.x - 3, e.y, v); return;
    case 'sign': blit(ctx, getSprite('sign', 0, theme), e.x + 2, e.y, v); return;
    case 'goal': blit(ctx, getSprite('goal', Math.floor(time * 3), theme), e.bx, e.by, v); return;
    case 'saw': blit(ctx, getSprite('saw', Math.floor(time * 20), theme), e.x - 2, e.y - 2, v); return;
    case 'platform': {
      drawPlatform(ctx, e, e.x, e.y, e.props.width, theme, v, 'plat'); return;
    }
    case 'dropplat': {
      if (e.gone) return;
      let ox = e.state === 'shake' ? (Math.random() - 0.5) * 2 : 0;
      drawPlatform(ctx, e, e.x + ox, e.y, e.props.width, theme, v, 'drop', e.appear > 0 ? 0.5 : 1); return;
    }
    default: break;
  }
}

export function drawHero(ctx, p, v, time, opts = {}) {
  const theme = opts.theme || 'ice';
  const names = { idle: 'hero_idle', run: 'hero_run', jump: 'hero_jump', fall: 'hero_fall', duck: 'hero_duck', slide: 'hero_slide', hurt: 'hero_hurt', climb: 'hero_climb', wall: 'hero_wall', dead: 'hero_dead', win: 'hero_win' };
  let anim = p.dead ? 'dead' : p.anim;
  if (p.inv > 0 && !p.dead && Math.floor(time * 20) % 2 === 0 && p.hurtT <= 0) return;
  let spr = getSprite(names[anim] || 'hero_idle', Math.floor(p.animT || 0), theme);
  if (p.star > 0 && !(p.star < 2 && Math.floor(time * 10) % 2)) {
    spr = tinted(spr, `hsl(${(time * 400) % 360},100%,60%)`, 0.55);
  }
  const bx = p.x + p.w / 2, by = p.y + p.h;
  const sq = p.squash || 0;
  const sw = 16 * (1 + sq * 0.6), sh = 16 * (1 - sq * 0.6);
  const flipX = p.face < 0;
  if (p.wings) {
    const wing = getSprite('fx_wings', p.onGround ? 0 : Math.floor(time * 12), theme);
    blit(ctx, wing, bx - sw / 2, by - sh, v, { w: sw, h: sh, flipX });
  }
  blit(ctx, spr, bx - sw / 2, by - sh, v, { w: sw, h: sh, flipX });
}

export function drawParticles(ctx, g, v) {
  for (const q of g.parts) {
    const a = Math.max(0, Math.min(1, (q.life / q.max) * 1.5));
    ctx.globalAlpha = a;
    const s = q.s * (q.k === 1 ? (1 + (1 - q.life / q.max) * 0.8) : 1);
    fillRectW(ctx, q.x - s / 2, q.y - s / 2, s, s, v, q.c);
  }
  ctx.globalAlpha = 1;
  for (const q of g.popups) drawTinyText(ctx, q.text, q.x, q.y, v, q.c, Math.min(1, q.life * 2));
}

// Full in-game frame. ctx draws to a logical-resolution canvas (z=1).
export function drawGame(ctx, g, w, h, time) {
  const lv = g.level, theme = lv.theme;
  ctx.imageSmoothingEnabled = false;
  const sk = g.shake;
  const shx = sk ? (Math.random() - 0.5) * 2 * sk : 0, shy = sk ? (Math.random() - 0.5) * 2 * sk : 0;
  const v = { x: Math.round(g.cam.x + shx), y: Math.round(g.cam.y + shy), z: 1, w, h };
  drawBackdrop(ctx, lv.backdrop, v.x, v.y, w, h, lv.w * TS, lv.h * TS, time, lv.parallax);
  const frame = Math.floor(time * 8) % 4;
  drawLayer(ctx, lv.layers.bg, lv.w, lv.h, theme, v, frame);
  drawLayer(ctx, g.tiles, lv.w, lv.h, theme, v, frame, { bumps: g.bumps, crumbles: g.crumbles });
  // entities back to front: platforms/doors/items first, enemies next, hero on top of most
  const order = (e) => (e.type === 'platform' || e.type === 'dropplat' || e.type === 'door' ? 0 : e.item || e.type === 'checkpoint' || e.type === 'sign' || e.type === 'goal' || e.type === 'spring' ? 1 : e.type === 'ball' || e.type === 'shot' ? 3 : 2);
  const ents = g.ents.filter((e) => e.x + e.w > v.x - 40 && e.x < v.x + w + 40 && e.y + e.h > v.y - 40 && e.y < v.y + h + 40);
  for (const pass of [0, 1, 2]) for (const e of ents) if (order(e) === pass) drawEnt(ctx, e, g, v, time);
  drawHero(ctx, g.p, v, time, { theme });
  for (const e of ents) if (order(e) === 3) drawEnt(ctx, e, g, v, time);
  drawLayer(ctx, lv.layers.fg, lv.w, lv.h, theme, v, frame);
  drawParticles(ctx, g, v);
  if (g.flash > 0) { ctx.globalAlpha = Math.min(0.5, g.flash * 0.6); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  if (g.p.star > 0) { ctx.globalAlpha = 0.08; ctx.fillStyle = `hsl(${(time * 200) % 360},100%,60%)`; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
}

// ------------------------------------------------------------- editor view
export function entSprite(e, time, theme) {
  const t = e.type;
  switch (t) {
    case 'start': return getSprite('hero_idle', Math.floor(time * 3), theme);
    case 'crab': return getSprite('crab_walk', Math.floor(time * 4), theme);
    case 'urchin': return getSprite('urchin_walk', Math.floor(time * 4), theme);
    case 'bat': return getSprite('bat_fly', Math.floor(time * 8), theme);
    case 'hopper': return getSprite('hopper_idle', 0, theme);
    case 'drone': return getSprite('drone', Math.floor(time * 12), theme);
    case 'slammer': return getSprite('slammer_idle', 0, theme);
    case 'walrus': return getSprite('walrus_walk', Math.floor(time * 3), theme);
    case 'cannon': return getSprite('cannon', 0, theme);
    case 'key': return getSprite('key_' + e.props.color, Math.floor(time * 4), theme);
    case 'door': return getSprite('door_' + e.props.color, 0, theme);
    case 'spring': return getSprite('spring', 1, theme);
    case 'checkpoint': return getSprite('checkpoint_off', 0, theme);
    case 'goal': return getSprite('goal', Math.floor(time * 3), theme);
    case 'sign': return getSprite('sign', 0, theme);
    case 'saw': return getSprite('saw', Math.floor(time * 20), theme);
    default: return getSprite(t, Math.floor(time * 8), theme);
  }
}

export function drawEditorEnt(ctx, e, v, time, theme, alpha = 1) {
  if (alpha < 1) ctx.globalAlpha = alpha;
  const sz = entSize(e);
  const px = e.x * TS, py = (e.y + 1) * TS;
  if (e.type === 'platform' || e.type === 'dropplat') {
    drawPlatform(ctx, e, px, e.y * TS + 4, e.props.width, theme, v, e.type === 'platform' ? 'plat' : 'drop');
  } else {
    const spr = entSprite(e, time, theme);
    if (spr) {
      // place sprite bottom-left aligned within entity box (center for wider boxes)
      const flipX = (e.props.dir || 1) < 0 && ['crab', 'urchin', 'bat', 'cannon', 'walrus'].includes(e.type);
      blit(ctx, spr, px + (sz.w * TS - spr.width) / 2, py - spr.height, v, { flipX });
    }
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

// Path preview for moving things
export function drawPathPreview(ctx, e, v) {
  const pr = e.props;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,230,120,0.85)'; ctx.fillStyle = 'rgba(255,230,120,0.25)';
  ctx.lineWidth = Math.max(1, Math.round(v.z * 0.7)); ctx.setLineDash([Math.max(2, v.z * 2), Math.max(2, v.z * 2)]);
  const sx = (wx) => Math.round((wx - v.x) * v.z), sy = (wy) => Math.round((wy - v.y) * v.z);
  const R = pr.range * TS;
  const isPlat = e.type === 'platform';
  const w = isPlat ? pr.width * TS : TS, h = isPlat ? 8 : TS;
  const x0 = e.x * TS, y0 = isPlat ? e.y * TS + 4 : e.y * TS;
  if (pr.axis === 'c') {
    const r = R / 2;
    ctx.beginPath(); ctx.arc(sx(x0 + r + w / 2), sy(y0 + h / 2), r * v.z, 0, Math.PI * 2); ctx.stroke();
  } else {
    const ex = pr.axis === 'v' ? 0 : R, ey = pr.axis === 'v' ? R : 0;
    ctx.beginPath(); ctx.moveTo(sx(x0 + w / 2), sy(y0 + h / 2)); ctx.lineTo(sx(x0 + w / 2 + ex), sy(y0 + h / 2 + ey)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeRect(sx(x0 + ex), sy(y0 + ey), Math.round(w * v.z), Math.round(h * v.z));
  }
  ctx.restore();
}

export function drawEditorView(ctx, level, v, o) {
  const { time = 0, layers = { bg: true, main: true, fg: true }, active = 'main', dim = true, grid = true, selected = null, ghost = null } = o;
  const theme = level.theme;
  ctx.imageSmoothingEnabled = !!o.smooth;
  ctx.fillStyle = '#0b1022'; ctx.fillRect(0, 0, v.w, v.h);
  // backdrop inside the level rectangle
  const lw = level.w * TS, lh = level.h * TS;
  const sx0 = Math.round(-v.x * v.z), sy0 = Math.round(-v.y * v.z), sx1 = Math.round((lw - v.x) * v.z), sy1 = Math.round((lh - v.y) * v.z);
  ctx.save();
  ctx.beginPath(); ctx.rect(sx0, sy0, sx1 - sx0, sy1 - sy0); ctx.clip();
  if (o.backdrop !== false) {
    ctx.save();
    ctx.scale(v.z, v.z);
    const vw = v.w / v.z, vh = v.h / v.z;
    // show the backdrop as it would look with the view at this position
    drawBackdrop(ctx, level.backdrop, Math.max(0, v.x), Math.max(0, v.y), vw, vh, lw, lh, time, level.parallax);
    ctx.restore();
  } else { ctx.fillStyle = '#1b2a4a'; ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0); }
  const frame = Math.floor(time * 8) % 4;
  const lay = (name) => {
    const a = layers[name] ? ((dim && active !== name) ? 0.45 : 1) : 0;
    if (a > 0) drawLayer(ctx, level.layers[name], level.w, level.h, theme, v, frame, { alpha: a });
  };
  lay('bg'); lay('main');
  if (o.entities !== false) {
    // paths first
    for (const e of level.ents) {
      if ((e.type === 'platform' || e.type === 'saw') && (e === selected || (o.showPaths))) drawPathPreview(ctx, e, v);
    }
    for (const e of level.ents) {
      if (e.x * TS > v.x + v.w / v.z || e.y * TS < v.y - 80) continue;
      drawEditorEnt(ctx, e, v, time, theme, active === 'ents' || !dim ? 1 : 0.9);
    }
  }
  lay('fg');
  ctx.restore();
  // level border
  ctx.strokeStyle = 'rgba(160,220,255,0.6)'; ctx.lineWidth = 1;
  ctx.strokeRect(sx0 - 0.5, sy0 - 0.5, sx1 - sx0 + 1, sy1 - sy0 + 1);
  // grid
  if (grid && v.z >= 1.5) {
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1;
    ctx.beginPath();
    const gx0 = Math.max(0, Math.floor(v.x / TS)), gx1 = Math.min(level.w, Math.ceil((v.x + v.w / v.z) / TS));
    const gy0 = Math.max(0, Math.floor(v.y / TS)), gy1 = Math.min(level.h, Math.ceil((v.y + v.h / v.z) / TS));
    for (let x = gx0; x <= gx1; x++) { const sx = Math.round((x * TS - v.x) * v.z) + 0.5; ctx.moveTo(sx, Math.max(0, sy0)); ctx.lineTo(sx, Math.min(v.h, sy1)); }
    for (let y = gy0; y <= gy1; y++) { const sy = Math.round((y * TS - v.y) * v.z) + 0.5; ctx.moveTo(Math.max(0, sx0), sy); ctx.lineTo(Math.min(v.w, sx1), sy); }
    ctx.stroke();
  }
  // chunk marker lines every 16 tiles are helpful at low zoom
  if (grid && v.z < 1.5 && v.z >= 0.5) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath();
    for (let x = 0; x <= level.w; x += 8) { const sx = Math.round((x * TS - v.x) * v.z) + 0.5; ctx.moveTo(sx, Math.max(0, sy0)); ctx.lineTo(sx, Math.min(v.h, sy1)); }
    for (let y = 0; y <= level.h; y += 8) { const sy = Math.round((y * TS - v.y) * v.z) + 0.5; ctx.moveTo(Math.max(0, sx0), sy); ctx.lineTo(Math.min(v.w, sx1), sy); }
    ctx.stroke();
  }
  if (ghost) ghost(ctx, v);
}

// minimap: draws the whole level at tiny scale into a canvas
export function drawMinimap(ctx, level, cw, ch, viewRect, colors) {
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = colors.sky; ctx.fillRect(0, 0, cw, ch);
  const s = Math.min(cw / level.w, ch / level.h);
  const ox = Math.floor((cw - level.w * s) / 2), oy = Math.floor((ch - level.h * s) / 2);
  const col = (id) => {
    const d = TILE_DEFS[id]; if (!d) return null;
    if (d.hazard) return '#ff5a4a';
    if (id === T.ICE) return '#a6e8ff';
    if (id === T.BRICK) return '#c07a4a';
    if (id === T.BONUS || id === T.POWER) return '#ffd84a';
    if (d.solid) return colors.solid;
    if (d.top) return '#c9a46a';
    if (d.climb) return '#8fbf6a';
    return null;
  };
  const bg = level.layers.bg, mn = level.layers.main;
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    const id = mn[y * level.w + x];
    if (!id) { if (bg[y * level.w + x]) { ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(ox + x * s, oy + y * s, Math.ceil(s), Math.ceil(s)); } continue; }
    const c = col(id); if (!c) continue;
    ctx.fillStyle = c; ctx.fillRect(ox + x * s, oy + y * s, Math.ceil(s), Math.ceil(s));
  }
  for (const e of level.ents) {
    const d = ENT_DEFS[e.type]; if (!d) continue;
    ctx.fillStyle = e.type === 'start' ? '#4aff7a' : e.type === 'goal' ? '#ffffff' : d.cat === 'enemy' ? '#ff3a6a' : d.cat === 'item' ? '#ffe04a' : '#4ac8ff';
    ctx.fillRect(ox + e.x * s - 0.5, oy + e.y * s - 0.5, Math.max(2, s * 1.2), Math.max(2, s * 1.2));
  }
  if (viewRect) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(ox + viewRect.x * s) + 0.5, Math.round(oy + viewRect.y * s) + 0.5, Math.max(2, Math.round(viewRect.w * s)), Math.max(2, Math.round(viewRect.h * s)));
  }
  return { s, ox, oy };
}
