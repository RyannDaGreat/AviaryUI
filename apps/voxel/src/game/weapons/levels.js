/**
 * The gun levels of one world: experience per gun kind (saved with the world by military/guns.js), the attachments the pack holds, and the
 * gun as it fires now (progress.js `tuned`, cached until the level or the attachments change).
 */
import {GUNS} from "../military/data.js";
import {ATTACHMENTS} from "./data.js";
import {activeAttachments, levelOf, tuned} from "./progress.js";

/** Seconds between looks at the pack for attachments. */
const PACK_LOOK_EVERY = 0.25;

export class Levels {
  /** @param {object} game - needs player, inventory, say, sound */
  constructor(game) {
    this.g = game;
    this.xp = {};      // gun key -> experience points
    this.packed = [];  // attachment keys in the pack
    this.cache = {};   // gun key -> {sig, gun}
    this.look = 0;
  }

  /** Command. Looks at the pack for attachments now and then (creative mode has every attachment). @param {number} dt */
  update(dt) {
    this.look -= dt;
    if (this.look > 0) return;
    this.look = PACK_LOOK_EVERY;
    const g = this.g;
    this.packed = Object.keys(ATTACHMENTS).filter(k => g.player.mode === "creative" || g.inventory.count(k) > 0);
  }

  /** Query. Level of a gun kind. @param {string} key */
  level(key) { return levelOf(this.xp[key] ?? 0); }

  /** Query. The gun as it fires now: its design tuned by its level and the attachments in the pack. @param {string} key - a military/data.js GUNS key */
  gunOf(key) {
    const level = this.level(key), attachments = activeAttachments(level, this.packed), sig = `${level}|${attachments}`, cached = this.cache[key];
    if (cached?.sig === sig) return cached.gun;
    const gun = tuned(GUNS[key], key, level, attachments);
    this.cache[key] = {sig, gun};
    return gun;
  }

  /** Command. Adds experience to a gun kind; a new level is announced with what it unlocks. */
  gain(key, amount) {
    if (!GUNS[key]) return; // a vehicle's gun (weapons/mounts.js) is not a gun of the pack: no experience
    const before = this.level(key);
    this.xp[key] = (this.xp[key] ?? 0) + amount;
    const now = this.level(key);
    if (now === before) return;
    const unlocked = Object.values(ATTACHMENTS).filter(a => a.level > before && a.level <= now).map(a => a.name);
    this.g.say(`${GUNS[key].name} is now level ${now}.${unlocked.length ? ` Unlocked: ${unlocked.join(", ")}.` : ""}`);
    this.g.sound("level");
  }

  /** Query. Saved state: experience by gun kind (rounded). */
  toJSON() { return Object.fromEntries(Object.entries(this.xp).map(([k, v]) => [k, Math.round(v)])); }

  /** Command. Restores experience; kinds that no longer exist are dropped. */
  fromJSON(spec) {
    this.xp = Object.fromEntries(Object.entries(spec ?? {}).filter(([k]) => GUNS[k]));
    this.cache = {};
  }
}
