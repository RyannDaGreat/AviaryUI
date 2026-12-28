/**
 * The view: draws a Game on a canvas. It reads the game's state each frame, turns the game's events into particles and
 * screen shake, and passes every event on to `onEvent` (the sound player listens there).
 */
import {W, H, BARREL_PIVOT, BARREL_LEN, RUBBER_KEEP, RUBBER_LIFT} from "../game/consts.js";
import {launchVelocity} from "../game/physics.js";
import {weaponById} from "../game/weapons/index.js";
import {PALETTES, paintTerrain, groundColor, hexRgb, hash} from "./palette.js";
import {Particles, spawnExplosion, spawnTrail, rand, glowSprite} from "./particles.js";
import {RUBBER, material} from "../game/terrain.js";
import {drawTank, drawProjectile, drawBeam, drawZone} from "./sprites.js";

const MAX_DT = 0.05;            // longest frame the view will step (a stalled tab must not fire every effect at once)
const SHAKE_DECAY = 6;          // how fast screen shake dies down (per second)
const SHAKE_PER_RADIUS = 0.16;  // shake pixels per blast radius pixel
const SHAKE_MAX = 28;           // visual cap so the picture never leaves the screen
const FOLLOW_ZOOM = 1.55;       // zoom while following a shot
const CAMERA_EASE = 3.2;        // camera chase speed (per second)
const WHEEL_ZOOM = 1.0015;      // zoom change per wheel delta unit
const TRAIL_SPACING = 7;        // pixels between trail puffs
const WIND_STREAKS = 40;        // lines that blow across the screen to show the wind
const CLOUD_COUNT = 7;
const HINT_STEP = 1 / 60;       // trajectory preview step
const HINT_MAX_TIME = 9;        // trajectory preview length in seconds
const HINT_DOT_EVERY = 4;       // a dot every this many steps
const HINT_MAX_BOUNCES = 6;     // the preview follows a shell through this many rubber bounces
const FLASH_MIN_RADIUS = 55;    // blasts at least this big flash the screen
const AIM_RING = 40;            // radius of the angle ring around the barrel pivot
const POWER_RAY_SCALE = 0.55;   // pixels of power ray per power point
const CHUNK_SPRITE_PAD = 1;
const SKY_MARGIN = W;           // sky drawn beyond each side of the world: fills a window wider than 16:9 up to 3 world widths (a bigger canvas would cost memory for little)
const STAR_COUNT = 160;
const OUT_OF_BOUNDS_DIM = "rgba(0,0,0,0.38)";  // darkens everything outside the arena
const PUNCH_DECAY = 7;          // how fast the camera punch (a quick zoom-in on a heavy hit) relaxes, per second
const PUNCH_ZOOM = 0.06;        // zoom gained per unit of punch
const RUMBLE_FREQ = 1;          // sustained shake is re-applied every frame at its own strength
const STREAK_POINTS = 14;       // positions kept for a streak trail
const STREAK_WIDTH = 3;
const BUDGET_SLOW_MS = 9;       // when the frame's own JS time averages above this, effects are thinned out ...
const BUDGET_STEP = 0.35;       // ... to this share of their usual count (a visual budget, not a game rule: nothing in the game depends on it)
const BUDGET_EASE = 0.1;        // how fast the frame-time average follows a new frame
const LAVA_SCALE = 1.25;        // lava blobs are drawn this much bigger than a flame of the same age
const LAVA_COOL = 1.2;          // seconds before a lava flame goes out, when it turns red
const CHARGE_DIM = 0.45;        // strongest darkening of the scene while a weapon charges
const GLOW_BARREL = 26;         // size of the glow at the muzzle of a charging weapon

export class Renderer {
  /**
   * Command. Attaches to a canvas.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {(e: object) => void} onEvent - called for every game event, after the view has reacted
   */
  constructor(canvas, onEvent = () => {}) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d"); this.onEvent = onEvent;
    this.terrainCanvas = document.createElement("canvas"); this.terrainCanvas.width = W; this.terrainCanvas.height = H;
    this.tctx = this.terrainCanvas.getContext("2d");
    this.pix = new Uint32Array(W * H); this.image = new ImageData(new Uint8ClampedArray(this.pix.buffer), W, H);
    this.particles = new Particles(); this.game = null; this.pal = PALETTES.hills; this.sky = null; this.skyKey = "";
    this.cam = {zoom: 1, x: W / 2, y: H / 2, manual: false}; this.shakeAmount = 0; this.flash = 0; this.time = 0;
    this.clouds = Array.from({length: CLOUD_COUNT}, (_, i) => ({x: (i + Math.random()) / CLOUD_COUNT * W * 1.3 - 100, y: rand(30, H * 0.4), s: rand(0.7, 1.5), v: rand(4, 12)}));
    this.streaks = Array.from({length: WIND_STREAKS}, () => ({x: Math.random() * W, y: Math.random() * H, l: rand(12, 40)}));
    this.hintCache = {key: "", path: null}; this.chunkSprites = new Map(); this.cssW = 1; this.cssH = 1; this.dpr = 1; this.lastVersion = -1;
    this.ambientClock = 0; this.punchAmount = 0; this.rumble = {amount: 0, left: 0}; this.dim = 0; this.charge = null; this.budget = 1; this.frameMs = 0;
  }

  /** Command. Starts drawing a game: repaints the terrain and forgets old effects. */
  setGame(game) {
    this.game = game; this.particles.clear(); this.chunkSprites.clear(); this.lastVersion = -1;
    if (game.terrain) this.retheme();
  }

  /** Command. Picks the palette for the game's theme and repaints everything. */
  retheme() {
    const g = this.game, theme = g.puzzleTheme ?? g.cfg.puzzle?.theme ?? g.theme;
    this.pal = PALETTES[theme] ?? PALETTES.hills;
    if (this.skyKey !== theme) { this.sky = buildSky(this.pal, theme, g.cfg.seed); this.skyKey = theme; }
    g.terrain.dirty = {x0: 0, y0: 0, x1: W - 1, y1: H - 1};
    this.dirtColors = [this.pal.dirt[0], this.pal.dirt[1], this.pal.grass];
  }

  /** Command. Reads the canvas size and sets the backing store to match, so lines stay sharp on high-density screens. */
  resize() {
    const rect = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.cssW = Math.max(1, rect.width); this.cssH = Math.max(1, rect.height); this.dpr = dpr;
    const pw = Math.round(this.cssW * dpr), ph = Math.round(this.cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) { this.canvas.width = pw; this.canvas.height = ph; }
  }

  /** Query. Pixels of screen per world pixel at zoom 1 (the whole world just fits). */
  get fit() { return Math.min(this.cssW / W, this.cssH / H); }

  /** Query. The world point under a client (page) coordinate. */
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect(), s = this.fit * this.cam.zoom;
    return {x: (clientX - rect.left - this.cssW / 2) / s + this.cam.x, y: (clientY - rect.top - this.cssH / 2) / s + this.cam.y};
  }

  /** Command. Zooms about a client point (mouse wheel). */
  wheel(clientX, clientY, deltaY) {
    const before = this.toWorld(clientX, clientY);
    this.cam.zoom = Math.max(1, this.cam.zoom * Math.pow(WHEEL_ZOOM, -deltaY));  // below 1 the world would be smaller than the window: zoom 1 is the fit
    const after = this.toWorld(clientX, clientY);
    this.cam.x += before.x - after.x; this.cam.y += before.y - after.y; this.cam.manual = true;
  }

  /** Command. Pans by a screen distance in CSS pixels. */
  panBy(dxScreen, dyScreen) { const s = this.fit * this.cam.zoom; this.cam.x -= dxScreen / s; this.cam.y -= dyScreen / s; this.cam.manual = true; }

  /** Command. Back to the whole-world view. */
  resetView() { this.cam = {zoom: 1, x: W / 2, y: H / 2, manual: false}; }

  /** Command. Adds screen shake. */
  shake(amount) { this.shakeAmount = Math.min(SHAKE_MAX, Math.max(this.shakeAmount, amount)); }

  /**
   * Command. Draws one frame.
   *
   * @param {number} dt - seconds since the last frame
   * @param {{follow?:boolean, hint?:boolean, aimUi?:boolean, shakeScale?:number, quality?:number}} ui
   */
  frame(dt, ui = {}) {
    dt = Math.min(dt, MAX_DT); this.time += dt;
    const g = this.game;
    if (!g || !g.terrain) return;
    const started = performance.now();
    this.resize();
    this.handleEvents(g, ui);
    this.updateTerrain(g);
    this.spawnAmbient(g, dt, ui);
    this.particles.update(dt);
    this.updateCamera(g, dt, ui);
    this.draw(g, ui);
    this.frameMs += (performance.now() - started - this.frameMs) * BUDGET_EASE;
    this.budget = this.frameMs > BUDGET_SLOW_MS ? BUDGET_STEP : 1;
  }

  /** Command. Drains the game's events: particles, shake, flashes; then hands each to `onEvent`. */
  handleEvents(g, ui) {
    const shakeScale = ui.shakeScale ?? 1;
    for (const e of g.events) {
      switch (e.t) {
        case "boom":
          spawnExplosion(this.particles, {...e, budget: this.budget}, this.dirtColors);
          this.shake((e.shake ?? e.r * SHAKE_PER_RADIUS * (e.soft ? 0.25 : 1)) * shakeScale);
          if (e.punch) this.punchAmount = Math.max(this.punchAmount, e.punch);
          if (e.r >= FLASH_MIN_RADIUS && !e.soft) this.flash = Math.min(0.5, e.r / 220);
          break;
        case "rubber": this.particles.add({type: "ring", x: e.x, y: e.y, life: 0.3, size: 26, color: "#ff8ad0", add: true}); for (let i = 0; i < 5; i++) this.particles.add({type: "spark", x: e.x, y: e.y, vx: rand(-90, 90), vy: rand(-130, -20), life: 0.4, size: 1.5, color: "#ffc0ea", gravity: 300, add: true}); break;
        case "status": this.statusBurst(e); break;
        case "charge": this.charge = {tank: e.tank, total: e.time, left: e.time, color: e.color ?? "#ffe08a"}; break;
        case "rumble": this.rumble = {amount: e.amount * shakeScale, left: e.time}; break;
        case "dim": this.dim = Math.max(this.dim, e.amount); break;
        case "split": this.splitFlash(e); break;
        case "fire": for (let i = 0; i < 8; i++) this.particles.add({type: "glow", x: e.x, y: e.y, vx: e.dx * rand(80, 240) + rand(-40, 40), vy: e.dy * rand(80, 240) + rand(-40, 40), life: 0.25, size: rand(3, 6), color: "#ffd980", add: true, drag: 4}); this.shake(1.2 * shakeScale); break;
        case "damage": this.particles.add({type: "text", x: e.x, y: e.y, vy: -42, life: e.dot ? 0.7 : 1.3, size: Math.min(24, 12 + e.amount / 3), text: "-" + e.amount, color: "#ff6a5a", drag: 1.2}); break;
        case "heal": this.particles.add({type: "text", x: e.x, y: e.y, vy: -38, life: 1.2, size: 15, text: "+" + e.amount, color: "#7bff8a", drag: 1.2}); break;
        case "kill": this.killBurst(e); this.shake(9 * shakeScale); this.flash = 0.35; break;
        case "teleport": this.warpBurst(e.fromX, e.fromY); this.warpBurst(e.x, e.y); break;
        case "shieldHit": this.particles.add({type: "ring", x: e.x, y: e.y, life: 0.3, size: 44, color: "#7fd8ff", add: true}); break;
        case "thud": this.particles.add({type: "smoke", x: e.x, y: e.y, life: 0.9, size: 8, grow: 24, color: "#8a7a64", alpha: 0.5}); this.shake(2 * shakeScale); break;
        case "fx": this.namedFx(e); break;
        case "land": if (e.fall > 20) for (let i = 0; i < 6; i++) this.particles.add({type: "smoke", x: e.x + rand(-10, 10), y: e.y, vx: rand(-30, 30), vy: rand(-30, -5), life: 0.6, size: 3, grow: 9, color: "#9a8466", alpha: 0.5}); break;
        case "round": this.chunkSprites.clear(); this.retheme(); this.resetView(); break;
        case "stick": this.particles.add({type: "ring", x: e.x, y: e.y, life: 0.25, size: 18, color: "#ffffff", add: true}); break;
        case "pull": this.particles.add({type: "ring", x: e.x, y: e.y, life: 0.35, size: 34, color: "#ffffff", add: true}); break;
        case "reflect": this.particles.add({type: "ring", x: e.x, y: e.y, life: 0.3, size: 40, color: "#fff3b0", add: true}); break;
        default: break;
      }
      this.onEvent(e);
    }
    g.events.length = 0;
  }

  /** Command. The cloud of colour and debris when a tank is destroyed. */
  killBurst(e) {
    spawnExplosion(this.particles, {x: e.x, y: e.y, r: 46, kind: "boom"}, this.dirtColors);
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, s = rand(80, 320); this.particles.add({type: "debris", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 140, life: rand(0.8, 1.6), size: rand(2, 4), color: e.color, gravity: 520, vr: rand(-14, 14)}); }
    for (let i = 0; i < 8; i++) this.particles.add({type: "debris", x: e.x, y: e.y, vx: rand(-90, 90), vy: rand(-260, -120), life: 1.5, size: 3, color: "#1c2030", gravity: 520, vr: rand(-10, 10)});
  }

  /** Command. A purple ring and sparks (teleport ends). */
  warpBurst(x, y) {
    this.particles.add({type: "ring", x, y, life: 0.5, size: 56, color: "#d8a8ff", add: true});
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, s = rand(40, 160); this.particles.add({type: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), size: 1.6, color: "#e8c8ff", add: true, drag: 2}); }
  }

  /** Command. The picture of a status effect landing on a tank (frozen, glued, pied). */
  statusBurst(e) {
    const ps = this.particles, look = {frozen: {color: "#d8f4ff", glow: "#8fd8ff", n: 18}, glued: {color: "#ff7ac0", glow: "#ffb0dc", n: 14}, pied: {color: "#fff6e0", glow: "#ffffff", n: 16}}[e.name];
    if (!look) throw new Error("Unknown status: " + e.name);
    ps.add({type: "ring", x: e.x, y: e.y, life: 0.5, size: 50, color: look.glow, add: true});
    for (let i = 0; i < look.n * this.budget; i++) { const a = Math.random() * Math.PI * 2, s = rand(40, 200); ps.add({type: e.name === "frozen" ? "spark" : "debris", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rand(0.5, 1.1), size: rand(1.6, 3.6), color: look.color, gravity: 380, add: e.name === "frozen", vr: rand(-10, 10)}); }
  }

  /** Command. A coloured ring and flash at the point where a shell split in two or more. */
  splitFlash(e) {
    const color = e.color ?? "#ffffff", ps = this.particles;
    ps.add({type: "ring", x: e.x, y: e.y, life: 0.35, size: e.size ?? 36, color, add: true});
    ps.add({type: "glow", x: e.x, y: e.y, life: 0.18, size: (e.size ?? 36) * 0.7, color, add: true});
  }

  /** Command. Visual bursts asked for by weapons with `{t: "fx", name}`. */
  namedFx(e) {
    const ps = this.particles, size = e.size ?? 30;
    switch (e.name) {
      case "ring": ps.add({type: "ring", x: e.x, y: e.y, life: 0.45, size, color: e.color ?? "#ffffff", add: true}); break;
      case "flash": ps.add({type: "glow", x: e.x, y: e.y, life: 0.2, size, color: e.color ?? "#ffffff", add: true}); break;
      case "sparks": for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, s = rand(60, 260); ps.add({type: "spark", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.8), size: 1.6, color: e.color ?? "#ffd980", gravity: 300, add: true}); } break;
      case "smoke": for (let i = 0; i < 6; i++) ps.add({type: "smoke", x: e.x + rand(-8, 8), y: e.y, vx: rand(-20, 20), vy: rand(-50, -10), life: 1.2, size: 6, grow: 14, color: e.color ?? "#6a6672", alpha: 0.5}); break;
      case "confetti": spawnExplosion(ps, {x: e.x, y: e.y, r: 14, kind: "confetti", soft: true}, this.dirtColors); break;
      case "snow": for (let i = 0; i < 24; i++) ps.add({type: "flake", x: e.x + rand(-20, 20), y: e.y + rand(-10, 10), vx: rand(-80, 80), vy: rand(-80, 20), life: 1, size: 1.6, color: "#fff", gravity: 90}); break;
      case "splat": for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, s = rand(30, 180); ps.add({type: "debris", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.9, size: rand(2, 5), color: e.color ?? "#fff0e0", gravity: 400}); } break;
      case "dirtspray": for (let i = 0; i < 8 * this.budget; i++) ps.add({type: "debris", x: e.x, y: e.y, vx: rand(-90, 90), vy: rand(-200, -60), life: rand(0.5, 1), size: rand(1.5, 3), color: this.dirtColors[i % this.dirtColors.length], gravity: 560, vr: rand(-10, 10)}); break;
      case "dust": for (let i = 0; i < 4; i++) ps.add({type: "smoke", x: e.x + rand(-6, 6), y: e.y, vx: rand(-20, 20), vy: rand(-40, -10), life: 0.9, size: 5, grow: 12, color: "#b89c78", alpha: 0.5}); break;
      case "suck": for (let i = 0; i < 16 * this.budget; i++) { const a = Math.random() * Math.PI * 2, d = rand(20, 60); ps.add({type: "smoke", x: e.x + Math.cos(a) * d, y: e.y - 4, vx: -Math.cos(a) * d * 2.4, vy: rand(20, 90), life: 0.5, size: 5, grow: -4, color: "#a88a66", alpha: 0.55}); } break;
      case "goo": for (let i = 0; i < 14 * this.budget; i++) { const a = Math.random() * Math.PI * 2, s = rand(30, 150); ps.add({type: "flake", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 70, life: rand(0.5, 1), size: rand(2, 4), color: e.color ?? "#ff7ac0", gravity: 420}); } break;
      case "bubbles": for (let i = 0; i < 6; i++) ps.add({type: "ring", x: e.x + rand(-10, 10), y: e.y, vy: rand(-60, -20), life: rand(0.5, 1), size: rand(5, 10), color: "#d8ffb0", add: true, alpha: 0.8}); break;
      case "jet": for (let i = 0; i < 10 * this.budget; i++) ps.add({type: i % 2 ? "smoke" : "glow", x: e.x + rand(-5, 5), y: e.y, vx: rand(-30, 30), vy: rand(60, 220), life: rand(0.3, 0.8), size: rand(3, 7), grow: i % 2 ? 12 : -4, color: i % 2 ? "#9a9aa4" : "#ffb04a", add: i % 2 === 0, alpha: 0.6}); break;
      case "steam": for (let i = 0; i < 10 * this.budget; i++) ps.add({type: "smoke", x: e.x + rand(-16, 16), y: e.y, vx: rand(-20, 20), vy: rand(-160, -50), life: rand(0.5, 1.1), size: 6, grow: 16, color: "#f4fbff", alpha: 0.5}); break;
      case "gust": for (let i = 0; i < 26 * this.budget; i++) { const a = Math.random() * Math.PI * 2, s = rand(150, 420); ps.add({type: "spark", x: e.x + Math.cos(a) * 12, y: e.y + Math.sin(a) * 12, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.6), size: 1.4, color: "#ffffff", add: true, drag: 3}); } ps.add({type: "ring", x: e.x, y: e.y, life: 0.6, size: size * 2.4, color: "#ffffff", add: true, alpha: 0.8}); break;
      case "shards": for (let i = 0; i < 14 * this.budget; i++) { const a = Math.random() * Math.PI * 2, s = rand(60, 240); ps.add({type: "debris", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: rand(0.6, 1.2), size: rand(2, 4), color: "#d8f4ff", gravity: 420, vr: rand(-14, 14)}); } break;
      case "stars": for (let i = 0; i < 10; i++) { const a = Math.random() * Math.PI * 2, s = rand(40, 160); ps.add({type: "spark", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.9), size: 2, color: e.color ?? "#fff3b0", add: true, drag: 2}); } break;
      default: console.warn("Unknown fx: " + e.name);
    }
  }

  /** Command. Repaints the changed part of the terrain, and builds sprites for new falling chunks. */
  updateTerrain(g) {
    const box = g.terrain.takeDirty();
    if (box) {
      paintTerrain(this.pal, g.terrain.mask, g.terrain.back, this.pix, W, H, {x0: box.x0 - 1, y0: box.y0 - 1, x1: box.x1 + 1, y1: box.y1 + 1});
      const x0 = Math.max(0, box.x0 - 1), y0 = Math.max(0, box.y0 - 1), x1 = Math.min(W - 1, box.x1 + 1), y1 = Math.min(H - 1, box.y1 + 1);
      this.tctx.putImageData(this.image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    const alive = new Set();
    for (const c of g.chunks) { alive.add(c.id); if (!this.chunkSprites.has(c.id)) this.chunkSprites.set(c.id, this.makeChunkSprite(c)); }
    for (const id of this.chunkSprites.keys()) if (!alive.has(id)) this.chunkSprites.delete(id);
  }

  /** Query. A small canvas with a falling chunk's pixels. */
  makeChunkSprite(c) {
    const w = c.box.x1 - c.box.x0 + 1 + CHUNK_SPRITE_PAD * 2, h = c.box.y1 - c.box.y0 + 1 + CHUNK_SPRITE_PAD * 2;
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const cx = canvas.getContext("2d"), img = cx.createImageData(w, h), buf = new Uint32Array(img.data.buffer);
    for (let i = 0; i < c.n; i++) buf[(c.ys[i] - c.box.y0 + CHUNK_SPRITE_PAD) * w + (c.xs[i] - c.box.x0 + CHUNK_SPRITE_PAD)] = groundColor(this.pal, c.mats[i], c.xs[i], c.ys[i], false, false);
    cx.putImageData(img, 0, 0);
    return canvas;
  }

  /** Command. Wind streaks, ambient snow or embers, and projectile trails. */
  spawnAmbient(g, dt, ui) {
    for (const p of g.projectiles) {
      if (p.trail === "none" || p.dead) continue;
      const moved = Math.hypot(p.x - (p.tx ?? p.x), p.y - (p.ty ?? p.y));
      if (p.tx === undefined || moved >= TRAIL_SPACING) { spawnTrail(this.particles, p); p.tx = p.x; p.ty = p.y; }
    }
    for (const f of g.flames) {
      if (Math.random() < 0.18) this.particles.add({type: "smoke", x: f.x, y: f.y - 3, vx: rand(-6, 6), vy: rand(-40, -15), life: rand(0.5, 1), size: 2.5, grow: 6, color: "#3d3a42", alpha: 0.45});
    }
    this.ambientClock += dt;
    if (this.pal.aurora === undefined && g.theme === "glacier" && Math.random() < 0.3) this.particles.add({type: "flake", x: rand(0, W), y: -5, vx: g.wind * 0.8, vy: rand(25, 60), life: 12, size: rand(0.8, 1.8), color: "#fff"});
  }

  /** Command. Eases the camera towards the shot or the whole world, and decays shake. */
  updateCamera(g, dt, ui) {
    const cam = this.cam;
    this.shakeAmount *= Math.exp(-SHAKE_DECAY * dt); this.flash = Math.max(0, this.flash - dt * 1.6);
    this.punchAmount *= Math.exp(-PUNCH_DECAY * dt); this.dim = Math.max(0, this.dim - dt * 1.2);
    if (this.rumble.left > 0) { this.rumble.left -= dt; this.shake(this.rumble.amount * RUMBLE_FREQ); }
    if (this.charge) { this.charge.left -= dt; this.dim = Math.max(this.dim, CHARGE_DIM * (1 - Math.max(0, this.charge.left) / this.charge.total)); if (this.charge.left <= 0) this.charge = null; }
    if (cam.manual) return;
    let tz = 1, tx = W / 2, ty = H / 2;
    if (ui.follow && g.projectiles.length) {
      const lead = g.projectiles.reduce((a, b) => (b.age < a.age ? b : a));
      tz = FOLLOW_ZOOM; tx = lead.x; ty = lead.y;
    }
    const k = 1 - Math.exp(-CAMERA_EASE * dt);
    cam.zoom += (tz - cam.zoom) * k; cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  }

  /** Command. Draws the whole scene. */
  draw(g, ui) {
    const ctx = this.ctx, s = this.fit * this.cam.zoom * (1 + this.punchAmount * PUNCH_ZOOM), dpr = this.dpr;
    const sx = (Math.random() - 0.5) * 2 * this.shakeAmount, sy = (Math.random() - 0.5) * 2 * this.shakeAmount;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = this.pal.sky[0]; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const tx = this.cssW / 2 - this.cam.x * s + sx, ty = this.cssH / 2 - this.cam.y * s + sy;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
    if (this.sky) ctx.drawImage(this.sky, -SKY_MARGIN, 0);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    this.drawClouds(ctx, g);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.terrainCanvas, 0, 0);
    for (const c of g.chunks) { const sprite = this.chunkSprites.get(c.id); if (sprite) ctx.drawImage(sprite, c.box.x0 - CHUNK_SPRITE_PAD, c.box.y0 - CHUNK_SPRITE_PAD + c.dy); }
    for (const z of g.zones) drawZone(ctx, z, this.time);
    this.drawGrainsAndFlames(ctx, g);
    ctx.restore();
    this.drawOutOfBounds(ctx);
    for (const t of g.tanks) drawTank(ctx, t, {time: this.time, active: g.phase === "aim" && g.tanks[g.cur] === t, showBar: true});
    this.drawStreaks(ctx, g);
    for (const p of g.projectiles) drawProjectile(ctx, p, this.time);
    this.drawCharge(ctx, g);
    for (const b of g.beams) drawBeam(ctx, b);
    this.particles.draw(ctx);
    const active = g.tanks[g.cur];
    if (g.phase === "aim" && active && !active.ai && ui.aimUi !== false) {
      if (ui.hint) this.drawHint(ctx, g, active);
      this.drawAim(ctx, active);
    }
    this.drawWind(ctx, g);
    if (this.dim > 0.01) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(6,8,20,${this.dim})`; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    if (this.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,244,220,${this.flash})`; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
  }

  /** Command. A tapering light streak through each streak-trail projectile's last positions (kept on the projectile as `_hist`: view data, never saved). */
  drawStreaks(ctx, g) {
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (const p of g.projectiles) {
      if (p.trail !== "streak") continue;
      const hist = p._hist ?? (p._hist = []);
      hist.push(p.x, p.y); if (hist.length > STREAK_POINTS * 2) hist.splice(0, 2);
      for (let i = 2; i < hist.length; i += 2) {
        const f = i / hist.length; ctx.globalAlpha = f * 0.9; ctx.strokeStyle = p.halo ?? p.color; ctx.lineWidth = STREAK_WIDTH * f * 2;
        ctx.beginPath(); ctx.moveTo(hist[i - 2], hist[i - 1]); ctx.lineTo(hist[i], hist[i + 1]); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Command. The glow at the muzzle of a tank whose weapon is charging (it grows as the charge completes). */
  drawCharge(ctx, g) {
    if (!this.charge) return;
    const t = g.tanks[this.charge.tank];
    if (!t) return;
    const f = 1 - Math.max(0, this.charge.left) / this.charge.total, m = t.muzzle(), size = GLOW_BARREL * (0.3 + f * 1.6);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4 + 0.5 * f; ctx.drawImage(glowSprite(this.charge.color), m.x - size, m.y - size, size * 2, size * 2); ctx.restore();
  }

  /** Command. Dims the sky outside the arena (left, right, above and below the world rectangle) so its edges read as edges. */
  drawOutOfBounds(ctx) {
    ctx.fillStyle = OUT_OF_BOUNDS_DIM;
    ctx.fillRect(-SKY_MARGIN, -SKY_MARGIN, SKY_MARGIN, H + 2 * SKY_MARGIN); ctx.fillRect(W, -SKY_MARGIN, SKY_MARGIN, H + 2 * SKY_MARGIN);
    ctx.fillRect(0, -SKY_MARGIN, W, SKY_MARGIN); ctx.fillRect(0, H, W, SKY_MARGIN);
  }

  /** Command. Slow clouds drifting with the wind. */
  drawClouds(ctx, g) {
    if (!this.pal.clouds && !["hills", "plains", "glacier", "islands", "canyon"].includes(this.skyKey)) return;
    ctx.save(); ctx.globalAlpha = 0.5;
    for (const c of this.clouds) {
      c.x += (c.v + g.wind * 0.35) / 60; if (c.x > W + 160) c.x = -160; if (c.x < -170) c.x = W + 150;
      for (let i = 0; i < 5; i++) { const r = (26 + (i % 3) * 8) * c.s; ctx.drawImage(CLOUD_SPRITE(), c.x + i * 22 * c.s - r, c.y + Math.sin(i * 2) * 5 * c.s - r * 0.6, r * 2, r * 1.2); }
    }
    ctx.restore();
  }

  /** Command. Sand grains and flames. */
  drawGrainsAndFlames(ctx, g) {
    if (g.grains.length) {
      const base = hexRgb(this.pal.sand), sandColor = `rgb(${base[0]},${base[1]},${base[2]})`;
      ctx.fillStyle = sandColor; for (const s of g.grains) ctx.fillRect(s.x - 0.5, s.y - 0.5, 1.6, 1.6);
    }
    if (g.flames.length) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (const f of g.flames) {
        const flick = 0.75 + 0.5 * hash(Math.floor(this.time * 20), f.x | 0), s = (5 + Math.min(1.5, f.life) * 2) * flick;
        ctx.globalAlpha = Math.min(1, f.life * 1.5);
        if (f.kind === "lava") { const big = s * LAVA_SCALE; ctx.drawImage(glowSprite(f.life < LAVA_COOL ? "#ff4a1a" : "#ffc040"), f.x - big, f.y - big, big * 2, big * 2); }
        else ctx.drawImage(FLAME_SPRITE(), f.x - s, f.y - s * 1.5, s * 2, s * 2.2);
      }
      ctx.restore();
    }
  }

  /** Command. Wind streaks across the picture: faster and longer in a strong wind. */
  drawWind(ctx, g) {
    if (Math.abs(g.wind) < 2) return;
    ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1; ctx.beginPath();
    for (const st of this.streaks) {
      st.x += g.wind * 0.06; if (st.x > W + 50) st.x = -50; if (st.x < -50) st.x = W + 50;
      const len = st.l * Math.min(2.5, Math.abs(g.wind) / 20);
      ctx.moveTo(st.x, st.y); ctx.lineTo(st.x - Math.sign(g.wind) * len, st.y);
    }
    ctx.stroke(); ctx.restore();
  }

  /** Command. The angle ring, the angle mark and the power ray around the active tank. */
  drawAim(ctx, t) {
    const px = t.x, py = t.y - BARREL_PIVOT, rad = t.angle * Math.PI / 180, dx = Math.cos(rad), dy = -Math.sin(rad);
    ctx.save(); ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, AIM_RING, Math.PI, 0); ctx.stroke();
    for (let a = 0; a <= 180; a += 15) { const r = a * Math.PI / 180, inner = AIM_RING - (a % 45 === 0 ? 5 : 2.5); ctx.beginPath(); ctx.moveTo(px + Math.cos(r) * inner, py - Math.sin(r) * inner); ctx.lineTo(px + Math.cos(r) * (AIM_RING + 1), py - Math.sin(r) * (AIM_RING + 1)); ctx.stroke(); }
    const reach = BARREL_LEN + 4 + t.power * POWER_RAY_SCALE;
    ctx.strokeStyle = t.color; ctx.lineWidth = 2.4; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(px + dx * (BARREL_LEN + 4), py + dy * (BARREL_LEN + 4)); ctx.lineTo(px + dx * reach, py + dy * reach); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px + dx * reach, py + dy * reach, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.font = '11px "Futura PT Medium", sans-serif'; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.7)";
    const label = `${Math.round(t.angle)}° · ${Math.round(t.power)}`, lx = px + dx * (reach + 14), ly = py + dy * (reach + 14);
    ctx.strokeText(label, lx, ly); ctx.fillStyle = "#fff"; ctx.fillText(label, lx, ly);
    ctx.restore();
  }

  /** Command. Dotted preview of the selected shot, using the real flight maths with the real wind. */
  drawHint(ctx, g, t) {
    const slot = t.slot;
    if (!slot) return;
    const weapon = weaponById(slot.id), carrier = weapon.ai.carrier ?? {}, key = [g.terrain.version, t.x | 0, t.y | 0, t.angle, t.power, g.wind, slot.id].join("|");
    if (this.hintCache.key !== key) this.hintCache = {key, path: hintPath(g, t, carrier)};
    const {pts, end} = this.hintCache.path;
    ctx.save();
    pts.forEach(([x, y], i) => { ctx.globalAlpha = 0.85 * (1 - i / pts.length) + 0.1; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); });
    if (end) {
      ctx.globalAlpha = 0.7; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(end.x, end.y, weapon.ai.r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(end.x - 4, end.y); ctx.lineTo(end.x + 4, end.y); ctx.moveTo(end.x, end.y - 4); ctx.lineTo(end.x, end.y + 4); ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Query. Points along the flight of a shot, every few physics steps, and where it ends. It repeats the engine's integration step by step.
 *
 * @returns {{pts:number[][], end:{x:number, y:number}|null}}
 */
export function hintPath(g, t, carrier) {
  const m = t.muzzle(), v = launchVelocity(t.angle, t.power), speed = carrier.speed ?? 1, pts = [];
  let x = m.x, y = m.y, vx = v.vx * speed, vy = v.vy * speed, steps = 0, bounces = 0;
  const windMul = carrier.windMul ?? 1, gravMul = carrier.gravMul ?? 1, drag = carrier.drag ?? 0;
  for (let time = 0; time < HINT_MAX_TIME; time += HINT_STEP, steps++) {
    vy += 380 * gravMul * HINT_STEP; vx += g.wind * windMul * HINT_STEP;
    if (drag) { const k = Math.max(0, 1 - drag * HINT_STEP); vx *= k; vy *= k; }
    const nx = x + vx * HINT_STEP, ny = y + vy * HINT_STEP, hit = g.terrain.rayHit(x, y, nx, ny);
    if (hit && material(g.terrain.get(Math.floor(hit.x), Math.floor(hit.y))) === RUBBER && bounces < HINT_MAX_BOUNCES) {
      const n = g.terrain.normalAt(hit.x, hit.y), d = vx * n.x + vy * n.y; bounces++;
      vx = (vx - 2 * d * n.x) * RUBBER_KEEP; vy = (vy - 2 * d * n.y) * RUBBER_KEEP; x = hit.x + n.x * RUBBER_LIFT; y = hit.y + n.y * RUBBER_LIFT;
      pts.push([x, y]); continue;
    }
    if (hit) return {pts, end: {x: hit.x, y: hit.y}};
    for (const o of g.tanks) if (o.alive && o !== t && Math.hypot(nx - o.x, ny - o.cy) < 14) return {pts, end: {x: nx, y: ny}};
    x = nx; y = ny;
    if (steps % HINT_DOT_EVERY === 0) pts.push([x, y]);
    if (x < -200 || x > W + 200 || y > H + 200) break;
  }
  return {pts, end: null};
}

let cloudSprite = null;
/** Query. A soft white cloud puff, made once. */
function CLOUD_SPRITE() {
  if (!cloudSprite) {
    cloudSprite = document.createElement("canvas"); cloudSprite.width = 64; cloudSprite.height = 40;
    const c = cloudSprite.getContext("2d"), grad = c.createRadialGradient(32, 20, 2, 32, 20, 30);
    grad.addColorStop(0, "rgba(255,255,255,0.9)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = grad; c.fillRect(0, 0, 64, 40);
  }
  return cloudSprite;
}

let flameSprite = null;
/** Query. A flame-shaped glow, made once. */
function FLAME_SPRITE() {
  if (!flameSprite) {
    flameSprite = document.createElement("canvas"); flameSprite.width = 32; flameSprite.height = 40;
    const c = flameSprite.getContext("2d"), grad = c.createRadialGradient(16, 26, 1, 16, 26, 16);
    grad.addColorStop(0, "rgba(255,250,200,1)"); grad.addColorStop(0.35, "rgba(255,170,50,0.85)"); grad.addColorStop(1, "rgba(220,60,20,0)");
    c.fillStyle = grad; c.beginPath(); c.moveTo(16, 0); c.quadraticCurveTo(30, 22, 16, 38); c.quadraticCurveTo(2, 22, 16, 0); c.fill(); c.globalCompositeOperation = "source-in"; c.fillRect(0, 0, 32, 40);
  }
  return flameSprite;
}

/**
 * Query. The sky picture for a theme: gradient, sun, far hills or skyline, stars or aurora.
 *
 * @param {object} pal - an entry of PALETTES
 * @param {string} theme
 * @param {string|number} seed
 * @returns {HTMLCanvasElement} (W + 2 * SKY_MARGIN) x H; world x = 0 sits SKY_MARGIN pixels in, so the sky also fills the window beside the world
 */
function buildSky(pal, theme, seed) {
  const canvas = document.createElement("canvas"); canvas.width = W + 2 * SKY_MARGIN; canvas.height = H;
  const c = canvas.getContext("2d"), grad = c.createLinearGradient(0, 0, 0, H);
  c.translate(SKY_MARGIN, 0);
  pal.sky.forEach((col, i) => grad.addColorStop(i / (pal.sky.length - 1), col));
  c.fillStyle = grad; c.fillRect(-SKY_MARGIN, 0, W + 2 * SKY_MARGIN, H);
  if (pal.stars) for (let i = 0; i < STAR_COUNT; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + hash(i, 5) * 0.7})`; c.fillRect(hash(i, 1) * (W + 2 * SKY_MARGIN) - SKY_MARGIN, hash(i, 2) * H * 0.7, 1.4, 1.4); }
  const [sx, sy] = pal.sunAt, sunX = sx * W, sunY = sy * H, glow = c.createRadialGradient(sunX, sunY, 4, sunX, sunY, 220);
  glow.addColorStop(0, pal.sun); glow.addColorStop(0.1, pal.sun + "cc"); glow.addColorStop(1, pal.sun + "00");
  c.fillStyle = glow; c.fillRect(-SKY_MARGIN, 0, W + 2 * SKY_MARGIN, H);
  c.fillStyle = pal.sun; c.beginPath(); c.arc(sunX, sunY, 26, 0, Math.PI * 2); c.fill();
  if (pal.aurora) for (let k = 0; k < 3; k++) {
    const band = c.createLinearGradient(0, 40 + k * 40, 0, 200 + k * 40); band.addColorStop(0, "rgba(110,255,200,0)"); band.addColorStop(0.5, `rgba(${110 + k * 40},255,${200 - k * 30},0.30)`); band.addColorStop(1, "rgba(110,255,200,0)");
    c.fillStyle = band; c.beginPath(); c.moveTo(-SKY_MARGIN, 60 + k * 40);
    for (let x = -SKY_MARGIN; x <= W + SKY_MARGIN; x += 20) c.lineTo(x, 60 + k * 40 + Math.sin(x / 130 + k * 2) * 30);
    for (let x = W + SKY_MARGIN; x >= -SKY_MARGIN; x -= 20) c.lineTo(x, 190 + k * 40 + Math.sin(x / 110 + k) * 26);
    c.fill();
  }
  const layers = [[0.5, 90, pal.far[0], 0.9], [0.62, 70, pal.far[1], 1]];
  if (theme === "ruins") {
    c.fillStyle = pal.far[0];
    for (let x = -SKY_MARGIN; x < W + SKY_MARGIN; x += 38 + hash(x, 3) * 30) c.fillRect(x, H * 0.55 - hash(x, 9) * 200, 34 + hash(x, 4) * 30, H);
    c.fillStyle = pal.far[1];
    for (let x = 20 - SKY_MARGIN; x < W + SKY_MARGIN; x += 50 + hash(x, 6) * 40) c.fillRect(x, H * 0.66 - hash(x, 11) * 120, 44 + hash(x, 7) * 30, H);
  } else if (theme === "islands") {
    for (let i = 0; i < 40; i++) { const x = hash(i, 21) * (W + 2 * SKY_MARGIN) - SKY_MARGIN, y = H * (0.78 + hash(i, 22) * 0.2); c.fillStyle = `rgba(255,255,255,${0.25 + hash(i, 23) * 0.25})`; c.beginPath(); c.ellipse(x, y, 80 + hash(i, 24) * 120, 18 + hash(i, 25) * 20, 0, 0, Math.PI * 2); c.fill(); }
  } else {
    for (const [base, amp, color, alpha] of layers) {
      c.fillStyle = color; c.globalAlpha = alpha; c.beginPath(); c.moveTo(-SKY_MARGIN, H);
      for (let x = -SKY_MARGIN; x <= W + SKY_MARGIN; x += 8) c.lineTo(x, H * base - amp * (0.5 + 0.5 * Math.sin(x / 150 + hash(base * 100, 1) * 6) * Math.sin(x / 61 + 2) + 0.3 * Math.sin(x / 33)));
      c.lineTo(W + SKY_MARGIN, H); c.closePath(); c.fill(); c.globalAlpha = 1;
    }
  }
  return canvas;
}


