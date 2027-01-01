/**
 * A hole in a person's own house is a duty of the day (day/emergent.js addDuty, body rule; main's ruling 12-30, not approved by the owner), offered like the stall and the shop: no clock leg decides it. A member of the household who knows of the hole takes it
 * when it matters more than what he is doing: night or rain is due within URGENT_HOURS, so the hole must be shut before it comes. On a dry morning with nothing coming the hole may wait: the members who are not at work mend it as before (mendrun.js), and a worker
 * comes to it when his work is done. The mending itself is MendErrands' (mendrun.js: look at the hole, get the block, set it): the duty puts the person at the hole and frees him from "is at work" (busyWhy) so the errand takes him; it ends when the
 * house has no known hole, when nothing is due any more, or when every known hole has been refused today (the refusal is said by mendrun.js: the card, the house, the town log).
 * Glossary: urgent = night or wet weather is due within URGENT_HOURS of now; known = the household was told of the hole (mend.js `told`). Goods exposed to the weather are not modelled yet: they are not a reason here.
 * Every number here is invented, not approved by owner (URGENT_HOURS is the bar MD2's "within 3 h").
 */
import {itemOps} from "./crewstock.js";
import {cellKey} from "./mend.js";
import {wetKind} from "./shelter.js";
import {DARK_SHARE} from "./day/tasks.js";
import {currentOf} from "./day/run.js";

/** Game hours ahead within which night or rain makes a hole in the house matter more than the work under way. A STAND-IN, not a reason: the test scene of the bar MD2 (b) used "within 3 h". The rule it stands for (theory10): a member leaves work at the latest start, t_dark - (walk home + mend time) x (1 + CV of his walk); not built. Not approved by the owner. */
export const URGENT_HOURS = 3;
/** Game hours in a day (the day is 24 hours; the clock's hour is a 24th of a day). */
const DAY_HOURS = 24;
/** The word of the duty's walk (the card: what the person does). */
export const MEND_DOING = "is going to mend the hole in the house";

/**
 * Pure function. Whether night is due within `hours` of the time of day: the open sky turns dark at `darkAt` (tasks.js DARK_SHARE) and the person is within `hours` before it (after it the dark has come: the hole cannot be mended by sight).
 * @param {number} tod - share of the day (0 sunrise) @param {number} darkAt - share of the day the sky is dark @param {number} [hours] @returns {boolean}
 * @example nightDue(0.36, 0.476) // true (2.8 h before dark)
 * @example nightDue(0.25, 0.476) // false (noon: 5.4 h before dark)
 * @example nightDue(0.5, 0.476) // false (dark already)
 */
export const nightDue = (tod, darkAt, hours = URGENT_HOURS) => tod >= darkAt - hours / DAY_HOURS && tod < darkAt;

/**
 * Pure function. Whether a hole in the house matters now: night is due within URGENT_HOURS, or it rains (snows) now or within URGENT_HOURS.
 * @param {{tod: number, darkAt: number, wetNow: boolean, wetSoon: boolean}} o @returns {boolean}
 * @example urgent({tod: 0.36, darkAt: 0.476, wetNow: false, wetSoon: false}) // true
 * @example urgent({tod: 0.3, darkAt: 0.476, wetNow: false, wetSoon: true}) // true (rain due)
 * @example urgent({tod: 0.3, darkAt: 0.476, wetNow: false, wetSoon: false}) // false (a dry morning: it may wait)
 */
export const urgent = ({tod, darkAt, wetNow, wetSoon}) => nightDue(tod, darkAt) || wetNow || wetSoon;

/**
 * Query. The house a person is of that has a hole the household knows of, or undefined.
 * @param {object} rt - the FrontierRuntime (mender) @param {object} e - the person's entry @returns {object|undefined} mend.js struct
 */
export function knownHoleHouse(rt, e) {
  for (const s of rt.mender.structs.values()) if (s.pair.name === "house" && s.holes.size && [...s.told].some(k => s.holes.has(k)) && rt.mender.householdOf(s).some(p => p.id === e.person.id)) return s;
  return undefined;
}

/**
 * Query. Whether it is urgent now at the person's town: night or rain (the game's weather model, runtime.js weatherAt) within URGENT_HOURS.
 * @param {object} rt @param {object} e @returns {boolean}
 */
export function urgentNow(rt, e) {
  const wet = clock => { const fields = rt.weatherAt?.(e.town, clock); return !!fields && !!wetKind(fields); }; // a head town (tests) has no weather model: it is dry there (life.js reads it the same way)
  return urgent({tod: rt.timeOfDay(), darkAt: DARK_SHARE, wetNow: wet(rt.clock), wetSoon: wet(rt.clock + URGENT_HOURS / DAY_HOURS)});
}

/**
 * Query. The duty "mend" for the day's addDuty (day/emergent.js): wants = go to the nearest hole of the person's own house when the household knows of it and it is urgent and they are of working age with a body and not already on the mend; stops = "done" when the
 * house has no known hole or nothing is urgent any more, "refused" when every known hole was refused for today. Homeward: its place is the person's own house, so the dusk does not end it (emergent.js stopRule).
 * @param {object} rt - the FrontierRuntime @returns {{id: string, homeward: boolean, wants: Function, stops: Function}}
 * @example av.emergent.addDuty(mendDuty(rt))
 */
export function mendDuty(rt) {
  const mends = () => rt.actors.mends, holesOf = s => itemOps(rt.mender.openOrder(s));
  return {
    id: "mend",
    homeward: true,
    wants: e => {
      if (!e.mob || mends().running.has(e.person.id) || !urgentNow(rt, e)) return null;
      const s = knownHoleHouse(rt, e);
      if (s && rt.mender.householdOf(s).some(p => p.id !== e.person.id && rt.avatars.entries.get(p.id)?.day && currentOf(rt.avatars.entries.get(p.id).day)?.duty === "mend")) return null; // one member at the hole: five bodies on its stand leave the mender no place (measured: the first mend was refused, the hole stood open 1.9 h)
      const hole = s &&holesOf(s).find(h => rt.clock >= (mends().failed.get(cellKey(...h.slice(0, 3)))?.retryAt ?? 0));
      return hole ? {doing: MEND_DOING, spot: [hole[0] + 0.5, hole[2] + 0.5], hidden: false} : null;
    },
    stops: e => {
      if (mends().running.has(e.person.id)) return null; // the mend is under way: it goes on to its end
      const s = knownHoleHouse(rt, e);
      if (!s || !urgentNow(rt, e)) return "done";
      return holesOf(s).every(h => rt.clock < (mends().failed.get(cellKey(...h.slice(0, 3)))?.retryAt ?? 0)) ? "refused" : null;
    },
  };
}
