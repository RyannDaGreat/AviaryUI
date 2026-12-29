// Frontier v8 skill mix (report section 25, item 3): a person has a few base skills; a job's skill is the weighted mean of the base
// skills it draws on (baker and farmer share grain; guard and bandit share fighting), so changing trade costs only the part the new job
// does not share. n.skill[j] stays as the cached job skill every other part reads; n.base is the truth. The musician is separate
// (practised in the evening, not mixed) and idle has no skill.
import {JOBS, J, BASE_SKILLS, JOB_MIX} from "./data.js";

/** Weights of each mixed job over BASE_SKILLS, normalised to sum 1, by job index (null for musician and idle). */
export const MIX = JOBS.map(name => {
  const m = JOB_MIX[name];
  if (!m) return null;
  const total = Object.values(m).reduce((s, x) => s + x, 0);
  return BASE_SKILLS.map(k => (m[k] || 0) / total);
});

/**
 * Pure function. The skill of job j from base skills: the weighted mean of the bases it draws on (null mix: not derived).
 * @example jobSkill([10, 0, 0, 0, 0, 0, 0, 0], J.baker) // 6 (a baker draws 60% on grain)
 * @example jobSkill([10, 0, 0, 0, 0, 0, 0, 0], J.farmer) // 10
 * @example jobSkill([0, 0, 0, 0, 0, 0, 8, 0], J.guard) // 8
 */
export function jobSkill(base, j) { const m = MIX[j]; return m ? m.reduce((s, w, k) => s + w * base[k], 0) : 0; }

/** Command. Recomputes n.skill[j] for every mixed job from n.base. */
export function refreshSkills(n) { for (let j = 0; j < JOBS.length; j++) if (MIX[j]) n.skill[j] = jobSkill(n.base, j); }

/** Jobs whose skill changes when job j is trained: those sharing a base skill with j (by job index). */
const AFFECTED = JOBS.map((_, j) => (MIX[j] ? JOBS.map((__, i) => i).filter(i => MIX[i] && MIX[i].some((w, k) => w > 0 && MIX[j][k] > 0)) : []));

/**
 * Command. Training in job j: raises every base skill j draws on by `gain` (so j's skill rises by `gain`) and the cached skills of the
 * jobs that share those bases. Jobs without a mix (musician) just gain it.
 */
export function trainBase(n, j, gain) {
  const m = MIX[j];
  if (!m) { n.skill[j] += gain; return; }
  m.forEach((w, k) => { if (w > 0) n.base[k] += gain; });
  for (const i of AFFECTED[j]) n.skill[i] = jobSkill(n.base, i);
}

/** Command. Sets the base skills so that job j's skill is `s` (a starting hand: every base j draws on equals s; the others stay as they are). */
export function setJobSkill(n, j, s) {
  MIX[j].forEach((w, k) => { if (w > 0) n.base[k] = Math.max(n.base[k], s); });
  refreshSkills(n);
}

/**
 * Pure function. How much of job `from`'s skill carries over to job `to`: the share of `to`'s weight that sits on bases `from` also draws on.
 * @example carryOver(J.farmer, J.baker) // 0.6
 * @example carryOver(J.farmer, J.guard) // 0
 */
export function carryOver(from, to) { return MIX[from] && MIX[to] ? MIX[to].reduce((s, w, k) => s + (MIX[from][k] > 0 ? w : 0), 0) : 0; }
