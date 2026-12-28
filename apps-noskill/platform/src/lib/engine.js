// Game simulation: fixed 60 Hz steps. Pixel units, 16px tiles.
import { TS, T, TILE_DEFS, ENT_DEFS, entSize } from './defs.js';
import { sfx } from './audio.js';

export const DT = 1 / 60;
// ---- tuning -------------------------------------------------------------
const K = {
  walk: 98, run: 150,
  accG: 780, decG: 900, turnG: 1900,
  accA: 560, decA: 120, turnA: 840,
  iceAcc: 150, iceDec: 55, iceTurn: 170,
  jumpV: 372, jumpRunBonus: 0.12, gravity: 1000, fallMul: 1.38, cutMul: 3.1, apexMul: 0.62, maxFall: 410,
  coyote: 0.1, buffer: 0.13,
  wallSlide: 58, wallJumpV: 335, wallJumpX: 125,
  climb: 62, dblV: 330,
  stompBounce: 215, stompBounceHeld: 345,
  inv: 1.7,
};
const PW = 10, PH = 14, PH_DUCK = 8;

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rnd = (a, b) => a + Math.random() * (b - a);
const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
function approach(v, target, step) { return v < target ? Math.min(target, v + step) : Math.max(target, v - step); }

// Enemy behaviour flags
const EN = {
  crab: { w: 12, h: 10, stomp: true, slide: true, snow: true },
  urchin: { w: 12, h: 12, stomp: false, slide: false, snow: true },
  bat: { w: 12, h: 10, stomp: true, slide: false, snow: true },
  hopper: { w: 12, h: 11, stomp: true, slide: true, snow: true },
  drone: { w: 12, h: 12, stomp: true, slide: false, snow: true },
  slammer: { w: 28, h: 28, stomp: false, slide: false, snow: false },
  walrus: { w: 26, h: 26, stomp: true, slide: false, snow: false },
};

export class Game {
  constructor(level, opts = {}) {
    this.level = level;
    this.W = level.w; this.H = level.h;
    this.opts = opts;
    this.vw = 400; this.vh = 224;
    this.cam = { x: 0, y: 0 };
    this.stats = { coins: 0, gems: 0, score: 0, deaths: 0, stomps: 0, time: 0 };
    if (opts.carry) { this.stats.score = opts.carry.score || 0; this.stats.coins = opts.carry.coins || 0; }
    this.collected = new Set();
    this.lit = new Set();
    this.checkpoint = null;
    this.events = [];
    this.tick = 0;
    this.shake = 0; this.freeze = 0; this.flash = 0;
    this.hint = null; this.toast = null;
    this.parts = []; this.popups = [];
    this.bumps = new Map();
    this.state = 'play'; // play | dying | won
    this.gravScale = level.gravity || 1;
    this.timeLimit = level.timeLimit || 0;
    this.timeLeft = this.timeLimit;
    this.hurry = false;
    this.totalCoins = level.ents.reduce((n, e) => n + (e.type === 'coin' ? 1 : e.type === 'gem' ? 5 : 0), 0);
    this.buildWorld(null, true);
    this.updateCamera(true);
  }

  // ---------------------------------------------------------------- world
  buildWorld(snap, first) {
    const lv = this.level;
    this.tiles = snap ? snap.tiles.slice() : lv.layers.main.slice();
    this.crumbles = new Map();
    this.bumps.clear();
    this.ents = []; this.newEnts = [];
    const collected = snap ? snap.collected : this.collected;
    let start = lv.ents.find((e) => e.type === 'start');
    for (const e of lv.ents) {
      if (collected.has(e.id)) continue;
      const r = this.makeEnt(e);
      if (r) this.ents.push(r);
    }
    this.platforms = this.ents.filter((e) => e.type === 'platform' || e.type === 'dropplat');
    let sx, sy;
    if (snap) { sx = snap.px; sy = snap.py; }
    else if (first && this.opts.startAt) { sx = this.opts.startAt.x * TS + 3; sy = (this.opts.startAt.y + 1) * TS - PH; }
    else { sx = (start ? start.x : 2) * TS + 3; sy = ((start ? start.y : 2) + 1) * TS - PH; }
    this.p = {
      x: sx, y: sy, w: PW, h: PH, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, jumpBuf: 0, inv: snap ? 1 : 0,
      hp: 2, maxHp: 3, jumping: false, dead: false, deadT: 0, wall: 0, climbing: false, duck: false, sliding: false,
      wings: false, orb: false, star: 0, keys: [], hurtT: 0, dropT: 0, wallLock: 0, fireCd: 0, doubleUsed: false,
      prevJump: false, prevRun: false, prevBottom: sy + PH, platform: null, anim: 'idle', animT: 0, squash: 0,
      landed: 0, runDust: 0,
    };
    if (snap) { this.p.keys = snap.keys.slice(); }
    this.state = 'play'; this.winT = 0;
    if (this.opts.startAt && first) this.pushOutOfSolid(this.p);
    if (this.timeLimit && snap) this.timeLeft = Math.max(snap.timeLeft, Math.min(this.timeLimit, 40));
  }

  pushOutOfSolid(o) {
    for (let i = 0; i < 40 && this.boxSolid(o.x, o.y, o.w, o.h); i++) o.y -= 4;
  }

  makeEnt(e) {
    const d = ENT_DEFS[e.type];
    const sz = entSize(e);
    const px = e.x * TS, py = (e.y + 1) * TS; // bottom-left of anchor cell in px
    const o = { id: e.id, type: e.type, props: e.props, x: px, y: py - sz.h * TS, w: sz.w * TS, h: sz.h * TS, vx: 0, vy: 0, dead: false, t: Math.random() * 6, dir: e.props.dir || 1 };
    o.x0 = o.x; o.y0 = o.y;
    if (e.type === 'platform' || e.type === 'dropplat' || e.type === 'saw') o.t = 0; // deterministic start phase
    const en = EN[e.type];
    if (en) {
      o.w = en.w; o.h = en.h; o.x = px + (TS * sz.w - en.w) / 2; o.y = py - en.h;
      o.x0 = o.x; o.y0 = o.y; o.enemy = true; o.awake = false; o.state = 'idle'; o.timer = 0;
      if (e.type === 'bat') { o.dir = e.props.dir || 1; o.y = py - TS * 0.5 - en.h / 2; o.y0 = o.y; }
      if (e.type === 'drone') { o.y = py - TS * 0.5 - en.h / 2; o.y0 = o.y; }
      if (e.type === 'slammer') { o.state = 'idle'; o.y = py - TS * 2 + 2; o.y0 = o.y; o.x = px + 2; o.x0 = o.x; }
      if (e.type === 'walrus') { o.hp = e.props.hp || 4; o.maxHp = o.hp; o.state = 'pace'; o.timer = 1.2; o.inv = 0; o.x = px + 3; o.y = py - en.h; o.dir = -1; o.cycle = 0; }
      return o;
    }
    switch (e.type) {
      case 'start': return null;
      case 'coin': case 'gem': case 'fish': case 'feather': case 'orb': case 'star': case 'hourglass': case 'key':
        o.item = true; o.w = 12; o.h = 12; o.x = px + 2; o.y = py - 14; return o;
      case 'goal': o.w = 14; o.h = 26; o.x = px + 9; o.y = py - 28; o.bx = px; o.by = py - 32; return o;
      case 'checkpoint': o.w = 10; o.h = 32; o.x = px + 3; o.on = this.lit.has(e.id); return o;
      case 'sign': o.w = 20; o.h = 16; o.x = px - 2; o.y = py - 16; return o;
      case 'spring': o.w = 16; o.h = 10; o.y = py - 10; o.comp = 0; return o;
      case 'door': o.solid = true; o.open = 0; o.color = e.props.color; return o;
      case 'cannon': o.solid = true; o.enemy = false; o.cd = e.props.interval * 0.6; o.dir = e.props.dir || 1; return o;
      case 'platform': case 'dropplat':
        o.h = 8; o.y = e.y * TS + 4; o.y0 = o.y; o.x0 = o.x; o.pdx = 0; o.pdy = 0; o.state = 'idle'; o.timer = 0; o.ox = 0; o.oy = 0; return o;
      case 'saw': o.w = 12; o.h = 12; o.x = px + 2; o.y = py - 14; o.x0 = o.x; o.y0 = o.y; o.rot = 0; return o;
      default: return null;
    }
  }

  // ----------------------------------------------------------- tile queries
  tileAt(tx, ty) {
    if (tx < 0 || tx >= this.W || ty < 0 || ty >= this.H) return 0;
    return this.tiles[ty * this.W + tx];
  }
  solidTile(tx, ty) {
    if (tx < 0 || tx >= this.W) return true;
    if (ty < 0 || ty >= this.H) return false;
    const id = this.tiles[ty * this.W + tx];
    if (!id) return false;
    const d = TILE_DEFS[id];
    if (!d || !d.solid) return false;
    if (id === T.CRUMBLE) { const c = this.crumbles.get(ty * this.W + tx); if (c && c.state === 'gone') return false; }
    return true;
  }
  boxSolid(x, y, w, h, ignore) {
    const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS), y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.solidTile(tx, ty)) return true;
    return this.solidEntHit(x, y, w, h, ignore);
  }
  solidEntHit(x, y, w, h, ignore) {
    for (const e of this.ents) {
      if (!e.solid || e === ignore || e.open > 0.05 || e.dead) continue;
      if (x < e.x + e.w && x + w > e.x && y < e.y + e.h && y + h > e.y) return e;
    }
    return null;
  }
  ladderAt(px, py) {
    const id = this.tileAt(Math.floor(px / TS), Math.floor(py / TS));
    return id === T.LADDER;
  }

  // Move on X; returns true when blocked
  moveX(o, dx) {
    if (!dx) return false;
    o.x += dx;
    const x0 = Math.floor(o.x / TS), x1 = Math.floor((o.x + o.w - 0.001) / TS), y0 = Math.floor(o.y / TS), y1 = Math.floor((o.y + o.h - 0.001) / TS);
    for (let ty = y0; ty <= y1; ty++) {
      if (dx > 0) { for (let tx = x0; tx <= x1; tx++) if (this.solidTile(tx, ty)) { o.x = tx * TS - o.w; return true; } }
      else { for (let tx = x1; tx >= x0; tx--) if (this.solidTile(tx, ty)) { o.x = (tx + 1) * TS; return true; } }
    }
    const se = this.solidEntHit(o.x, o.y, o.w, o.h, o);
    if (se) { o.x = dx > 0 ? se.x - o.w : se.x + se.w; return true; }
    return false;
  }
  // Move on Y; returns 'down' | 'up' | null. o.hitTile set when bonking a tile upward.
  moveY(o, dy, opts = {}) {
    if (!dy) return null;
    const prevBottom = o.y + o.h;
    o.y += dy; o.hitTile = null;
    const x0 = Math.floor(o.x / TS), x1 = Math.floor((o.x + o.w - 0.001) / TS), y0 = Math.floor(o.y / TS), y1 = Math.floor((o.y + o.h - 0.001) / TS);
    if (dy > 0) {
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (this.solidTile(tx, ty)) { o.y = ty * TS - o.h; return 'down'; }
        if (!opts.noOneway && !(o.dropT > 0) && ty * TS >= prevBottom - 0.01 && this.tileAt(tx, ty) === T.ONEWAY) { o.y = ty * TS - o.h; return 'down'; }
      }
      const se = this.solidEntHit(o.x, o.y, o.w, o.h, o);
      if (se) { o.y = se.y - o.h; return 'down'; }
      if (opts.plat) {
        for (const pl of this.platforms) {
          if (pl.gone) continue;
          if (o.x + o.w > pl.x && o.x < pl.x + pl.w && prevBottom <= pl.y + 0.6 && o.y + o.h >= pl.y) { o.y = pl.y - o.h; o.platform = pl; return 'down'; }
        }
      }
    } else {
      for (let ty = y1; ty >= y0; ty--) for (let tx = x0; tx <= x1; tx++) {
        if (this.solidTile(tx, ty)) {
          // corner correction (player only)
          if (opts.corner) {
            for (let n = 1; n <= 5; n++) {
              if (!this.boxSolid(o.x + n, o.y, o.w, o.h, o)) { o.x += n; return null; }
              if (!this.boxSolid(o.x - n, o.y, o.w, o.h, o)) { o.x -= n; return null; }
            }
          }
          o.y = (ty + 1) * TS; o.hitTile = [tx, ty];
          return 'up';
        }
      }
      const se = this.solidEntHit(o.x, o.y, o.w, o.h, o);
      if (se) { o.y = se.y + se.h; return 'up'; }
    }
    return null;
  }
  groundProbe(o) {
    const bottom = o.y + o.h;
    o.platform = null;
    const x0 = Math.floor(o.x / TS), x1 = Math.floor((o.x + o.w - 0.001) / TS);
    const ty = Math.floor((bottom + 0.4) / TS);
    for (let tx = x0; tx <= x1; tx++) {
      if (this.solidTile(tx, ty) && bottom > ty * TS - 0.5) return { id: this.tileAt(tx, ty), tx, ty };
      if (!(o.dropT > 0) && this.tileAt(tx, ty) === T.ONEWAY && bottom > ty * TS - 0.5 && bottom <= ty * TS + 0.5) return { id: T.ONEWAY, tx, ty };
    }
    const se = this.solidEntHit(o.x, bottom, o.w, 0.8, o);
    if (se) return { id: -1, ent: se };
    for (const pl of this.platforms) {
      if (pl.gone) continue;
      if (o.x + o.w > pl.x + 0.5 && o.x < pl.x + pl.w - 0.5 && bottom >= pl.y - 0.5 && bottom <= pl.y + 1.2) { o.platform = pl; return { id: -2, plat: pl }; }
    }
    return null;
  }

  // ------------------------------------------------------------- particles
  burst(x, y, n, colors, spd = 60, life = 0.5, grav = 220, size = 2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(spd * 0.3, spd);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - spd * 0.3, life: rnd(life * 0.6, life), max: life, c: colors[(Math.random() * colors.length) | 0], g: grav, s: size, k: 0 });
    }
    if (this.parts.length > 600) this.parts.splice(0, this.parts.length - 600);
  }
  dust(x, y, n = 4, dirx = 0) {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + rnd(-3, 3), y, vx: rnd(-20, 20) + dirx * 20, vy: rnd(-18, -4), life: rnd(0.2, 0.4), max: 0.4, c: '#e8f4ff', g: -20, s: rnd(1.5, 3), k: 1 });
  }
  popup(x, y, text, color = '#fff') { this.popups.push({ x, y, text: String(text), life: 0.9, c: color }); }
  addScore(n, x, y, color) { this.stats.score += n; if (x !== undefined) this.popup(x, y, '+' + n, color); }
  say(text, secs = 2.4) { this.toast = { text, t: secs }; }

  // ---------------------------------------------------------------- update
  update(inp) {
    if (this.freeze > 0) { this.freeze--; return; }
    this.tick++;
    this.input = inp;
    const dt = DT;
    if (this.state !== 'won' || this.winT < 99) this.stats.time += this.state === 'play' ? dt : 0;
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) this.toast = null; }
    this.hint = null;
    this.shake *= 0.88; if (this.shake < 0.05) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    for (const [k, v] of this.bumps) { if (v - dt <= 0) this.bumps.delete(k); else this.bumps.set(k, v - dt); }
    // timers
    if (this.timeLimit && this.state === 'play') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.say("Time's up!", 1.5); this.killPlayer('time'); }
      const low = this.timeLeft < 30;
      if (low !== this.hurry) { this.hurry = low; this.events.push({ t: 'hurry', on: low }); }
      if (low && this.timeLeft < 10 && Math.floor(this.timeLeft + dt) !== Math.floor(this.timeLeft)) sfx('tick');
    }
    this.updateCrumbles(dt);
    this.updatePlatforms(dt);
    if (this.state === 'dying') this.updateDying(dt);
    else if (this.state === 'won') this.updateWon(dt, inp);
    else this.updatePlayer(dt, inp);
    this.updateEnts(dt);
    this.updateParts(dt);
    this.updateCamera(false);
    if (this.p.y > this.H * TS + 48 && this.state === 'play') this.killPlayer('fall');
  }

  updateParts(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt;
      if (q.life <= 0) { this.parts.splice(i, 1); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.k === 1) { q.vx *= 0.94; }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const q = this.popups[i]; q.life -= dt; q.y -= 22 * dt;
      if (q.life <= 0) this.popups.splice(i, 1);
    }
  }

  updateCrumbles(dt) {
    for (const [idx, c] of this.crumbles) {
      c.t -= dt;
      if (c.state === 'shake' && c.t <= 0) {
        c.state = 'gone'; c.t = 2.4; sfx('crumble');
        const tx = idx % this.W, ty = (idx / this.W) | 0;
        this.burst(tx * TS + 8, ty * TS + 8, 8, ['#b89a74', '#8a6b48', '#6b4f33'], 60, 0.6);
      } else if (c.state === 'gone' && c.t <= 0) {
        const tx = idx % this.W, ty = (idx / this.W) | 0;
        if (!overlap({ x: tx * TS, y: ty * TS, w: TS, h: TS }, this.p) || this.state !== 'play') { this.crumbles.delete(idx); }
        else c.t = 0.3;
      }
    }
  }

  updatePlatforms(dt) {
    for (const pl of this.platforms) {
      pl.t += dt;
      const ox = pl.x, oy = pl.y;
      if (pl.type === 'platform') {
        const R = pl.props.range * TS, sp = pl.props.speed;
        if (pl.props.axis === 'c') {
          const r = R / 2, th = (pl.t * sp) / r;
          pl.x = pl.x0 + r - Math.cos(th) * r; pl.y = pl.y0 + Math.sin(th) * r;
        } else {
          const T4 = (4 * R) / Math.max(sp, 1);
          const s = R * (0.5 - 0.5 * Math.cos((2 * Math.PI * pl.t) / T4));
          if (pl.props.axis === 'v') pl.y = pl.y0 + s - R / 2 * 0; else pl.x = pl.x0 + s;
        }
      } else if (pl.type === 'dropplat') {
        if (pl.state === 'idle') { if (this.p.platform === pl && this.state === 'play') { pl.state = 'shake'; pl.timer = 0.5; sfx('crumble'); } }
        else if (pl.state === 'shake') { pl.timer -= dt; if (pl.timer <= 0) { pl.state = 'fall'; pl.vy = 0; } }
        else if (pl.state === 'fall') { pl.vy = Math.min(pl.vy + 700 * dt, 300); pl.y += pl.vy * dt; if (pl.y > this.H * TS + 40) { pl.gone = true; pl.state = 'gone'; pl.timer = 2.5; } }
        else if (pl.state === 'gone') { pl.timer -= dt; if (pl.timer <= 0 && !overlap(pl.rect0 || { x: pl.x0, y: pl.y0, w: pl.w, h: pl.h }, this.p)) { pl.gone = false; pl.state = 'idle'; pl.y = pl.y0; pl.vy = 0; pl.appear = 0.5; } }
        if (pl.appear > 0) pl.appear -= dt;
      }
      pl.pdx = pl.x - ox; pl.pdy = pl.y - oy;
    }
  }

  // ---------------------------------------------------------------- player
  updatePlayer(dt, inp) {
    const p = this.p, lv = this.level;
    p.prevBottom = p.y + p.h;
    p.inv = Math.max(0, p.inv - dt); p.star = Math.max(0, p.star - dt); p.hurtT -= dt; p.coyote -= dt; p.jumpBuf -= dt;
    p.dropT -= dt; p.wallLock -= dt; p.fireCd -= dt; p.squash *= 0.8; p.landed = Math.max(0, p.landed - dt);
    const cx = p.x + p.w / 2;
    const nearLadder = this.ladderAt(cx, p.y + p.h / 2) || (inp.down && p.onGround && this.ladderAt(cx, p.y + p.h + 2));
    const jumpHeld = inp.jump || (inp.up && !nearLadder && !p.climbing);
    const jumpPressed = jumpHeld && !p.prevJump; p.prevJump = jumpHeld;
    const runPressed = inp.run && !p.prevRun; p.prevRun = inp.run;
    if (jumpPressed) p.jumpBuf = K.buffer;
    let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (p.hurtT > 0) dir = 0;
    const g = K.gravity * this.gravScale;

    // ladder
    if (!p.climbing && nearLadder && (inp.up || (inp.down && !p.onGround) || (inp.down && p.onGround && this.ladderAt(cx, p.y + p.h + 2))) && p.hurtT <= 0) {
      p.climbing = true; p.vx = 0; p.vy = 0; p.sliding = false; this.setDuck(false);
    }
    if (p.climbing) {
      const lcx = Math.floor(cx / TS) * TS + TS / 2;
      this.moveX(p, (lcx - cx) * 0.4);
      const vy = ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * K.climb;
      p.vy = vy; p.vx = 0;
      const r = this.moveY(p, vy * dt);
      const still = this.ladderAt(p.x + p.w / 2, p.y + p.h / 2) || this.ladderAt(p.x + p.w / 2, p.y + p.h - 1);
      p.onGround = !!this.groundProbe(p);
      if (!still) { p.climbing = false; if (vy < 0) p.vy = -170; }
      else if (r === 'down' && inp.down) { p.climbing = false; }
      if (p.jumpBuf > 0 && (jumpPressed)) { p.climbing = false; p.vy = -270; p.vx = dir * 90; p.jumpBuf = 0; p.jumping = true; sfx('jump', { pitch: 1.1 }); }
      if (dir && p.climbing) p.face = dir;
      p.anim = 'climb'; p.animT += Math.abs(vy) > 0 ? dt * 8 : 0;
      this.playerHazards(); return;
    }

    // ground detection & tile type
    const gp = this.groundProbe(p);
    const wasGround = p.onGround;
    p.onGround = !!gp && p.vy >= 0;
    if (p.onGround) { p.coyote = K.coyote; p.doubleUsed = false; p.jumping = false; }
    const ice = gp && gp.id === T.ICE;

    // duck / slide
    if (p.onGround && inp.down && !p.sliding && !p.duck && p.hurtT <= 0) {
      if (Math.abs(p.vx) > 80) { p.sliding = true; this.setDuck(true); sfx('slide'); this.dust(p.x + p.w / 2, p.y + p.h, 4, -p.face); }
      else this.setDuck(true);
    }
    if (p.duck && (!inp.down || !p.onGround) && !(p.sliding && p.onGround && inp.down)) {
      if (!this.boxSolid(p.x, p.y - (PH - PH_DUCK), p.w, PH, p)) { this.setDuck(false); p.sliding = false; }
    }
    if (p.sliding && Math.abs(p.vx) < 28) { p.sliding = false; }

    // drop-through one-way
    if (p.onGround && inp.down && jumpPressed && gp && (gp.id === T.ONEWAY || gp.id === -2)) { p.dropT = 0.22; p.y += 1.5; p.onGround = false; p.jumpBuf = 0; p.coyote = 0; }

    // horizontal
    const maxSp = (inp.run ? K.run : K.walk);
    if (p.hurtT > 0) { p.vx = approach(p.vx, 0, 120 * dt); }
    else if (p.sliding) {
      p.vx = approach(p.vx, 0, (ice ? 25 : 180) * dt);
    } else if (p.duck && p.onGround) {
      p.vx = approach(p.vx, 0, K.decG * dt);
    } else if (p.wallLock > 0) {
      p.vx = approach(p.vx, p.vx, 0);
    } else {
      let acc, dec, turn;
      if (p.onGround) { if (ice) { acc = K.iceAcc; dec = K.iceDec; turn = K.iceTurn; } else { acc = K.accG; dec = K.decG; turn = K.turnG; } }
      else { acc = K.accA; dec = K.decA; turn = K.turnA; }
      if (dir !== 0) {
        p.face = dir;
        if (sgn(p.vx) === -dir) p.vx = approach(p.vx, dir * maxSp, turn * dt);
        else if (Math.abs(p.vx) > maxSp) p.vx = approach(p.vx, dir * maxSp, dec * dt);
        else p.vx = approach(p.vx, dir * maxSp, acc * dt);
      } else p.vx = approach(p.vx, 0, dec * dt);
    }
    // dust when turning / running
    if (p.onGround && dir && sgn(p.vx) === -dir && Math.abs(p.vx) > 60 && this.tick % 3 === 0) this.dust(p.x + p.w / 2, p.y + p.h, 1, -sgn(p.vx));

    // wall slide / jump detection
    p.wall = 0;
    if (!p.onGround && !p.climbing && !p.duck) {
      for (const s of [-1, 1]) {
        const px = s > 0 ? p.x + p.w + 1 : p.x - 1;
        if (this.boxSolid(px, p.y + 2, 0.5, p.h - 4)) { if (dir === s || (p.wallLock > 0)) p.wall = s; else if (p.vy > 0 && dir === 0) p.wall = 0; }
      }
    }

    // jump
    if (p.jumpBuf > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -(K.jumpV + Math.abs(p.vx) * K.jumpRunBonus) * Math.sqrt(this.gravScale);
        p.jumping = true; p.jumpBuf = 0; p.coyote = 0; p.onGround = false; p.sliding = false; p.squash = -0.35;
        if (p.duck && !this.boxSolid(p.x, p.y - (PH - PH_DUCK), p.w, PH, p)) this.setDuck(false);
        this.dust(p.x + p.w / 2, p.y + p.h, 3);
        sfx('jump', { pitch: 1 + Math.min(0.15, Math.abs(p.vx) / 1000) });
      } else if (p.wall && p.vy > -50) {
        p.vy = -K.wallJumpV; p.vx = -p.wall * K.wallJumpX; p.face = -p.wall; p.wallLock = 0.16; p.jumping = true; p.jumpBuf = 0; p.doubleUsed = false;
        this.dust(p.x + (p.wall > 0 ? p.w : 0), p.y + p.h / 2, 4, -p.wall); sfx('walljump');
      } else if (p.wings && !p.doubleUsed && !p.onGround && p.coyote <= 0) {
        p.vy = -K.dblV; p.doubleUsed = true; p.jumping = true; p.jumpBuf = 0; p.squash = -0.2;
        this.burst(p.x + p.w / 2, p.y + p.h, 8, ['#ffffff', '#cfe8ff', '#9fd0ff'], 50, 0.5, 120);
        sfx('doublejump');
      }
    }

    // snowball
    if (runPressed && p.orb && p.fireCd <= 0 && p.hurtT <= 0) {
      const n = this.ents.filter((e) => e.type === 'shot').length;
      if (n < 3) {
        p.fireCd = 0.25;
        this.ents.push({ type: 'shot', x: p.x + p.w / 2 - 3 + p.face * 6, y: p.y + 3, w: 6, h: 6, vx: p.face * 190 + p.vx * 0.2, vy: -20, life: 1.6, bounces: 0 });
        sfx('snowball'); p.squash = 0.15;
      }
    }

    // gravity
    if (p.wall && p.vy > 0 && !p.onGround) p.vy = Math.min(p.vy + g * dt, K.wallSlide);
    else {
      let gg = g;
      if (p.vy > 0) gg *= K.fallMul;
      else if (!jumpHeld && p.jumping) gg *= K.cutMul;
      else if (jumpHeld && Math.abs(p.vy) < 45) gg *= K.apexMul;
      if (!p.onGround) p.vy = Math.min(p.vy + gg * dt, K.maxFall);
      else p.vy = 0;
    }

    // conveyors & platforms carry
    if (p.onGround && gp) {
      const d = TILE_DEFS[gp.id];
      if (d && d.conveyor) this.moveX(p, d.conveyor * 38 * dt);
    }
    if (p.platform && p.onGround) {
      const pl = p.platform;
      this.moveX(p, pl.pdx);
      const ny = pl.y - p.h;
      if (!this.boxSolid(p.x, ny, p.w, p.h, p)) p.y = ny;
    }

    // move
    const bx = this.moveX(p, p.vx * dt);
    if (bx) { if (p.sliding) { p.sliding = false; } p.vx = 0; }
    const hitDir = this.moveY(p, p.vy * dt, { plat: true, corner: true });
    if (hitDir === 'down') {
      if (p.vy > 170 && !wasGround) { p.squash = Math.min(0.4, p.vy / 900); this.dust(p.x + p.w / 2, p.y + p.h, 4); p.landed = 0.12; if (p.vy > 240) sfx('land'); }
      p.vy = 0;
    } else if (hitDir === 'up') {
      if (p.hitTile) this.bumpTile(p.hitTile[0], p.hitTile[1]);
      p.vy = Math.max(0, p.vy);
      p.jumping = false;
    }
    // re-probe ground after movement
    const gp2 = this.groundProbe(p);
    p.onGround = !!gp2 && p.vy >= 0;
    if (p.onGround) { p.coyote = K.coyote; if (gp2.id === T.CRUMBLE) this.touchCrumble(gp2.tx, gp2.ty); }
    if (!wasGround && p.onGround) { p.doubleUsed = false; p.jumping = false; }
    // crouch landing on crumble: probe below any partial
    if (p.x < 0) p.x = 0;

    this.playerHazards();
    // anim
    if (p.hurtT > 0) p.anim = 'hurt';
    else if (p.sliding) p.anim = 'slide';
    else if (p.duck) p.anim = 'duck';
    else if (!p.onGround) {
      if (p.wall && p.vy > 0) p.anim = 'wall'; else p.anim = p.vy < 0 ? 'jump' : 'fall';
    } else if (Math.abs(p.vx) > 12) { p.anim = 'run'; p.animT += dt * (6 + Math.abs(p.vx) / 14); }
    else { p.anim = 'idle'; p.animT += dt * 3; }
    if (p.anim !== 'run' && p.anim !== 'idle') p.animT = 0;
  }

  setDuck(on) {
    const p = this.p;
    if (on && !p.duck) { p.y += PH - PH_DUCK; p.h = PH_DUCK; p.duck = true; }
    else if (!on && p.duck) { p.y -= PH - PH_DUCK; p.h = PH; p.duck = false; }
  }

  touchCrumble(tx, ty) {
    const idx = ty * this.W + tx;
    if (!this.crumbles.has(idx)) { this.crumbles.set(idx, { state: 'shake', t: 0.45 }); sfx('crumble'); }
  }

  bumpTile(tx, ty) {
    const p = this.p;
    // choose the best overlapping column
    const cxTile = Math.floor((p.x + p.w / 2) / TS);
    if (!this.solidTile(cxTile, ty)) tx = tx; else tx = cxTile;
    const idx = ty * this.W + tx;
    const id = this.tiles[idx];
    if (!id) return;
    const px = tx * TS + 8, py = ty * TS;
    if (id === T.BRICK) {
      this.tiles[idx] = 0; sfx('break'); this.shake = Math.max(this.shake, 1.5);
      this.burst(px, py + 8, 10, ['#c98a5a', '#a86a40', '#7d4b2b'], 90, 0.7, 500, 3);
      this.freeze = 1;
    } else if (id === T.BONUS) {
      this.tiles[idx] = T.USED; this.bumps.set(idx, 0.2); sfx('coin');
      this.stats.coins++; this.addScore(100, px, py - 4, '#ffd84a');
      this.burst(px, py - 4, 6, ['#ffe27a', '#fff2b0'], 50, 0.5, 200);
    } else if (id === T.POWER) {
      this.tiles[idx] = T.USED; this.bumps.set(idx, 0.2); sfx('bump');
      const p2 = this.p;
      const kind = p2.hp < p2.maxHp ? 'fish' : !p2.wings ? 'feather' : !p2.orb ? 'orb' : this.timeLimit ? 'hourglass' : 'gem';
      const it = this.makeEnt({ id: -1 - this.tick, type: kind, x: tx, y: ty - 1, props: {} });
      it.emerge = 16; it.y = ty * TS + 0; it.fromBlock = true;
      this.ents.push(it);
    } else {
      this.bumps.set(idx, 0.15); sfx('bump');
    }
    // enemies standing on the block get knocked
    for (const e of this.ents) {
      if (e.enemy && !e.dead && e.onGround && Math.abs(e.x + e.w / 2 - px) < 12 && Math.abs(e.y + e.h - py) < 3) this.kill(e, 'bump');
    }
  }

  playerHazards() {
    const p = this.p;
    if (p.dead || this.state !== 'play') return;
    const x0 = Math.floor((p.x + 2) / TS), x1 = Math.floor((p.x + p.w - 2) / TS), y0 = Math.floor((p.y + 1) / TS), y1 = Math.floor((p.y + p.h - 1) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const id = this.tileAt(tx, ty); if (!id) continue;
      const d = TILE_DEFS[id]; if (!d || !d.hazard) continue;
      const bx = tx * TS, by = ty * TS;
      let r;
      switch (d.hazard) {
        case 'u': r = { x: bx + 3, y: by + 8, w: 10, h: 8 }; break;
        case 'd': r = { x: bx + 3, y: by, w: 10, h: 8 }; break;
        case 'l': r = { x: bx, y: by + 3, w: 8, h: 10 }; break;
        case 'r': r = { x: bx + 8, y: by + 3, w: 8, h: 10 }; break;
        default: r = { x: bx, y: by + 5, w: TS, h: TS - 5 };
      }
      if (overlap(p, r)) {
        if (d.hazard === 'all') { if (p.star <= 0) { this.burst(p.x + 5, p.y + 6, 14, ['#ff9a3a', '#ffd84a', '#ff4a1a'], 100, 0.7); this.killPlayer('lava'); } }
        else this.hurtPlayer(bx + 8, 'spike');
        return;
      }
    }
  }

  hurtPlayer(srcX, how) {
    const p = this.p;
    if (p.inv > 0 || p.dead || p.star > 0 || this.state !== 'play') return false;
    p.hp--;
    this.shake = Math.max(this.shake, 4); this.freeze = 5; this.flash = 0.5;
    if (p.hp <= 0) { this.killPlayer('hit'); return true; }
    p.inv = K.inv; p.hurtT = 0.32;
    const side = sgn(p.x + p.w / 2 - srcX) || -p.face;
    p.vx = side * 130; p.vy = -230; p.onGround = false; p.sliding = false; p.climbing = false; this.setDuck(false);
    this.burst(p.x + 5, p.y + 6, 10, ['#ffffff', '#9fd0ff', '#2a3a66'], 90, 0.6);
    sfx('hurt');
    return true;
  }

  killPlayer(how) {
    const p = this.p;
    if (p.dead) return;
    p.dead = true; p.vx = 0; p.vy = -300; this.state = 'dying'; this.deadT = 0; p.climbing = false;
    this.setDuck(false);
    this.stats.deaths++;
    this.shake = 6; this.freeze = how === 'fall' ? 0 : 8;
    sfx('die');
    this.burst(p.x + 5, p.y + 7, 18, ['#ffffff', '#2a3a66', '#ffb347'], 120, 0.9, 300);
    this.events.push({ t: 'died', how });
    if (this.hurry) { this.hurry = false; this.events.push({ t: 'hurry', on: false }); }
  }

  updateDying(dt) {
    const p = this.p;
    this.deadT += dt;
    if (this.deadT > 0.35) { p.vy = Math.min(p.vy + 900 * dt, 500); p.y += p.vy * dt; p.x += p.vx * dt; }
    if (this.deadT > 1.7) this.respawn();
  }

  respawn() {
    const snap = this.checkpoint;
    if (snap) {
      this.stats.coins = snap.coins; this.stats.gems = snap.gems; this.stats.score = snap.score;
      this.collected = new Set(snap.collected);
    } else {
      this.collected = new Set(); this.stats.coins = this.opts.carry ? this.opts.carry.coins : 0; this.stats.gems = 0;
      this.stats.score = this.opts.carry ? this.opts.carry.score : 0;
    }
    this.timeLeft = this.timeLimit;
    const hold = this.stats.deaths;
    this.buildWorld(snap, !snap && !!this.opts.startAt ? false : false);
    this.stats.deaths = hold;
    this.updateCamera(true);
    this.events.push({ t: 'respawn' });
    this.freeze = 0;
  }

  updateWon(dt, inp) {
    const p = this.p;
    this.winT += dt;
    // settle on the ground
    p.vy = Math.min(p.vy + K.gravity * dt, K.maxFall);
    p.vx = approach(p.vx, 0, 400 * dt);
    this.moveX(p, p.vx * dt);
    if (this.moveY(p, p.vy * dt, { plat: true }) === 'down') p.vy = 0;
    p.anim = 'win'; p.animT += dt * 5;
    if (this.winT > 0.3 && this.tick % 5 === 0) this.burst(this.goalX, this.goalY - 10, 3, ['#ffe27a', '#9fe8ff', '#ff9ad0', '#b9ff9a'], 90, 1, 120);
    if (this.winT > 2.0 && !this.winSent) {
      this.winSent = true;
      const bonus = this.timeLimit ? Math.floor(this.timeLeft) * 10 : 0;
      this.stats.score += bonus; this.stats.timeBonus = bonus;
      this.events.push({ t: 'win' });
    }
  }

  // -------------------------------------------------------------- entities
  updateEnts(dt) {
    const p = this.p;
    const camL = this.cam.x - 48, camR = this.cam.x + this.vw + 48, camT = this.cam.y - 48, camB = this.cam.y + this.vh + 48;
    const pbox = p;
    for (let i = this.ents.length - 1; i >= 0; i--) {
      const e = this.ents[i];
      e.t += dt;
      if (e.type === 'shot') { this.updateShot(e, dt, i); continue; }
      if (e.type === 'ball') { this.updateBall(e, dt, i); continue; }
      if (e.enemy) {
        if (!e.awake && e.x + e.w > camL && e.x < camR && e.y + e.h > camT && e.y < camB) e.awake = true;
        if (!e.awake) continue;
        if (e.dead) { this.updateDeadEnemy(e, dt, i); continue; }
        this.updateEnemy(e, dt);
        if (!e.dead && this.state === 'play') this.enemyVsPlayer(e);
        continue;
      }
      if (e.item) { this.updateItem(e, dt, i); continue; }
      switch (e.type) {
        case 'cannon': this.updateCannon(e, dt, camL, camR, camT, camB); break;
        case 'saw': {
          e.rot += dt * 14; const R = e.props.range * TS, sp = e.props.speed;
          if (e.props.axis === 'c') { const r = R / 2, th = (e.t * sp) / r; e.x = e.x0 + r - Math.cos(th) * r; e.y = e.y0 + Math.sin(th) * r; }
          else { const T4 = (4 * R) / Math.max(sp, 1); const s = R * (0.5 - 0.5 * Math.cos((2 * Math.PI * e.t) / T4)); if (e.props.axis === 'v') e.y = e.y0 + s; else e.x = e.x0 + s; }
          if (this.state === 'play' && overlap(p, { x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 2 })) this.hurtPlayer(e.x + e.w / 2, 'saw');
          if (this.tick % 12 === 0 && e.x > camL && e.x < camR) this.parts.push({ x: e.x + 6 + rnd(-3, 3), y: e.y + 6 + rnd(-3, 3), vx: rnd(-20, 20), vy: rnd(-20, 5), life: 0.25, max: 0.25, c: '#cfe8ff', g: 0, s: 1, k: 0 });
          break;
        }
        case 'spring': {
          e.comp = Math.max(0, e.comp - dt * 6);
          if (this.state === 'play' && p.vy >= 0 && overlap(p, e) && p.prevBottom <= e.y + 5) {
            p.vy = -(e.props.power) * Math.sqrt(this.gravScale); p.y = e.y - p.h; p.jumping = false; p.onGround = false; p.platform = null;
            e.comp = 1; p.squash = -0.4; p.doubleUsed = false; sfx('spring');
            this.burst(e.x + 8, e.y, 6, ['#ffffff', '#9fe8ff'], 60, 0.4, 100);
          }
          break;
        }
        case 'door': this.updateDoor(e, dt, i); break;
        case 'checkpoint':
          if (!e.on && this.state === 'play' && overlap(p, e)) this.activateCheckpoint(e);
          break;
        case 'sign':
          if (this.state === 'play' && overlap(p, e)) this.hint = e.props.text;
          break;
        case 'goal':
          if (this.state === 'play' && overlap(p, e)) this.winLevel(e);
          break;
        default: break;
      }
    }
    if (this.newEnts.length) { for (const n of this.newEnts) this.ents.push(n); this.newEnts.length = 0; }
  }

  activateCheckpoint(e) {
    e.on = true; sfx('checkpoint');
    this.say('Checkpoint!', 1.4);
    this.checkpoint = {
      px: e.x - 0, py: e.y + e.h - PH, tiles: this.tiles.slice(), collected: new Set(this.collected),
      coins: this.stats.coins, gems: this.stats.gems, score: this.stats.score, timeLeft: this.timeLeft, keys: this.p.keys.slice(),
    };
    this.checkpoint.px = e.x + 5 - PW / 2;
    this.burst(e.x + 5, e.y + 8, 14, ['#ffe27a', '#9fe8ff', '#ff9ad0'], 80, 0.8, 80);
    this.lit.add(e.id); // stays lit after a respawn
  }

  winLevel(e) {
    this.state = 'won'; this.winT = 0; this.goalX = e.bx + 16; this.goalY = e.by + 20;
    const p = this.p; p.vx = 0; p.climbing = false; p.sliding = false; this.setDuck(false);
    sfx('goal'); this.shake = 2;
    this.events.push({ t: 'goal' });
    if (this.hurry) { this.hurry = false; this.events.push({ t: 'hurry', on: false }); }
  }

  updateDoor(e, dt, i) {
    const p = this.p;
    if (e.opening) {
      e.open += dt * 2.2;
      if (e.open >= 1) { e.dead = true; this.ents.splice(i, 1); }
      return;
    }
    if (this.state !== 'play') return;
    const r = { x: e.x - 3, y: e.y, w: e.w + 6, h: e.h };
    if (overlap(p, r)) {
      const ki = p.keys.indexOf(e.color);
      if (ki >= 0) {
        p.keys.splice(ki, 1); e.opening = true; e.solid = false; this.collected.add(e.id);
        sfx('door'); this.burst(e.x + 8, e.y + 16, 14, ['#ffe27a', '#ffffff'], 80, 0.7);
      } else if (!e.warned || this.tick - e.warned > 90) { e.warned = this.tick; this.say('Locked! You need a ' + e.color + ' key.', 1.8); sfx('error'); }
    }
  }

  updateItem(e, dt, i) {
    const p = this.p;
    if (e.emerge > 0) { const s = Math.min(e.emerge, 40 * dt); e.y -= s; e.emerge -= s; if (e.emerge <= 0) e.emerge = 0; return; }
    if (this.state !== 'play') return;
    // magnet pull for coins
    const dx = (p.x + p.w / 2) - (e.x + e.w / 2), dy = (p.y + p.h / 2) - (e.y + e.h / 2);
    if (overlap(p, { x: e.x - 2, y: e.y - 2, w: e.w + 4, h: e.h + 4 })) {
      this.collect(e); this.ents.splice(i, 1);
    }
  }

  collect(e) {
    const p = this.p;
    const cx = e.x + e.w / 2, cy = e.y;
    if (e.id > 0) this.collected.add(e.id);
    const sp = (cols) => this.burst(cx, cy + 6, 8, cols, 60, 0.5, 60);
    switch (e.type) {
      case 'coin': {
        this.stats.coins++;
        const now = this.tick; this.coinChain = (this.lastCoin && now - this.lastCoin < 40) ? Math.min(8, (this.coinChain || 0) + 1) : 0; this.lastCoin = now;
        sfx('coin', { pitch: 1 + this.coinChain * 0.07 }); this.addScore(100, cx, cy, '#ffe27a'); sp(['#ffe27a', '#fff6c0']);
        if (this.stats.coins % 100 === 0) { p.hp = Math.min(p.maxHp, p.hp + 1); sfx('extra'); this.say('100 coins! Bonus heart'); }
        break;
      }
      case 'gem': this.stats.gems++; this.stats.coins += 5; sfx('gem'); this.addScore(500, cx, cy, '#9fe8ff'); sp(['#9fe8ff', '#ff9ad0', '#ffffff']); this.say('Aurora gem!', 1.2); break;
      case 'fish':
        if (p.hp < p.maxHp) p.hp++; else this.addScore(300, cx, cy);
        sfx('powerup'); sp(['#ff9a9a', '#ffffff']); this.say('Fish snack! +1 heart', 1.4); break;
      case 'feather': p.wings = true; sfx('powerup'); sp(['#ffffff', '#cfe8ff']); this.say('Wing Feather! Press jump in mid-air', 2.6); break;
      case 'orb': p.orb = true; sfx('powerup'); sp(['#9fe8ff', '#ffffff']); this.say('Snow Orb! Press the action key (X) to throw snowballs', 2.8); break;
      case 'star': p.star = 10; sfx('powerup'); sp(['#ffe27a', '#ff9ad0', '#9fe8ff']); this.say('Aurora Star! Invincible!', 2); break;
      case 'hourglass': this.timeLeft = Math.min(this.timeLimit || 999, this.timeLeft + 20); sfx('powerup'); sp(['#e8d29a', '#ffffff']); this.say('+20 seconds', 1.4); break;
      case 'key': p.keys.push(e.props.color); sfx('key'); sp(['#ffe27a', '#ffffff']); this.say('Got the ' + e.props.color + ' key!', 1.6); break;
      default: break;
    }
  }

  updateCannon(e, dt, camL, camR, camT, camB) {
    if (e.x + e.w < camL || e.x > camR || e.y + e.h < camT || e.y > camB) return;
    e.cd -= dt; e.recoil = Math.max(0, (e.recoil || 0) - dt * 5);
    if (e.cd <= 0) {
      e.cd = e.props.interval; e.recoil = 1;
      const d = e.dir;
      this.ents.push({ type: 'ball', x: e.x + 4 + d * 8, y: e.y + 4, w: 8, h: 8, vx: d * e.props.speed, vy: 0, life: 6, t: 0 });
      sfx('shoot'); this.burst(e.x + 8 + d * 10, e.y + 8, 5, ['#ffffff', '#cfe8ff'], 40, 0.3, 0);
    }
  }

  updateBall(e, dt, i) {
    e.life -= dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.vy || e.grav) { e.vy += (e.grav || 0) * dt; }
    if (e.life <= 0 || this.boxSolid(e.x + 1, e.y + 1, e.w - 2, e.h - 2)) {
      this.burst(e.x + 4, e.y + 4, 6, ['#ffffff', '#cfe8ff', '#9fd0ff'], 50, 0.3, 100);
      this.ents.splice(i, 1); return;
    }
    if (this.state === 'play' && overlap(this.p, { x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 2 })) {
      if (this.p.star > 0) { this.ents.splice(i, 1); return; }
      if (this.hurtPlayer(e.x + 4, 'ball')) { this.ents.splice(i, 1); }
    }
  }

  updateShot(e, dt, i) {
    e.life -= dt;
    e.vy = Math.min(e.vy + 600 * dt, 260);
    const o = { x: e.x, y: e.y, w: e.w, h: e.h, vx: e.vx, vy: e.vy };
    const bx = this.moveX(o, e.vx * dt);
    const by = this.moveY(o, e.vy * dt, { noOneway: false });
    e.x = o.x; e.y = o.y;
    if (by === 'down') { e.vy = -150; e.bounces++; }
    else if (by === 'up') e.vy = 0;
    let dead = e.life <= 0 || bx || e.bounces > 4;
    for (const en of this.ents) {
      if (!en.enemy || en.dead || !en.awake) continue;
      if (overlap(e, en)) {
        if (EN[en.type] && EN[en.type].snow) { this.kill(en, 'snow'); dead = true; break; }
        else if (en.type === 'walrus') { this.damageBoss(en); dead = true; break; }
        else dead = true;
      }
    }
    if (dead) { this.burst(e.x + 3, e.y + 3, 5, ['#ffffff', '#cfe8ff'], 50, 0.3, 100); this.ents.splice(i, 1); }
  }

  // ----------------------------------------------------------------- enemies
  kill(e, how) {
    if (e.dead) return;
    e.dead = true; e.deadHow = how; e.deadT = 0;
    this.stats.stomps++;
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    if (how === 'stomp') { e.vx = 0; e.vy = 0; }
    else { e.vx = (cx > this.p.x + this.p.w / 2 ? 1 : -1) * 70; e.vy = -170; }
    sfx(how === 'stomp' ? 'stomp' : 'stomp', { pitch: how === 'stomp' ? 1 : 1.2 });
    this.chain = (this.chainT > 0 ? (this.chain || 0) + 1 : 0); this.chainT = 0.9;
    const pts = [100, 200, 400, 800][Math.min(3, this.chain)];
    this.addScore(pts, cx, e.y - 4, '#fff');
    this.burst(cx, cy, 8, ['#ffffff', '#ffe27a', '#ff8a5a'], 80, 0.4, 150);
    this.freeze = Math.max(this.freeze, 2);
    this.shake = Math.max(this.shake, 1.5);
    e.awake = true;
  }
  updateDeadEnemy(e, dt, i) {
    e.deadT += dt;
    if (e.deadHow === 'stomp') { if (e.deadT > 0.5) this.ents.splice(i, 1); }
    else { e.vy += 700 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.rot = (e.rot || 0) + dt * 10; if (e.y > this.H * TS + 60) this.ents.splice(i, 1); }
    this.chainT = Math.max(0, (this.chainT || 0) - dt * 0);
  }

  enemyGround(e) { return !!this.groundProbe(Object.assign(e, { dropT: 0 })) && e.vy >= 0; }

  walkerStep(e, dt, speed, ledge) {
    e.vy = Math.min(e.vy + K.gravity * dt, 360);
    const bx = this.moveX(e, e.dir * speed * dt);
    const by = this.moveY(e, e.vy * dt);
    if (by === 'down') e.vy = 0;
    e.onGround = !!this.groundProbe(e);
    if (bx) e.dir = -e.dir;
    else if (ledge && e.onGround) {
      const fx = e.dir > 0 ? e.x + e.w + 1 : e.x - 1, fy = e.y + e.h + 2;
      const tx = Math.floor(fx / TS), ty = Math.floor(fy / TS);
      if (!this.solidTile(tx, ty) && this.tileAt(tx, ty) !== T.ONEWAY && !this.solidEntHit(fx, fy, 1, 1, e)) e.dir = -e.dir;
    }
    if (e.y > this.H * TS + 40) e.dead = true, e.deadHow = 'fall', e.deadT = 0;
  }

  updateEnemy(e, dt) {
    const p = this.p;
    this.chainT = Math.max(0, (this.chainT || 0) - dt);
    switch (e.type) {
      case 'crab': this.walkerStep(e, dt, e.props.speed, e.props.ledge); break;
      case 'urchin': this.walkerStep(e, dt, e.props.speed, e.props.ledge); break;
      case 'bat': {
        const R = e.props.range * TS, sp = e.props.speed;
        e.phase = (e.phase || 0) + dt * sp / Math.max(R, 8) * Math.PI;
        const s = Math.sin(e.phase);
        const nx = e.x0 + (R / 2) * (s + 1) * (e.dir > 0 ? 1 : -1) - (e.dir > 0 ? 0 : 0);
        e.fdir = Math.cos(e.phase) * (e.dir > 0 ? 1 : -1) >= 0 ? 1 : -1;
        e.x = nx; e.y = e.y0 + Math.sin(e.t * 3.2) * e.props.amp * TS * 0.5;
        break;
      }
      case 'hopper': {
        e.vy = Math.min(e.vy + K.gravity * dt, 380);
        this.moveX(e, e.vx * dt);
        const by = this.moveY(e, e.vy * dt);
        if (by === 'down') { e.vy = 0; e.vx = 0; }
        e.onGround = !!this.groundProbe(e);
        e.timer -= dt;
        if (e.onGround && e.timer <= 0) {
          e.timer = e.props.interval;
          const d = sgn(p.x - e.x);
          const near = Math.abs(p.x - e.x) < 9 * TS && Math.abs(p.y - e.y) < 6 * TS;
          e.vy = -e.props.power; e.vx = near ? d * 55 : 0; e.dir = d || e.dir;
        }
        if (e.y > this.H * TS + 40) { e.dead = true; e.deadHow = 'fall'; e.deadT = 0; }
        break;
      }
      case 'drone': {
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
        const R = e.props.range * TS;
        if (d < R && !p.dead) { const s = e.props.speed; e.vx = approach(e.vx, (dx / d) * s, 90 * dt); e.vy = approach(e.vy, (dy / d) * s, 90 * dt); }
        else { e.vx = approach(e.vx, 0, 60 * dt); e.vy = approach(e.vy, (e.y0 + Math.sin(e.t * 2) * 4 - e.y) * 2, 90 * dt); }
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.dir = e.vx >= 0 ? 1 : -1;
        if (this.boxSolid(e.x + 2, e.y + 2, e.w - 4, e.h - 4)) { e.x -= e.vx * dt; e.y -= e.vy * dt; e.vx = -e.vx * 0.5; e.vy = -e.vy * 0.5; }
        break;
      }
      case 'slammer': {
        if (e.state === 'idle') {
          const cxp = p.x + p.w / 2, cxe = e.x + e.w / 2;
          if (!p.dead && Math.abs(cxp - cxe) < e.props.range * 8 + 8 && p.y > e.y + e.h - 4 && p.y - e.y < 14 * TS) { e.state = 'fall'; e.vy = 0; e.timer = 0.25; }
        } else if (e.state === 'fall') {
          if (e.timer > 0) e.timer -= dt; // brief shake before dropping
          else {
            e.vy = Math.min(e.vy + 1600 * dt, 460);
            const by = this.moveY(e, e.vy * dt, { noOneway: true });
            if (by === 'down') { e.state = 'wait'; e.timer = 0.7; e.vy = 0; this.shake = Math.max(this.shake, 4); sfx('slam'); this.dust(e.x + 8, e.y + e.h, 6, -1); this.dust(e.x + 20, e.y + e.h, 6, 1); }
          }
        } else if (e.state === 'wait') { e.timer -= dt; if (e.timer <= 0) e.state = 'rise'; }
        else if (e.state === 'rise') { e.y -= 36 * dt; if (e.y <= e.y0) { e.y = e.y0; e.state = 'idle'; } }
        break;
      }
      case 'walrus': this.updateWalrus(e, dt); break;
      default: break;
    }
  }

  damageBoss(e) {
    if (e.inv > 0 || e.dead) return false;
    e.hp--; e.inv = 1.2; e.state = 'hurt'; e.timer = 1.0; e.vx = 0;
    sfx('bosshit'); this.shake = 6; this.freeze = 6; this.flash = 0.4;
    this.burst(e.x + 13, e.y + 8, 14, ['#ffffff', '#ffe27a', '#c8845a'], 110, 0.6, 250);
    this.addScore(500, e.x + 13, e.y - 6, '#ffe27a');
    if (e.hp <= 0) {
      e.dead = true; e.deadHow = 'boss'; e.deadT = 0; e.vy = -200; e.vx = 0;
      this.collected.add(e.id);
      this.shake = 10; sfx('goal');
      this.burst(e.x + 13, e.y + 13, 40, ['#ffffff', '#ffe27a', '#ff9a5a', '#9fe8ff'], 160, 1.2, 200, 3);
      const key = this.makeEnt({ id: -9000 - this.tick, type: 'key', x: Math.floor((e.x + 13) / TS), y: Math.floor((e.y + 13) / TS), props: { color: 'gold' } });
      this.newEnts.push(key);
      this.say('The Grand Walrus is defeated! Grab the golden key!', 3.2);
      for (const o of this.ents) if (o.type === 'ball') o.life = 0;
      this.events.push({ t: 'boss' });
    }
    return true;
  }

  updateWalrus(e, dt) {
    const p = this.p;
    e.inv = Math.max(0, (e.inv || 0) - dt);
    e.vy = Math.min(e.vy + K.gravity * dt, 400);
    e.timer -= dt;
    const toP = sgn(p.x - e.x) || e.dir;
    let vxTarget = 0;
    switch (e.state) {
      case 'pace':
        e.dir = toP; vxTarget = e.dir * 30;
        if (e.timer <= 0) { e.cycle++; if (e.cycle % 3 === 0) { e.state = 'hop'; e.timer = 0.4; } else { e.state = 'wind'; e.timer = 0.6; } }
        break;
      case 'wind': e.dir = toP; vxTarget = 0; if (e.timer <= 0) { e.state = 'charge'; e.timer = 2.2; sfx('slam'); } break;
      case 'charge': vxTarget = e.dir * 125; if (e.timer <= 0) { e.state = 'pace'; e.timer = 1.4; } break;
      case 'stun': vxTarget = 0; if (e.timer <= 0) { e.state = 'pace'; e.timer = 1.3; } break;
      case 'hurt': vxTarget = 0; if (e.timer <= 0) { e.state = 'pace'; e.timer = 1.2; } break;
      case 'hop': vxTarget = 0; if (e.timer <= 0 && e.onGround) { e.vy = -330; e.state = 'air'; e.onGround = false; } break;
      case 'air': vxTarget = toP * 40; if (e.onGround && e.vy >= 0) {
        e.state = 'pace'; e.timer = 1.2; this.shake = 6; sfx('slam');
        for (const s of [-1, 1]) this.ents.push({ type: 'ball', x: e.x + 9 + s * 10, y: e.y + e.h - 8, w: 8, h: 8, vx: s * 80, vy: 0, life: 4, t: 0 });
        this.dust(e.x + 6, e.y + e.h, 6, -1); this.dust(e.x + 20, e.y + e.h, 6, 1);
      } break;
      default: break;
    }
    e.vx = approach(e.vx, vxTarget, 700 * dt);
    const bx = this.moveX(e, e.vx * dt);
    const by = this.moveY(e, e.vy * dt);
    if (by === 'down') e.vy = 0;
    e.onGround = !!this.groundProbe(e);
    if (bx && e.state === 'charge') { e.state = 'stun'; e.timer = 1.4; e.vx = 0; this.shake = 8; sfx('slam'); this.burst(e.x + (e.dir > 0 ? 26 : 0), e.y + 8, 12, ['#ffffff', '#cfe8ff'], 100, 0.6, 300); }
    else if (bx) e.dir = -e.dir;
  }

  enemyVsPlayer(e) {
    const p = this.p;
    if (!overlap(p, e)) return;
    const en = EN[e.type];
    if (e.type === 'walrus' && e.inv > 0) return;
    if (p.star > 0) { if (e.type === 'walrus') this.damageBoss(e); else this.kill(e, 'star'); return; }
    if (p.sliding && en.slide) { this.kill(e, 'slide'); return; }
    const stompable = en.stomp && !(e.type === 'walrus' && e.state === 'air');
    if (stompable && p.vy > 0 && p.prevBottom <= e.y + 6) {
      const held = this.input && this.input.jump;
      p.vy = -(held ? K.stompBounceHeld : K.stompBounce); p.onGround = false; p.jumping = !!held; p.doubleUsed = false;
      p.y = Math.min(p.y, e.y - p.h + 1);
      if (e.type === 'walrus') this.damageBoss(e); else this.kill(e, 'stomp');
      return;
    }
    this.hurtPlayer(e.x + e.w / 2, e.type);
  }

  // ----------------------------------------------------------------- camera
  setView(w, h) { this.vw = w; this.vh = h; }
  updateCamera(snap) {
    const p = this.p, c = this.cam, W = this.W * TS, H = this.H * TS;
    const targetLook = p.face * (Math.abs(p.vx) > 30 ? 34 : 14);
    this.look = this.look === undefined ? targetLook : this.look + (targetLook - this.look) * 0.05;
    let tx = p.x + p.w / 2 + this.look - this.vw / 2;
    // vertical band
    const py = p.y + p.h / 2;
    let ty = c.y;
    const top = c.y + this.vh * 0.38, bot = c.y + this.vh * 0.62;
    if (py < top) ty = py - this.vh * 0.38; else if (py > bot) ty = py - this.vh * 0.62;
    if (p.onGround && this.state === 'play') ty += ((py - this.vh * 0.55) - ty) * 0.08 * 0 + 0;
    const maxX = W - this.vw, maxY = H - this.vh;
    tx = maxX <= 0 ? maxX / 2 : Math.max(0, Math.min(maxX, tx));
    ty = maxY <= 0 ? maxY / 2 : Math.max(0, Math.min(maxY, ty));
    if (snap) { c.x = tx; c.y = py - this.vh * 0.55 < 0 ? 0 : Math.max(0, Math.min(Math.max(maxY, 0), py - this.vh * 0.55)); if (maxY <= 0) c.y = maxY / 2; this.look = targetLook; }
    else if (this.state === 'dying') { /* freeze camera */ }
    else { c.x += (tx - c.x) * 0.13; c.y += (ty - c.y) * (p.onGround ? 0.12 : 0.09); }
  }

  // ------------------------------------------------------------------ hud
  hud() {
    const p = this.p;
    return {
      hp: p.hp, maxHp: p.maxHp, coins: this.stats.coins, gems: this.stats.gems, score: this.stats.score,
      time: this.timeLimit ? Math.ceil(this.timeLeft) : Math.floor(this.stats.time), timed: !!this.timeLimit,
      keys: p.keys.slice(), wings: p.wings, orb: p.orb, star: p.star,
      hint: this.hint, toast: this.toast ? this.toast.text : '', state: this.state, hurry: this.hurry,
      boss: (() => { const w = this.ents.find((e) => e.type === 'walrus' && !e.dead && e.awake); return w ? { hp: w.hp, max: w.maxHp } : null; })(),
      totalCoins: this.totalCoins,
    };
  }
}
