/**
 * Hit feedback: what the crosshair shows for a hit (a body hit, a headshot, a kill) and the damage numbers that rise from a creature you hit (Settings, "Damage numbers",
 * off by default). `HitFeed` is held by military/guns.js; the HUD reads `marker()` and `numbers()`.
 */
/** Seconds the crosshair stays lit after a body hit, a headshot and a kill. */
export const MARK_TIME = {body: 0.14, head: 0.2, kill: 0.32};
/** Seconds a damage number lives (the rise and fade are in Hud.svelte's CSS, over the same time). */
export const NUMBER_LIFE = 0.9;

/**
 * Pure function. The kind of a hit for the crosshair: a kill beats a headshot beats a body hit.
 *
 * @example hitKind(true, true) // "kill"
 * @example hitKind(false, true) // "head"
 * @example hitKind(false, false) // "body"
 */
export const hitKind = (killed, head) => killed ? "kill" : head ? "head" : "body";

/**
 * Pure function. Where a world point lands on the screen, in percent from the top left; null when it is behind the camera or off the screen.
 *
 * @param {number[]} ndc - [x, y, z] normalised device coordinates (three.js Vector3.project)
 * @returns {{x: number, y: number}|null}
 *
 * @example screenPercent([0, 0, 0.5]) // {x: 50, y: 50}
 * @example screenPercent([-1, 1, 0.5]) // {x: 0, y: 0}
 * @example screenPercent([0, 0, 1.5]) // null  (behind you)
 */
export function screenPercent([x, y, z]) {
  if (z > 1 || Math.abs(x) > 1 || Math.abs(y) > 1) return null;
  return {x: (x * 0.5 + 0.5) * 100, y: (0.5 - y * 0.5) * 100};
}

/**
 * Pure function. The text of a damage number: the damage rounded, at least 1.
 *
 * @example numberText(12.4) // "12"
 * @example numberText(0.2) // "1"
 */
export const numberText = damage => String(Math.max(1, Math.round(damage)));

export class HitFeed {
  constructor() { this.left = 0; this.kind = "body"; this.list = []; this.nextId = 1; }

  /** Command. A hit landed: lights the crosshair for its kind; a number rises when `at` (screen percent) is given. */
  add(kind, damage, at) {
    this.left = Math.max(this.left, MARK_TIME[kind]); this.kind = kind;
    if (at) this.list.push({id: this.nextId++, x: at.x, y: at.y, text: numberText(damage), kind, age: 0});
  }

  /** Command. Ages the marker and the numbers. @param {number} dt */
  update(dt) { this.left = Math.max(0, this.left - dt); this.list = this.list.filter(n => (n.age += dt) < NUMBER_LIFE); }

  /** Query. The crosshair state: null when dark, else "body", "head" or "kill". */
  marker() { return this.left > 0 ? this.kind : null; }

  /** Query. The damage numbers alive, for the HUD. */
  numbers() { return this.list.map(({id, x, y, text, kind}) => ({id, x, y, text, kind})); }
}
