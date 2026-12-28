/**
 * Danger zones: the telegraph and the hit of nearly every boss attack. A zone is a shape on the ground or in the air that first WARNS
 * (drawn as a growing glow, at least MIN_TELEGRAPH seconds) and then goes ACTIVE (bright, hurts the player inside it) for `hold` seconds.
 * A zone with `dmg` 0 is a pure telegraph whose `onStart` fires the real attack (a beam, a rock fall, a wave).
 *
 * Shapes (world px): circle {type, x, y, r}; rect {type, x, y, w, h} (top-left); line {type, x0, y0, x1, y1, width};
 * cone {type, x, y, angle, spread (full angle, rad), len}. The bot test and the UI read the zones through `ZoneSystem.view()`.
 *
 * Sprites used when drawing: `px` and `glow` (atlas built-ins), `fx_boss_ring`, `fx_boss_cone` (art/bosses.js).
 */

export const MIN_TELEGRAPH = 0.5;  // seconds: the design rule, every attack is readable before it hurts
const KNOCKBACK_CAP = 1.3;  // core/combat.js launches the player at kb * 0.55 * KNOCKBACK_SPEED upward: above this a hit throws them many tiles up and the fall damage does more than the hit
const PLAYER_PAD = 2;  // px added around the player box when testing a zone, so a graze counts like it looks
const WARN_FILL_START = 0.1, WARN_FILL_END = 0.45;  // alpha of the warning fill at its start and just before it fires
const ACTIVE_ALPHA = 0.8;
const PULSE_HZ = 9;  // flicker of the warning outline
const PULSE_DEPTH = 0.25;
const DEFAULT_COLOR = [1, 0.3, 0.25];
const CIRCLE_GLOW_SCALE = 1.25;  // the soft glow extends past the hard edge
const LINE_GLOW_PAD = 6;  // px: a line's glow is this much wider than its hit width

/**
 * Pure function. Does a shape overlap an axis-aligned box?
 *
 * @param {object} s shape (see file header)
 * @param {{x: number, y: number, w: number, h: number}} b box, top-left origin
 * @returns {boolean}
 *
 * @example shapeHitsBox({type: "circle", x: 0, y: 0, r: 10}, {x: 8, y: 0, w: 4, h: 4}) // true
 * @example shapeHitsBox({type: "rect", x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 0, w: 4, h: 4}) // false
 * @example shapeHitsBox({type: "cone", x: 0, y: 0, angle: 0, spread: 1, len: 100}, {x: 50, y: -2, w: 4, h: 4}) // true
 */
export function shapeHitsBox(s, b) {
  const bx = b.x - PLAYER_PAD, by = b.y - PLAYER_PAD, bw = b.w + 2 * PLAYER_PAD, bh = b.h + 2 * PLAYER_PAD;
  const cx = bx + bw / 2, cy = by + bh / 2;
  switch (s.type) {
    case "circle": {
      const nx = Math.max(bx, Math.min(s.x, bx + bw)), ny = Math.max(by, Math.min(s.y, by + bh));
      return (nx - s.x) ** 2 + (ny - s.y) ** 2 <= s.r * s.r;
    }
    case "rect": return bx < s.x + s.w && bx + bw > s.x && by < s.y + s.h && by + bh > s.y;
    case "line": return distanceToSegment(cx, cy, s.x0, s.y0, s.x1, s.y1) <= s.width / 2 + Math.min(bw, bh) / 2;
    case "cone": {
      const dx = cx - s.x, dy = cy - s.y, d = Math.hypot(dx, dy);
      if (d > s.len) return false;
      if (d < Math.max(bw, bh)) return true;
      return Math.abs(angleDiff(Math.atan2(dy, dx), s.angle)) <= s.spread / 2 + Math.atan2(Math.max(bw, bh) / 2, d);
    }
    default: throw new Error(`unknown zone shape "${s.type}"`);
  }
}

/**
 * Pure function. Distance from a point to a line segment.
 *
 * @example distanceToSegment(5, 5, 0, 0, 10, 0) // 5
 * @example distanceToSegment(-3, 4, 0, 0, 10, 0) // 5
 */
export function distanceToSegment(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

/**
 * Pure function. Smallest signed difference between two angles, in (-PI, PI].
 *
 * @example angleDiff(0.1, -0.1) // 0.2
 * @example angleDiff(3.1, -3.1) // about -0.083
 */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

export class ZoneSystem {
  constructor() { this.zones = []; this.nextId = 1; }

  /**
   * Command. Add a zone. Throws when the warning is shorter than MIN_TELEGRAPH (the design rule) or the shape is unknown.
   *
   * @param {object} o {shape, warn, hold, dmg, kb, debuff, source, color [r, g, b], attacker, rehit (seconds, 0 = hit once), onStart(zone), onEnd(zone), track(zone) (called every frame, warning and active: moves the shape)}
   * @returns {object} the zone
   */
  add(o) {
    if (o.warn < MIN_TELEGRAPH) throw new Error(`zone "${o.source ?? "?"}": warning ${o.warn} s is shorter than ${MIN_TELEGRAPH} s`);
    shapeHitsBox(o.shape, {x: 0, y: 0, w: 1, h: 1});  // validates the shape type
    const z = {id: this.nextId++, hold: 0.2, dmg: 0, kb: 1, rehit: 0, color: DEFAULT_COLOR, ...o, t: 0, lastHit: -Infinity, started: false, done: false};
    this.zones.push(z);
    return z;
  }

  /** Command. Advance every zone by dt, fire `onStart`/`onEnd`, hurt the player inside an active zone. */
  update(game, dt) {
    for (const z of this.zones) {
      z.t += dt;
      z.track?.(z);
      if (z.t < z.warn) continue;
      if (!z.started) { z.started = true; z.onStart?.(z); }
      if (z.t >= z.warn + z.hold) { z.done = true; z.onEnd?.(z); continue; }
      if (z.dmg > 0) this.hurt(game, z);
    }
    this.zones = this.zones.filter(z => !z.done);
  }

  /** Command. Hurt the player if they stand in an active zone (once, or every `rehit` seconds). */
  hurt(game, z) {
    const p = game.player;
    if (p.dead || (z.lastHit > -Infinity && (z.rehit === 0 || z.t - z.lastHit < z.rehit))) return;
    if (!shapeHitsBox(z.shape, p)) return;
    const s = z.shape;
    const dealt = game.hurtPlayerSource({dmg: z.dmg, fromX: s.x ?? s.x0 ?? p.x, kb: Math.min(z.kb, KNOCKBACK_CAP), source: z.source, debuff: z.debuff, attacker: z.attacker});
    if (dealt > 0) z.lastHit = z.t;
  }

  /** Command. Remove every zone (the boss died or the fight ended). */
  clear() { this.zones = []; }

  /**
   * Query. What the player and the test bot can see: every zone as {shape, active, timeToActive, activeLeft, dmg}.
   * @returns {{shape: object, at: (secondsAhead: number) => object, active: boolean, timeToActive: number, activeLeft: number, dmg: number, source: string}[]}
   */
  view() {
    return this.zones.map(z => ({shape: z.shape, at: ahead => (z.predict ? z.predict(z, ahead) : z.shape), active: z.t >= z.warn, timeToActive: Math.max(0, z.warn - z.t), activeLeft: Math.max(0, z.warn + z.hold - z.t), dmg: z.dmg, source: z.source}));
  }

  /** Command. Queue every zone on the sprite batch (additive, ignores light so it stays readable in the dark). */
  draw(batch, time) {
    for (const z of this.zones) drawZone(batch, z, time);
  }
}

/** Command. Draw one zone: a growing warning fill and outline, or the bright active shape. */
function drawZone(batch, z, time) {
  const active = z.t >= z.warn, progress = active ? 1 : z.t / z.warn;
  const pulse = 1 + PULSE_DEPTH * Math.sin(time * PULSE_HZ * Math.PI * 2);
  const fill = active ? ACTIVE_ALPHA : (WARN_FILL_START + (WARN_FILL_END - WARN_FILL_START) * progress) * pulse;
  const color = [...z.color, fill];
  const s = z.shape, add = {add: true, emit: true};
  switch (s.type) {
    case "circle": {
      batch.glow(s.x, s.y, s.r * CIRCLE_GLOW_SCALE, color);
      batch.draw("fx_boss_ring", s.x, s.y, {w: s.r * 2, h: s.r * 2, color: [...z.color, Math.min(1, fill * 2)], ...add});
      if (!active) batch.draw("fx_boss_ring", s.x, s.y, {w: s.r * 2 * progress, h: s.r * 2 * progress, color: [...z.color, 0.9], ...add});
      break;
    }
    case "rect": {
      batch.rect(s.x, s.y, s.w, s.h, color, add);
      if (!active) batch.rect(s.x, s.y + s.h * (1 - progress), s.w, s.h * progress, [...z.color, fill], add);
      break;
    }
    case "line": {
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), rot = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
      batch.draw("px", s.x0, s.y0, {w: len, h: s.width + LINE_GLOW_PAD, ox: 0, oy: (s.width + LINE_GLOW_PAD) / 2, rot, color: [...z.color, fill * 0.5], ...add});
      batch.draw("px", s.x0, s.y0, {w: len, h: s.width, ox: 0, oy: s.width / 2, rot, color, ...add});
      break;
    }
    case "cone": {
      const half = s.len * Math.tan(s.spread / 2);
      batch.draw("fx_boss_cone", s.x, s.y, {w: s.len, h: half * 2, ox: 0, oy: half, rot: s.angle, color, ...add});
      break;
    }
    default: throw new Error(`unknown zone shape "${s.type}"`);
  }
}
