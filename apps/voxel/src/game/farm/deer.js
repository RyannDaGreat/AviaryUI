/**
 * Wild deer under the real rules (hunt5 R1(b), main's ruling, not approved by the owner): a deer has a sex (the game's own: the look "doe" has no antlers, the look "stag" has),
 * a doe near a stag carries a fawn for DEER.gestationDays and bears it near herself, the fawn grows up in DEER.adultDays. Nothing refills a wood: a wood with no doe, or no stag,
 * gets no more deer (alive/herds.js stops natural re-rolls under the same rules).
 * The same shape as flock.js: `liveDeers` once a second from care.js tick, all times in game days (the world clock).
 * Not saved: the look (so the sex) is; the age and a pregnancy are not (a reloaded deer is a grown one that is not pregnant).
 */
import {DEER} from "./numbers.js";
import {ANIMAL_CAP} from "../animals.js";
import {setSize, BABY_SCALE} from "./look.js";
import {worldDays} from "./flock.js";

/** How far from the doe (blocks) a fawn is born, and how high above her feet. */
const FAWN_SPREAD = 1, FAWN_LIFT = 0.1;
/** The looks of deer (animals.js LOOKS.deer) by sex: the stag wears antlers. */
const LOOK_OF = {doe: "doe", buck: "stag"};

/**
 * Pure function. The sex of a deer look.
 * @example sexOfLook("stag") // "buck"
 * @example sexOfLook("doe") // "doe"
 * @param {string} look
 * @returns {"doe"|"buck"}
 */
export const sexOfLook = look => (look === LOOK_OF.buck ? "buck" : "doe");

/**
 * Pure function. The sex of a newborn deer from a roll in [0, 1).
 * @example sexOfRoll(0.2) // "doe"
 * @example sexOfRoll(0.9) // "buck"
 * @param {number} roll
 * @returns {"doe"|"buck"}
 */
export const sexOfRoll = roll => (roll < DEER.doeShare ? "doe" : "buck");

/**
 * Pure function. One step of a doe's pregnancy. `pregnantDays` is null when not pregnant. She conceives when a buck is near; she bears when the term is over and the wood has room (else she keeps carrying).
 *
 * @param {number|null} pregnantDays - days carried so far, or null
 * @param {number} days - game days since the last step
 * @param {boolean} buckNear - a grown buck within DEER.mateRange
 * @param {boolean} room - fewer deer than the wood's cap within reach
 * @returns {{pregnantDays: number|null, born: number}} fawns born this step
 * @example stepDoe(null, 0.1, true, true) // {pregnantDays: 0, born: 0}
 * @example stepDoe(null, 0.1, false, true) // {pregnantDays: null, born: 0}
 * @example stepDoe(6.5, 0.2, false, true) // {pregnantDays: null, born: 1}
 * @example stepDoe(6.5, 0.2, false, false) // {pregnantDays: 6.6, born: 0}
 */
export function stepDoe(pregnantDays, days, buckNear, room) {
  if (pregnantDays === null) return {pregnantDays: buckNear ? 0 : null, born: 0};
  const carried = pregnantDays + days;
  if (carried < DEER.gestationDays) return {pregnantDays: carried, born: 0};
  return room ? {pregnantDays: null, born: DEER.fawnsPerBirth} : {pregnantDays: DEER.gestationDays, born: 0};
}

/** Days per step when a folded herd is aged (small against the 6.6 day term, so births land within a step of when the live rule gives them; invented). */
const FOLD_STEP = 0.25;

/**
 * Pure function. The breeding law for a herd that was folded into a token (hunt5 follow-up 1, main's ruling, not approved by the owner): the same rule as `liveDeer`, applied to the days it was away.
 * All members count as one herd (a buck is near every doe). Fawns grow after DEER.adultDays, a doe bears after her term, nobody is born above `cap`.
 *
 * @param {Array<{look: string, fawn: boolean, ageDays: number, pregnantDays: number|null}>} members
 * @param {number} days - game days the herd was folded
 * @param {() => number} [rand] - uniform [0, 1): the sex of each fawn
 * @param {number} [cap] - the wood's cap
 * @returns {Array<object>} the herd after those days (new array; the input is not changed)
 * @example ageFolded([{look: "doe", fawn: false, ageDays: 6, pregnantDays: null}], 20).length // 1 (no stag: no fawns)
 * @example ageFolded([{look: "doe", fawn: false, ageDays: 6, pregnantDays: null}, {look: "stag", fawn: false, ageDays: 6, pregnantDays: null}], 7, () => 0).length // 3
 */
export function ageFolded(members, days, rand = Math.random, cap = ANIMAL_CAP.deer) {
  let herd = members.map(m => ({...m}));
  for (let done = 0; done < days; done += FOLD_STEP) {
    const step = Math.min(FOLD_STEP, days - done), stag = herd.some(m => !m.fawn && sexOfLook(m.look) === "buck"), born = [];
    for (const m of herd) {
      if (m.fawn) { m.ageDays += step; if (m.ageDays >= DEER.adultDays) m.fawn = false; continue; }
      if (sexOfLook(m.look) !== "doe") continue;
      const next = stepDoe(m.pregnantDays, step, stag, herd.length + born.length < cap);
      m.pregnantDays = next.pregnantDays;
      for (let i = 0; i < next.born; i++) born.push({look: LOOK_OF[sexOfRoll(rand())], fawn: true, ageDays: 0, pregnantDays: null});
    }
    herd = [...herd, ...born];
  }
  return herd;
}

/** Query. The state of a deer a token keeps: its look and its life (an unseen one is a grown deer that is not pregnant). @param {object} m - a deer */
export const memberOf = m => ({look: m.variant.look, fawn: !!m.herdLife?.fawn, ageDays: m.herdLife?.ageDays ?? DEER.adultDays, pregnantDays: m.herdLife?.pregnantDays ?? null});

/** Query. Whether a creature is a deer the real rules run (not another player's, not gone). */
const isLiveDeer = m => m.kind === "deer" && !m.puppet && !m.removed;

/** Query. Whether a grown buck stands within DEER.mateRange of a doe. @param {object} g - the game @param {object} doe */
function buckNear(g, doe) {
  return g.mobs.list.some(o => isLiveDeer(o) && sexOfLook(o.variant.look) === "buck" && !o.herdLife?.fawn && Math.hypot(o.body.x - doe.body.x, o.body.z - doe.body.z) <= DEER.mateRange);
}

/** Command. A doe bears `n` fawns round herself: each of a random sex, in her herd, small. Returns the fawns. */
function bear(g, doe, n, day) {
  const b = doe.body, fawns = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const fawn = g.mobs.spawn("deer", b.x + Math.cos(a) * FAWN_SPREAD, b.y + FAWN_LIFT, b.z + Math.sin(a) * FAWN_SPREAD, {group: doe.group, home: doe.home, wild: true, variant: {look: LOOK_OF[sexOfRoll(Math.random())]}});
    setSize(fawn, BABY_SCALE);
    fawn.herdLife = {fawn: true, ageDays: 0, pregnantDays: null, lastDay: day};
    fawns.push(fawn);
  }
  return fawns;
}

/**
 * Command. One second of a deer's life under the real rules. Reads the world clock; writes `m.herdLife`; a fawn grows up (setSize), a doe may conceive or bear (a new deer is spawned).
 *
 * @param {object} g - the game @param {object} m - a deer @param {number} day - worldDays(g)
 * @returns {void}
 */
export function liveDeer(g, m, day) {
  const life = m.herdLife ??= {fawn: false, ageDays: DEER.adultDays, pregnantDays: null, lastDay: day}, days = Math.max(0, day - life.lastDay);
  life.lastDay = day;
  if (life.fawn) {
    life.ageDays += days;
    if (life.ageDays >= DEER.adultDays) { life.fawn = false; setSize(m, 1); }
    return;
  }
  if (sexOfLook(m.variant.look) !== "doe") return;
  const room = g.mobs.countNearWithFolded("deer", m.body.x, m.body.z) < ANIMAL_CAP.deer; // a deer the world folded for a moment (stranded on a roof) still counts
  const next = stepDoe(life.pregnantDays, days, buckNear(g, m), room);
  life.pregnantDays = next.pregnantDays;
  if (next.born) bear(g, m, next.born, day);
}

/** Command. The deer step for every deer of the creature list (called by care.js tick under the real rules). @param {object} farm */
export function liveDeers(farm) {
  const g = farm.g, day = worldDays(g);
  for (const m of [...g.mobs.list]) if (isLiveDeer(m)) liveDeer(g, m, day);
}
