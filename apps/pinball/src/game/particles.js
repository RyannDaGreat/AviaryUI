/*
  Sparks and confetti. A small particle list drawn additively. Effects come from the game's `fx` output (fxBurst).
*/
import {TAU, mulberry32} from "./geom.js";
import {rgba} from "./art.js";

const CONFETTI_COLORS = ["#ff5d73", "#ffd166", "#06d6a0", "#4cc9f0", "#c77dff", "#ffffff"];

export class Particles {
  constructor(seed = 5) {
    this.list = [];
    this.rng = mulberry32(seed);
  }

  /**
   * Command. Adds a burst of particles.
   * @param {{x: number, y: number, color: string, count: number, speed: number, life: number, size?: number, gravity?: number, spread?: number, angle?: number, confetti?: boolean}} burst
   */
  burst({x, y, color, count, speed, life, size = 2.2, gravity = 0, spread = TAU, angle = 0, confetti = false}) {
    for (let i = 0; i < count; i++) {
      const a = angle + (this.rng() - 0.5) * spread;
      const v = speed * (0.35 + this.rng() * 0.65);
      this.list.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + this.rng() * 0.6), age: 0, size: size * (0.6 + this.rng() * 0.8), gravity, color: confetti ? CONFETTI_COLORS[Math.floor(this.rng() * CONFETTI_COLORS.length)] : color, confetti, spin: this.rng() * TAU});
    }
  }

  /** Command. Moves particles and drops the dead ones. */
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-1.4 * dt); p.vy *= Math.exp(-1.4 * dt);
    }
    this.list = this.list.filter(p => p.age < p.life);
  }

  /** Command. Draws all particles. */
  draw(ctx) {
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.list) {
      const k = 1 - p.age / p.life;
      ctx.fillStyle = rgba(p.color, 0.9 * k);
      if (p.confetti) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin + p.age * 6); ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); ctx.restore(); } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + k), 0, TAU); ctx.fill(); }
    }
    ctx.globalCompositeOperation = "source-over";
  }
}

/**
 * Command. Turns one game `fx` output into particles.
 * @param {Particles} particles
 * @param {{type: string, x: number, y: number, id?: string}} fx
 * @param {object} theme  the table theme (colours)
 * @param {Map<string, object>} parts  part id -> part
 */
export function fxBurst(particles, fx, theme, parts) {
  const part = parts.get(fx.id);
  const color = part?.color ?? theme.accent;
  const at = {x: fx.x, y: fx.y, color};
  switch (fx.type) {
    case "bumper": particles.burst({...at, count: 16, speed: 360, life: 0.45}); break;
    case "sling": particles.burst({...at, color: theme.accent2, count: 9, speed: 260, life: 0.35}); break;
    case "target": case "drop": particles.burst({...at, count: 12, speed: 300, life: 0.45, gravity: 300}); break;
    case "rollover": particles.burst({...at, color: "#ffffff", count: 5, speed: 140, life: 0.3}); break;
    case "saucer": particles.burst({...at, color: theme.accent, count: 22, speed: 260, life: 0.6}); break;
    case "ramp": particles.burst({...at, color: theme.accent, count: 14, speed: 300, life: 0.5}); break;
    case "celebrate": particles.burst({...at, count: 140, speed: 620, life: 1.6, gravity: 420, size: 3, confetti: true}); break;
    default: break;
  }
}
