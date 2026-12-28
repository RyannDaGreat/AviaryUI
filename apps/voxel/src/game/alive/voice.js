/**
 * Voices of animals (living-world plans D2, D3 and D7, agents/plans/alive.md). Each animal calls at its own pitch, a resting one calls a third
 * as often (mobs.js `idleSound`), the woods' birds go quiet after a loud sound and come back one call at a time (sound/index.js birds),
 * and herd mates answer each other (Answers).
 */
import {hash01} from "../finds/motion.js";
import {GOAL} from "./drives.js";

/** An animal's pitch lies within this share of the kind's own (0.08: about a semitone and a half either way). */
const VOICE_SPREAD = 0.08;
/** A resting animal (in bed at night, or sheltering) calls this many times less often. */
export const REST_CALLS = 3;
/** After a loud sound the birds are silent this many seconds, then come back over RETURN_SECONDS, the first few calls far apart. */
export const HUSH_SECONDS = 12, RETURN_SECONDS = 28;

/**
 * Pure function. The pitch of animal `id` (1 = the kind's own).
 * @param {number} id - mobs.js creature id
 * @returns {number}
 * @example voicePitch(7) === voicePitch(7) // true (the same animal, the same voice)
 * @example [1, 2, 3].map(id => voicePitch(id).toFixed(3)) // ["0.959", "0.924", "0.958"] (three animals, three pitches within ±0.08)
 */
export const voicePitch = id => 1 + VOICE_SPREAD * (hash01(id) * 2 - 1);

/**
 * Pure function. How much more seldom a creature with goal `goal` calls (alive/drives.js GOAL).
 * @example callSpacing(GOAL.wander) // 1
 * @example callSpacing(GOAL.bed) // 3
 */
export const callSpacing = goal => (goal === GOAL.bed || goal === GOAL.shelter ? REST_CALLS : 1);

/**
 * Pure function. The share of the usual bird calls `since` seconds after the last loud sound the woods heard: none for HUSH_SECONDS,
 * then a slow return (squared, so the first birds call alone) to all of them RETURN_SECONDS later.
 * @param {number} since - seconds (Infinity: nothing loud yet)
 * @returns {number} 0..1
 * @example birdShare(5) // 0
 * @example birdShare(12 + 14) // 0.25
 * @example birdShare(Infinity) // 1
 */
export function birdShare(since) {
  const u = Math.min(1, Math.max(0, (since - HUSH_SECONDS) / RETURN_SECONDS));
  return u * u;
}

/** A herd mate answers a call after this many seconds [fixed, random]: long enough to hear it as an answer, not an echo. */
const ANSWER_DELAY = [0.6, 1.2];
/** This share of calls get an answer (the rest go unanswered, so it does not sound like a machine). */
const ANSWER_SHARE = 0.85;
/** A mate farther than this many blocks from the caller does not hear it. */
const ANSWER_RANGE = 40;

/**
 * Pure function. The mate of `m` that answers its call: the nearest other member of its group within ANSWER_RANGE, or null.
 * @param {object} m - the caller (mobs.js creature: body {x, z})
 * @param {object[]} mates - its group (mobs.js `groups`), itself included
 * @returns {object|null}
 * @example answererOf(a, [a, b, c]) // b (b stands 3 blocks from a, c 20)
 * @example answererOf(a, [a]) // null (alone: nobody answers)
 */
export function answererOf(m, mates) {
  let best = null, bestD = ANSWER_RANGE * ANSWER_RANGE;
  for (const f of mates) {
    if (f === m || f.removed) continue;
    const dx = f.body.x - m.body.x, dz = f.body.z - m.body.z, d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

/**
 * Herd mates answer each other (living-world plan D7): when a creature in a group calls (mobs.js `idleSound`, hook `called`), its
 * nearest mate answers once, a moment later, in its own voice. An answer is never answered, so a herd does not chatter without end;
 * a straggler calls more often while it trots back (animals.js `herd`), and its mates answer from where it is going.
 */
export class Answers {
  constructor() { this.due = []; } // [{mate, at}] answers waiting for their moment

  /**
   * Command (rolls Math.random; adds to `due`). Creature `m` of `mobs` called: maybe schedules one answer from its nearest mate.
   * @param {object} m @param {object} mobs - mobs.js manager (`groups`, `time`)
   */
  heard(m, mobs) {
    if (m.group === undefined || Math.random() >= ANSWER_SHARE) return;
    const mate = answererOf(m, mobs.groups.get(m.group)?.mobs ?? []);
    if (!mate || this.due.some(d => d.mate === mate)) return;
    this.due.push({mate, at: mobs.time + ANSWER_DELAY[0] + Math.random() * ANSWER_DELAY[1]});
  }

  /** Command. Plays the answers whose moment has come (through the manager's sound hook, at the mate's place and pitch). */
  update(mobs) {
    for (let i = this.due.length - 1; i >= 0; i--) {
      const {mate, at} = this.due[i];
      if (at > mobs.time) continue;
      this.due.splice(i, 1);
      const b = mate.body, snd = mate.def.snd?.idle;
      if (!mate.removed && snd) mobs.hooks.sound(snd, b.x, b.y + 0.5, b.z, {pitch: voicePitch(mate.id)});
    }
  }
}
