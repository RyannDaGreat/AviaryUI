// Frontier v6 minds (report section 23): each person's own noisy, stale beliefs (what jobs pay here, what other towns are like, how
// dangerous each road is), ties (trust), memories, traits and plans. The town's job board only posts openings with a bonus; people decide.
// A random tenth of people are the control group ("naive"): they take openings the way v5's board moved people and never plan.
import {rand} from "./rng.js";
import {JOBS, J, JOB, G, GOOD, Q, ADULT_AGE, WORK_AGE, SKILL_GAIN, CH, MIND, NEEDS, COMFORT_BUFFER, DAYS_PER_YEAR, BUILD} from "./data.js";
import {ageOf} from "./world.js";
import {log, setJob, skillF, nameOf, edgesOf, otherEnd, take, addProject, gapPay, marketPay} from "./sim.js";
import {speak} from "./speech.js";
import {possessed, order, sameAction} from "./possess.js";

/** Command. A speech act from s to n in town t (speech.js) with its motive ({kind: need | plan | belief, ref}), display names filled in. */
function act(w, t, kind, s, n, payload, effect, cause, motive) { return speak(w, log, t.id, kind, s, n, payload, effect, cause, {s: nameOf(s), n: nameOf(n)}, motive); }

/** Jobs a person may take up on their own (paid on output by the town store); service jobs need an opening (the town hires). */
const SELF_JOBS = ["farmer", "fisher", "baker", "woodcutter", "sawyer", "quarrier", "miner", "smith", "papermaker", "pyrotechnist"].map(n => J[n]);
const HIRED_JOBS = ["builder", "guard", "scribe"].map(n => J[n]); // v7: trading is a trade of one's own, not a town post
const FOOD_JOBS = [J.farmer, J.fisher];
const CHOICES = [...SELF_JOBS, ...HIRED_JOBS, J.trader];
/** The good each job makes, by job index (for reasons). */
const GOODS_OF = JOBS.map(j => JOB[j].out);

/** Pure function. A uniform draw in [-1, 1) from the world's random stream. @example spread(seed, 1, 2, 3) // e.g. -0.42 */
function spread(seed, a, b, d) { return 2 * rand(seed, CH.mind, a, b, d) - 1; }

/**
 * Pure function. Traits of a newborn or a starting person: boldness, greed and sociability in [0, 1], the parents' mean plus noise
 * (MIND.traitNoise), or uniform for people without parents. Returns {bold, greed, social}.
 * @example traitsOf(7, 12, null, null) // {bold: 0.31, greed: 0.77, social: 0.52}
 * @example traitsOf(7, 13, {bold: 0.9, greed: 0.1, social: 0.5}, {bold: 0.7, greed: 0.3, social: 0.5}) // bold near 0.8, greed near 0.2
 */
export function traitsOf(seed, id, mom, dad) {
  const one = (k, name) => {
    const u = rand(seed, CH.trait, id, 10 + k, 0);
    if (!mom || !dad) return u;
    return Math.min(1, Math.max(0, (mom[name] + dad[name]) / 2 + MIND.traitNoise * (2 * u - 1)));
  };
  return {bold: one(0, "bold"), greed: one(1, "greed"), social: one(2, "social")};
}

/** Pure function. A road danger belief {d, day} decayed to `day` (beliefs fade unless refreshed). @example roadDanger({d: 1, day: 0}, 0) // 1 */
export function roadDanger(b, day) { return b ? b.d * MIND.dangerDecay ** (day - b.day) : 0; }

/** Command. Sets a person's belief about road e to danger d (0..1) today, remembering what caused it. */
// Fear of a road is a level in [0, 1] (1 = robbed on it). The ceiling is needed: retold fears were distorted upward by up to
// MIND.gossipNoise per telling and grew without bound along chains of talk (3.8e9 seen), which made roads unusable for traders.
function setRoad(n, e, d, day, ev) { n.br[e] = {d: Math.min(1, d), day, ev}; }

/** Command. Adds a memory (kind, event index), keeping the MIND.memoryKeep newest (save size and the inspector stay small). */
export function remember(w, n, kind, ev) {
  n.mem.push({day: w.day, kind, ev});
  if (n.mem.length > MIND.memoryKeep) n.mem.shift();
}

/** Command. Changes a person's trust in another (id) by dt, keeping the MIND.tiesKeep strongest ties (save size; gossip cost per day). */
export function tie(n, id, dt) {
  if (id === n.id) return;
  const known = id in n.ties;
  n.ties[id] = Math.max(-1, Math.min(1, (n.ties[id] || 0) + dt));
  if (known) return; // only a new tie can push the count over MIND.tiesKeep
  const ids = Object.keys(n.ties);
  if (ids.length > MIND.tiesKeep) {
    let weakest = ids[0];
    for (const k of ids) if (Math.abs(n.ties[k]) < Math.abs(n.ties[weakest])) weakest = k;
    delete n.ties[weakest];
  }
}

/** Command. Starting beliefs of a person in town t: each job's pay = the town's typical pay x (1 +- MIND.startNoise), never a sure thing. */
export function startBeliefs(w, n, t) {
  n.bp = JOBS.map((_, j) => (j === J.idle ? 0 : Math.max(0, t.wageEma * (1 + MIND.startNoise * spread(w.seed, n.id, 100 + j, w.day)))));
  n.bp0 = n.bp.slice();
  n.conf = JOBS.map((_, j) => (j === n.job ? 1 : MIND.confGuess));
}

/**
 * Command. After a day's work (paid = all coin earned today): the person's pay belief for their job moves toward its pay per full day
 * (own experience); a side role teaches the side job's belief the same way (its pay per full day = side pay / share).
 */
export function afterWork(w, t, n, paid, full, side) {
  const age = ageOf(w, n);
  if (age < WORK_AGE[0] || age >= WORK_AGE[1]) return;
  n.workDays++; n.earned += paid;
  if (n.job !== J.idle && !n.naive) { n.bp[n.job] += payWeight(n.job) * (full - n.bp[n.job]); n.conf[n.job] = 1; }
  if (n.side && !n.naive) { const j = n.side.job; n.bp[j] += MIND.ownWeight * (side / n.side.share - n.bp[j]); n.conf[j] = 1; n.why[j] = {src: "own"}; }
  if (n.tool > 0 && JOB[JOBS[n.job]].tools) n.tool--;
}

/** Pure function. Per-day weight of own experience in a pay belief (v7: a trader's lumpy income needs a longer memory). @example payWeight(0) // MIND.ownWeight for a farmer */
export function payWeight(j) { return j === J.trader ? MIND.tradeWeight : MIND.ownWeight; }

/**
 * Command. A trader's leg ended with `profit` coin (sale - cost - fees, may be negative) after `days` on the road: the days count as
 * working days and the trader's pay belief becomes the per-day mean over them (the same running mean as afterWork, days at a time).
 */
export function tripDone(w, n, profit, days) {
  n.workDays += days; n.earned += profit;
  if (n.naive) return;
  const keep = (1 - MIND.tradeWeight) ** days;
  n.bp[J.trader] = keep * n.bp[J.trader] + (1 - keep) * profit / days;
  n.conf[J.trader] = 1; n.why[J.trader] = {src: "own"};
}

/** Query. Skill gain multiplier of a person's day in job j: MIND.apprenticeMult while their master works the same job in the same town. */
export function apprenticeK(w, n, j) {
  const p = n.plan;
  if (!p || p.kind !== "apprentice" || p.job !== j) return 1;
  const m = w.npcs[p.master];
  return m.alive && m.town === n.town && m.job === j && m.away < 0 ? MIND.apprenticeMult : 1;
}

/** Pure function. Output factor of a person's own tools in job j (MIND.toolBonus while they last). */
export function toolK(n, j) { return n.tool > 0 && JOB[JOBS[j]].tools ? MIND.toolBonus : 1; }

/**
 * Pure function. What person n expects a day of job j to pay over the next MIND.horizon days: their pay belief for j x their skill
 * factor at the middle of the horizon (learning at k x the usual pace), relative to an average worker (skill 50); own tools count.
 * @example expectedPay({bp: [8], skill: [50], tool: 0}, 0, 1) // about 8.5 (they will learn a little)
 */
export function expectedPay(n, j, k) {
  if (j === J.trader) return n.bp[j]; // v7: a merchant's result is prices and luck, not a skill the model tracks
  const s = n.skill[j], mid = s + SKILL_GAIN * k * (1 - s / 120) * MIND.horizon / 2;
  return n.bp[j] * skillF(mid) / skillF(50) * toolK(n, j);
}

/**
 * Command (generator: yields when a possessed person needs an order in turn-based mode, see possess.js). The day's decisions of the
 * town's working-age people at home. Naive people (control) on their day: idle or in a job over the board's target, they take the job
 * with the most openings (as v5's board did). Smart people think on their day (every MIND.decideDays, staggered by id) and every day
 * while idle. A possessed person's decision is the order they were given; what the automated policy would have chosen is logged with it.
 */
export function* decide(w, t, workers, target, count) {
  for (const n of workers) {
    const due = (w.day + n.id) % MIND.decideDays === 0 || n.job === J.idle;
    if (!due || n.away >= 0 || t.performers.includes(n.id)) continue;
    if (!possessed(w, n)) { if (n.naive) naiveJob(w, t, n, target, count); else think(w, t, n, count, workers); continue; }
    if (!n.naive && perceive(w, t, n, workers, count)) continue; // retired: no decision
    const c = n.naive ? naiveChoice(t, n, target, count) : chooseJob(w, t, n, count, workers);
    const auto = !c ? {kind: "stay"} : c.master ? {kind: "apprentice", job: JOBS[c.j], master: c.master.id} : {kind: "work", job: JOBS[c.j]};
    const act = yield* order(w, t, n, "job", auto, jobOptions(w, t, n, count, workers), {kind: "stay"});
    if (act.kind === "stay") { if (!n.naive) afterThink(w, t, n); continue; }
    if (act.kind === "rest") { count[n.job]--; setJob(w, t, n, J.idle, false); continue; }
    const same = sameAction(act, auto), j = J[act.job];
    applyJob(w, t, n, count, same ? c : {j, v: c && c.j === j ? c.v : 0, cur: c ? c.cur : 0, master: act.kind === "apprentice" ? w.npcs[act.master] : null, ordered: true});
  }
}

/** Pure function. A naive person's pick (v5 board style): the job with the most openings when idle or over the board's target; null to stay. */
function naiveChoice(t, n, target, count) {
  if (n.job !== J.idle && count[n.job] <= target[n.job]) return null;
  let bj = -1; for (let j = 0; j < JOBS.length; j++) if (j !== J.idle && j !== J.musician && t.openings[j] > 0 && (bj < 0 || t.openings[j] > t.openings[bj])) bj = j;
  return bj < 0 ? null : {j: bj, naive: true};
}

/** Command. A naive person's decision (control group). */
function naiveJob(w, t, n, target, count) {
  const c = naiveChoice(t, n, target, count);
  if (c) applyJob(w, t, n, count, c);
}

/**
 * Command. A smart person's think: perceive (public notices, asking, price gaps), then weigh staying against every job they may take
 * (own pay beliefs, skill, a master to learn from, own tools, hunger) with their own noise (bolder people explore more), and change job
 * only past a hurdle (shyer people need more). If they stay, apprenticeships end when learned and greedy people save for tools.
 */
function think(w, t, n, count, workers) {
  if (perceive(w, t, n, workers, count)) return;
  const c = chooseJob(w, t, n, count, workers);
  if (c) return applyJob(w, t, n, count, c);
  afterThink(w, t, n);
}

/**
 * Command. What a smart person takes in before deciding: their own life (needs, goals), the town's public notices (openings and their
 * bonus), an answer from a worker they ask, and the best price gap they know of (v7: a guess at what trading pays). Returns true when
 * they are retired (no decision).
 */
function perceive(w, t, n, workers, count) {
  life(w, t, n);
  for (const j of SELF_JOBS) { // v7: the town's prices tell anyone what one more maker of a good would earn (what the v6 bonus told them with coin)
    if (j === n.job) continue;
    const m = Math.max(0, count[j] > 0 ? t.jobPay[j] : marketPay(w, t, j, count)); // makers here: what they earn; none: what one would
    n.bp[j] += MIND.marketWeight * (m - n.bp[j]);
    if (n.conf[j] < MIND.confMarket) { n.conf[j] = MIND.confMarket; n.why[j] = {src: "market", text: GOODS_OF[j] + " sells for " + t.price[G[JOB[JOBS[j]].out]].toFixed(1) + " here"}; }
  }
  for (let j = 0; j < JOBS.length; j++) if (t.openings[j] > 0 && t.bonus[j] > 0) { // public notice: everyone in town knows the offer
    const offer = Math.max(t.jobPay[j], t.bonus[j]); // jobPay already holds the bonus of the people working it
    n.bp[j] += MIND.publicWeight * (offer - n.bp[j]);
    n.conf[j] = Math.max(n.conf[j], MIND.confNotice);
    n.why[j] = {src: "notice"};
  }
  ask(w, t, n, workers);
  if (n.job !== J.trader && n.coin >= MIND.tradeStake) { // v7: a price gap they know of is a guess at what trading pays (a round trip with one load)
    const gap = gapPay(w, t, n);
    if (gap && gap.pay > n.bp[J.trader]) { n.bp[J.trader] = gap.pay; n.conf[J.trader] = Math.max(n.conf[J.trader], gap.conf); n.why[J.trader] = {src: "gap", text: gap.text}; }
  }
  return !!(n.goal && n.goal.kind === "retire" && n.goal.step >= 1);
}

/** Query. A smart person's value of each job (see think): {value(j, k), cur, hungry}. */
function valuesOf(w, t, n, count) {
  const hungry = t.foodRatio < MIND.hungryFood ? n.hunger + MIND.hungerPull : 0; // a short store makes food jobs safer
  const doubt = j => 1 - MIND.risk * (1.2 - n.tr.bold) * (1 - n.conf[j]); // what they are unsure of counts for less
  const value = (j, k) => expectedPay(n, j, k) * doubt(j) * (j === n.job ? 1 : crowdK(t.need[j], count[j] + 1)) + (hungry && FOOD_JOBS.includes(j) ? hungry * Math.max(t.wageEma, ...n.bp) : 0); // hungry: food beats the best pay they know of
  const mastering = n.goal && n.goal.kind === "master" && n.goal.job === n.job ? 1 + MIND.goalStay : 1; // a goal holds them to their trade
  return {value, hungry, cur: n.job === J.idle ? 0 : value(n.job, apprenticeK(w, n, n.job)) * mastering};
}

/** Query. Whether person n may take job j now (the same rules for the automated policy and for orders): hired jobs need an opening; trading needs coin. */
function mayTake(t, n, j) {
  if (j === n.job) return false;
  if (HIRED_JOBS.includes(j) && !(t.openings[j] > 0)) return false; // the town hires guards, builders and scribes
  if (j === J.trader && n.coin < MIND.tradeStake) return false; // v7: no coin to buy a load
  return true;
}

/** Query. Whether a smart person is still giving their new job its fair try (MIND.commitDays), unless the town is hungry and job j is a food job. */
function settledIn(w, n, hungry, j) { return n.job !== J.idle && w.day - n.jobSince < MIND.commitDays && !(hungry && j >= 0 && FOOD_JOBS.includes(j)); }

/**
 * Query. A smart person's job decision: the best job (with a master to learn from, if any) when it beats staying past their hurdle and
 * they are not settled in a new job; else null. Deterministic (own noise from the world's random stream).
 */
function chooseJob(w, t, n, count, workers) {
  const d = w.day, {value, hungry, cur} = valuesOf(w, t, n, count);
  let best = null;
  const masters = mastersFor(n, workers);
  for (const j of CHOICES) {
    if (!mayTake(t, n, j)) continue;
    const master = SELF_JOBS.includes(j) && n.skill[j] < MIND.apprenticeDone ? masters[j] || null : null;
    const v = value(j, master ? MIND.apprenticeMult : 1) * (1 + MIND.decisionNoise * (0.5 + n.tr.bold) * spread(w.seed, n.id, 200 + j, d));
    if (!best || v > best.v) best = {j, v, master, cur};
  }
  const hurdle = n.job === J.idle ? 0 : MIND.switchHurdle * (1.5 - n.tr.bold);
  const settled = settledIn(w, n, hungry, best ? best.j : -1); // a new job gets a fair try, unless the town goes hungry
  return best && !settled && best.v > cur * (1 + hurdle) && best.v > 0 ? best : null;
}

/**
 * Query. The orders a possessed person may be given at a job decision (the same rules as the automated policy): stay, rest (stop work), any job they may
 * take (not while settled in a new job, except food jobs in a hungry town), and an apprenticeship with each master they could learn from.
 */
export function jobOptions(w, t, n, count, workers) {
  const out = n.job === J.idle ? [{kind: "stay"}] : [{kind: "stay"}, {kind: "rest"}], hungry = !n.naive && t.foodRatio < MIND.hungryFood ? n.hunger + MIND.hungerPull : 0;
  const masters = n.naive ? {} : mastersFor(n, workers);
  for (const j of n.naive ? JOBS.map((_, k) => k).filter(k => k !== J.idle && k !== J.musician && t.openings[k] > 0) : CHOICES) {
    if (!mayTake(t, n, j) || (!n.naive && settledIn(w, n, hungry, j))) continue;
    out.push({kind: "work", job: JOBS[j]});
    const m = SELF_JOBS.includes(j) && n.skill[j] < MIND.apprenticeDone ? masters[j] : null;
    if (m) out.push({kind: "apprentice", job: JOBS[j], master: m.id});
  }
  return out;
}

/**
 * Command. A person takes the chosen job c ({j, v, cur, master, naive, ordered}): an event with the reason (a plan, or an
 * apprenticeship with the master), counts updated, hired.
 */
function applyJob(w, t, n, count, c) {
  const d = w.day, from = n.job;
  if (!c.naive) {
    const why = c.ordered ? {src: "order"} : n.why[c.j] || {src: "guess"}, heard = (why.src === "gossip" || why.src === "asked") && why.who >= 0 ? w.npcs[why.who] : null;
    const reason = why.src === "order" ? (n.sex === "f" ? "she" : "he") + " chose it (possessed)" : why.src === "gap" || why.src === "market" ? why.text : why.src === "notice" ? JOBS[c.j] + "s are wanted here (" + t.bonus[c.j].toFixed(1) + " a day on top)"
      : heard ? nameOf(heard) + " told " + (n.sex === "f" ? "her" : "him") + " " + JOBS[c.j] + "s earn about " + n.bp[c.j].toFixed(1) + " a day"
      : why.src === "own" ? (n.sex === "f" ? "she" : "he") + " did well as a " + JOBS[c.j] + " before" : (n.sex === "f" ? "she" : "he") + " guesses " + JOBS[c.j] + "s earn about " + n.bp[c.j].toFixed(1);
    const now = from === J.idle ? "no work" : JOBS[from] + " pays " + (n.sex === "f" ? "her" : "him") + " about " + c.cur.toFixed(1);
    if (c.master) {
      const m = c.master;
      n.plan = {kind: "apprentice", job: c.j, master: m.id, since: d};
      n.plan.ev = log(w, "apprentice", t.id, [n.id, m.id], why.ev ?? -1, nameOf(n) + " goes to learn the " + JOBS[c.j] + "'s craft from " + nameOf(m) + " (skill " + Math.floor(m.skill[c.j]) + "): " + reason + "; " + now, {job: JOBS[c.j], master: m.id, expect: +c.v.toFixed(2), now: +c.cur.toFixed(2)});
      tie(n, m.id, MIND.apprenticeTie); tie(m, n.id, MIND.apprenticeTie);
    } else {
      if (n.plan && n.plan.kind === "apprentice") dropPlan(w, t, n, "changed trade");
      n.plan = null;
      const ev = log(w, "plan", t.id, [n.id], why.ev ?? -1, nameOf(n) + " will work as a " + JOBS[c.j] + ": " + reason + "; " + now, {plan: "job", job: JOBS[c.j], from: JOBS[from], expect: +c.v.toFixed(2), now: +c.cur.toFixed(2), why: why.src});
      remember(w, n, "plan", ev);
    }
  }
  if (from !== J.idle) count[from]--;
  count[c.j]++;
  hire(w, t, n, c.j);
}

/** Command. After a smart person decides to stay: an apprenticeship that is learned ends (the master taught one more), and greedy people save for tools. */
function afterThink(w, t, n) {
  if (n.plan && n.plan.kind === "apprentice" && n.skill[n.plan.job] >= MIND.apprenticeDone) {
    log(w, "plan_done", t.id, [n.id, n.plan.master], n.plan.ev, nameOf(n) + " has learned the " + JOBS[n.plan.job] + "'s craft (skill " + Math.floor(n.skill[n.plan.job]) + ")", {plan: "apprentice", job: JOBS[n.plan.job]});
    w.npcs[n.plan.master].taught++;
    n.plan = null;
  }
  saveForTools(w, t, n);
}

/**
 * Pure function. Expected pay factor of joining a job from crowding: (need + 1) / (hands + 1), at most MIND.crowdMax. hands = the job's
 * workers after the person's own move; need = the workers the town needs (unrounded).
 * @example crowdK(1.1, 10) // 0.19 (the tenth baker of a town that needs one)
 * @example crowdK(16, 1) // 2 (quarriers are badly wanted)
 * @example crowdK(5, 5) // 1
 */
export function crowdK(need, hands) {
  return Math.min(MIND.crowdMax, (need + 1) / (hands + 1));
}

/** Command. A person takes job j (filling one of its openings if it has any). */
function hire(w, t, n, j) {
  if (t.openings[j] > 0) t.openings[j]--;
  setJob(w, t, n, j, false);
}

/**
 * Query. Per job, the master person n may learn from among the town's workers: skill >= MIND.masterSkill in their own job, trusted (or
 * kin), and the most skilled such (the first of equals). One pass over the workers. Returns {job: person}.
 */
function mastersFor(n, workers) {
  const best = {};
  for (const m of workers) {
    const j = m.job;
    if (m === n || j === J.idle || m.skill[j] < MIND.masterSkill) continue;
    const kin = m.id === n.mother || m.id === n.father || m.id === n.spouse;
    if (!kin && (n.ties[m.id] || 0) < MIND.masterTrust) continue;
    if (!best[j] || m.skill[j] > best[j].skill[j]) best[j] = m;
  }
  return best;
}

/** Command. Ends a plan early with a reason (event plan_dropped). */
function dropPlan(w, t, n, why) {
  log(w, "plan_failed", t.id, [n.id], n.plan.ev ?? -1, nameOf(n) + " gave up " + (n.plan.kind === "tools" ? "saving for tools" : "learning the " + JOBS[n.plan.job] + "'s craft") + ": " + why, {plan: n.plan.kind});
  n.plan = null;
}

/**
 * Command. A greedy enough person in a tool job without own tools saves coin (spends less, see consume in sim.js) until they have
 * MIND.toolSave x the town's tool price, then buys one tool from the store: MIND.toolBonus output for MIND.toolLife working days.
 */
function saveForTools(w, t, n) {
  const j = n.job;
  if (j === J.idle || !JOB[JOBS[j]].tools || n.tool > 0 || n.tr.greed < MIND.saveGreed || ageOf(w, n) < ADULT_AGE) {
    if (n.plan && n.plan.kind === "tools") dropPlan(w, t, n, "no longer needs them");
    return;
  }
  const price = t.price[G.tools], goal = Math.ceil(MIND.toolSave * price);
  if (!n.plan) {
    n.plan = {kind: "tools", coin: goal, since: w.day};
    n.plan.ev = log(w, "plan", t.id, [n.id], -1, nameOf(n) + " is saving for " + (n.sex === "f" ? "her" : "his") + " own tools (" + n.coin + " of " + goal + " coin): a " + JOBS[j] + " with tools makes more", {plan: "tools", coin: goal, have: n.coin});
    return;
  }
  if (n.plan.kind !== "tools" || n.coin < price || t.stock[G.tools] < Q) return;
  take(w, t, G.tools, Q);
  const c = Math.ceil(price); n.coin -= c; t.treasury += c;
  n.tool = MIND.toolLife;
  log(w, "plan_done", t.id, [n.id], n.plan.ev, nameOf(n) + " bought " + (n.sex === "f" ? "her" : "his") + " own tools for " + c + " coin", {plan: "tools", coin: c});
  n.plan = null;
}

/**
 * Command. Evening talk in a town: each smart adult at home hears MIND.contacts people (spouse first, then the most trusted ties
 * here, then someone at random; sociable people talk to one more). The listener moves part of the way toward the speaker's beliefs
 * (weight MIND.gossipWeight x trust, distorted by up to MIND.gossipNoise): two jobs' pay, the roads the speaker fears, other towns,
 * and the player. A road fear that crosses MIND.rumorAt is news (event rumor, caused by the raid behind it).
 */
export function talk(w, t, list) {
  const d = w.day, adults = list.filter(n => !n.naive && ageOf(w, n) >= ADULT_AGE);
  if (adults.length < 2) return;
  for (const n of adults) {
    const contacts = [];
    const sp = n.spouse >= 0 ? w.npcs[n.spouse] : null;
    if (sp && sp.alive && sp.town === t.id && sp.away < 0) contacts.push(sp);
    const room = MIND.contacts - contacts.length, best = []; // the most trusted friends at home (by trust, then by id), in one pass
    if (room > 0) for (const k in n.ties) {
      const v = n.ties[k];
      if (v <= 0) continue;
      const id = +k, p = w.npcs[id];
      if (!p.alive || p.town !== t.id || p.away >= 0 || p === sp) continue;
      let i = best.length;
      while (i > 0 && (v > best[i - 1].v || (v === best[i - 1].v && id < best[i - 1].id))) i--;
      if (i < room) { best.splice(i, 0, {v, id, p}); if (best.length > room) best.pop(); }
    }
    for (const b of best) contacts.push(b.p);
    const extra = n.tr.social > 0.5 ? 1 : 0;
    const r = adults[Math.floor(rand(w.seed, CH.gossip, n.id, 0, d) * adults.length)];
    if (r !== n && !contacts.includes(r) && contacts.length < MIND.contacts + extra) contacts.push(r);
    for (const s of contacts) hear(w, t, n, s);
  }
  if (w.possessed) for (const n of adults) { // v7: a possessed person's chosen talk: the listener hears them tonight
    const slot = w.possessed[n.id];
    if (!slot || slot.talk < 0) continue;
    const o = w.npcs[slot.talk]; slot.talk = -1;
    if (o.alive && o.town === t.id && o.away < 0 && !o.naive) hear(w, t, o, n);
  }
}

/** Command. Listener n hears speaker s (beliefs move toward the speaker's; trust grows a little with every talk). */
function hear(w, t, n, s) {
  const d = w.day, trust = Math.max(0, MIND.baseTrust + (n.ties[s.id] || 0)), k = MIND.gossipWeight * trust;
  if (k <= 0) return;
  const noise = salt => 1 + MIND.gossipNoise * spread(w.seed, n.id * 7 + s.id, salt, d);
  for (const e in s.br) {
    const told = roadDanger(s.br[e], d), mine = roadDanger(n.br[e], d);
    if (told * (1 + MIND.gossipNoise) <= mine) continue; // cannot beat their own fear even with the most distortion (skips the noise hash)
    const heard = told * noise(500 + +e);
    if (heard <= mine) continue;
    const raid = w.events[s.br[e].ev ?? -1], witness = raid && raid.kind === "raid" && raid.actors[0] === s.id; // they were robbed there
    const now = mine + Math.min(1, k * (witness ? MIND.witnessWeight : 1)) * (heard - mine) * MIND.fearShare;
    if (mine < MIND.rumorAt && now >= MIND.rumorAt) {
      const edge = w.edges[+e], ev = act(w, t, "warn", s, n, {topic: "road", edge: +e, a: w.towns[edge.a].name, b: w.towns[edge.b].name, water: edge.water}, {belief: "road", edge: +e, before: +mine.toFixed(2), after: +now.toFixed(2)}, s.br[e].ev ?? -1, {kind: "belief", ref: "road " + e}); // the speaker fears the road more than the listener does
      setRoad(n, +e, now, d, ev); remember(w, n, "warned", ev);
    } else setRoad(n, +e, now, d, s.br[e].ev ?? -1);
  }
  const restless = n.fear > MIND.restless || n.hunger > MIND.restless || n.job === J.idle || n.job === J.trader; // they ask about other towns (v7: traders ask about markets)
  if (restless) for (const id in s.bt) {
    if (+id === t.id || s.bt[id].via !== s.id || (n.bt[id] && n.bt[id].day >= s.bt[id].day)) continue; // first-hand and newer only
    const before = n.bt[id] ? +n.bt[id].pay.toFixed(2) : null;
    n.bt[id] = {...s.bt[id], via: s.id};
    act(w, t, "inform", s, n, {topic: "town", town: +id, townName: w.towns[+id].name, pay: s.bt[id].pay}, {belief: "town", town: +id, before, after: +s.bt[id].pay.toFixed(2)}, -1, {kind: "need", ref: n.fear > MIND.restless ? "safety" : n.hunger > MIND.restless ? "food" : "work"}); // a restless listener asked
    break;
  }
  if (s.job !== J.idle && n.job !== s.job && s.conf[s.job] === 1 && d - (n.asked[s.job] ?? -1e9) >= DAYS_PER_YEAR) { // a worker's own pay is news only to someone far off about it; heard about once a year per job (as asking)
    const j = s.job, before = n.bp[j], told = s.bp[j];
    if (Math.abs(told - before) > MIND.newsGap * Math.max(MIND.payFloor, before)) {
      n.asked[j] = d;
      n.bp[j] += Math.min(1, k) * (told - before);
      n.conf[j] = Math.max(n.conf[j], MIND.confAsked * Math.min(1, trust));
      const ev = act(w, t, "inform", s, n, {topic: "pay", job: j, told}, {belief: "pay", job: JOBS[j], before: +before.toFixed(2), after: +n.bp[j].toFixed(2), actual: +t.jobPay[j].toFixed(2)}, -1, {kind: "belief", ref: "pay " + JOBS[j]}); // the listener was far off
      n.why[j] = {src: "gossip", who: s.id, ev};
    }
  }
  lend(w, t, s, n);
  n.pt += k * (s.pt * noise(900) - n.pt); // the player's name travels with every talk
  tie(n, s.id, MIND.talkTie);
}

/**
 * Command. A person sees a town for themselves (trader arriving, settler): their belief about it becomes what it is today, with its
 * market (v7: price per good and the room in its store, centi-units, from sim.js marketOf).
 */
export function seeTown(w, n, o, attract, market) { n.bt[o.id] = {a: attract, pay: o.wageEma, day: w.day, via: n.id, coin: market.coin, price: market.price, room: market.room}; }

/** Command. A person safely walked road e: the fear of it eases toward 0 (experience). */
export function safeTrip(w, n, e) { const b = n.br[e.id]; if (b) setRoad(n, e.id, roadDanger(b, w.day) * MIND.safeEase, w.day, b.ev); }

/** Command. A person was robbed on road e (event ev): the road is as dangerous as it gets to them, and they remember it. */
export function robbed(w, n, e, ev) { setRoad(n, e.id, 1, w.day, ev); remember(w, n, "robbed", ev); }

/**
 * Query. A smart trader's pick among loads: margin minus what they expect to lose (their fear of the road x MIND.raidLoss of the
 * cargo value), and whether an escort (a guard of their town paid MIND.escortFee) is worth it. Returns {e, escort, fear} or null.
 */
export function chooseRoute(w, t, n, cands) {
  let best = null;
  for (const c of cands) { const r = routeOf(w, n, c); if (!best || r.v > best.v) best = r; }
  return best && best.v > 0 ? best : null;
}

/** Query. A trader's view of one load c ({e, b: {value, cargo}}): {e, v (margin less expected loss), escort (worth hiring one), fear}. */
export function routeOf(w, n, c) {
  const fear = n.naive ? 0 : roadDanger(n.br[c.e.id], w.day) * (1.2 - n.tr.bold), loss = fear * MIND.raidLoss * c.b.cargo;
  const withEscort = loss * MIND.escortCut + MIND.escortFee;
  const escort = !n.naive && withEscort < loss && n.coin >= MIND.escortFee;
  return {e: c.e, v: c.b.value - (escort ? withEscort : loss), escort, fear};
}

/** Query. The guard of town t who rides along as an escort (any guard at home; the ride is not simulated), or null. */
export function escortFor(w, t, list) { return list.find(g => g.job === J.guard && g.away < 0) || null; }

/** Query. The road a guard patrols: the one they fear most among the camp roads of their town (all of them equally if they fear none). */
export function patrolRoad(w, g, edges) {
  if (g.naive) return null;
  let best = null, bv = 0;
  for (const e of edges) { const v = roadDanger(g.br[e.id], w.day); if (v > bv) { bv = v; best = e; } }
  return best;
}

/**
 * Command. Asking for help: listener n saving toward something they will buy (own tools, a workshop) and short of it asks speaker s,
 * who lends MIND.loanShare of the coin above COMFORT_BUFFER if they trust n; the debt is remembered on both sides (event talk, topic
 * loan). Not for a savings goal: borrowing to put coin by is circular (the debt eats the savings).
 */
function lend(w, t, s, n) {
  const goal = n.plan && n.plan.kind === "tools" ? n.plan.coin : n.goal && n.goal.kind === "workshop" && n.coin < n.goal.coin ? n.goal.coin : 0;
  if (!goal || n.coin >= goal || (s.ties[n.id] || 0) < MIND.friendTie || s.coin <= 2 * COMFORT_BUFFER) return;
  const amt = Math.min(goal - n.coin, Math.floor((s.coin - COMFORT_BUFFER) * MIND.loanShare));
  if (amt <= 0) return;
  if (Object.keys(n.debts).length) return; // one debt at a time
  s.coin -= amt; n.coin += amt;
  const by = w.day + MIND.loanDays;
  const ev = act(w, t, "request", s, n, {topic: "loan", coin: amt, days: MIND.loanDays}, {coin: amt, promise: {by}}, n.goal ? n.goal.ev ?? -1 : n.plan ? n.plan.ev ?? -1 : -1, {kind: "plan", ref: n.goal ? n.goal.ev ?? -1 : n.plan ? n.plan.ev ?? -1 : -1}); // saving for a goal or tools
  n.debts[s.id] = {coin: amt, by, ev};
  remember(w, n, "debt", ev); remember(w, s, "lent", ev);
}

/** Command. A person with spare coin pays back what they owe, oldest lender first (event talk, topic repay; trust grows both ways). */
function repay(w, t, n) {
  for (const id in n.debts) {
    const debt = n.debts[id], lender = w.npcs[+id];
    if (!lender.alive) { delete n.debts[id]; continue; } // a debt to the dead is forgiven
    if (w.day > debt.by && !debt.broken) { // the promise is broken: the lender trusts them less (they still owe it)
      debt.broken = true; tie(lender, n.id, -MIND.apprenticeTie);
      n.debtEv = log(w, "promise_broken", t.id, [n.id, lender.id], debt.ev, nameOf(n) + " did not pay back " + nameOf(lender) + " by the promised day", {coin: debt.coin});
    }
    if (n.coin < debt.coin + COMFORT_BUFFER) continue;
    delete n.debts[id];
    n.coin -= debt.coin; lender.coin += debt.coin;
    tie(n, lender.id, MIND.apprenticeTie);
    if (!debt.broken) { tie(lender, n.id, MIND.apprenticeTie); act(w, t, "thank", lender, n, {topic: "repay", coin: debt.coin}, {promise: "kept", trust: +(lender.ties[n.id] || 0).toFixed(2)}, debt.ev, {kind: "plan", ref: debt.ev}); } // the promise of the loan
    else log(w, "promise_late", t.id, [n.id, lender.id], debt.ev, nameOf(n) + " paid back " + nameOf(lender) + " late", {coin: debt.coin});
  }
}

/**
 * Pure function. A person's needs (weights over NEEDS) from life stage, family, wealth, recent trauma and traits; the largest one leads.
 * Child: care. Young adult: belonging, ambition, a partner. Parent: safety, savings. Elder (55+): rest, respect, legacy. Poor or
 * traumatised: safety. Rich: respect, then legacy.
 * @example needsOf({age: 20, married: false, kids: 0, coin: 30, trauma: 0, bold: 0.5, greed: 0.5, social: 0.8}).partner // high
 * @example needsOf({age: 66, married: true, kids: 0, coin: 150, trauma: 0, bold: 0.5, greed: 0.5, social: 0.5}).legacy // high
 */
export function needsOf(p) {
  const v = Object.fromEntries(NEEDS.map(k => [k, 0]));
  if (p.age < WORK_AGE[0]) { v.care = 1; return v; }
  const elder = p.age >= 55, parent = p.kids > 0 && !elder, young = !elder && !parent;
  if (young) { v.belonging = 0.4 + 0.4 * p.social; v.ambition = 0.3 + 0.5 * p.bold; v.partner = p.married ? 0.1 : 0.8; }
  if (parent) { v.safety = 0.6; v.savings = 0.4 + 0.4 * p.greed; v.ambition = 0.2 + 0.3 * p.bold; }
  if (elder) { v.rest = 0.5 + (p.age - 55) / 30; v.respect = 0.4; v.legacy = 0.3 + (p.coin > MIND.comfortGoal ? 0.4 : 0); }
  if (p.coin < COMFORT_BUFFER / 2) v.safety += 0.5; // survival first
  if (p.coin > MIND.comfortGoal) v.respect += 0.3;
  v.safety += 0.8 * p.trauma;
  return v;
}

/**
 * Pure function. v7: the coin a comfort goal puts by: MIND.comfortDays of the town's cheapest meal (v6: a fixed 100 coin, more than the
 * world's money allowed once towns grew). @example comfortCoin({price: [2, 3, 6]}) // 30 days x 2 = 60
 */
export function comfortCoin(t) { return Math.ceil(MIND.comfortDays * Math.min(t.price[G.grain] / GOOD.grain.food, t.price[G.fish] / GOOD.fish.food, t.price[G.bread] / GOOD.bread.food)); }

/** Pure function. Key of the largest value. @example lead({a: 1, b: 3}) // "b" */
function lead(v) { let b = null; for (const k in v) if (b === null || v[k] > v[b]) b = k; return b; }

/** Pure function. A goal in plain words. @example goalText({kind: "master", job: 7}) // "to become a master smith" */
export function goalText(g) {
  return {master: "to become a master " + JOBS[g.job], comfort: "to put by " + g.coin + " coin for old age", family: "to marry and raise a family",
    workshop: "to pay for a new " + JOBS[g.job] + "s' workshop", revenge: "to see the bandits who robbed " + (g.she ? "her" : "him") + " gone",
    teach: "to teach the " + JOBS[g.job] + "'s craft to someone", friends: "to have friends here", retire: "to stop work and rest"}[g.kind];
}

/** Query. How much recent trouble weighs on a person (0..1): robberies, hunger and losses in the last MIND.traumaYears, newer heavier. */
function traumaOf(w, n) {
  let x = 0;
  for (const r of n.mem) if (r.kind === "robbed" || r.kind === "hunger" || r.kind === "loss") x = Math.max(x, 1 - (w.day - r.day) / (MIND.traumaYears * DAYS_PER_YEAR));
  return Math.max(0, x);
}

/**
 * Command. A person's long life: needs (logged as need_shift when the leading need changes, with the reason), debts repaid, the life
 * goal chosen from the leading need, its steps checked (plan_step), finished (plan_done), failed or revised with a reason.
 */
function life(w, t, n) {
  const age = ageOf(w, n), d = w.day;
  if (n.hunger > 0.5 && !n.mem.some(r => r.kind === "hunger" && d - r.day < DAYS_PER_YEAR)) remember(w, n, "hunger", -1);
  const kids = n.kids.filter(id => w.npcs[id].alive && ageOf(w, w.npcs[id]) < ADULT_AGE).length;
  const trauma = traumaOf(w, n);
  const needs = needsOf({age, married: n.spouse >= 0 && w.npcs[n.spouse].alive, kids, coin: n.coin, trauma, bold: n.tr.bold, greed: n.tr.greed, social: n.tr.social});
  const top = lead(needs);
  if (top !== n.need) {
    const hurt = trauma > 0 ? [...n.mem].reverse().find(r => r.kind === "robbed" || r.kind === "hunger" || r.kind === "loss") : null;
    const why = hurt && top === "safety" ? {robbed: "since the robbery", hunger: "since the hungry days", loss: "since a death in the family"}[hurt.kind]
      : n.coin < COMFORT_BUFFER / 2 && top === "safety" ? "with almost no coin" : age >= 55 ? "in old age" : kids ? "with children to raise" : "as a young " + (n.sex === "f" ? "woman" : "man");
    if (n.need) log(w, "need_shift", t.id, [n.id], hurt ? hurt.ev : -1, nameOf(n) + " now cares most about " + top + " " + why + " (before: " + n.need + ")", {from: n.need, to: top});
    n.need = top;
  }
  repay(w, t, n);
  const g = n.goal;
  if (g) return goalStep(w, t, n, g, age, top);
  const job = n.job !== J.idle ? n.job : -1, self = job >= 0 && SELF_JOBS.includes(job);
  const robbedOnce = n.mem.some(r => r.kind === "robbed" && r.ev >= 0);
  const pick = (top === "ambition" || (top === "respect" && !self) || (top === "legacy" && job >= 0 && n.skill[job] < MIND.masterSkill)) && job >= 0 ? {kind: "master", job}
    : top === "partner" && !(n.spouse >= 0) ? {kind: "family"}
    : top === "safety" && !robbedOnce && age < MIND.retireAge ? {kind: "comfort", coin: comfortCoin(t)}
    : (top === "savings" || top === "rest") && age < MIND.retireAge ? {kind: "comfort", coin: comfortCoin(t)} : top === "rest" ? {kind: "retire"}
    : top === "safety" && n.mem.some(r => r.kind === "robbed" && r.ev >= 0) ? {kind: "revenge", camp: w.events[[...n.mem].reverse().find(r => r.kind === "robbed").ev].data.camp, she: n.sex === "f"}
    : top === "respect" && self ? {kind: "workshop", job, coin: MIND.workshopGoal} : top === "legacy" && self && n.skill[job] >= MIND.masterSkill ? {kind: "teach", job, taught: n.taught}
    : top === "belonging" ? {kind: "friends"} : null;
  if (!pick) return;
  n.goal = {...pick, since: d, step: 0};
  n.goal.ev = log(w, "plan_set", t.id, [n.id], -1, nameOf(n) + " wants " + goalText(n.goal) + " (cares most about " + top + ")", {goal: pick.kind, need: top});
  const sp = n.spouse >= 0 ? w.npcs[n.spouse] : null, close = sp && sp.alive && sp.town === t.id ? sp : bestFriend(w, t, n);
  if (!close || close.naive) return;
  if (pick.kind === "master" && close.job === pick.job && close.skill[pick.job] >= MIND.masterSkill) { // the friend can help: offers to teach
    const before = +(n.ties[close.id] || 0).toFixed(2); tie(n, close.id, MIND.masterTrust);
    act(w, t, "offer", close, n, {topic: "teach", job: pick.job}, {trust: {before, after: +(n.ties[close.id] || 0).toFixed(2)}}, n.goal.ev, {kind: "plan", ref: n.goal.ev}); // the friend's goal
  } else {
    const before = +(close.ties[n.id] || 0).toFixed(2); tie(close, n.id, MIND.talkTie);
    act(w, t, "inform", n, close, {topic: "goal", text: (n.sex === "f" ? "she" : "he") + " wants " + goalText(n.goal)}, {trust: {before, after: +(close.ties[n.id] || 0).toFixed(2)}}, n.goal.ev, {kind: "plan", ref: n.goal.ev}); // their new goal
  }
}

/** Command. Checks a goal's progress: a step reached (plan_step), done (plan_done), failed or revised (with the reason). */
function goalStep(w, t, n, g, age, top) {
  const step = (k, text) => { if (g.step < k) { g.step = k; log(w, "plan_step", t.id, [n.id], g.ev, nameOf(n) + " " + text, {goal: g.kind, step: k}); } };
  const end = (kind, text) => { log(w, kind, t.id, [n.id], g.ev, nameOf(n) + " " + text, {goal: g.kind}); n.goal = null; };
  const camp = g.kind === "revenge" ? w.camps[g.camp] : null;
  if (g.kind === "master") {
    if (n.job !== g.job) return end("plan_failed", "gave up becoming a master " + JOBS[g.job] + ": now works as a " + (n.job === J.idle ? "nobody" : JOBS[n.job]));
    if (n.skill[g.job] >= MIND.masterSkill) step(1, "is a skilled " + JOBS[g.job] + " now (skill " + Math.floor(n.skill[g.job]) + ")");
    if (n.skill[g.job] >= MIND.masterGoal) end("plan_done", "became a master " + JOBS[g.job] + " (skill " + Math.floor(n.skill[g.job]) + ")");
  } else if (g.kind === "comfort" || g.kind === "workshop") {
    if (n.coin >= g.coin / 2) step(1, "has saved half of the " + g.coin + " coin");
    if (n.coin < g.coin && w.day - g.since >= MIND.saveYears * DAYS_PER_YEAR) return end("plan_failed", "gave up saving " + g.coin + " coin after " + MIND.saveYears + " years (has " + n.coin + "): times are hard"); // v7: a goal the town's money cannot fill is given up (v6 savers held most of the world's coin, so towns could not pay their makers)
    if (n.coin < g.coin) return;
    if (g.kind === "workshop") {
      n.coin -= g.coin; t.treasury += g.coin;
      addProject(t, {kind: "workplace", job: g.job, cause: g.ev}, BUILD.workplace);
      return end("plan_done", "paid " + g.coin + " coin toward a new " + JOBS[g.job] + "s' workshop in " + t.name);
    }
    end("plan_done", "has put by " + g.coin + " coin for old age");
  } else if (g.kind === "family") {
    if (n.spouse >= 0 && w.npcs[n.spouse].alive) step(1, "is married to " + nameOf(w.npcs[n.spouse]));
    if (n.kids.length) return end("plan_done", "has a family now");
    if (age >= MIND.familyAge) end("plan_failed", "gave up hoping for a family at " + Math.floor(age));
  } else if (g.kind === "revenge") {
    if (n.job === J.guard) step(1, "took up guard work against the bandits");
    if (camp && camp.cleared >= 0) end("plan_done", "saw the camp that robbed " + (g.she ? "her" : "him") + " cleared");
  } else if (g.kind === "teach") {
    if (n.taught > g.taught) end("plan_done", "taught the " + JOBS[g.job] + "'s craft to an apprentice");
  } else if (g.kind === "friends") {
    if (Object.values(n.ties).filter(x => x >= MIND.friendTie).length >= MIND.friendsGoal) end("plan_done", "has good friends in " + t.name);
  } else if (g.kind === "retire") {
    if (g.step < 1 && n.coin >= COMFORT_BUFFER) { step(1, "stopped work to rest"); if (n.job !== J.idle) setJob(w, t, n, J.idle, true); }
    return;
  }
  if (n.goal && n.need !== top) return;
  // a goal that no longer fits the leading need is revised after a year
  if (n.goal && w.day - g.since >= DAYS_PER_YEAR && !fits(g.kind, n.need)) { log(w, "plan_revised", t.id, [n.id], g.ev, nameOf(n) + " put aside wanting " + goalText(g) + ": " + (n.sex === "f" ? "she" : "he") + " cares more about " + n.need + " now", {goal: g.kind, need: n.need}); n.goal = null; }
}

/** Pure function. Whether a goal kind serves a need. @example fits("master", "ambition") // true */
function fits(kind, need) { return ({master: ["ambition", "respect", "legacy"], comfort: ["savings", "safety", "rest"], family: ["partner", "belonging"], workshop: ["respect", "ambition", "legacy"], revenge: ["safety"], teach: ["legacy", "respect"], friends: ["belonging"], retire: ["rest"]})[kind].includes(need); }

/** Pure function. Coin a person is saving toward (own tools or a comfort / workshop goal), 0 if none. @example savingGoal({plan: {kind: "tools", coin: 30}, goal: null, coin: 5}) // 30 */
export function savingGoal(n) {
  if (n.plan && n.plan.kind === "tools") return n.plan.coin;
  if (n.goal && (n.goal.kind === "comfort" || n.goal.kind === "workshop") && n.coin < n.goal.coin) return n.goal.coin;
  return 0;
}

/**
 * Command. Before deciding, a person asks someone in town who does the job they think pays best (and have not asked about this year)
 * what it really pays: speech act inform, the listener's belief moves toward the worker's own (weighted by trust), and the decision
 * that follows names it as the reason.
 */
function ask(w, t, n, workers) {
  let j = -1; for (const k of SELF_JOBS) if (k !== n.job && (j < 0 || n.bp[k] > n.bp[j])) j = k;
  if (j < 0 || w.day - (n.asked[j] ?? -1e9) < DAYS_PER_YEAR) return;
  let s = null; for (const m of workers) if (m !== n && m.job === j && !m.naive && m.away < 0 && (!s || (n.ties[m.id] || 0) > (n.ties[s.id] || 0))) s = m;
  if (!s) return;
  n.asked[j] = w.day;
  const k = MIND.askWeight * Math.max(0, MIND.baseTrust + (n.ties[s.id] || 0)), before = n.bp[j], told = s.bp[j];
  n.bp[j] += Math.min(1, k) * (told - before);
  n.conf[j] = Math.max(n.conf[j], MIND.confAsked * Math.min(1, MIND.baseTrust + Math.max(0, n.ties[s.id] || 0)));
  const ev = act(w, t, "inform", s, n, {topic: "pay", job: j, told}, {belief: "pay", job: JOBS[j], before: +before.toFixed(2), after: +n.bp[j].toFixed(2), actual: +t.jobPay[j].toFixed(2)}, -1, {kind: "plan", ref: "job choice"}); // asked before choosing a job
  n.why[j] = {src: "asked", who: s.id, ev};
  tie(n, s.id, MIND.talkTie);
}

/** Query. A person's most trusted friend at home in town t, or null. */
function bestFriend(w, t, n) {
  let b = null; for (const id in n.ties) { const p = w.npcs[+id]; if (n.ties[id] > 0 && p.alive && p.town === t.id && p.away < 0 && (!b || n.ties[id] > n.ties[b.id])) b = p; }
  return b;
}
