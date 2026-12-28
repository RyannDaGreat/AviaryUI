/**
 * Weapon mastery: every gun counts its own headshots, kills and kills from far away, and three challenges reward a camo that only that gun can wear.
 * Mastered skins are worn with Shift + the inspect key (H): it steps through the skins the gun has earned, then back to none. The counts are saved with the guns
 * (military/guns.js `toJSON`) and shown on the gun's Field Guide entry. `Mastery` is held by military/guns.js.
 */
import {SKINS} from "./skins.js";
import {GUNS} from "../military/data.js";

/** Kills from at least this far (blocks) count as "from far away". */
export const FAR_KILL = 40;

/** Challenges: the count they track (`stat`), how many, the skin they unlock (weapons/skins.js SKINS rows with `mastery: true`). */
export const CHALLENGES = {
  headhunter: {name: "Headhunter", text: "50 headshots", stat: "heads", goal: 50, skin: "crimson"},
  sharpshooter: {name: "Sharpshooter", text: "20 kills from 40 blocks away", stat: "far", goal: 20, skin: "gold"},
  veteran: {name: "Veteran", text: "100 kills", stat: "kills", goal: 100, skin: "obsidian"},
};

/**
 * Pure function. The counts after one hit on a creature.
 *
 * @param {{heads: number, kills: number, far: number}} stats
 * @param {{head: boolean, killed: boolean, distance: number}} hit
 * @returns {{heads: number, kills: number, far: number}}
 *
 * @example addHit({heads: 0, kills: 0, far: 0}, {head: true, killed: true, distance: 50}) // {heads: 1, kills: 1, far: 1}
 * @example addHit({heads: 3, kills: 1, far: 0}, {head: false, killed: false, distance: 5}) // {heads: 3, kills: 1, far: 0}
 */
export const addHit = (stats, {head, killed, distance}) => ({
  heads: stats.heads + (head ? 1 : 0), kills: stats.kills + (killed ? 1 : 0), far: stats.far + (killed && distance >= FAR_KILL ? 1 : 0),
});

/**
 * Pure function. The challenges a set of counts has newly completed.
 *
 * @param {{heads: number, kills: number, far: number}} stats
 * @param {string[]} done - challenge keys already completed
 * @returns {string[]}
 *
 * @example newlyDone({heads: 50, kills: 60, far: 3}, []) // ["headhunter"]
 * @example newlyDone({heads: 50, kills: 60, far: 3}, ["headhunter"]) // []
 */
export const newlyDone = (stats, done) => Object.keys(CHALLENGES).filter(k => !done.includes(k) && stats[CHALLENGES[k].stat] >= CHALLENGES[k].goal);

/**
 * Pure function. The next skin when stepping through a gun's earned skins: the one after `current`, wrapping to none (an empty string) after the last.
 *
 * @example nextSkin(["gold", "crimson"], undefined) // "gold"
 * @example nextSkin(["gold", "crimson"], "gold") // "crimson"
 * @example nextSkin(["gold", "crimson"], "crimson") // ""
 * @example nextSkin(["gold"], "desert") // "gold"  (a kit skin steps to the first earned one)
 */
export function nextSkin(earned, current) {
  const at = earned.indexOf(current);
  return at === earned.length - 1 && at >= 0 ? "" : earned[at + 1];
}

/**
 * Pure function. The lines a gun's Field Guide entry shows: each challenge with progress, or its reward when done.
 *
 * @example masteryLines({heads: 12, kills: 5, far: 0}, []) // ["Headhunter: 12 / 50 headshots", "Sharpshooter: 0 / 20 kills from 40 blocks away", "Veteran: 5 / 100 kills"]
 * @example masteryLines({heads: 50, kills: 5, far: 0}, ["headhunter"])[0] // "Headhunter: done, Crimson skin"
 */
export const masteryLines = (stats, done) => Object.entries(CHALLENGES).map(([key, c]) =>
  done.includes(key) ? `${c.name}: done, ${SKINS[c.skin].name} skin` : `${c.name}: ${Math.min(stats[c.stat], c.goal)} / ${c.goal} ${c.text.replace(/^\d+ /, "")}`);

export class Mastery {
  /** @param {object} game - needs say, sound */
  constructor(game) { this.g = game; this.stats = {}; this.done = {}; }

  /** Query. The counts of a gun. */
  statsOf(gunKey) { return this.stats[gunKey] ?? {heads: 0, kills: 0, far: 0}; }

  /** Query. The earned skin names of a gun, in the order they were earned. */
  earned(gunKey) { return (this.done[gunKey] ?? []).map(k => CHALLENGES[k].skin); }

  /** Command. Counts a hit for a gun; says so and returns the skin when a challenge completes. @returns {string|null} the skin just earned */
  record(gunKey, hit) {
    const stats = this.stats[gunKey] = addHit(this.statsOf(gunKey), hit), done = this.done[gunKey] ??= [], won = newlyDone(stats, done);
    done.push(...won);
    for (const k of won) { this.g.say(`Mastery: ${CHALLENGES[k].name} with ${GUNS[gunKey].name}. ${SKINS[CHALLENGES[k].skin].name} skin earned (Shift + H to wear it)`); this.g.sound("level"); }
    return won.length ? CHALLENGES[won.at(-1)].skin : null;
  }

  /** Query. The Field Guide lines of a gun. */
  lines(gunKey) { return masteryLines(this.statsOf(gunKey), this.done[gunKey] ?? []); }

  /** Query. Saved state. */
  toJSON() { return {stats: this.stats, done: this.done}; }

  /** Command. Restores the counts (a gun or challenge that no longer exists is dropped). @param {{stats?: object, done?: object}} [spec] @param {(key: string) => boolean} known - whether a gun key exists */
  fromJSON(spec, known) {
    this.stats = Object.fromEntries(Object.entries(spec?.stats ?? {}).filter(([k]) => known(k)));
    this.done = Object.fromEntries(Object.entries(spec?.done ?? {}).filter(([k]) => known(k)).map(([k, v]) => [k, v.filter(c => CHALLENGES[c])]));
  }
}
