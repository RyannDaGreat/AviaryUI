/**
 * Inspect at run time (`game.inspect`): what the game says when you right click an empty hand on something. The narrations are in
 * registry.js (how to add them) and the text files next to it; which line is said is decided by core.js.
 */
import {dayPart, baseKey, hashOf, pick, covers} from "./core.js";
import {blockEntry, planRules, planKinds, whereRules, mobByKind, propByName} from "./registry.js";
import {blocks} from "../blocks.js";
import {plansOverlapping} from "../structures.js";
import {NATURAL} from "../structures/kinds.js";

/** Query. Where a structure kind comes in the world generator's order (later kinds draw over earlier ones). */
const order = kind => NATURAL.findIndex(k => k.name === kind);

/** Quiet volume of the page sound that goes with a narration. */
const LOOK_VOLUME = 0.3;

export class Inspect {
  /** Command. Makes the narrator of a game. */
  constructor(game) { this.g = game; this.counts = new Map(); }

  /** Command. Forgets how often things were looked at (a world starts). */
  reset() { this.counts.clear(); }

  /** Query. What the lines may depend on now: part of the day, weather, biome, places seen, flags. */
  context() {
    const g = this.g;
    return {time: dayPart(g.timeOfDay), weather: g.weather.active ? g.weather.kind : "clear", biome: g.biome()?.key ?? "", seen: g.vignettes.seen, flags: g.vignettes.flags};
  }

  /** Query. How many times a thing was looked at (`slot` is a string that names it). */
  looks(slot) { return this.counts.get(slot) ?? 0; }

  /** Command. Says the line of an entry for a thing, counts the look and remembers it as a flag. Returns whether anything was said. */
  narrate(entry, slot, seed, at) {
    const count = this.looks(slot), text = pick(entry, this.context(), count, seed);
    if (text === null) return false;
    this.counts.set(slot, count + 1);
    this.g.vignettes.flags.add(`looked:${entry.id}`);
    this.g.say(text);
    if (at) this.g.sound("ui_open", at.x, at.y, at.z, {volume: LOOK_VOLUME});
    return true;
  }

  /** Query. The first narration of a placed structure or a test that covers a block, or undefined. */
  areaEntry(t) {
    const g = this.g;
    for (const w of whereRules) if (w.test(t, g)) return w.entry;
    for (const kind of planKinds().sort((a, b) => order(b) - order(a))) {  // later kinds draw over earlier ones, so they speak first
      for (const p of plansOverlapping(g.world.terrain, kind, [t.x, t.z, t.x, t.z]).filter(p => covers(p, t.x, t.z))) {
        const rule = planRules.find(r => r.kind === kind && (r.type === null || r.type === p.type));
        if (rule) return rule.entry;
      }
    }
    return undefined;
  }

  /**
   * Command. Looks at the block aimed at. The block's own narration and the structure it stands in take turns (the block first).
   *
   * @param {{x: number, y: number, z: number, id: number}} t
   * @returns {boolean} whether a line was said
   */
  use(t) {
    const key = blocks[t.id].key, thing = blockEntry(key, baseKey(key));
    const area = thing?.area === false ? undefined : this.areaEntry(t);
    const here = `@${t.x},${t.y},${t.z}`, turn = this.looks(here);
    const entry = thing && area ? (turn % 2 === 0 ? thing : area) : thing ?? area;
    if (!entry) return false;
    this.counts.set(here, turn + 1);
    return this.narrate(entry, `${entry.id}${here}`, hashOf(t.x, t.y, t.z), {x: t.x + 0.5, y: t.y + 0.5, z: t.z + 0.5});
  }

  /** Command. The next line about a kind of creature, counted as a look but not said (the info card of farm/ shows it). Returns the text, or null when the kind has none. */
  mobLine(m) {
    const entry = mobByKind.get(m.kind);
    if (!entry) return null;
    const slot = `mob:${m.kind}`, count = this.looks(slot), text = pick(entry, this.context(), count, hashOf(m.body.x, m.body.z));
    if (text !== null) this.counts.set(slot, count + 1);
    return text;
  }

  /** Command. Looks at a creature. Returns whether a line was said. */
  useMob(m) {
    const entry = mobByKind.get(m.kind);
    return entry ? this.narrate(entry, `mob:${m.kind}`, hashOf(m.body.x, m.body.z), {x: m.body.x, y: m.body.y, z: m.body.z}) : false;
  }

  /** Command. Looks at a spot of a scene: it says its own `say`, or the narration of its `inspect` name. Returns whether a line was said. */
  lookAt(e) {
    const entry = e.inspect ? propByName.get(e.inspect) : e.say ? {id: `spot:${e.id}`, lines: [e.say], chain: false} : undefined;
    if (e.inspect && !entry) throw new Error(`inspect: no narration for prop "${e.inspect}"`);
    return entry ? this.narrate(entry, `spot:${e.id}`, hashOf(e.x, e.z), e) : false;
  }
}
