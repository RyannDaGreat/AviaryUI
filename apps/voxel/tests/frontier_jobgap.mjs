// econ25 J2: switch jobGap (theory32 ruling, not approved by the owner). The gap is the test for a change of trade: the commit clock (settledIn) no longer holds a person once his best trade clears the hurdle.
// Off (default): a person who changed trade is held by the clock for ID.commitYears x (0.5 + patience) years however far ahead another trade is. Run: node tests/frontier_jobgap.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, J, MIND, ADULT_AGE, JOBS} from "../src/game/frontier/v9/data.js";
import {chooseJob} from "../src/game/frontier/v9/mind.js";
import {ageOf} from "../src/game/frontier/v9/world.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const NO_BELIEF = -100, SURE = 1, OWN = J.woodcutter, RIVAL = J.fisher;

/** Command. A fresh world; a grown person of town 0 who is a woodcutter since today, believing OWN pays `own` and RIVAL pays `rival` (everything else far below), all known for sure. Returns the verdict of chooseJob and the trades it considered. Restores the switch and the noise. */
function verdictOf(on, own, rival) {
  ID.v9.ledger.on = 0; ID.v9.jobGap = on; const noise = MIND.decisionNoise; MIND.decisionNoise = 0;
  const sim = iterations.v9.create("t-jobgap"), w = sim.world, t = w.towns[0];
  const n = w.living.find(p => p.town === t.id && p.alive && ageOf(w, p) >= ADULT_AGE);
  n.job = OWN; n.jobSince = w.day; n.term = null; n.tool = 0;
  for (let j = 0; j < JOBS.length; j++) { n.bp[j] = NO_BELIEF; n.conf[j] = SURE; n.skill[j] = 50; }
  n.bp[OWN] = own; n.bp[RIVAL] = rival;
  const workers = w.living.filter(p => p.town === t.id && p.alive), count = JOBS.map(() => 0), why = {};
  chooseJob(w, t, n, count, workers, why);
  ID.v9.jobGap = 0; MIND.decisionNoise = noise;
  return {verdict: why.verdict, hurdle: why.numbers.hurdle, ratio: why.numbers.bestValue / why.numbers.stay, rows: why.numbers.jobs.map(r => r.job)};
}

const far = verdictOf(0, 5, 20), farOn = verdictOf(1, 5, 20), flat = verdictOf(1, 5, 5); // flat.ratio: how the rig values the same belief in the rival against the own trade (skill, mastery)
const near = verdictOf(1, 5, 5 * (1 + far.hurdle / 2) / flat.ratio); // a rival worth half the hurdle more than his own: not enough
check(far.rows.includes("fisher"), "rig: the fisher is a trade the person may take (else the rows below test nothing)");
check(far.verdict === "settled", "off: a far better trade (20 against 5) is held by the commit clock, the person is fresh in his trade (" + far.verdict + ")");
check(farOn.verdict !== "settled" && farOn.verdict !== "hurdle", "on: the same far better trade is no longer held by the clock (" + farOn.verdict + ")");
check(near.verdict === "hurdle", "on: a trade only half the hurdle ahead still stays: the hurdle is kept (" + near.verdict + ")");

console.log(failed ? failed + " FAILED" : "all jobGap checks passed");
process.exit(failed ? 1 : 0);
