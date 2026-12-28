/**
 * The Plague Clinic's research (a quest line): the doctor wants samples of the rot of every kind of zombie, `NEED` of each. Right click the doctor with a sample in hand and it
 * is handed in (one at a time); the doctor says how far the research is. A kind's samples are paid in coins; when all six kinds are done the doctor makes the Plague Serum, gives
 * `SERUMS` of them, and the research starts again. The progress is a map kind -> samples handed in, saved with the Field Guide (sundries/fieldguide.js).
 */
import {SAMPLE_KINDS} from "./gear.js";

/** Samples of each kind the research needs. */
export const NEED = 2;
/** Coins paid when the second sample of a kind makes it done, and Plague Serums given when all six kinds are done. */
export const KIND_COINS = 4, SERUMS = 2;
/** Key of the shop kind of the clinic (shops/kinds.js). */
export const CLINIC = "clinic";

/**
 * Pure function. The result of handing in one sample of a kind. The progress is not changed: `next` is the new one.
 *
 * @param {Map<string, number>} progress - kind -> samples handed in so far
 * @param {string} kind - a zombie kind of SAMPLE_KINDS
 * @returns {{next: Map<string, number>, taken: boolean, kindDone: boolean, allDone: boolean}} `taken` is false when this kind is already done (the sample is kept)
 *
 * @example handIn(new Map(), "runner").next.get("runner") // 1
 * @example handIn(new Map([["runner", 1]]), "runner").kindDone // true
 * @example handIn(new Map([["runner", 2]]), "runner").taken // false
 * @example handIn(new Map(SAMPLE_KINDS.slice(1).map(k => [k, 2])).set("zombie", 1), "zombie").allDone // true
 */
export function handIn(progress, kind) {
  const have = progress.get(kind) ?? 0;
  if (have >= NEED) return {next: progress, taken: false, kindDone: false, allDone: false};
  const next = new Map(progress).set(kind, have + 1);
  return {next, taken: true, kindDone: have + 1 >= NEED, allDone: SAMPLE_KINDS.every(k => (next.get(k) ?? 0) >= NEED)};
}

/**
 * Pure function. The doctor's line about the research.
 *
 * @param {Map<string, number>} progress @param {(kind: string) => string} nameOf - zombie kind -> its name
 * @returns {string}
 *
 * @example researchLine(new Map(), k => k) // "Research: 0 of 6 kinds done. I need 2 samples of each: zombie, runner, brute, spitter, bloater, armored."
 * @example researchLine(new Map([["zombie", 2], ["runner", 1]]), k => k) // "Research: 1 of 6 kinds done. Still needed: runner 1, brute 2, spitter 2, bloater 2, armored 2."
 */
export function researchLine(progress, nameOf) {
  const left = SAMPLE_KINDS.filter(k => (progress.get(k) ?? 0) < NEED);
  const done = SAMPLE_KINDS.length - left.length;
  if (!done && !progress.size) return `Research: 0 of ${SAMPLE_KINDS.length} kinds done. I need ${NEED} samples of each: ${SAMPLE_KINDS.map(nameOf).join(", ")}.`;
  return `Research: ${done} of ${SAMPLE_KINDS.length} kinds done. Still needed: ${left.map(k => `${nameOf(k)} ${NEED - (progress.get(k) ?? 0)}`).join(", ")}.`;
}

/**
 * Command. The right click of a sample on the doctor (called from plague/infection.js `plagueUse`): takes the sample, pays and says. Needs the hooks `research` (the saved
 * progress: {get(), set(map)}) and `drop`/`say`/`consumeHeld` of mobs.js.
 *
 * @param {object} mobs @param {object} m - the doctor (a gnome whose shop is the clinic) @param {string} heldKey
 * @returns {boolean} whether the click was used
 */
export function clinicUse(mobs, m, heldKey) {
  if (m.shop !== CLINIC || !heldKey?.startsWith("sample_")) return false;
  const kind = heldKey.slice("sample_".length), h = mobs.hooks, b = m.body;
  if (!SAMPLE_KINDS.includes(kind)) return false;
  const r = handIn(h.research.get(), kind);
  if (!r.taken) { h.say(`I have enough of that one. ${researchLine(r.next, k => k)}`); return true; }
  h.consumeHeld(); h.research.set(r.next);
  if (r.allDone) {
    h.drop("plague_serum", SERUMS, b.x, b.y + 0.6, b.z);
    h.research.set(new Map());
    h.say("The research is done. Here is the Plague Serum. We start again whenever you bring more.");
  } else if (r.kindDone) { h.drop("gnome_coin", KIND_COINS, b.x, b.y + 0.6, b.z); h.say(`That kind is done. ${researchLine(r.next, k => k)}`); }
  else h.say(`Thank you. ${researchLine(r.next, k => k)}`);
  return true;
}
