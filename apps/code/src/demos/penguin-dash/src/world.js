// The world: sky, aurora, parallax mountains, the snowy slope, crevasses, obstacles and fish.
// Everything here is generated as you go, so the run never ends.
import {GRAVITY, JUMP_SPEED} from "./player.js";
import {rand} from "./particles.js";

export const GROUND_Y = 0;            // world y of the snow surface (up is negative, like the canvas)
const SPAWN_AHEAD = 1.4;              // keep the world generated this many view-widths ahead
const START_RUNWAY = 700;             // empty snow at the start of a run, units
const LEDGE_CLEARANCE = 30;           // gap under an ice ledge: taller than a sliding penguin, shorter than a standing one
const GAP_FORGIVENESS = 6;            // you only fall if your feet are this far inside a crevasse
const FISH_SIZE = 11;
const STREAK_SPACING = 46;            // average spacing of the ice streaks that show how fast you move
const STAR_COUNT = 90;

const SKY = ["#0b1636", "#22306a", "#4c4f94", "#c98aa8", "#f6c3a6"];   // top to horizon: polar twilight
const MOUNTAIN_LAYERS = [
  // parallax: how fast the layer scrolls compared with the ground; base: share of view height where its foot sits;
  // fade: the colour its foot melts into (distant haze, then the snowfield in front)
  {parallax: 0.06, base: 0.5, height: 120, color: "#7f7fbc", fade: "#c99fb6", snow: "#d9d6f3", seed: 1.7, frequency: 0.004},
  {parallax: 0.14, base: 0.56, height: 95, color: "#5b65a6", fade: "#b9a6c8", snow: "#c8d2f2", seed: 4.2, frequency: 0.006},
  {parallax: 0.3, base: 0.62, height: 55, color: "#a9bce4", fade: "#dfe7f7", snow: "#eef3fd", seed: 8.9, frequency: 0.009},
];
const ICE = {light: "#e4f8ff", mid: "#9ddcf5", deep: "#4fa8d6", edge: "#2f7fb3"};
const SNOW = {top: "#f4f8ff", mid: "#dbe7f7", deep: "#aac0e2", streak: "#ffffff"};

/**
 * Pure function. A repeatable pseudo-random number in [0, 1) for an integer, used to place scenery details.
 *
 * @example hash(3) === hash(3) // true
 * @example hash(3)             // 0.4120...
 */
export function hash(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. Mountain ridge height in [0, 1] at x: a sum of sharpened sine waves, so the peaks come out pointed.
 *
 * @example ridge(0, 1.7, 0.004) // 0.31...
 */
export function ridge(x, seed, frequency) {
  const peak = (f, p) => (1 - Math.abs(Math.sin(x * f + p))) ** 2;
  return 0.55 * peak(frequency, seed) + 0.3 * peak(frequency * 2.3, seed * 1.9) + 0.15 * peak(frequency * 5.1, seed * 3.3);
}

/**
 * Pure function. Points along a jump that starts at x0 with run speed `speed`: where to put fish so a full jump eats them all.
 *
 * @example jumpArc(0, 300, 3) // [{x: 47.5, y: -82.6}, {x: 95, y: -114.4}, ...]
 */
export function jumpArc(x0, speed, count) {
  const airTime = (2 * JUMP_SPEED) / GRAVITY;
  return Array.from({length: count}, (_, i) => {
    const t = (airTime * (i + 1)) / (count + 1);
    return {x: x0 + speed * t, y: GROUND_Y - (JUMP_SPEED * t - (GRAVITY * t * t) / 2)};
  });
}

export class World {
  /** Command. Creates an empty world with fixed stars. */
  constructor() {
    this.stars = Array.from({length: STAR_COUNT}, (_, i) => ({x: hash(i), y: hash(i + 500) ** 1.6 * 0.55, r: 0.4 + hash(i + 900) * 1.1}));
    this.reset(0);
  }

  /** Command. Clears obstacles, crevasses and fish; the next ones start after a runway. */
  reset(x) {
    this.obstacles = [];
    this.gaps = [];
    this.fish = [];
    this.nextSpawn = x + START_RUNWAY;
  }

  /** Query. Is there solid snow under world x? */
  supported(x) {
    return !this.gaps.some((g) => x > g.x + GAP_FORGIVENESS && x < g.x + g.w - GAP_FORGIVENESS);
  }

  /** Query. The crevasse under world x, if any. */
  gapAt(x) {
    return this.gaps.find((g) => x > g.x && x < g.x + g.w);
  }

  /**
   * Command. Generates new stretches of slope ahead and forgets the ones behind.
   *
   * @param {number} camX - World x at the left edge of the view
   * @param {number} viewWidth - View width in units
   * @param {number} speed - Run speed, units/s (spacing grows with speed so there is always time to react)
   * @param {number} difficulty - 0 at the start of a run, 1 once it is as hard as it gets
   * @param {boolean} spawn - false on the title screen: scenery only
   */
  update(camX, viewWidth, speed, difficulty, spawn) {
    const behind = camX - viewWidth;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > behind);
    this.gaps = this.gaps.filter((g) => g.x + g.w > behind);
    this.fish = this.fish.filter((f) => f.x > behind && !f.gone);
    if (!spawn) {
      this.nextSpawn = Math.max(this.nextSpawn, camX + viewWidth * SPAWN_AHEAD);
      return;
    }
    while (this.nextSpawn < camX + viewWidth * SPAWN_AHEAD) {
      const length = this.spawnPattern(this.nextSpawn, speed, difficulty);
      const reaction = speed * rand(0.75, 1.5) * (1 - 0.35 * difficulty);   // seconds of warning, shrinking as you improve
      this.nextSpawn += length + reaction + 90;
    }
  }

  /**
   * Command. Places one random pattern of obstacles and fish starting at x.
   *
   * @returns {number} how much slope the pattern used, in units
   */
  spawnPattern(x, speed, difficulty) {
    const block = (bx, h) => this.obstacles.push({type: "block", x: bx, w: rand(30, 38), h});
    const arc = (x0, n) => this.fish.push(...jumpArc(x0, speed, n).map((p) => ({...p, phase: rand(0, 6)})));
    const line = (x0, n, y) => {
      for (let i = 0; i < n; i++) this.fish.push({x: x0 + i * 32, y, phase: i * 0.6});
    };
    const takeoff = speed * 0.28;   // jump this far before an obstacle to land well past it

    const patterns = [
      {weight: 3, run: () => { block(x, rand(28, 40)); arc(x - takeoff, 5); return 40; }},
      {weight: 2, run: () => { this.obstacles.push({type: "rock", x, w: rand(40, 52), h: rand(22, 30)}); return 52; }},
      {weight: 2, run: () => { line(x, 6, GROUND_Y - 16); return 190; }},
      {weight: 1 + 2 * difficulty, run: () => {
        const w = rand(70, 100) + speed * 0.12 * difficulty;
        this.gaps.push({x, w});
        arc(x + w / 2 - speed * 0.33, 5);
        return w;
      }},
      {weight: 1 + 2 * difficulty, run: () => {
        const w = rand(70, 130);
        this.obstacles.push({type: "ledge", x, w, h: LEDGE_CLEARANCE});
        line(x + 6, Math.floor(w / 32) + 1, GROUND_Y - 12);
        return w;
      }},
      {weight: 3 * difficulty, run: () => {
        block(x, rand(30, 40));
        block(x + 70, rand(30, 46));
        arc(x - takeoff + 35, 6);
        return 110;
      }},
      {weight: 2 * difficulty, run: () => {
        block(x, rand(28, 36));
        const lx = x + speed * 0.9;
        this.obstacles.push({type: "ledge", x: lx, w: rand(60, 90), h: LEDGE_CLEARANCE});
        return lx - x + 90;
      }},
    ];
    let pick = rand(0, patterns.reduce((s, p) => s + p.weight, 0));
    for (const p of patterns) {
      pick -= p.weight;
      if (pick <= 0) return p.run();
    }
    return patterns[0].run();
  }

  /** Query. The world-space hitbox {x, y, w, h} of an obstacle. Ledges reach up past the top of the screen. */
  static hitbox(o) {
    if (o.type === "ledge") return {x: o.x, y: GROUND_Y - 2000, w: o.w, h: 2000 - o.h};
    return {x: o.x, y: GROUND_Y - o.h, w: o.w, h: o.h};
  }

  // ---------------------------------------------------------------- drawing: screen space (behind the slope)

  /** Command. Paints the twilight sky, stars, moon and a slowly moving aurora. */
  drawSky(ctx, view, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, view.height * 0.7);
    SKY.forEach((c, i) => sky.addColorStop(i / (SKY.length - 1), c));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.width, view.height);

    ctx.fillStyle = "#ffffff";
    for (const [i, s] of this.stars.entries()) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(time * 1.3 + i) ** 2;
      ctx.fillRect(s.x * view.width, s.y * view.height, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    const moon = {x: view.width * 0.78, y: view.height * 0.16, r: 16};
    const glow = ctx.createRadialGradient(moon.x, moon.y, moon.r, moon.x, moon.y, moon.r * 5);
    glow.addColorStop(0, "rgba(255, 240, 220, 0.35)");
    glow.addColorStop(1, "rgba(255, 240, 220, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(moon.x - moon.r * 5, moon.y - moon.r * 5, moon.r * 10, moon.r * 10);
    ctx.fillStyle = "#fff4e6";
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
    ctx.fill();

    this.drawAurora(ctx, view, time);
  }

  /** Command. Two translucent ribbons of green and violet light that wave slowly. */
  drawAurora(ctx, view, time) {
    const ribbons = [
      {y: 0.12, amp: 18, thick: 46, color: "120, 255, 190", speed: 0.25, alpha: 0.32},
      {y: 0.2, amp: 14, thick: 34, color: "170, 140, 255", speed: -0.18, alpha: 0.22},
    ];
    const STEP = 8;   // units between ribbon samples
    ctx.globalCompositeOperation = "lighter";
    for (const r of ribbons) {
      const top = (x) => view.height * r.y + Math.sin(x * 0.012 + time * r.speed) * r.amp + Math.sin(x * 0.031 - time * r.speed * 2) * r.amp * 0.4;
      const grad = ctx.createLinearGradient(0, view.height * r.y - r.amp, 0, view.height * r.y + r.thick + r.amp);
      grad.addColorStop(0, `rgba(${r.color}, 0)`);
      grad.addColorStop(0.7, `rgba(${r.color}, ${r.alpha})`);
      grad.addColorStop(1, `rgba(${r.color}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let x = 0; x <= view.width + STEP; x += STEP) ctx.lineTo(x, top(x));
      for (let x = view.width + STEP; x >= 0; x -= STEP) ctx.lineTo(x, top(x) + r.thick * (0.6 + 0.4 * Math.sin(x * 0.02 + time)));
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  /** Command. Three layers of snowy mountains that scroll at different speeds (parallax). */
  drawMountains(ctx, view, scroll) {
    const STEP = 6;   // units between ridge samples
    for (const m of MOUNTAIN_LAYERS) {
      const offset = scroll * m.parallax;
      const foot = view.height * m.base;
      const y = (sx) => foot - ridge(sx + offset, m.seed, m.frequency) * m.height;
      ctx.beginPath();
      ctx.moveTo(0, view.height);
      for (let sx = 0; sx <= view.width + STEP; sx += STEP) ctx.lineTo(sx, y(sx));
      ctx.lineTo(view.width + STEP, view.height);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, foot - m.height, 0, foot + m.height * 0.5);
      fill.addColorStop(0, m.color);
      fill.addColorStop(1, m.fade);
      ctx.fillStyle = fill;
      ctx.fill();
      // snow caps: the same shape, clipped above a wavy snow line
      ctx.save();
      ctx.clip();
      ctx.fillStyle = m.snow;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let sx = 0; sx <= view.width + STEP; sx += STEP) {
        ctx.lineTo(sx, foot - m.height * (0.55 + 0.08 * Math.sin((sx + offset) * 0.05)));
      }
      ctx.lineTo(view.width + STEP, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- drawing: world space (on the slope)

  /**
   * Command. Draws the snow, crevasses and speed streaks between world x `left` and `right`.
   */
  drawGround(ctx, left, right, depth) {
    // crevasse interiors first, then the snow is drawn around them
    for (const g of this.gaps) {
      const inside = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + depth * 0.5);
      inside.addColorStop(0, ICE.deep);
      inside.addColorStop(1, "#0b1636");
      ctx.fillStyle = inside;
      ctx.fillRect(g.x, GROUND_Y, g.w, depth);
    }
    const snow = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + depth * 0.4);
    snow.addColorStop(0, SNOW.top);
    snow.addColorStop(0.15, SNOW.mid);
    snow.addColorStop(1, SNOW.deep);
    ctx.fillStyle = snow;
    let x = left;
    for (const g of [...this.gaps].sort((a, b) => a.x - b.x)) {
      if (g.x > x) ctx.fillRect(x, GROUND_Y, g.x - x, depth);
      x = Math.max(x, g.x + g.w);
    }
    if (x < right) ctx.fillRect(x, GROUND_Y, right - x, depth);

    // icy lips on crevasse edges
    ctx.fillStyle = ICE.mid;
    for (const g of this.gaps) {
      ctx.fillRect(g.x - 3, GROUND_Y, 3, 26);
      ctx.fillRect(g.x + g.w, GROUND_Y, 3, 26);
    }

    // streaks: fixed to the ground, so they rush past and show your speed
    ctx.strokeStyle = SNOW.streak;
    ctx.lineCap = "round";
    for (let i = Math.floor(left / STREAK_SPACING); i * STREAK_SPACING < right; i++) {
      const sx = i * STREAK_SPACING + hash(i) * STREAK_SPACING;
      if (!this.supported(sx) || !this.supported(sx + 30)) continue;
      const sy = GROUND_Y + 5 + hash(i + 77) * 40;
      ctx.globalAlpha = 0.35 + hash(i + 13) * 0.4;
      ctx.lineWidth = 1 + hash(i + 31) * 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 12 + hash(i + 5) * 30, sy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Command. Draws ice blocks, rocks and ice ledges. */
  drawObstacles(ctx) {
    for (const o of this.obstacles) {
      if (o.type === "block") drawIceBlock(ctx, o.x, GROUND_Y - o.h, o.w, o.h);
      else if (o.type === "rock") drawRock(ctx, o);
      else drawLedge(ctx, o);
    }
  }

  /** Command. Draws the fish that are still waiting to be caught, bobbing gently. */
  drawFish(ctx, time) {
    for (const f of this.fish) drawFishShape(ctx, f.x, f.y + Math.sin(time * 4 + f.phase) * 3, FISH_SIZE);
  }
}

/** Command. A translucent ice cube with a bright top edge and a glint. */
function drawIceBlock(ctx, x, y, w, h) {
  const fill = ctx.createLinearGradient(x, y, x + w, y + h);
  fill.addColorStop(0, ICE.light);
  fill.addColorStop(0.5, ICE.mid);
  fill.addColorStop(1, ICE.deep);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(x + 3, y + 2, w - 6, 3);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + h - 6);
  ctx.lineTo(x + w * 0.55, y + 8);
  ctx.lineTo(x + w * 0.7, y + 8);
  ctx.lineTo(x + 12, y + h - 6);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Command. A dark rock with a snow cap. */
function drawRock(ctx, o) {
  const {x, w, h} = o;
  const shape = [[0, 0], [0.08, -0.6], [0.3, -1], [0.62, -0.88], [0.85, -0.55], [1, 0]];
  ctx.fillStyle = "#3a4158";
  ctx.beginPath();
  for (const [px, py] of shape) ctx.lineTo(x + px * w, GROUND_Y + py * h);
  ctx.fill();
  ctx.fillStyle = "#4d5672";
  ctx.beginPath();
  ctx.moveTo(x + 0.3 * w, GROUND_Y - h);
  ctx.lineTo(x + 0.62 * w, GROUND_Y - 0.88 * h);
  ctx.lineTo(x + 0.5 * w, GROUND_Y);
  ctx.lineTo(x + 0.2 * w, GROUND_Y);
  ctx.fill();
  ctx.fillStyle = SNOW.top;
  ctx.beginPath();
  ctx.moveTo(x + 0.06 * w, GROUND_Y - 0.55 * h);
  ctx.lineTo(x + 0.3 * w, GROUND_Y - h - 2);
  ctx.lineTo(x + 0.62 * w, GROUND_Y - 0.9 * h - 2);
  ctx.lineTo(x + 0.8 * w, GROUND_Y - 0.6 * h);
  ctx.quadraticCurveTo(x + 0.5 * w, GROUND_Y - 0.62 * h, x + 0.06 * w, GROUND_Y - 0.55 * h);
  ctx.fill();
}

/** Command. A wall of glacier ice hanging from above, with icicles: slide under it. */
function drawLedge(ctx, o) {
  const bottom = GROUND_Y - o.h;
  const top = GROUND_Y - 2000;
  const fill = ctx.createLinearGradient(0, bottom - 120, 0, bottom);
  fill.addColorStop(0, ICE.deep);
  fill.addColorStop(0.7, ICE.mid);
  fill.addColorStop(1, ICE.light);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 1.5;
  ctx.fillRect(o.x, top, o.w, bottom - top);
  ctx.strokeRect(o.x, top, o.w, bottom - top);
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.fillRect(o.x + 4, top, 3, bottom - top - 4);
  // strata: old snow layers pressed into the glacier
  const STRATA = 7;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= STRATA; i++) {
    const sy = bottom - 10 - i * 22 - hash(Math.floor(o.x) + i * 7) * 8;
    ctx.beginPath();
    ctx.moveTo(o.x + 8, sy);
    ctx.quadraticCurveTo(o.x + o.w / 2, sy + 5 - hash(i) * 10, o.x + o.w - 2, sy + 2);
    ctx.stroke();
  }
  // icicles: tiny so the visible gap matches the hitbox
  ctx.fillStyle = ICE.light;
  const count = Math.max(2, Math.floor(o.w / 12));
  for (let i = 0; i < count; i++) {
    const ix = o.x + ((i + 0.5) * o.w) / count;
    const len = 4 + hash(Math.floor(o.x) + i) * 6;
    ctx.beginPath();
    ctx.moveTo(ix - 3, bottom);
    ctx.lineTo(ix, bottom + len);
    ctx.lineTo(ix + 3, bottom);
    ctx.fill();
  }
}

/** Command. A golden fish centred on (x, y), facing left (towards the penguin). */
export function drawFishShape(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const body = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  body.addColorStop(0, "#ffe27a");
  body.addColorStop(1, "#ff9f2e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.8, 0);
  ctx.lineTo(size * 1.6, -size * 0.6);
  ctx.lineTo(size * 1.6, size * 0.6);
  ctx.fill();
  ctx.fillStyle = "#1c2233";
  ctx.beginPath();
  ctx.arc(-size * 0.5, -size * 0.12, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

