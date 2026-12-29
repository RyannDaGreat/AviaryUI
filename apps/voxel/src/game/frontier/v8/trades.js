// Frontier v8 commitment for trades (report section 25, item 3). A person changes trade only when three things hold together: they are
// not satisfied, they know an alternative from something more than hearsay, and something happened that makes them act. Hearsay alone
// only opens the question (they go and find out). A calling resists leaving the trade and pulls toward itself. All pure.
import {ID, MIND, DAYS_PER_YEAR} from "./data.js";

/**
 * Pure function. How long a person gives a new trade before thinking of another, in days: ID.commitYears, longer for the patient
 * (x 0.5 + patience), shorter for those who value freedom (x ID.freedomShort).
 * @example commitDaysOf({tr: {patient: 0.5}, values: []}) // 36 (three years)
 * @example commitDaysOf({tr: {patient: 1}, values: ["freedom"]}) // 40.5
 */
export function commitDaysOf(n) { return ID.commitYears * DAYS_PER_YEAR * (0.5 + n.tr.patient) * (n.values.includes("freedom") ? ID.freedomShort : 1); }

/**
 * Pure function. How satisfied a person is with their trade: its expected pay over the town's usual pay (ref), changed by the heart:
 * a calling met raises it, a calling unmet (a job that is not their calling while they have one) lowers it, hunger lowers it.
 * Their joy (activity.js: how the recent blocks of their months felt, 1 = usual) moves it by ID.act.joyHold x (joy - joyRef). Below ID.satLow they are not satisfied.
 * @example satisfactionOf({job: 0, calling: -1, hunger: 0, joy: 1}, 6, 6) // 1
 * @example satisfactionOf({job: 0, calling: 7, hunger: 0, joy: 1}, 6, 6) // 0.7 (a smith at heart working a field)
 * @example satisfactionOf({job: 7, calling: 7, hunger: 0, joy: 1}, 6, 6) // 1.5
 * @example satisfactionOf({job: 0, calling: -1, hunger: 0, joy: 0.5}, 6, 6) // 0.85 (a gloomy month dulls the trade)
 */
export function satisfactionOf(n, cur, ref) {
  const heart = n.calling < 0 ? 1 : n.job === n.calling ? 1 + ID.callingHold : 1 - ID.callingPull;
  return (cur / Math.max(ref, MIND.payFloor)) * heart * (1 - n.hunger) * (1 + ID.act.joyHold * (n.joy - ID.act.joyRef + ID.taste.joyK * n.feast));
}

/**
 * Pure function. What made them act, or null: shock (hungry, afraid, pay collapsed to under ID.shockPay of the usual, or a robbery,
 * hunger or loss in the last year), opening (the town hires for it), offer (a master will teach them), calling (it is their calling),
 * life (a wedding, birth or adoption in the last year and it pays more), chance (it pays at least ID.chance more than their job).
 * @example triggerOf({hunger: 0.5, fear: 0, mem: [], calling: -1, job: 0}, {pay: 6, ref: 6, ratio: 1.1}, 0) // "shock"
 * @example triggerOf({hunger: 0, fear: 0, mem: [], calling: 7, job: 0}, {pay: 6, ref: 6, ratio: 1.1, best: 7}, 0) // "calling"
 * @example triggerOf({hunger: 0, fear: 0, mem: [], calling: -1, job: 0}, {pay: 6, ref: 6, ratio: 1.05}, 0) // null
 */
export function triggerOf(n, c, day) {
  const recent = kinds => n.mem.some(r => kinds.includes(r.kind) && day - r.day < DAYS_PER_YEAR);
  if (n.hunger > MIND.restless || n.fear > ID.shockFear || c.pay < ID.shockPay * c.ref || recent(["robbed", "hunger", "loss"])) return "shock";
  if (c.opening) return "opening";
  if (c.offer) return "offer";
  if (n.calling >= 0 && c.best === n.calling && n.job !== n.calling) return "calling";
  if (c.ratio > 1 && recent(["wed", "born", "adopt"])) return "life";
  if (c.ratio >= 1 + ID.chance) return "chance";
  return null;
}

/** Pure function. A trigger in plain words, for the reason of a plan. @example triggerText("opening") // "the town is hiring" */
export function triggerText(t) {
  return {shock: "hard times", opening: "the town is hiring", offer: "a master offered to teach", calling: "it is their calling", life: "their household changed", chance: "it pays clearly more"}[t];
}
