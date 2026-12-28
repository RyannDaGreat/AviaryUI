/**
 * Particles: short-lived visual bits (smoke, sparks, debris, rings, floating numbers). The view owns them; they never touch
 * the game state, so they use Math.random() freely.
 */
import {hexRgb} from "./palette.js";

const MAX_PARTICLES = 6000;   // the pool size; when full, the oldest are overwritten (a visual cap, not a game rule)
const GLOW_SPRITE = 64;       // size of the cached soft-glow picture in pixels

/** Pure function. Random float in [a, b). @example rand(1, 1) // 1 */
export const rand = (a, b) => a + Math.random() * (b - a);

/** Trail names already reported as unknown (report each once, not every frame). */
const warnedTrails = new Set();

/** A cache of soft round glow pictures, one per colour. */
const glowCache = new Map();

/** The 1 px canvas that turns any CSS colour ("hsl(...)", "red", "#rgb") into [r, g, b]. */
const colorProbe = document.createElement("canvas").getContext("2d", {willReadFrequently: true});

/**
 * Query. [r, g, b] of any CSS colour string. Hex colours are parsed directly; other forms go through a 1 px canvas.
 *
 * @example cssRgb("#ff8000") // [255, 128, 0]
 * @example cssRgb("hsl(120 100% 50%)") // [0, 255, 0]
 */
function cssRgb(color) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return hexRgb(color);
  colorProbe.clearRect(0, 0, 1, 1); colorProbe.fillStyle = color; colorProbe.fillRect(0, 0, 1, 1);
  return [...colorProbe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

/**
 * Query. A small canvas holding a soft white-centred glow in `color`; drawn with drawImage, which is much cheaper than a gradient per particle.
 *
 * @param {string} color - any CSS colour
 * @returns {HTMLCanvasElement}
 */
export function glowSprite(color) {
  let sprite = glowCache.get(color);
  if (!sprite) {
    sprite = document.createElement("canvas"); sprite.width = sprite.height = GLOW_SPRITE;
    const c = sprite.getContext("2d"), h = GLOW_SPRITE / 2, [r, g, b] = cssRgb(color);
    const grad = c.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.25, `rgba(${r},${g},${b},0.9)`); grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = grad; c.fillRect(0, 0, GLOW_SPRITE, GLOW_SPRITE);
    glowCache.set(color, sprite);
  }
  return sprite;
}

export class Particles {
  /** Command. Makes an empty pool. */
  constructor() { this.list = []; this.cursor = 0; }

  /**
   * Command. Adds a particle.
   *
   * @param {{type:string, x:number, y:number, vx?:number, vy?:number, life:number, size?:number, grow?:number, color?:string, gravity?:number, drag?:number, rot?:number, vr?:number, text?:string, add?:boolean, alpha?:number}} p
   *   `type`: smoke, spark, debris, glow, ring, confetti, text, flake. `grow`: size gained per second. `add`: draw additively (light).
   */
  add(p) {
    const particle = {vx: 0, vy: 0, size: 3, grow: 0, color: "#fff", gravity: 0, drag: 0, rot: 0, vr: 0, alpha: 1, add: false, ...p, age: 0};
    if (this.list.length < MAX_PARTICLES) this.list.push(particle);
    else { this.list[this.cursor] = particle; this.cursor = (this.cursor + 1) % MAX_PARTICLES; }
  }

  /** Command. Moves every particle and drops the dead ones. */
  update(dt) {
    let write = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += p.gravity * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.size += p.grow * dt; p.rot += p.vr * dt;
      this.list[write++] = p;
    }
    this.list.length = write;
    if (this.cursor >= write) this.cursor = 0;
  }

  /** Command. Draws all particles: normal ones first, then the glowing ones additively. */
  draw(ctx) {
    ctx.save();
    for (const additive of [false, true]) {
      ctx.globalCompositeOperation = additive ? "lighter" : "source-over";
      for (const p of this.list) if (p.add === additive) drawParticle(ctx, p);
    }
    ctx.restore();
  }

  /** Command. Removes everything. */
  clear() { this.list.length = 0; this.cursor = 0; }
}

/** Command. Draws one particle. */
function drawParticle(ctx, p) {
  const t = p.age / p.life, fade = (1 - t) * p.alpha;
  ctx.globalAlpha = Math.max(0, fade);
  switch (p.type) {
    case "smoke": case "glow": {
      const s = p.size * 2;
      ctx.drawImage(glowSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case "spark":
      ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
      break;
    case "ring":
      ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(0.5, p.size * 0.12 * (1 - t)); ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.15 + 0.85 * Math.sqrt(t)), 0, Math.PI * 2); ctx.stroke();
      break;
    case "debris": case "confetti":
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / (p.type === "confetti" ? 4 : 2), p.size, p.size / (p.type === "confetti" ? 2 : 1)); ctx.restore();
      break;
    case "flake":
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      break;
    case "text":
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
      ctx.font = `${p.size}px "Futura PT Medium", sans-serif`; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.7)"; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      break;
    default: throw new Error("Unknown particle type: " + p.type);
  }
}

/** Colours of the flash and the fireballs for each explosion kind. */
const KIND_COLORS = {
  boom: {flash: "#ffe0a8", fire: ["#ffb040", "#ff6a20", "#c8381a"], spark: "#ffd980"},
  pop: {flash: "#ffffff", fire: ["#fff3b0", "#ffd45a", "#ffa63a"], spark: "#fff3b0"},
  fire: {flash: "#ffb060", fire: ["#ffd040", "#ff7a1a", "#d0400f"], spark: "#ffb060"},
  zap: {flash: "#d4f0ff", fire: ["#bfe8ff", "#6ec0ff", "#3a86e0"], spark: "#d4f0ff"},
  plasma: {flash: "#ffc4f8", fire: ["#ffa0f0", "#d060ff", "#7a30d0"], spark: "#ffc4f8"},
  dirt: {flash: "#f0d8b0", fire: ["#d8b080", "#a07850", "#6e5030"], spark: "#e8c898"},
  confetti: {flash: "#fff8d0", fire: ["#ff6aa8", "#6ad0ff", "#ffe060"], spark: "#ffffff"},
  splat: {flash: "#fff0f0", fire: ["#fff0e0", "#ffd0c8", "#ffb0a0"], spark: "#ffffff"},
  snow: {flash: "#e8f6ff", fire: ["#ffffff", "#d0ecff", "#a0d0f0"], spark: "#ffffff"},
  warp: {flash: "#e8c8ff", fire: ["#d8a8ff", "#9a60ff", "#5a30c0"], spark: "#e8c8ff"},
  smoke: {flash: "#d8d8d8", fire: ["#b0b0b0", "#808080", "#606060"], spark: "#d0d0d0"},
  tar: {flash: "#ffb060", fire: ["#ff9a2a", "#3a2a22", "#ff5a1a"], spark: "#ff9a2a", debris: ["#1b1a1e", "#3a2a22"]},
  lava: {flash: "#ffe08a", fire: ["#ffd24a", "#ff7a1a", "#d03a0f"], spark: "#ffc04a", debris: ["#ff7a1a", "#3a2622"]},
  acid: {flash: "#e8ffd0", fire: ["#b8ff6a", "#58e05a", "#2a9a3a"], spark: "#d8ffb0", debris: ["#58e05a", "#2a9a3a"]},
  ice: {flash: "#e8f6ff", fire: ["#ffffff", "#aee0ff", "#6ab8f0"], spark: "#ffffff", debris: ["#e8f6ff", "#aee0ff", "#6ab8f0"]},
  goo: {flash: "#ffd0ea", fire: ["#ff9ad0", "#ff7ac0", "#d04a98"], spark: "#ffd0ea", debris: ["#ff7ac0", "#ff9ad0"]},
  cream: {flash: "#fffdf0", fire: ["#fff6e0", "#ffe8c0", "#ffd9a0"], spark: "#ffffff", debris: ["#fff6e0", "#ffe8c0", "#e8283a"]},
  wind: {flash: "#f4fbff", fire: ["#ffffff", "#dff2ff", "#bfe0f5"], spark: "#ffffff"},
  rock: {flash: "#ffe0b0", fire: ["#ffb040", "#8a6a50", "#5a4a40"], spark: "#ffd980", debris: ["#5a4a40", "#8a6a50", "#3a3430"]},
  water: {flash: "#e8f8ff", fire: ["#ffffff", "#bfe8ff", "#6ab8f0"], spark: "#ffffff", debris: ["#bfe8ff", "#6ab8f0"]},
  rubber: {flash: "#ffd0ee", fire: ["#ff8ad0", "#ff5ab0", "#c03a88"], spark: "#ffd0ee", debris: ["#ff5ab0", "#ff8ad0"]},
};
const CONFETTI_COLORS = ["#ff6aa8", "#6ad0ff", "#ffe060", "#7bff8a", "#c28aff"];

/**
 * Command. Spawns the particles for one explosion.
 *
 * @param {Particles} ps
 * @param {{x:number, y:number, r:number, kind?:string, soft?:boolean}} e - the game's "boom" event
 * @param {string[]} dirtColors - two or three ground colours for the flying debris
 */
export function spawnExplosion(ps, e, dirtColors) {
  const colors = KIND_COLORS[e.kind] ?? KIND_COLORS.boom, r = Math.max(8, e.r), k = (e.soft ? 0.5 : 1) * (e.budget ?? 1);
  if (colors.debris) dirtColors = colors.debris;
  if (e.style === "shock") shockWave(ps, e, colors);
  if (e.style === "crown") dustCrown(ps, e, dirtColors);
  ps.add({type: "glow", x: e.x, y: e.y, life: 0.22, size: r * 1.6, color: colors.flash, add: true, alpha: 1});
  ps.add({type: "ring", x: e.x, y: e.y, life: 0.4, size: r * 2.4, color: colors.flash, add: true, alpha: 0.9});
  for (let i = 0; i < Math.ceil(r / 7 * k); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(0.2, 1) * r * 2.6;
    ps.add({type: "glow", x: e.x + Math.cos(a) * r * 0.3, y: e.y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s - r * 0.8, life: rand(0.35, 0.8), size: rand(0.25, 0.5) * r, grow: -r * 0.3, color: colors.fire[i % 3], add: true, drag: 3, alpha: 0.95});
  }
  for (let i = 0; i < Math.ceil(r * 0.6 * k); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(80, 160 + r * 5);
    ps.add({type: "spark", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, life: rand(0.4, 1), size: rand(1, 2.2), color: colors.spark, gravity: 520, add: true, drag: 0.6});
  }
  if (e.kind !== "pop" && e.kind !== "zap" && e.kind !== "warp" && e.kind !== "wind") {
    for (let i = 0; i < Math.ceil(r * 0.5 * k); i++) {
      const a = -Math.PI / 2 + rand(-1.3, 1.3), s = rand(80, 120 + r * 4);
      ps.add({type: "debris", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.9, 1.8), size: rand(1.5, 3.4), color: dirtColors[i % dirtColors.length], gravity: 560, vr: rand(-12, 12), rot: Math.random() * 6});
    }
  }
  for (let i = 0; i < Math.ceil(r / 9 * k); i++) {
    ps.add({type: "smoke", x: e.x + rand(-r, r) * 0.4, y: e.y + rand(-r, r) * 0.3, vx: rand(-20, 20), vy: rand(-60, -15), life: rand(1.1, 2.1), size: rand(0.25, 0.45) * r, grow: r * 0.35, color: e.kind === "dirt" ? "#9a7e5c" : "#4a4650", gravity: -8, alpha: 0.55});
  }
  if (e.kind === "confetti") for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(60, 300);
    ps.add({type: "confetti", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: rand(1.2, 2.4), size: rand(3, 6), color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], gravity: 260, drag: 1.4, vr: rand(-14, 14)});
  }
}

const SHOCK_DUST = 34;          // dust puffs along the ground in a shock wave (one side)
const CROWN_PUFFS = 22;         // puffs in the ring of dust thrown up by a heavy blast

/**
 * Command. A wide ring that races out along the ground, with dust running ahead of it (the "shock" style of a blast).
 *
 * @param {Particles} ps
 * @param {{x:number, y:number, r:number}} e
 * @param {{flash:string}} colors
 */
function shockWave(ps, e, colors) {
  ps.add({type: "ring", x: e.x, y: e.y, life: 0.7, size: e.r * 3.4, color: colors.flash, add: true, alpha: 0.9});
  ps.add({type: "ring", x: e.x, y: e.y, life: 0.5, size: e.r * 2.2, color: "#ffffff", add: true, alpha: 0.7});
  for (const dir of [-1, 1]) for (let i = 0; i < SHOCK_DUST; i++) {
    const f = i / SHOCK_DUST;
    ps.add({type: "smoke", x: e.x + dir * f * e.r * 0.3, y: e.y + rand(-4, 4), vx: dir * (120 + f * e.r * 3.4), vy: rand(-30, -8), life: rand(0.5, 1.1), size: 5 + f * 5, grow: 26, color: "#c8b898", alpha: 0.45, drag: 1.6});
  }
}

/**
 * Command. A crown of dust thrown up and out, plus a column of smoke (the "crown" style of a heavy blast).
 *
 * @param {Particles} ps
 * @param {{x:number, y:number, r:number}} e
 * @param {string[]} dirtColors
 */
function dustCrown(ps, e, dirtColors) {
  for (let i = 0; i < CROWN_PUFFS; i++) {
    const a = -Math.PI / 2 + (i / (CROWN_PUFFS - 1) - 0.5) * Math.PI * 0.95, s = e.r * rand(2.2, 3.6);
    ps.add({type: "smoke", x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.9, 1.6), size: e.r * 0.12, grow: e.r * 0.3, color: dirtColors[i % dirtColors.length], alpha: 0.6, gravity: 140, drag: 1.2});
  }
  ps.add({type: "ring", x: e.x, y: e.y, life: 0.9, size: e.r * 2.8, color: "#ffffff", add: true, alpha: 0.6});
}

/**
 * Command. One puff of a projectile's trail.
 *
 * @param {Particles} ps
 * @param {{x:number, y:number, trail:string, color:string}} p - the projectile
 */
export function spawnTrail(ps, p) {
  switch (p.trail) {
    case "smoke": ps.add({type: "smoke", x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-12, 4), life: rand(0.5, 0.9), size: 3, grow: 7, color: "#8d8a93", alpha: 0.5}); break;
    case "fire": ps.add({type: "glow", x: p.x, y: p.y, vx: rand(-15, 15), vy: rand(-25, 5), life: rand(0.25, 0.5), size: rand(3, 5), grow: -5, color: "#ff8a2a", add: true}); break;
    case "spark": ps.add({type: "spark", x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40), life: rand(0.2, 0.4), size: 1.5, color: p.color, add: true}); break;
    case "rainbow": ps.add({type: "glow", x: p.x, y: p.y, life: 0.5, size: 4, grow: -4, color: `#${["ff5a5a", "ffb03a", "ffe65a", "5aff7a", "5ac8ff", "b07aff"][Math.floor(Math.random() * 6)]}`, add: true}); break;
    case "bubble": ps.add({type: "ring", x: p.x, y: p.y, vy: -20, life: 0.6, size: 7, color: "#bfeaff", add: true, alpha: 0.7}); break;
    case "snow": ps.add({type: "flake", x: p.x, y: p.y, vx: rand(-15, 15), vy: rand(-10, 20), life: 0.7, size: 1.4, color: "#ffffff"}); break;
    case "confetti": ps.add({type: "confetti", x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-30, 10), life: 0.9, size: 4, color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)], gravity: 120, vr: rand(-12, 12)}); break;
    case "streak": break;  // drawn by the renderer as a line through the shell's last positions
    case "ember": ps.add({type: "glow", x: p.x, y: p.y, vx: rand(-25, 25), vy: rand(-60, -10), life: rand(0.4, 0.8), size: rand(2, 4), grow: -3, color: "#ff7a2a", add: true, gravity: -30}); break;
    case "dust": ps.add({type: "smoke", x: p.x, y: p.y, vx: rand(-25, 25), vy: rand(-40, -5), life: rand(0.6, 1.1), size: 4, grow: 14, color: "#b89c78", alpha: 0.5}); break;
    case "goo": ps.add({type: "flake", x: p.x, y: p.y, vx: rand(-10, 10), vy: rand(0, 25), life: 0.6, size: 2.2, color: "#ff7ac0", gravity: 200}); break;
    case "acid": ps.add({type: "flake", x: p.x, y: p.y, vx: rand(-14, 14), vy: rand(0, 30), life: 0.6, size: 1.8, color: "#9cff6a", gravity: 220}); break;
    case "frost": ps.add({type: "flake", x: p.x, y: p.y, vx: rand(-25, 25), vy: rand(-15, 25), life: 0.8, size: 1.6, color: "#d8f4ff", gravity: 60}); ps.add({type: "glow", x: p.x, y: p.y, life: 0.3, size: 3, color: "#8fd8ff", add: true}); break;
    case "bee": ps.add({type: "spark", x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-30, 30), life: rand(0.2, 0.4), size: 1.4, color: "#ffd23a", add: true}); break;
    case "none": break;
    default:
      if (!warnedTrails.has(p.trail)) { warnedTrails.add(p.trail); console.warn("Unknown trail style: " + p.trail); }
  }
}

