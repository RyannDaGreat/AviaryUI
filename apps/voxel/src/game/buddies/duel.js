/**
 * Wild duels: the moment your Buddy (out of its ball) turns on a wild creature, the two are in a real-time duel. The HUD shows the wild creature
 * on the battle bar (the trainer battle's bar, ui/BuddyHud.svelte), and the end is told: a win gives the Buddy extra experience (WIN_BONUS of the
 * foe's health on top of the kill's own, runtime.js `gainXp`) and counts a win on its record (`rec.wins`); losing (the Buddy faints or is called back)
 * costs nothing more than the faint. There is no turn order: the fight is the Buddy's own AI (ai.js), its level and moves (rules.js, creatures' buddy records).
 * A trainer battle (battle.js) is its own thing and is never also a duel.
 */
import {startLevel} from "./rules.js";
import {hdist} from "../animals.js";

/** Share of the foe's health a win adds to the Buddy's experience, on top of what the kill gave. */
export const WIN_BONUS = 0.5;
/** A duel that has drifted this far apart (blocks) is over (the foe ran, the Buddy was called away). */
export const DUEL_ABANDON = 48;

/**
 * Pure function. The extra experience of a won duel.
 * @param {number} foeHealth - the foe kind's full health
 * @returns {number}
 * @example winBonus(110) // 55 (a won duel against the big biped)
 * @example winBonus(6) // 3
 */
export const winBonus = foeHealth => foeHealth * WIN_BONUS;

export class Duels {
  /** @param {object} rt - the Buddies runtime */
  constructor(rt) { this.rt = rt; this.foe = null; this.buddy = null; }

  /** Command. One step: starts a duel when the Buddy out has a wild target, ends it when the foe falls or the Buddy leaves. Told once each. */
  update() {
    const rt = this.rt, out = rt.active?.mob, tgt = out?.buddyTarget;
    if (!this.foe) {
      if (tgt && !tgt.buddy && !tgt.owner && !tgt.removed && !rt.battles.fight) {
        this.foe = tgt; this.buddy = out;
        rt.g.say(`${out.buddy.name} squares up to the wild ${tgt.def.name}`);
      }
      return;
    }
    const foe = this.foe, buddy = this.buddy;
    if (foe.removed || foe.health <= 0) this.end(buddy.removed ? false : buddy.health > 0);
    else if (buddy.removed || rt.active?.mob !== buddy) this.end(false);
    else if (hdist(buddy.body, foe.body) > DUEL_ABANDON) this.end(null);
  }

  /** Command. The duel is over: `won` true (the Buddy stands), false (it left or fainted), null (drifted apart: no word). */
  end(won) {
    const rt = this.rt, {foe, buddy} = this;
    this.foe = this.buddy = null;
    if (won === null) return;
    if (won) {
      const rec = buddy.buddy;
      rec.wins = (rec.wins ?? 0) + 1;
      rt.gainXp(buddy, {def: {health: winBonus(foe.def.health)}});
      rt.g.say(`${rec.name} won the duel against the wild ${foe.def.name} (${rec.wins} won)`);
    } else rt.g.say(`The duel with the wild ${foe.def.name} is lost: ${buddy.buddy?.name ?? "your Buddy"} rests`);
  }

  /** Query. The battle bar of the duel, or null: the same shape battle.js gives a trainer battle. */
  hud() {
    const foe = this.foe;
    if (!foe) return null;
    return {trainer: "Wild duel", left: 1, of: 1, boss: false, rival: {name: foe.def.name, level: startLevel(foe.def.health), health: Math.max(0, foe.health), max: foe.def.health}};
  }

  /** Command. Leaving the world: the duel is forgotten. */
  clear() { this.foe = this.buddy = null; }
}
