/*
  Draws a table with the 2-D canvas: a cached painted background, walls and posts with metal bevels, lit inserts with glow,
  animated bumpers, slingshots, targets, spinners, flippers, ramps with cast shadows, balls with height and a light trail,
  and a vignette. The 2.5D tilt of the playfield is a CSS perspective on the canvas (done by the view), not drawn here.
  Everything is in table units; the caller sets the context transform (table -> pixels) before calling draw().
*/
import {paintBackground, mix, rgba} from "./art.js";
import {TAU, DEG, lerp, clamp, smoothPath} from "./geom.js";

const BACKGROUND_SCALE = 1.6;           // the cached background is painted at this many pixels per unit; it is soft art, so no more is needed
const BALL_SPRITE_PX = 96;              // the ball sprite is drawn once at this size, then scaled
const TRAIL_LENGTH = 14;
const TRAIL_MIN_SPEED = 500;            // u/s: slower balls leave no trail
const WIRE_SHADOW_WIDTH = 5;             // a wire rail's cast shadow, in table units (the rail itself is 2.4 wide)
const SHADOW_OFFSET = [3.2, 5.2];       // a ball's shadow offset on the playfield (light from the top left)
const RAMP_SHADOW = [10, 16];
const HIT_FLASH_SECONDS = 0.16;
const BLINK_SLOW_HZ = 2.2, BLINK_FAST_HZ = 7, PULSE_HZ = 0.9;

/**
 * Pure function. Brightness 0..1 of a light in a given state at time t.
 * @example lightLevel("on", 0) // 1
 * @example lightLevel("off", 3) // 0
 * @example lightLevel("blink", 0.1) // 1
 * @example lightLevel("blink", 0.3) // 0
 */
export function lightLevel(state, t) {
  switch (state) {
    case "on": return 1;
    case "blink": return Math.floor(t * BLINK_SLOW_HZ * 2) % 2 === 0 ? 1 : 0;
    case "fast": return Math.floor(t * BLINK_FAST_HZ * 2) % 2 === 0 ? 1 : 0;
    case "pulse": return 0.55 + 0.45 * Math.sin(t * TAU * PULSE_HZ);
    default: return 0;
  }
}

/** Command. Adds the path of an insert shape (centred on 0, 0, size = radius) to ctx. */
function shapePath(ctx, shape, r) {
  ctx.beginPath();
  if (shape === "circle") ctx.arc(0, 0, r, 0, TAU);
  else if (shape === "diamond") { ctx.moveTo(0, -r * 1.25); ctx.lineTo(r, 0); ctx.lineTo(0, r * 1.25); ctx.lineTo(-r, 0); ctx.closePath(); }
  else if (shape === "arrow") { ctx.moveTo(0, -r * 1.3); ctx.lineTo(r * 1.05, r * 0.2); ctx.lineTo(r * 0.4, r * 0.2); ctx.lineTo(r * 0.4, r * 1.2); ctx.lineTo(-r * 0.4, r * 1.2); ctx.lineTo(-r * 0.4, r * 0.2); ctx.lineTo(-r * 1.05, r * 0.2); ctx.closePath(); }
  else if (shape === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * 0.5 : r * 1.2; ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); } ctx.closePath(); }
  else if (shape === "rect") ctx.roundRect(-r * 1.4, -r * 0.7, r * 2.8, r * 1.4, r * 0.3);
  else ctx.arc(0, 0, r, 0, TAU);
}

/** Command. A soft additive glow. */
function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

/** Command. Draws a polyline path (no stroke). */
function polyPath(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** Pure function. Points of a wall as drawn (smoothed or closed as the part says). */
const wallPoints = part => part.flat ?? (part.smooth ? smoothPath(part.pts, part.closed) : (part.closed ? [...part.pts, part.pts[0]] : part.pts));

/** Command. The ball picture, painted once. */
function makeBallSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = BALL_SPRITE_PX;
  const c = canvas.getContext("2d");
  const m = BALL_SPRITE_PX / 2;
  const body = c.createRadialGradient(m * 0.7, m * 0.62, m * 0.05, m, m, m);
  body.addColorStop(0, "#ffffff"); body.addColorStop(0.18, "#e9eef6"); body.addColorStop(0.55, "#8d97a8"); body.addColorStop(0.9, "#3b4252"); body.addColorStop(1, "#1d212b");
  c.fillStyle = body; c.beginPath(); c.arc(m, m, m - 1, 0, TAU); c.fill();
  c.fillStyle = "rgba(120,170,255,0.35)"; c.beginPath(); c.ellipse(m * 1.05, m * 1.5, m * 0.55, m * 0.22, 0, 0, TAU); c.fill();
  c.fillStyle = "rgba(255,255,255,0.95)"; c.beginPath(); c.ellipse(m * 0.68, m * 0.55, m * 0.2, m * 0.12, -0.7, 0, TAU); c.fill();
  return canvas;
}

export class TableRenderer {
  /**
   * Command. Makes a renderer for one table's world.
   * @param {import("./physics.js").World} world
   * @param {{live?: boolean}} [options]  live: draw everything every frame (the editor); default caches the static parts
   */
  constructor(world, {live = false} = {}) {
    this.world = world;
    this.table = world.table;
    this.live = live;
    this.ballSprite = makeBallSprite();
    this.background = null;
    this.cache = null;
    this.cacheKey = "";
    this.trails = new Map();
    this.buildBackground();
  }

  /** Command. Paints the cached background bitmap. */
  buildBackground() {
    const {width, height, theme} = this.table;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * BACKGROUND_SCALE); canvas.height = Math.ceil(height * BACKGROUND_SCALE);
    const ctx = canvas.getContext("2d");
    ctx.scale(BACKGROUND_SCALE, BACKGROUND_SCALE);
    paintBackground(ctx, theme, width, height);
    this.background = canvas;
  }

  /** Command. Re-reads a changed table (the editor calls this after each edit). */
  setWorld(world) {
    const patternChanged = JSON.stringify(world.table.theme) !== JSON.stringify(this.table.theme) || world.table.width !== this.table.width || world.table.height !== this.table.height;
    this.world = world;
    this.table = world.table;
    this.cacheKey = "";
    if (patternChanged) this.buildBackground();
  }

  /**
   * Command. Draws one frame. The context must already map table units to pixels.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{lights: Map<string,string>, time: number, scale: number, particles?: object, floaters?: object[], shake?: number[], attract?: boolean, tilted?: boolean, lightOverride?: (id: string) => string}} frame
   */
  draw(ctx, frame) {
    const {width, height} = this.table;
    ctx.save();
    if (frame.shake) ctx.translate(frame.shake[0], frame.shake[1]);
    ctx.drawImage(this.background, 0, 0, width, height);
    this.drawStatic(ctx, frame);
    this.drawLights(ctx, frame, false);
    this.drawDynamic(ctx, frame);
    this.drawBalls(ctx, frame, 0);
    this.drawRamps(ctx, frame);
    this.drawBalls(ctx, frame, 1);
    this.drawLights(ctx, frame, true);
    frame.particles?.draw(ctx);
    this.drawFloaters(ctx, frame.floaters ?? []);
    this.drawVignette(ctx, frame);
    ctx.restore();
  }

  // ---- Static parts ----------------------------------------------------------------------------------------------

  /** Command. Decor, wall shadows, walls, posts, insert bases and ramp shadows. */
  drawStatic(ctx, frame) {
    const table = this.table;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    this.drawLaneShade(ctx);
    for (const part of table.parts) if (part.type === "decor") this.drawDecor(ctx, part);
    for (const part of table.parts) if (part.type === "ramp") this.drawRampShadow(ctx, part);
    const walls = table.parts.filter(part => part.type === "wall" && part.visible);
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 9;
    for (const part of walls) { ctx.save(); ctx.translate(2.5, 4); polyPath(ctx, wallPoints(part)); ctx.stroke(); ctx.restore(); }
    for (const part of walls) this.drawWall(ctx, part);
    for (const part of table.parts) if (part.type === "post") this.drawPost(ctx, part);
    for (const part of table.parts) if (part.type === "gate") this.drawGate(ctx, part);
    for (const part of table.parts) if (part.type === "magnet") this.drawMagnet(ctx, part, frame.time);
    for (const part of table.parts) if (part.type === "saucer") this.drawSaucer(ctx, part, frame.time);
    for (const part of table.parts) if (part.type === "rollover") this.drawRollover(ctx, part, frame.time);
  }

  /** Command. A darker channel behind the plunger lane. */
  drawLaneShade(ctx) {
    const plunger = this.table.parts.find(part => part.type === "plunger");
    if (!plunger) return;
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(plunger.x - 21, 214, 42, this.table.height - 214);
  }

  /** Command. A wall as a bevelled rail. */
  drawWall(ctx, part) {
    const theme = this.table.theme;
    const pts = wallPoints(part);
    const rubber = part.style === "rubber", wood = part.style === "wood", glass = part.style === "glass";
    const body = rubber ? mix(theme.accent2, "#000000", 0.25) : wood ? "#8a5a35" : glass ? rgba(theme.accent, 0.5) : mix(theme.wall, "#000000", 0.45);
    const edge = rubber ? mix(theme.accent2, "#ffffff", 0.2) : wood ? "#c08a5a" : glass ? "#ffffff" : theme.wall;
    ctx.strokeStyle = body; ctx.lineWidth = rubber ? 9 : 7; polyPath(ctx, pts); ctx.stroke();
    ctx.strokeStyle = edge; ctx.lineWidth = rubber ? 6 : 3.6; polyPath(ctx, pts); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1.2;
    ctx.save(); ctx.translate(-0.8, -0.9); polyPath(ctx, pts); ctx.stroke(); ctx.restore();
  }

  /** Command. A post: a rubber or metal peg. */
  drawPost(ctx, part) {
    const theme = this.table.theme;
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.arc(part.x + 2.4, part.y + 3.6, part.r, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(part.x - part.r * 0.35, part.y - part.r * 0.4, 1, part.x, part.y, part.r);
    g.addColorStop(0, mix(theme.accent2, "#ffffff", 0.55)); g.addColorStop(1, mix(theme.accent2, "#000000", 0.5));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(part.x, part.y, part.r, 0, TAU); ctx.fill();
  }

  /** Command. A one-way gate: a thin wire with a hinge dot. */
  drawGate(ctx, part) {
    ctx.strokeStyle = "rgba(220,230,255,0.8)"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(part.a[0], part.a[1]); ctx.lineTo(part.b[0], part.b[1]); ctx.stroke();
    ctx.fillStyle = "#cfd8ea"; ctx.beginPath(); ctx.arc(part.a[0], part.a[1], 3, 0, TAU); ctx.fill();
  }

  /** Command. A magnet: a dark plate and, while on, a pulsing ring. */
  drawMagnet(ctx, part, t) {
    const state = this.world.state.get(part.id);
    ctx.fillStyle = "rgba(10,12,20,0.6)"; ctx.beginPath(); ctx.arc(part.x, part.y, 15, 0, TAU); ctx.fill();
    ctx.strokeStyle = state?.on ? this.table.theme.accent : "rgba(180,190,210,0.5)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(part.x, part.y, 11, 0.4, Math.PI * 2 - 0.4); ctx.stroke();
    if (state?.on) {
      const pulse = (t * 1.5) % 1;
      ctx.strokeStyle = rgba(this.table.theme.accent, 0.5 * (1 - pulse)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(part.x, part.y, 15 + pulse * (part.r - 15), 0, TAU); ctx.stroke();
    }
  }

  /** Command. A saucer: a dark hole with a metal rim. */
  drawSaucer(ctx, part, t) {
    const hit = clamp(1 - (this.world.time - (this.world.state.get(part.id)?.hit ?? -9)) / HIT_FLASH_SECONDS, 0, 1);
    const g = ctx.createRadialGradient(part.x, part.y, part.r * 0.2, part.x, part.y, part.r);
    g.addColorStop(0, "#000000"); g.addColorStop(0.8, "#10131c"); g.addColorStop(1, "#2a3040");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(part.x, part.y, part.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = hit > 0 ? this.table.theme.accent : this.table.theme.wall; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(part.x, part.y, part.r, 0, TAU); ctx.stroke();
    const a = part.angle * DEG;
    ctx.fillStyle = this.table.theme.accent2;
    ctx.beginPath(); ctx.moveTo(part.x + Math.cos(a) * (part.r + 9), part.y + Math.sin(a) * (part.r + 9));
    ctx.lineTo(part.x + Math.cos(a + 2.5) * (part.r + 2), part.y + Math.sin(a + 2.5) * (part.r + 2)); ctx.lineTo(part.x + Math.cos(a - 2.5) * (part.r + 2), part.y + Math.sin(a - 2.5) * (part.r + 2)); ctx.fill();
  }

  /** Command. A rollover: a slot in the playfield that flashes. */
  drawRollover(ctx, part) {
    const hit = clamp(1 - (this.world.time - (this.world.state.get(part.id)?.hit ?? -9)) / HIT_FLASH_SECONDS, 0, 1);
    ctx.strokeStyle = mix(this.table.theme.wall, "#000000", 0.2); ctx.lineWidth = 2;
    ctx.fillStyle = hit > 0 ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.5)";
    ctx.beginPath(); ctx.ellipse(part.x, part.y, part.r * 0.55, part.r * 1.05, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }

  /** Command. Painted decoration: text, a circle, a box or a polygon. */
  drawDecor(ctx, part) {
    ctx.save();
    ctx.translate(part.x, part.y); ctx.rotate(part.rotate * DEG); ctx.globalAlpha = part.alpha;
    ctx.fillStyle = ctx.strokeStyle = part.color;
    if (part.kind === "text") {
      ctx.font = `${part.size}px "Futura PT Medium", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(part.text, 0, 0);
    } else if (part.kind === "circle") {
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, part.r, 0, TAU); part.fill ? ctx.fill() : ctx.stroke();
    } else if (part.kind === "box") {
      ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-part.w / 2, -part.h / 2, part.w, part.h, 8); part.fill ? ctx.fill() : ctx.stroke();
    } else if (part.kind === "poly" && part.pts.length > 1) {
      ctx.translate(-part.x, -part.y); ctx.lineWidth = 3; polyPath(ctx, part.pts); ctx.closePath(); part.fill ? ctx.fill() : ctx.stroke();
    }
    ctx.restore();
  }

  // ---- Lights ----------------------------------------------------------------------------------------------------

  /**
   * Command. Inserts. `glowPass` false draws the lens (dim or bright); true adds the additive glow over everything.
   */
  drawLights(ctx, frame, glowPass) {
    for (const part of this.table.parts) {
      if (part.type !== "light") continue;
      const state = frame.lightOverride ? frame.lightOverride(part.id) : frame.attract ? "blink" : (frame.lights.get(part.id) ?? "off");
      const level = frame.attract ? lightLevel("blink", frame.time + part.x * 0.004 + part.y * 0.006) : lightLevel(state, frame.time);
      if (glowPass) { if (level > 0) { ctx.globalCompositeOperation = "lighter"; glow(ctx, part.x, part.y, part.size * 3.1, part.color, 0.5 * level); ctx.globalCompositeOperation = "source-over"; } continue; }
      ctx.save();
      ctx.translate(part.x, part.y); ctx.rotate(part.rotate * DEG);
      shapePath(ctx, part.shape, part.size);
      ctx.fillStyle = level > 0 ? mix(part.color, "#ffffff", 0.45 * level) : mix(part.color, "#000000", 0.78);
      ctx.fill();
      ctx.strokeStyle = level > 0 ? mix(part.color, "#ffffff", 0.2) : rgba(part.color, 0.45); ctx.lineWidth = 1.6; ctx.stroke();
      if (part.text) {
        ctx.fillStyle = level > 0 ? "#1a1a1a" : rgba(part.color, 0.7);
        ctx.font = `bold ${Math.max(8, part.size * 0.95)}px "Futura PT Medium", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(part.text, 0, 1);
      }
      ctx.restore();
    }
  }

  // ---- Moving parts ----------------------------------------------------------------------------------------------

  /** Command. Slings, bumpers, targets, drops, spinners, the plunger and flippers. */
  drawDynamic(ctx, frame) {
    const table = this.table, world = this.world;
    for (const part of table.parts) {
      if (part.type === "sling") this.drawSling(ctx, part);
      else if (part.type === "drop") this.drawDrop(ctx, part);
      else if (part.type === "target") this.drawTarget(ctx, part);
      else if (part.type === "spinner") this.drawSpinner(ctx, part);
    }
    for (const part of table.parts) if (part.type === "bumper") this.drawBumper(ctx, part, frame.time);
    for (const part of table.parts) if (part.type === "plunger") this.drawPlunger(ctx, world.state.get(part.id));
    for (const flipper of world.flippers) this.drawFlipper(ctx, flipper);
  }

  /** Pure function. How recently a part was hit, 1 (now) to 0 (a flash ago). */
  hitAmount(id) {
    return clamp(1 - (this.world.time - (this.world.state.get(id)?.hit ?? -9)) / HIT_FLASH_SECONDS, 0, 1);
  }

  /** Command. A pop bumper: skirt, cap and a ring that flashes on a hit. */
  drawBumper(ctx, part) {
    const hit = this.hitAmount(part.id);
    const r = part.r * (1 + 0.08 * hit);
    ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.beginPath(); ctx.ellipse(part.x + 4, part.y + 7, r, r * 0.95, 0, 0, TAU); ctx.fill();
    const skirt = ctx.createRadialGradient(part.x - r * 0.3, part.y - r * 0.35, r * 0.1, part.x, part.y, r);
    skirt.addColorStop(0, "#f4f6fb"); skirt.addColorStop(1, "#7b8497");
    ctx.fillStyle = skirt; ctx.beginPath(); ctx.arc(part.x, part.y, r, 0, TAU); ctx.fill();
    const cap = ctx.createRadialGradient(part.x - r * 0.25, part.y - r * 0.3, 1, part.x, part.y, r * 0.78);
    cap.addColorStop(0, mix(part.color, "#ffffff", 0.55 + 0.35 * hit)); cap.addColorStop(1, mix(part.color, "#000000", 0.4 - 0.3 * hit));
    ctx.fillStyle = cap; ctx.beginPath(); ctx.arc(part.x, part.y, r * 0.76, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba("#ffffff", 0.35 + 0.5 * hit); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(part.x, part.y, r * 0.58, 0, TAU); ctx.stroke();
    if (hit > 0) { ctx.globalCompositeOperation = "lighter"; glow(ctx, part.x, part.y, r * 2.4, part.color, 0.7 * hit); ctx.globalCompositeOperation = "source-over"; }
  }

  /** Command. A slingshot: a body behind its rubber face; the face pushes in when hit. */
  drawSling(ctx, part) {
    const [a, b] = [part.a, part.b];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n = [-(b[1] - a[1]) / len * part.side, (b[0] - a[0]) / len * part.side];  // toward the ball side
    const hit = this.hitAmount(part.id);
    const push = hit * 5;
    const front = [[a[0] - n[0] * push, a[1] - n[1] * push], [b[0] - n[0] * push, b[1] - n[1] * push]];
    const back = [[a[0] - n[0] * part.depth, a[1] - n[1] * part.depth], [b[0] - n[0] * part.depth, b[1] - n[1] * part.depth]];
    const color = this.table.theme.accent2;
    ctx.fillStyle = "rgba(0,0,0,0.4)"; polyPath(ctx, [...front, ...back.reverse()].map(([x, y]) => [x + 3, y + 5])); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(front[0][0], front[0][1], front[0][0] - n[0] * part.depth, front[0][1] - n[1] * part.depth);
    g.addColorStop(0, mix(color, "#ffffff", 0.15 + 0.5 * hit)); g.addColorStop(1, mix(color, "#000000", 0.5));
    ctx.fillStyle = g; polyPath(ctx, [...front, ...back]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hit > 0 ? "#ffffff" : mix(color, "#ffffff", 0.6); ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(front[0][0], front[0][1]); ctx.lineTo(front[1][0], front[1][1]); ctx.stroke();
  }

  /** Command. A stand-up target: a plate that flashes when hit. */
  drawTarget(ctx, part) {
    const hit = this.hitAmount(part.id);
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(part.a[0] + 2, part.a[1] + 3); ctx.lineTo(part.b[0] + 2, part.b[1] + 3); ctx.stroke();
    ctx.strokeStyle = mix(part.color, "#000000", 0.5); ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(part.a[0], part.a[1]); ctx.lineTo(part.b[0], part.b[1]); ctx.stroke();
    ctx.strokeStyle = mix(part.color, "#ffffff", 0.7 * hit); ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(part.a[0], part.a[1]); ctx.lineTo(part.b[0], part.b[1]); ctx.stroke();
    ctx.lineCap = "round";
    if (hit > 0) { ctx.globalCompositeOperation = "lighter"; glow(ctx, (part.a[0] + part.b[0]) / 2, (part.a[1] + part.b[1]) / 2, 36, part.color, 0.6 * hit); ctx.globalCompositeOperation = "source-over"; }
  }

  /** Command. A drop target: a plate that sinks into the playfield when hit. */
  drawDrop(ctx, part) {
    const state = this.world.state.get(part.id);
    state.pos = lerp(state.pos, state.down ? 1 : 0, 0.3);
    const height = 1 - 0.8 * state.pos;
    const [a, b] = [part.a, part.b];
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 11 * height + 1;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = mix(part.color, "#000000", 0.3 + 0.4 * state.pos); ctx.lineWidth = 9 * height + 1;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    if (!state.down) { ctx.strokeStyle = mix(part.color, "#ffffff", 0.55); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    ctx.lineCap = "round";
  }

  /** Command. A spinner: a plate turning about its axis, seen from above. */
  drawSpinner(ctx, part) {
    const spinner = this.world.state.get(part.id);
    const a = part.angle * DEG;
    const ax = Math.cos(a), ay = Math.sin(a);
    const half = part.length / 2;
    const across = 9 * Math.abs(Math.sin(spinner.phase)) + 1.2;
    ctx.strokeStyle = "#aab4c8"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(part.x - ax * (half + 4), part.y - ay * (half + 4)); ctx.lineTo(part.x + ax * (half + 4), part.y + ay * (half + 4)); ctx.stroke();
    const nx = -ay * across, ny = ax * across;
    const g = ctx.createLinearGradient(part.x - nx, part.y - ny, part.x + nx, part.y + ny);
    g.addColorStop(0, "#f2f5fb"); g.addColorStop(1, mix(this.table.theme.accent, "#ffffff", 0.2));
    ctx.fillStyle = g;
    polyPath(ctx, [[part.x - ax * half - nx, part.y - ay * half - ny], [part.x + ax * half - nx, part.y + ay * half - ny], [part.x + ax * half + nx, part.y + ay * half + ny], [part.x - ax * half + nx, part.y - ay * half + ny]]);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#6f7a90";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(part.x + ax * (half + 4) * s, part.y + ay * (half + 4) * s, 3.4, 0, TAU); ctx.fill(); }
  }

  /** Command. The plunger: spring, rod and knob. */
  drawPlunger(ctx, plunger) {
    const x = plunger.x, top = plunger.tip + 2, bottom = plunger.y + plunger.travel + 28;
    ctx.strokeStyle = "#c6ccd8"; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = top, i = 0; y < bottom; y += 4, i++) ctx.lineTo(x + (i % 2 ? 9 : -9), y);
    ctx.stroke();
    const g = ctx.createLinearGradient(x - 13, 0, x + 13, 0);
    g.addColorStop(0, "#7f889a"); g.addColorStop(0.5, "#f2f5fb"); g.addColorStop(1, "#7f889a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 13, plunger.tip - 1, 26, 8, 3); ctx.fill();
  }

  /** Command. A flipper at its current angle. */
  drawFlipper(ctx, f) {
    const color = this.table.theme.accent2;
    const c = Math.cos(f.theta), s = Math.sin(f.theta);
    const tip = [f.x + c * f.length, f.y + s * f.length];
    const nrm = [-s, c];
    const hull = [[f.x + nrm[0] * f.rb, f.y + nrm[1] * f.rb], [tip[0] + nrm[0] * f.rt, tip[1] + nrm[1] * f.rt], [tip[0] - nrm[0] * f.rt, tip[1] - nrm[1] * f.rt], [f.x - nrm[0] * f.rb, f.y - nrm[1] * f.rb]];
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.save(); ctx.translate(3, 5);
    polyPath(ctx, hull); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(f.x, f.y, f.rb, 0, TAU); ctx.arc(tip[0], tip[1], f.rt, 0, TAU); ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(f.x + nrm[0] * f.rb, f.y + nrm[1] * f.rb, f.x - nrm[0] * f.rb, f.y - nrm[1] * f.rb);
    g.addColorStop(0, mix(color, "#000000", 0.45)); g.addColorStop(0.45, mix(color, "#ffffff", 0.4)); g.addColorStop(1, mix(color, "#000000", 0.15));
    ctx.fillStyle = g;
    polyPath(ctx, hull); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(f.x, f.y, f.rb, 0, TAU); ctx.arc(tip[0], tip[1], f.rt, 0, TAU); ctx.fill();
    ctx.fillStyle = "#e9edf6"; ctx.beginPath(); ctx.arc(f.x, f.y, f.rb * 0.45, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(f.x - nrm[0] * f.rb * 0.4 + c * f.rb, f.y - nrm[1] * f.rb * 0.4 + s * f.rb); ctx.lineTo(tip[0] - nrm[0] * f.rt * 0.4, tip[1] - nrm[1] * f.rt * 0.4); ctx.stroke();
  }

  // ---- Ramps -----------------------------------------------------------------------------------------------------

  /** Command. A ramp's cast shadow on the playfield (drawn under everything that moves). */
  drawRampShadow(ctx, part) {
    const ramp = this.world.ramps.find(each => each.part === part);
    if (!ramp) return;
    ctx.save(); ctx.translate(RAMP_SHADOW[0], RAMP_SHADOW[1]);
    if (part.wire) {  // a habitrail is two rails over open air: each rail casts a thin line, the space between them stays lit
      ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = WIRE_SHADOW_WIDTH;
      for (const rail of [ramp.left, ramp.right]) { polyPath(ctx, rail); ctx.stroke(); }
    } else {
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      polyPath(ctx, [...ramp.left, ...[...ramp.right].reverse()]); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /** Command. All ramps above the balls on the playfield. */
  drawRamps(ctx) {
    for (const ramp of this.world.ramps) {
      const part = ramp.part;
      const body = [...ramp.left, ...[...ramp.right].reverse()];
      if (!part.wire) {
        const g = ctx.createLinearGradient(ramp.centre[0][0], ramp.centre[0][1], ramp.centre.at(-1)[0], ramp.centre.at(-1)[1]);
        g.addColorStop(0, rgba(part.color, 0.2)); g.addColorStop(0.5, rgba(part.color, 0.5)); g.addColorStop(1, rgba(part.color, 0.3));
        ctx.fillStyle = g; polyPath(ctx, body); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba("#ffffff", 0.18); ctx.lineWidth = 1;
        ramp.centre.forEach((p, i) => { if (i % 3 === 0 && ramp.left[i] && ramp.right[i]) { ctx.beginPath(); ctx.moveTo(ramp.left[i][0], ramp.left[i][1]); ctx.lineTo(ramp.right[i][0], ramp.right[i][1]); ctx.stroke(); } });
      }
      for (const rail of [ramp.left, ramp.right]) {
        ctx.strokeStyle = part.wire ? "rgba(0,0,0,0.35)" : mix(this.table.theme.wall, "#000000", 0.4); ctx.lineWidth = part.wire ? 4.5 : 6; polyPath(ctx, rail); ctx.stroke();
        ctx.strokeStyle = part.wire ? "#dfe6f5" : this.table.theme.wall; ctx.lineWidth = part.wire ? 2.4 : 3; polyPath(ctx, rail); ctx.stroke();
      }
    }
  }

  // ---- Balls, trail, floaters, vignette -------------------------------------------------------------------------

  /** Command. Balls of one layer, with shadow, height and a light trail. */
  drawBalls(ctx, frame, layer) {
    const r = this.world.r;
    for (const ball of this.world.balls) {
      if ((ball.layer === 1 ? 1 : 0) !== layer) continue;
      const z = ball.z;
      const lift = 1 + z * 0.012;
      if (!ball.held) this.drawTrail(ctx, ball);
      ctx.fillStyle = `rgba(0,0,0,${0.38 - z * 0.003})`;
      ctx.beginPath(); ctx.ellipse(ball.x + SHADOW_OFFSET[0] + z * 0.45, ball.y + SHADOW_OFFSET[1] + z * 0.8, r * lift, r * 0.92 * lift, 0, 0, TAU); ctx.fill();
      const size = r * 2 * lift * (ball.held ? 0.78 : 1);
      if (ball.held) ctx.globalAlpha = 0.85;
      ctx.drawImage(this.ballSprite, ball.x - size / 2, ball.y - size / 2 - z * 0.25, size, size);
      ctx.globalAlpha = 1;
      if (!ball.held) { ctx.globalCompositeOperation = "lighter"; glow(ctx, ball.x, ball.y, r * 4, "#9cb8ff", 0.11); ctx.globalCompositeOperation = "source-over"; }
    }
  }

  /** Command. A fading line behind a fast ball. */
  drawTrail(ctx, ball) {
    let trail = this.trails.get(ball.id);
    if (!trail) { trail = []; this.trails.set(ball.id, trail); }
    trail.push([ball.x, ball.y]);
    if (trail.length > TRAIL_LENGTH) trail.shift();
    if (Math.hypot(ball.vx, ball.vy) < TRAIL_MIN_SPEED || trail.length < 2) return;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = `rgba(150,190,255,${0.25 * k})`; ctx.lineWidth = this.world.r * 1.6 * k;
      ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  /** Command. Floating score numbers. */
  drawFloaters(ctx, floaters) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = 'bold 17px "Futura PT Medium", sans-serif';
    for (const f of floaters) {
      const k = f.age / 1.1;
      ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillText(f.text, f.x + 1, f.y - k * 40 + 1);
      ctx.fillStyle = "#fff6c8"; ctx.fillText(f.text, f.x, f.y - k * 40);
    }
    ctx.globalAlpha = 1;
  }

  /** Command. Darkens the edges; a tilted table goes dim. */
  drawVignette(ctx, frame) {
    const {width, height} = this.table;
    const g = ctx.createRadialGradient(width / 2, height * 0.5, height * 0.25, width / 2, height * 0.5, height * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${frame.tilted ? 0.7 : 0.38})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
    if (frame.tilted) { ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(0, 0, width, height); }
  }
}
