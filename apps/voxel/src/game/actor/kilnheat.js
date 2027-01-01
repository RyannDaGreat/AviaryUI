/**
 * Firing and batch baking of a kiln or oven (need7, main's ruling 12-31, not approved by the owner). Bread needs a HOT kiln: the player puts logs in (feed), the kiln heats up, he loads loaves (the bread craft puts each in the
 * tray), shuts the door (shut), the batch bakes while somebody tends the fire (tend), and he takes the loaves out (take). A fired kiln burns its logs, stays hot a while (retain), then is cold again: heat nobody used is lost.
 * An untended batch burns. The same verbs serve the player and every villager (actor.js feedKilnJob, tendKilnJob, shutKilnJob, takeLoavesJob). Smelting and every other kiln recipe are not touched (they burn coal as an ingredient).
 *
 * Glossary: firing = one lighting of a cold kiln with enough logs; batch = the loaves in the tray that bake together; tend = the stoking and turning a baker does at intervals while a batch bakes;
 * phase = cold, heating, hot (a state of the fire); tray = idle (empty, loadable), loading, baking, done (loaves ready to take), burnt (the batch was lost).
 * Time is in game seconds, fed by `Kilns.tick(dt)` (the realm's tick); one game hour is GAME_HOUR_S.
 */

/** Game seconds in one game hour: a day is 720 s = 24 game hours (ages daySeconds 720). */
export const GAME_HOUR_S = 30;

/**
 * Real-world ranges mapped to game hours. Every number is "invented from real-world ranges; not approved by the owner".
 * heatUpH: wood-fired oven heat-up 1-2 h. logsToLight, kg: 5-15 kg of wood a firing, a log of the game taken as 5 kg. burnPerLogH: how long a log keeps the fire going.
 * retainH: a brick oven keeps baking heat for hours after the fire is out. capacity: a home oven bakes 4-12 loaves, a bakery oven 50-200. bakeH: 0.5-1 h a batch.
 * stokeEveryH: the baker tends the fire and turns the loaves about every quarter hour; graceH: how long past that before the batch burns.
 */
export const KILN_SPECS = {
  kiln: {heatUpH: 1, logsToLight: 2, burnPerLogH: 1.5, retainH: 2, capacity: 8, bakeH: 0.75, stokeEveryH: 0.25, graceH: 0.25},
  oven: {heatUpH: 2, logsToLight: 3, burnPerLogH: 2, retainH: 4, capacity: 100, bakeH: 0.75, stokeEveryH: 0.25, graceH: 0.25},
};
/** The log item the fire burns (any "#log" of the recipes: the actor passes the item key it holds). */
export const FUEL_TAG = "#log";

/** Pure function. Game hours to game seconds. @example hours(1.5) // 45 */
export const hours = h => h * GAME_HOUR_S;

/** Pure function. A cold kiln. @returns {object} @example freshKiln().phase // "cold" */
export const freshKiln = () => ({phase: "cold", warm: 0, fire: 0, retain: 0, tray: "idle", loaves: 0, bakeLeft: 0, untended: 0, burnt: 0});

/**
 * Pure function. The state after dt game seconds (a new object). The fire burns down, a heating kiln warms up, a hot one with no fire loses its retained heat; a baking tray bakes only while it is not burnt
 * and burns when it goes untended past the stoking interval plus the grace (the loaves are lost).
 * @param {object} s - kiln state @param {number} dt - game seconds @param {object} spec - KILN_SPECS entry @param {boolean} tended - somebody tends it this frame (a tend act resets `untended` separately; this says he is at it)
 * @returns {object}
 * @example stepKiln({...freshKiln(), phase: "heating", fire: 90}, 30, KILN_SPECS.kiln).phase // "hot" (a home kiln heats up in 1 game hour)
 * @example stepKiln({...freshKiln(), phase: "hot", fire: 0, retain: 10}, 20, KILN_SPECS.kiln).phase // "cold" (the heat ran out)
 * @example stepKiln({...freshKiln(), phase: "hot", fire: 50, tray: "baking", loaves: 4, bakeLeft: 22.5}, 22.5, KILN_SPECS.kiln, true).tray // "done"
 */
export function stepKiln(s, dt, spec, tended = false) {
  const n = {...s};
  if (n.phase === "cold") return n;
  const burn = Math.min(n.fire, dt);
  n.fire -= burn; n.warm += dt;
  if (n.fire === 0 && burn < dt) n.retain = Math.max(0, n.retain - (dt - burn));
  if (n.phase === "heating" && n.warm >= hours(spec.heatUpH)) n.phase = "hot";
  if (n.fire === 0 && n.retain === 0) { n.phase = "cold"; n.warm = 0; if (n.tray === "baking" || n.tray === "loading") { n.burnt += n.loaves; n.loaves = 0; n.tray = "idle"; } return n; }
  if (n.tray === "baking") {
    n.untended += dt;
    if (n.untended > hours(spec.stokeEveryH) + hours(spec.graceH)) { n.burnt += n.loaves; n.loaves = 0; n.tray = "burnt"; n.bakeLeft = 0; return n; }
    if (n.phase === "hot") { n.bakeLeft = Math.max(0, n.bakeLeft - dt); if (n.bakeLeft === 0) { n.tray = "done"; n.untended = 0; } }
  }
  return n;
}

/**
 * Pure function. Logs put in: a cold kiln needs logsToLight to light (fewer is refused by the caller: `canLight`); a lit one burns longer. Returns the new state.
 * @param {object} s @param {number} logs @param {object} spec @returns {object}
 * @example feedKiln(freshKiln(), 2, KILN_SPECS.kiln).phase // "heating"
 * @example feedKiln({...freshKiln(), phase: "hot", fire: 10, retain: 60}, 1, KILN_SPECS.kiln).fire // 55 (a log burns 1.5 game hours = 45 s)
 */
export function feedKiln(s, logs, spec) {
  const fire = s.fire + logs * hours(spec.burnPerLogH);
  return s.phase === "cold" ? {...s, phase: "heating", warm: 0, fire, retain: hours(spec.retainH)} : {...s, fire, retain: hours(spec.retainH)};
}

/** Pure function. Whether logs can light the kiln or feed it: a cold one needs logsToLight, a lit one any. @example canFeed(freshKiln(), 1, KILN_SPECS.kiln) // false @example canFeed(freshKiln(), 2, KILN_SPECS.kiln) // true */
export const canFeed = (s, logs, spec) => logs > 0 && (s.phase !== "cold" || logs >= spec.logsToLight);

/** Pure function. Whether a loaf can go in now: the kiln is hot, the tray is idle or loading and not full. @example canLoad({...freshKiln(), phase: "hot"}, KILN_SPECS.kiln) // true @example canLoad(freshKiln(), KILN_SPECS.kiln) // false (cold) */
export const canLoad = (s, spec) => s.phase === "hot" && (s.tray === "idle" || s.tray === "loading") && s.loaves < spec.capacity;

/** Pure function. A loaf in the tray. @example loadKiln({...freshKiln(), phase: "hot"}, 1).tray // "loading" */
export const loadKiln = (s, n) => ({...s, tray: "loading", loaves: s.loaves + n});

/** Pure function. The door shut on a loaded tray: the batch starts to bake. @example shutKiln({...freshKiln(), tray: "loading", loaves: 3}, KILN_SPECS.kiln).bakeLeft // 22.5 */
export const shutKiln = (s, spec) => ({...s, tray: "baking", bakeLeft: hours(spec.bakeH), untended: 0});

/** Pure function. The baker stokes: the untended time starts again. @example tendKiln({...freshKiln(), untended: 5}).untended // 0 */
export const tendKiln = s => ({...s, untended: 0});

/** Pure function. The loaves taken out of a done tray (or the burnt ones cleared): [new state, loaves]. @example takeLoaves({...freshKiln(), tray: "done", loaves: 8}) // [{... tray: "idle", loaves: 0}, 8] */
export const takeLoaves = s => [{...s, tray: "idle", loaves: 0}, s.tray === "done" ? s.loaves : 0];

/**
 * Pure function. The words a card says about the kiln for the person using it, or null.
 * @param {object} s @param {number} [mine] - loaves the person loaded @returns {string|null}
 * @example kilnWords({...freshKiln(), phase: "heating"}) // "is heating the kiln"
 * @example kilnWords({...freshKiln(), phase: "hot", tray: "baking", loaves: 8}) // "is baking 8 loaves"
 * @example kilnWords(freshKiln()) // "waits for the kiln to heat"
 */
export function kilnWords(s) {
  if (s.tray === "baking") return `is baking ${s.loaves} loaves`;
  if (s.phase === "heating") return "is heating the kiln";
  if (s.phase === "cold") return "waits for the kiln to heat";
  return null;
}

/** The kilns of one game: state by cell. The realm's tick calls `tick`. Mutates its Map. */
export class Kilns {
  /** @param {(x: number, y: number, z: number) => string|null} kindAt - the spec key ("kiln", "oven") of the block in a cell, or null for a block that is no kiln */
  constructor(kindAt) { this.kindAt = kindAt; this.states = new Map(); this.tended = new Set(); }
  /** Query. The cell's key. @param {{x: number, y: number, z: number}} c */
  key(c) { return `${c.x},${c.y},${c.z}`; }
  /** Query. The spec of the kiln block in a cell; refuses a cell that is no kiln. */
  specAt(c) { const kind = this.kindAt(c.x, c.y, c.z); if (!kind) throw new Error(`no kiln at ${this.key(c)}`); return KILN_SPECS[kind]; }
  /** Query. The state of the kiln in a cell (cold when nobody fired it). */
  stateAt(c) { return this.states.get(this.key(c)) ?? freshKiln(); }
  /** Command. Replaces the state of a cell. Mutates `states`. */
  put(c, s) { this.states.set(this.key(c), s); }
  /** Command. One frame: every kiln moves on by dt game seconds. Mutates `states`. @param {number} dt */
  tick(dt) { for (const [k, s] of this.states) { const [x, y, z] = k.split(",").map(Number), spec = KILN_SPECS[this.kindAt(x, y, z)]; if (spec) this.states.set(k, stepKiln(s, dt, spec)); } }
}
