// Particles: snow spray, sparkles, floating score text, and the falling snow in front of everything.

const FLAKE_COUNT = 140;          // falling snowflakes on screen at once
const FLAKE_FALL = 26;            // base fall speed of a flake, units/s
const FLAKE_WIND = 0.35;          // flakes drift left at this share of the run speed (we are moving right)
const SPARKLE_POINTS = 4;         // sparkles are four-pointed stars

/**
 * Near-pure function (uses Math.random). A random number in [min, max).
 *
 * @example rand(2, 4) // 3.1704...
 */
export function rand(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Command. Draws a four-pointed sparkle centred on (x, y).
 */
function drawSparkle(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < SPARKLE_POINTS * 2; i++) {
    const a = (i / (SPARKLE_POINTS * 2)) * Math.PI * 2;
    const d = i % 2 === 0 ? r : r * 0.3;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
}

/** Short-lived world-space particles. Each particle is a plain object; `kind` picks how it is drawn. */
export class Particles {
  /** Command. Starts with no particles. */
  constructor() {
    this.list = [];
  }

  /**
   * Command. Adds one particle.
   *
   * @param {{x:number, y:number, vx?:number, vy?:number, life:number, size:number, color:string,
   *          kind?:"dot"|"sparkle"|"text", gravity?:number, text?:string, drag?:number}} p
   */
  add(p) {
    this.list.push({vx: 0, vy: 0, gravity: 0, drag: 0, kind: "dot", ...p, age: 0});
  }

  /**
   * Command. Adds `count` particles built by `make(i)`.
   */
  burst(count, make) {
    for (let i = 0; i < count; i++) this.add(make(i));
  }

  /** Command. Moves every particle and drops the expired ones. */
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  /** Command. Removes every particle. */
  clear() {
    this.list.length = 0;
  }

  /** Command. Draws every particle; they fade and shrink as they age. */
  draw(ctx) {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      if (p.kind === "text") {
        ctx.font = `800 ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
      } else if (p.kind === "sparkle") {
        drawSparkle(ctx, p.x, p.y, p.size * (0.4 + t * 0.6));
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Screen-space snowfall, drawn over the world. Near flakes are bigger, brighter and faster (parallax). */
export class Snowfall {
  /** Command. Scatters flakes over a nominal screen; they wrap around the real view as it changes size. */
  constructor() {
    this.flakes = Array.from({length: FLAKE_COUNT}, () => ({
      x: Math.random(), y: Math.random(), depth: rand(0.3, 1), phase: rand(0, Math.PI * 2),
    }));
  }

  /**
   * Command. Moves the flakes.
   *
   * @param {number} dt - Seconds
   * @param {number} speed - Run speed in units/s (flakes stream past faster when you go faster)
   * @param {{width:number, height:number}} view - View size in units
   */
  update(dt, speed, view) {
    for (const f of this.flakes) {
      f.x -= ((speed * FLAKE_WIND * f.depth) / view.width) * dt;
      f.y += ((FLAKE_FALL * (0.5 + f.depth)) / view.height) * dt;
      f.phase += dt;
      f.x -= Math.floor(f.x);   // wrap into [0, 1)
      f.y -= Math.floor(f.y);
    }
  }

  /** Command. Draws the flakes. */
  draw(ctx, view) {
    ctx.fillStyle = "#ffffff";
    for (const f of this.flakes) {
      ctx.globalAlpha = 0.25 + f.depth * 0.6;
      ctx.beginPath();
      ctx.arc(f.x * view.width + Math.sin(f.phase) * 6 * f.depth, f.y * view.height, 0.6 + f.depth * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
