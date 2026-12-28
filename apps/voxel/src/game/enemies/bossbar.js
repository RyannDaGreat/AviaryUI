/**
 * The boss bar: the model behind `ui/BossBar.svelte`. A boss shows a bar while you are in its engagement range and it is awake: its name and picture, a health fill,
 * a tick at each phase change (the kind's own `phaseMarks`, shares of full health, filled from the constants its AI already uses), the catch window of a catchable boss
 * as a hatched zone, one pip per phase, a flash and a sound when a phase changes, a drain trail and a pulse when it is hit, and a title card the first time it wakes.
 * Several bosses stack. The bar fades after the fight leaves range, and shows "down" when the boss dies.
 *
 * A kind opts in with `def.boss` or `def.phaseMarks` (a kind that is no boss but has phases, the Iron Colossus). Kind data it reads (all optional beyond the name):
 *   phaseMarks  descending shares of full health where a new phase starts, e.g. [0.6, 0.25] (bosses.js PHASE_AT)
 *   icon        an `mdi:` icon name for the bar (default skull)
 *   engage      blocks within which the bar shows (default BOSS_BAR_RANGE)
 * Cost: with no boss near, `enemyFrame` (index.js) makes one pass over the creature list reading two fields per creature and `BossBars.update` returns at once; the HUD
 * gets `null`. Nothing is allocated.
 */
import {BOSS_CATCH_BELOW} from "../bestiary/schema.js";

/** A bar shows while a boss is awake within this many blocks (a kind's own `engage` wins). Why 48: a little over the arena (26) and the dragon's wake range (40). */
export const BOSS_BAR_RANGE = 48;
/** Seconds a bar stays, fading, after the boss leaves range or goes back to sleep: long enough to read "it is not over", short enough not to nag. */
export const FADE_OUT = 1.5;
/** Seconds a defeated boss's bar stays (empty, with the star) before it fades. */
export const DOWN_HOLD = 2.5;
/** Seconds the title card shows when a boss first wakes in an encounter. */
export const CARD_TIME = 3.5;
/** Seconds the bar pulses after a hit, the phase flash lasts, and a damage number stays after the last hit. */
export const HIT_TIME = 0.25, FLASH_TIME = 1.2, NUMBER_TIME = 1;
/** The drain trail waits this long after a hit, then falls this many shares of full health a second (a hit shows as a white chunk that melts). */
export const GHOST_WAIT = 0.45, GHOST_DRAIN = 0.35;
/** The sounds: the title card and a phase change (a deep slam, `dungeons/sounds.js`). The boss's own roar already plays in the world, and the victory stinger is the music's (music/index.js `watchBoss`). */
export const CUES = {card: "foe_chime", phase: "dg_slam"};
/** Volume of the interface cues (not placed in the world, so they sound the same wherever the boss is). */
export const CUE_VOLUME = 0.7;
/** A drop in health smaller than this share is ignored (float noise, regeneration ticks), not a hit. */
const HIT_EPSILON = 1e-4;

/**
 * Pure function. The phase (1-based) a share of full health is in: one more than the number of marks it has fallen to or below.
 *
 * @param {number} share - health / full health, 0..1
 * @param {number[]} marks - descending phase thresholds
 * @returns {number} 1..marks.length + 1
 *
 * @example phaseOf(1, [0.6, 0.25]) // 1
 * @example phaseOf(0.5, [0.6, 0.25]) // 2
 * @example phaseOf(0.25, [0.6, 0.25]) // 3 (at the mark counts as past it, as bosses.js phaseFor does)
 * @example phaseOf(0.1, []) // 1 (a boss with no phases is always phase 1)
 */
export const phaseOf = (share, marks) => 1 + marks.filter(at => share <= at).length;

/**
 * Pure function. Full health of a creature as the bar must read it: the dungeon tier's `maxHp`, else a front machine's `bst.maxHealth`, else the kind's health times
 * the spawn's `bst.power` (the Cinder Dragon's own maximum).
 *
 * @example maxHealthOf({def: {health: 420}, bst: {power: 1.5}}) // 630
 * @example maxHealthOf({def: {health: 300}, maxHp: 450}) // 450
 */
export const maxHealthOf = m => m.maxHp ?? m.bst?.maxHealth ?? m.def.health * (m.bst?.power ?? 1);

/**
 * Pure function. The catch window of a boss as a share of its full health, or null for a kind that cannot be caught as a boss. The catch rule (buddies/rules.js
 * `catchChance`) opens at BOSS_CATCH_BELOW of the kind's own health, so a boss scaled up by tier or power has a window smaller than BOSS_CATCH_BELOW of its bar.
 *
 * @param {{boss?: boolean, health: number}} def
 * @param {number} max - full health of this boss (maxHealthOf)
 * @returns {number|null} 0..1
 *
 * @example catchShare({boss: true, health: 300}, 300) // 0.2
 * @example catchShare({boss: true, health: 300}, 600) // 0.1 (a tier-scaled boss: the window is 60 health of 600)
 * @example catchShare({health: 300}, 300) // null (not a boss: the Iron Colossus)
 */
export const catchShare = (def, max) => def.boss ? Math.min(1, BOSS_CATCH_BELOW * def.health / max) : null;

/**
 * Pure function. What one engaged boss tells the model: id, picture, name, health, full health, marks and catch window.
 *
 * @param {number} id - stable id of the creature
 * @param {object} m - a creature: {def, health, maxHp?, bst?}
 * @param {boolean} fresh - this encounter has shown no title card yet
 * @returns {{id: number, name: string, icon: string, health: number, max: number, marks: number[], catchAt: number|null, fresh: boolean}}
 *
 * @example sight(7, {def: {name: "Hollow King", boss: true, health: 360, phaseMarks: [0.6, 0.25]}, health: 180}, true).catchAt // 0.2
 */
export const sight = (id, m, fresh) => {
  const max = maxHealthOf(m);
  return {id, name: m.def.name, icon: m.def.icon ?? "mdi:skull", health: m.health, max, marks: m.def.phaseMarks ?? [], catchAt: catchShare(m.def, max), fresh};
};

/**
 * Pure function. The next state of the bars: one entry per boss that is engaged or still fading. Returns new entries (the old ones are not changed).
 *
 * An entry: {id, name, icon, max, fill, ghost, ghostWait, marks, catchAt, phase, phases, hitT, hitSeq, flashT, flashSeq, dmg, dmgT, cardT, gone, down}
 * fill and ghost are shares of full health (0..1); hitT, flashT, dmgT, cardT count down in seconds; hitSeq and flashSeq count up, so the interface restarts an
 * animation on each change; gone counts up while the boss is out of range (null while engaged); down is true once the boss died.
 *
 * @param {object[]} entries - the previous entries
 * @param {object[]} seen - `sight(...)` of every engaged boss this frame, plus `{id, absent: true, down: boolean}` for a tracked boss that is not engaged now
 * @param {number} dt - seconds
 * @returns {{entries: object[], cues: string[]}} cues are keys of CUES, to play once each
 *
 * @example stepBars([], [{id: 1, name: "A", icon: "i", health: 50, max: 100, marks: [0.5], catchAt: null, fresh: true}], 0.1).cues // ["card"]
 * @example // a phase change plays its cue once: fill 0.6 -> 0.4 with a mark at 0.5
 * const a = stepBars([], [{id: 1, name: "A", icon: "i", health: 60, max: 100, marks: [0.5], catchAt: null, fresh: false}], 0.1).entries;
 * stepBars(a, [{id: 1, name: "A", icon: "i", health: 40, max: 100, marks: [0.5], catchAt: null, fresh: false}], 0.1).cues // ["phase"]
 */
export function stepBars(entries, seen, dt) {
  const cues = [], by = new Map(seen.map(s => [s.id, s])), known = new Map(entries.map(e => [e.id, e])), out = [];
  const order = [...known.keys(), ...seen.filter(s => !s.absent && !known.has(s.id)).map(s => s.id)]; // old entries keep their stack place; new ones go last
  for (const id of order) {
    const s = by.get(id), e = known.get(id);
    const next = !e ? arrive(s, cues) : !s || s.absent ? leave(e, s, dt) : follow(e, s, dt, cues);
    if (next) out.push(next);
  }
  return {entries: out, cues};
}

/** Pure function. Health as a share of full health, held in 0..1 because the bar's track is that wide (a regenerating boss can read a hair over full). @example shareOf({health: 30, max: 120}) // 0.25 */
const shareOf = s => Math.max(0, Math.min(1, s.health / s.max));

/** Pure function. A boss just engaged: a new entry (with a title card when this encounter has not shown one). */
function arrive(s, cues) {
  const fill = shareOf(s), phase = phaseOf(fill, s.marks);
  if (s.fresh) cues.push("card");
  return {id: s.id, name: s.name, icon: s.icon, max: s.max, fill, ghost: fill, ghostWait: 0, marks: s.marks, catchAt: s.catchAt, phase, phases: s.marks.length + 1,
    hitT: 0, hitSeq: 0, flashT: 0, flashSeq: 0, dmg: 0, dmgT: 0, cardT: s.fresh ? CARD_TIME : 0, gone: null, down: false};
}

/** Pure function. A tracked boss still engaged: hits, phase changes, trail and timers advance. */
function follow(e, s, dt, cues) {
  const fill = shareOf(s), phase = phaseOf(fill, s.marks), hit = fill < e.fill - HIT_EPSILON, drop = (e.fill - fill) * s.max;
  const changed = phase > e.phase;
  if (changed) cues.push("phase");
  const ghostWait = hit ? GHOST_WAIT : Math.max(0, e.ghostWait - dt);
  const ghost = fill >= e.ghost ? fill : ghostWait > 0 ? e.ghost : Math.max(fill, e.ghost - GHOST_DRAIN * dt);
  return {...e, name: s.name, icon: s.icon, max: s.max, fill, ghost, ghostWait, marks: s.marks, catchAt: s.catchAt, phase, phases: s.marks.length + 1,
    hitT: hit ? HIT_TIME : Math.max(0, e.hitT - dt), hitSeq: e.hitSeq + (hit ? 1 : 0),
    flashT: changed ? FLASH_TIME : Math.max(0, e.flashT - dt), flashSeq: e.flashSeq + (changed ? 1 : 0),
    dmg: hit ? (e.dmgT > 0 ? e.dmg : 0) + drop : e.dmgT > dt ? e.dmg : 0, dmgT: hit ? NUMBER_TIME : Math.max(0, e.dmgT - dt),
    cardT: Math.max(0, e.cardT - dt), gone: null, down: false};
}

/** Pure function. A tracked boss that is out of range, asleep or dead: it fades (a dead one holds a moment, empty). Returns null when it is done. */
function leave(e, s, dt) {
  const down = e.down || !!s?.down, gone = (e.gone ?? 0) + dt;
  if (gone > (down ? DOWN_HOLD : FADE_OUT)) return null;
  return {...e, fill: down ? 0 : e.fill, ghost: down ? 0 : e.ghost, phase: down ? e.phases : e.phase, hitT: Math.max(0, e.hitT - dt), flashT: Math.max(0, e.flashT - dt),
    dmgT: Math.max(0, e.dmgT - dt), cardT: Math.max(0, e.cardT - dt), gone, down};
}

/**
 * Pure function. What the interface draws for an entry: the entry's numbers as shares and flags, and the stack slot.
 *
 * @param {object} e - an entry from stepBars
 * @param {number} slot - 0 is the first bar (full size), the others are compact
 * @param {boolean} numbers - show damage numbers (the "Damage numbers" setting)
 * @returns {object}
 *
 * @example viewOf({id: 1, name: "A", icon: "i", max: 100, fill: 0.5, ghost: 0.5, marks: [0.6, 0.25], catchAt: 0.2, phase: 2, phases: 3, hitT: 0, hitSeq: 0, flashT: 0, flashSeq: 0, dmg: 0, dmgT: 0, cardT: 0, gone: null, down: false}, 0, false).pips // ["done", "now", "next"]
 * @example viewOf({id: 1, name: "A", icon: "i", max: 100, fill: 0.5, ghost: 0.5, marks: [], catchAt: null, phase: 1, phases: 1, hitT: 0, hitSeq: 0, flashT: 0, flashSeq: 0, dmg: 12.4, dmgT: 0.5, cardT: 0, gone: null, down: false}, 1, true).number // "12"
 */
export function viewOf(e, slot, numbers) {
  const pips = Array.from({length: e.phases}, (_, i) => i + 1 < e.phase ? "done" : i + 1 === e.phase ? "now" : "next");
  const fade = e.gone === null ? 1 : 1 - e.gone / (e.down ? DOWN_HOLD : FADE_OUT);
  return {id: e.id, name: e.name, icon: e.icon, slot, compact: slot > 0, fill: e.fill, ghost: e.ghost, marks: e.marks, catchAt: e.catchAt, pips,
    hit: e.hitT > 0, hitSeq: e.hitSeq, flash: e.flashT > 0, flashSeq: e.flashSeq, number: numbers && e.dmgT > 0 ? String(Math.max(1, Math.round(e.dmg))) : "",
    card: e.cardT > 0 ? Math.min(1, e.cardT) : 0, down: e.down, alpha: Math.max(0, Math.min(1, fade * 2)), health: Math.round(e.fill * e.max), max: Math.round(e.max)};
}

/** The tracker the game owns: reads the engaged bosses (`mobs.bossList`, index.js `enemyFrame`) each frame and keeps the bar entries. */
export class BossBars {
  constructor() { this.entries = []; this.mobs = new Map(); this.ids = new WeakMap(); this.carded = new WeakSet(); this.nextId = 1; }

  /** Query. The stable id of a creature (assigned on first sight). */
  idOf(m) { let id = this.ids.get(m); if (id === undefined) { id = this.nextId++; this.ids.set(m, id); } return id; }

  /**
   * Command. Per frame: moves the entries, remembers which bosses have had their card, and returns the cues to play (keys of CUES).
   * Does nothing and allocates nothing when no boss is engaged and no bar is fading.
   *
   * @param {object[]} engaged - creatures from `mobs.bossList`
   * @param {number} dt - seconds
   * @returns {string[]} cues (a shared empty array when there is nothing to play)
   */
  update(engaged, dt) {
    if (!engaged.length && !this.entries.length) return NO_CUES;
    const seen = engaged.map(m => { const id = this.idOf(m); this.mobs.set(id, m); return sight(id, m, !this.carded.has(m)); });
    for (const m of engaged) this.carded.add(m);
    const here = new Set(seen.map(s => s.id));
    for (const e of this.entries) if (!here.has(e.id)) { const m = this.mobs.get(e.id); seen.push({id: e.id, absent: true, down: !!m && m.health <= 0}); }
    const {entries, cues} = stepBars(this.entries, seen, dt);
    for (const e of this.entries) if (!entries.some(n => n.id === e.id)) { // a bar is gone: a boss that healed back to full starts a new encounter (a new card next time)
      const m = this.mobs.get(e.id); if (m && e.fill > 1 - HIT_EPSILON) this.carded.delete(m); this.mobs.delete(e.id);
    }
    this.entries = entries;
    return cues;
  }

  /** Query. The bars for the HUD snapshot: null when there are none. @param {boolean} numbers - the "Damage numbers" setting */
  view(numbers) { return this.entries.length ? this.entries.map((e, i) => viewOf(e, i, numbers)) : null; }
}
const NO_CUES = [];
