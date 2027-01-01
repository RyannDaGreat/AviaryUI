// Frontier v6 minds (report section 23): each person's own noisy, stale beliefs (what jobs pay here, what other towns are like, how
// dangerous each road is), ties (trust), memories, traits and plans. The town's job board only posts openings with a bonus; people decide.
// A random tenth of people are the control group ("naive"): they take openings the way v5's board moved people and never plan.
import {rand} from "./rng.js";
import {aJob, ID, FOODS, mealCostOf, JOBS, J, JOB, G, GOOD, Q, ADULT_AGE, WORK_AGE, SKILL_GAIN, CH, MIND, toolLifeOf, toolWearOf, NEEDS, COMFORT_BUFFER, DAYS_PER_YEAR, BUILD, HUNGER_SAFE} from "./data.js";
import {ageOf} from "./world.js";
import {richness} from "./econ.js";
import {log, setJob, skillF, nameOf, edgesOf, otherEnd, take, addProject, gapPay, marketPay, scarcityPay} from "./sim.js";
import {speak} from "./speech.js";
import {possessed, order, sameAction} from "./possess.js";
import {commitDaysOf, satisfactionOf, triggerOf, triggerText} from "./trades.js";
import {knowCalling, believe, markOwn, knows} from "./beliefs.js";
import {termFor, termText} from "./schedule.js";
import * as cm from "./commitments.js";
import {giftDecision} from "./kin.js";
import {takeUpTool, wearTool} from "./goods.js";
import {waitingForTool, orderTool} from "./toolorder.js";
import {buyNow, payOut} from "./economy.js";
import {curved, curveYes, curveP, curvedBold, curveNumbers, yearOf} from "./curves.js";
import {HUNT_ON} from "./hunt.js";
import {hire1On, canTrade} from "./hire1.js";
import {verdicts, endProject, startProject, projectText, savingFor, they, subjectKey} from "./projects.js";

/** Command. A speech act from s to n in town t (speech.js) with its motive ({kind: need | plan | belief, ref}), display names filled in. */
function act(w, t, kind, s, n, payload, effect, cause, motive) { return speak(w, log, t.id, kind, s, n, payload, effect, cause, {s: nameOf(s), n: nameOf(n)}, motive); }

/** Jobs a person may take up on their own (paid on output by the town store); service jobs need an opening (the town hires). */
const SELF_JOBS = ["farmer", "fisher", "baker", "woodcutter", "sawyer", "quarrier", "miner", "smith", "papermaker", "pyrotechnist", ...(HUNT_ON ? ["hunter", "fletcher", "bowyer", "gatherer", "pieman"] : [])].map(n => J[n]); // hunt.js: the hunt's trades are trades of one's own too
const HIRED_JOBS = ["builder", "guard", "scribe"].map(n => J[n]); // v7: trading is a trade of one's own, not a town post
const FOOD_JOBS = [J.farmer, J.fisher];
const CHOICES = [...SELF_JOBS, ...HIRED_JOBS, J.trader];
/** The good each job makes, by job index (for reasons). */
const GOODS_OF = JOBS.map(j => JOB[j].out);

/** Pure function. A uniform draw in [-1, 1) from the world's random stream. @example spread(seed, 1, 2, 3) // e.g. -0.42 */
function spread(seed, a, b, d) { return 2 * rand(seed, CH.mind, a, b, d) - 1; }

/** Pure function. A road danger belief {d, day} decayed to `day` (beliefs fade unless refreshed). @example roadDanger({d: 1, day: 0}, 0) // 1 */
export function roadDanger(b, day) { return b ? b.d * MIND.dangerDecay ** (day - b.day) : 0; }

/** Command. Sets a person's belief about road e to danger d (0..1) today, remembering what caused it. */
// Fear of a road is a level in [0, 1] (1 = robbed on it). The ceiling is needed: retold fears were distorted upward by up to
// MIND.gossipNoise per telling and grew without bound along chains of talk (3.8e9 seen), which made roads unusable for traders.
function setRoad(n, e, d, day, ev) { n.br[e] = {d: Math.min(1, d), day, ev}; }

/**
 * Command. Adds a memory (kind, event index), keeping the MIND.memoryKeep newest (save size and the inspector stay small). A memory of
 * a kind in ID.weight also competes to be one of the person's ID.defining defining memories (heaviest first, newer wins a tie): the
 * few real events that made them who they are, which later decisions and the sheet draw on.
 */
export function remember(w, n, kind, ev) {
  n.mem.push({day: w.day, kind, ev});
  if (n.mem.length > MIND.memoryKeep) n.mem.shift();
  const weight = ID.weight[kind];
  if (!weight) return;
  n.defining.push({kind, ev, day: w.day, weight});
  n.defining.sort((a, b) => b.weight - a.weight || b.day - a.day);
  if (n.defining.length > ID.defining) n.defining.length = ID.defining;
}

/**
 * Query. The people a person loves, most loved first: spouse, children (grown ones a little less), parents, then friends by trust
 * (ties of MIND.friendTie or more). The dead are not listed. Returns [{id, kind, weight}].
 */
export function lovedOf(w, n) {
  const out = [], alive = id => id >= 0 && w.npcs[id].alive, add = (id, kind, weight) => { if (alive(id) && !out.some(o => o.id === id)) out.push({id, kind, weight}); }; // one entry per person: the closest tie counts (spouse, child, parent, friend)
  add(n.spouse, "spouse", 1);
  for (const id of n.kids) add(id, "child", ageOf(w, w.npcs[id]) < ADULT_AGE ? 0.9 : 0.8);
  for (const id of [n.mother, n.father]) add(id, "parent", 0.7);
  for (const k in n.ties) if (n.ties[k] >= MIND.friendTie) add(+k, "friend", 0.6 * n.ties[k]);
  return out.sort((a, b) => b.weight - a.weight || a.id - b.id);
}

/** Command. Changes a person's trust in another (id) by dt, keeping the MIND.tiesKeep strongest ties (save size; gossip cost per day). */
export function tie(n, id, dt) {
  if (id === n.id) return;
  const was = n.ties[id];
  n.ties[id] = Math.max(-1, Math.min(1, (was || 0) + dt));
  if (was !== undefined) return; // only a new tie can push the count over MIND.tiesKeep
  let count = 0, weakest = null; // for-in: no array per new tie (same order as Object.keys)
  for (const k in n.ties) { count++; if (weakest === null || Math.abs(n.ties[k]) < Math.abs(n.ties[weakest])) weakest = k; }
  if (count > MIND.tiesKeep) delete n.ties[weakest];
}

/**
 * Command. A new person's beliefs in town t: none (every trade unknown, confidence 0) except the trade they like (their calling, source
 * likes). What they know of their town comes after (index.js seedBeliefs for the first people, inheritBeliefs for children, perceive).
 */
export function startBeliefs(w, n, t) {
  n.bp = JOBS.map(() => 0);
  n.conf = JOBS.map(() => 0);
  knowCalling(w, t, n);
  n.bp0 = n.bp.slice();
}

/**
 * Command. After a day's work (paid = all coin earned today): the person's pay belief for their job moves toward its pay per full day
 * (own experience); a side role teaches the side job's belief the same way (its pay per full day = side pay / share).
 */
export function afterWork(w, t, n, paid, full, side) {
  const age = ageOf(w, n);
  if (age < WORK_AGE[0] || age >= WORK_AGE[1]) return;
  n.workDays++; n.earned += paid;
  if (n.job !== J.idle && !n.naive) { n.bp[n.job] += payWeight(n.job) * (full - n.bp[n.job]); n.conf[n.job] = 1; markOwn(n, n.job); }
  if (n.side && !n.naive) { const j = n.side.job; n.bp[j] += MIND.ownWeight * (side / n.side.share - n.bp[j]); n.conf[j] = 1; n.why[j] = {src: "own"}; }
  if (JOB[JOBS[n.job]].tools) noteToolDay(n);
  if (n.tool > 0 && JOB[JOBS[n.job]].tools && !(ID.v9.farmNoWear && n.job === J.farmer)) { if (n.hold) wearTool(w, n); else n.tool -= toolWearOf(n); n.dayCells = 0; } // goods.js: a worn-out tool leaves the household store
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
export function toolK(n, j) { return n.tool > 0 && JOB[JOBS[j]].tools && !(ID.v9.farmV2 && j === J.farmer) ? MIND.toolBonus : 1; } // farmV2: a farmer's own tool is a must (sim.js sowFarm), not a bonus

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
 * while idle. A possessed person's decision is the order they were given; what the automated policy would have chosen and why (its
 * numbers) is logged with it (order in possess.js). Item 6: possessed performers (on the stage), retired people (who stopped work to
 * rest) and anyone with a project they would give up are asked too, at the same cadence, with the options that fit them.
 */
export function* decide(w, t, workers, target, count) {
  for (const n of workers) {
    if (n.away >= 0) continue;
    const cadence = (w.day + n.id) % MIND.decideDays === 0, mine = possessed(w, n);
    if (t.performers.includes(n.id)) { if (mine && cadence) yield* stageDecision(w, t, n, count, workers); continue; } // the automated policy never thinks for a performer
    if (!(cadence || n.job === J.idle)) continue;
    if (!mine) { if (n.naive) naiveJob(w, t, n, target, count); else yield* think(w, t, n, count, workers); continue; }
    if (!n.naive && (yield* perceive(w, t, n, workers, count))) { if (cadence) yield* retiredDecision(w, t, n, count, workers); continue; } // retired: the policy has no decision (they stay), a possessed person is asked
    const why = {}, c = n.naive ? naiveChoice(w, t, n, target, count, why) : chooseJob(w, t, n, count, workers, why);
    const auto = !c ? {kind: "stay"} : c.master ? {kind: "apprentice", job: JOBS[c.j], master: c.master.id} : {kind: "work", job: JOBS[c.j]};
    const act = yield* order(w, t, n, "job", auto, jobOptions(w, t, n, count, workers), {kind: "stay"}, why);
    if (act.kind === "stay") { if (!n.naive) afterThink(w, t, n); continue; }
    if (act.kind === "rest") { count[n.job]--; setJob(w, t, n, J.idle, false); continue; }
    applyOrdered(w, t, n, count, act, auto, c);
  }
}

/** Command. A possessed person's chosen job (act, a work or apprentice order) is taken: as the policy's own choice c when it is the same as `auto`, else as an ordered change. */
function applyOrdered(w, t, n, count, act, auto, c) {
  const same = sameAction(act, auto), j = J[act.job];
  applyJob(w, t, n, count, same ? c : {j, v: c && c.j === j ? c.v ?? 0 : 0, cur: c?.cur ?? 0, master: act.kind === "apprentice" ? w.npcs[act.master] : null, ordered: true});
}

/**
 * Command (generator). A possessed performer's decision point: keep playing (what the automated policy always does) or change trade
 * (any job they may take, or rest); leaving the stage frees the place for the venue to hire again. Options are jobOptions.
 */
function* stageDecision(w, t, n, count, workers) {
  const skill = Math.floor(n.skill[J.musician]);
  const why = {text: "they play in the " + t.venue + " of " + t.name + " (music skill " + skill + "); the automated policy never takes a performer off the stage", numbers: {musicSkill: skill, coin: n.coin, performers: t.performers.length}};
  const act = yield* order(w, t, n, "stage", {kind: "stay"}, jobOptions(w, t, n, count, workers), {kind: "stay"}, why);
  if (act.kind === "stay") return;
  t.performers = t.performers.filter(id => id !== n.id);
  if (act.kind === "rest") { count[n.job]--; setJob(w, t, n, J.idle, false); return; }
  applyOrdered(w, t, n, count, act, null, null);
}

/**
 * Command (generator). A possessed retired person's decision point (they stopped work to rest, project rest): stay retired (what the
 * automated policy does) or work again at any job they may take (the rest project is given up, logged). Past WORK_AGE the sim retires
 * everyone by age (allocate), so there is no work-again option for them and no question here (they still get the move decision of migrate).
 */
function* retiredDecision(w, t, n, count, workers) {
  const rest = n.projects.find(p => p.kind === "rest"), age = Math.floor(ageOf(w, n));
  const why = {text: "they stopped work to rest at " + age + " with " + n.coin + " coin; the automated policy keeps a retired person retired", numbers: {age, coin: n.coin, comfortBuffer: COMFORT_BUFFER, retiredYears: +((w.day - rest.since) / DAYS_PER_YEAR).toFixed(1)}};
  const act = yield* order(w, t, n, "retired", {kind: "stay"}, jobOptions(w, t, n, count, workers), {kind: "stay"}, why);
  if (act.kind === "stay") return;
  endProject(w, t, n, {p: rest, outcome: "drop", reason: "went back to work", voluntary: true});
  applyOrdered(w, t, n, count, act, null, null);
}

/**
 * Command (generator). A possessed person's decision to give up a project whose patience ran out (verdict v, voluntary): keep it (the
 * default) or drop it, with the policy's reason. Returns true when they drop it. The automated policy drops it at once.
 */
function* dropDecision(w, t, n, v) {
  const p = v.p, key = subjectKey(p), years = +((w.day - p.since) / DAYS_PER_YEAR).toFixed(1);
  const numbers = {yearsHeld: years, ...(p.coin ? {goalCoin: p.coin, coin: n.coin} : {}), ...(p.subject.type === "person" ? {trust: +(n.ties[p.subject.id] || 0).toFixed(2)} : {})};
  const act = yield* order(w, t, n, "project", {kind: "drop", project: key}, [{kind: "stay"}, {kind: "drop", project: key}], {kind: "stay"}, {text: "they would give up " + projectText(p, w).replace(/^to /, "") + ": " + v.reason, numbers});
  return act.kind === "drop";
}

/** Near-pure function (fills the optional `why` object, nothing else). A naive person's pick (v5 board style): the job with the most openings when idle or over the board's target; null to stay. `why` receives the reason and its numbers. */
function naiveChoice(w, t, n, target, count, why = null) {
  const say = (c, text) => { if (why) Object.assign(why, {text, numbers: {count: count[n.job] ?? 0, target: target[n.job] ?? 0, openings: t.openings.reduce((a, k) => a + k, 0)}}); return c; };
  if (n.job !== J.idle && count[n.job] <= target[n.job]) return say(null, "their job is within the board's target, so they stay");
  let bj = -1; for (let j = 0; j < JOBS.length; j++) if (j !== J.idle && j !== J.musician && t.openings[j] > 0 && mayTake(w, t, n, j) && (bj < 0 || t.openings[j] > t.openings[bj])) bj = j;
  return bj < 0 ? say(null, "no job has an opening, so they stay") : say({j: bj, naive: true}, "they take the job with the most openings: " + JOBS[bj] + " (" + t.openings[bj] + ")");
}

/** Command. A naive person's decision (control group). */
function naiveJob(w, t, n, target, count) {
  const c = naiveChoice(w, t, n, target, count);
  if (c) applyJob(w, t, n, count, c);
}

/**
 * Command (generator: yields only for a possessed person's project drop, see life). A smart person's think: perceive (public notices, asking, price gaps), then weigh staying against every job they may take
 * (own pay beliefs, skill, a master to learn from, own tools, hunger) with their own noise (bolder people explore more), and change job
 * only past a hurdle (shyer people need more). If they stay, apprenticeships end when learned and greedy people save for tools.
 */
function* think(w, t, n, count, workers) {
  if (yield* perceive(w, t, n, workers, count)) return;
  const c = chooseJob(w, t, n, count, workers);
  if (c) return applyJob(w, t, n, count, c);
  afterThink(w, t, n);
}

/**
 * Query (switch scarcePay; econ8, not approved by the owner). The value of one work-day of person n, in coin: in a self-employed trade, what that trade adds a day with them in it counting the town's need (scarcityPay with them taken out of the count);
 * idle: the most any trade they know would add. Stored as n.dayValue (coin a work-day; the sim has no hours, so an hour is whatever fraction of a day the reader uses). Read by the stall-standing rule of the market.
 * @example dayValueOf(w, t, miner, count) // 4.6 (about 1.15 ore a day at the ore scarcity price 4)
 * @example dayValueOf(w, t, idleAdult, count) // 8.2 (the best trade they know: smithing is worth 8.2 a day while hoes are short)
 */
function dayValueOf(w, t, n, count) {
  if (n.job !== J.idle && !SELF_JOBS.includes(n.job)) return t.wageEma; // a hired job: the town's wage
  if (n.job !== J.idle) { const c = count.slice(); c[n.job]--; return scarcityPay(w, t, n.job, c); }
  return Math.max(0, ...SELF_JOBS.filter(j => knows(n, j)).map(j => scarcityPay(w, t, j, count)));
}

/**
 * Command (generator, see life). What a smart person takes in before deciding: their own life (needs, goals), the town's public notices (openings and their
 * bonus), an answer from a worker they ask, and the best price gap they know of (v7: a guess at what trading pays). Returns true when
 * they are retired (no decision).
 */
function* perceive(w, t, n, workers, count) {
  yield* life(w, t, n);
  knowCalling(w, t, n);
  for (const j of CHOICES) if (!knows(n, j) && (count[j] > 0 || (HIRED_JOBS.includes(j) && t.openings[j] > 0) || (ID.v9.vacancy && t.openings[j] > 0))) believe(n, j, t.jobPay[j] || t.wageEma, MIND.confMarket, {src: "market", text: JOBS[j] + "s work here"}); // seen: someone here does it, or the town posts it
  for (const j of SELF_JOBS) {
    if (!knows(n, j)) continue; // unimaginable: nobody here does it and nothing told them of it
 // v7: the town's prices tell anyone what one more maker of a good would earn (what the v6 bonus told them with coin)
    if (j === n.job) continue;
    const m = Math.max(0, ID.v9.scarcePay ? Math.max(count[j] > 0 ? t.jobPay[j] : 0, scarcityPay(w, t, j, count)) : count[j] > 0 ? t.jobPay[j] : marketPay(w, t, j, count)); // makers here: what they earn; none: what one would. scarcePay: what one more worker adds counting the town's need (sim.js scarcityPay)
    n.bp[j] += MIND.marketWeight * (m - n.bp[j]);
    if (n.conf[j] < MIND.confMarket) { n.conf[j] = MIND.confMarket; n.why[j] = {src: "market", text: GOODS_OF[j] + " sells for " + t.price[G[JOB[JOBS[j]].out]].toFixed(1) + " here"}; }
  }
  if (ID.v9.scarcePay) n.dayValue = dayValueOf(w, t, n, count);
  for (let j = 0; j < JOBS.length; j++) if (t.openings[j] > 0 && t.bonus[j] > 0) { // public notice: everyone in town knows the offer
    const offer = Math.max(t.jobPay[j], t.bonus[j]); // jobPay already holds the bonus of the people working it
    n.bp[j] += MIND.publicWeight * (offer - n.bp[j]);
    n.conf[j] = Math.max(n.conf[j], MIND.confNotice);
    n.why[j] = {src: "notice"};
  }
  ask(w, t, n, workers);
  if (n.job !== J.trader && n.coin >= MIND.tradeStake) { // v7: a price gap they know of is a guess at what trading pays (a round trip with one load)
    const gap = gapPay(w, t, n); // a gap they see comes from their own price beliefs of other towns (source road)
    if (gap && gap.pay > n.bp[J.trader]) { n.bp[J.trader] = gap.pay; n.conf[J.trader] = Math.max(n.conf[J.trader], gap.conf); n.why[J.trader] = {src: "gap", text: gap.text}; }
  }
  return n.projects.some(p => p.kind === "rest" && p.step >= 1);
}

/** Query. A smart person's value of each job (see think): {value(j, k), cur, hungry}. */
function valuesOf(w, t, n, count) {
  const hungry = (ID.v9.needValue ? n.hunger > HUNGER_SAFE : !ID.v9.payJobs && t.foodRatio < MIND.hungryFood) ? n.hunger + MIND.hungerPull : 0; // needValue: a person is pulled to food jobs by their own hunger, not by the town store (works with payJobs) // a short store makes food jobs safer (payJobs: no town store to read, no town need: a trade is worth what it pays them)
  const doubt = j => 1 - MIND.risk * (1.2 - n.tr.bold) * (1 - n.conf[j]); // what they are unsure of counts for less
  const value = (j, k) => expectedPay(n, j, k) * doubt(j) * (j === n.calling ? 1 + ID.callingPull : 1) * (j === n.job || ID.v9.payJobs ? 1 : crowdK(t.need[j], count[j] + 1)) + (hungry && FOOD_JOBS.includes(j) ? hungry * Math.max(t.wageEma, ...n.bp) : 0); // hungry: food beats the best pay they know of
  const mastering = n.projects.some(p => p.kind === "master" && p.subject.id === n.job) ? 1 + MIND.goalStay : 1; // a goal holds them to their trade
  return {value, hungry, cur: n.job === J.idle ? 0 : value(n.job, apprenticeK(w, n, n.job)) * mastering};
}

/** Query. Whether person n may take job j now (the same rules for the automated policy and for orders): hired jobs need an opening; trading needs coin. */
function mayTake(w, t, n, j) {
  if (j === n.job) return false;
  if (richness(t, j) <= 0) return false; // no site here (owner: no lake, no fishing)
  if (HIRED_JOBS.includes(j) && !(t.openings[j] > 0)) return false; // the town hires guards, builders and scribes
  if (j === J.trader && n.coin < MIND.tradeStake) return false; // v7: no coin to buy a load
  if (j === J.trader && hire1On() && !canTrade(w, t, n)) return false; // hire1.js h6: and no meals for his own round trip (no food on the road = death)
  return true;
}

/** Query. Whether a smart person is still giving their new job its fair try (commitDaysOf: longer for the patient), unless the town is hungry and job j is a food job. */
function settledIn(w, n, hungry, j, t) {
  const rule = ID.v9.settleRule, days = rule ? settleDaysOf(t, n.job) : commitDaysOf(n);
  return n.job !== J.idle && (!rule || n.jobFresh === true) && w.day - n.jobSince < days && !(hungry && j >= 0 && FOOD_JOBS.includes(j));
}

/**
 * Query (switch settleRule; theory9 GL1 step 2, not approved by the owner). Sim days a person keeps a NEW trade before weighing another: the longer of one pay cycle of the trade (a farmer's is a year: DAYS_PER_YEAR; any other pays each month: 1)
 * and (CV / switchHurdle)^2, where CV is the coefficient of variation of the town's realised pay in that trade (t.payVar, kept by settlePay): a belief built from T days of pay is off by CV / sqrt(T), and the person waits until that error is under the hurdle.
 * @example settleDaysOf({payVar: [0.25], jobPay: [1]}, 0) // 12 (CV 0.5, (0.5 / 0.25)^2 = 4 days, under the farmer's cycle of 12)
 * @example settleDaysOf({payVar: [1], jobPay: [1]}, 0) // 16 (CV 1: (1 / 0.25)^2 = 16 days)
 */
export function settleDaysOf(t, j) {
  const cycle = j === J.farmer ? DAYS_PER_YEAR : 1, cv = Math.sqrt(t.payVar?.[j] ?? 0) / Math.max(t.jobPay[j], MIND.payFloor);
  return Math.max(cycle, (cv / MIND.switchHurdle) ** 2);
}

/** How often the job rule (chooseJob) was asked and with what verdict, over this process's worlds (a counter for measuring; nothing in the sim reads it). */
export const jobRuleStats = {asked: 0, verdicts: {}};
/** Measurement log (econ9 GL1; bookkeeping only, never read by the sim): when `.on`, every chooseJob consultation appends a row {town, day, job, verdict, cur, best, bestValue, blocked, blockedValue} (blocked = the best job the person knows but may not take, with its value). Command target: chooseJob mutates it. */
export const jobRuleLog = {on: false, rows: []};
/** Measurement counters (econ7; bookkeeping only, never read by the sim): per tool trade, paid work days and the days worked without an own tool. Command target: noteToolDay mutates it. */
export const toolDays = {};
/** Command. Counts one paid work day of person n in toolDays (all tool trades, not only farmers). */
function noteToolDay(n) { const d = toolDays[JOBS[n.job]] ??= {days: 0, noTool: 0}; d.days++; if (!(n.tool > 0)) d.noTool++; }

/**
 * Query. A smart person's job decision (v8, report 25.2 item 3). Idle people take the best job freely. A person in a trade changes it
 * only when all of these hold: the best job beats theirs past their hurdle (higher for people who love their craft or work at their
 * calling, lower for those who value freedom); they are not settled in a new trade; they are not satisfied (satisfactionOf); the
 * alternative is known by more than hearsay (confidence >= ID.altConf; hearsay only opens a question that asking answers, n.wonder);
 * and a trigger fired (triggerOf). Returns {j, v, master, cur, trigger, sat} or null. Deterministic (own noise from the world's random stream).
 * `why` (item 6; pass an object only when the reason is wanted, e.g. for a possessed person): filled with the policy's own reason for the
 * result, whether it stays or changes: {verdict, text, numbers: {stay (what their own job is worth to them), hurdle, hungry, jobs: [per
 * job they may take: pay belief, confidence, skill, crowding, value to them], ...the numbers behind the verdict}}.
 */
export function chooseJob(w, t, n, count, workers, why = null) {
  const d = w.day, {value, hungry, cur} = valuesOf(w, t, n, count), table = why ? [] : null;
  jobRuleStats.asked++;
  const hurdle = MIND.switchHurdle * (1.5 - curvedBold(n, "switch_job")) * (n.values.includes("craft") ? 1 + ID.craftHold : 1) * (n.values.includes("freedom") ? ID.freedomItch : 1) * (n.job === n.calling ? 1 + ID.callingStay : 1);
  const seen = {best: null, blocked: null};
  const done = (result, verdict, text, numbers = {}) => {
    jobRuleStats.verdicts[verdict] = (jobRuleStats.verdicts[verdict] || 0) + 1;
    if (jobRuleLog.on) jobRuleLog.rows.push({town: t.id, day: d, job: n.job, verdict, cur, best: seen.best ? seen.best.j : null, bestValue: seen.best ? seen.best.v : null, blocked: seen.blocked ? seen.blocked.j : null, blockedValue: seen.blocked ? seen.blocked.v : null});
    if (why) Object.assign(why, {verdict, text, numbers: {stay: +cur.toFixed(2), hurdle: +hurdle.toFixed(2), hungry: +hungry.toFixed(2), ...numbers, jobs: table}});
    return result;
  };
  if (n.term && n.job === n.term.job) return done(null, "term", "they are bound to " + nameOf(w.npcs[n.term.master]) + " until the term ends (" + Math.max(0, Math.round((n.term.end - w.day) / DAYS_PER_YEAR * 10) / 10) + " years left)", {termEnd: n.term.end}); // v8 item 4: a term is a contract
  let best = null;
  const masters = mastersFor(n, workers);
  for (const j of CHOICES) {
    if (jobRuleLog.on && j !== n.job && knows(n, j) && !mayTake(w, t, n, j)) { const bv = value(j, 1); if (!seen.blocked || bv > seen.blocked.v) seen.blocked = {j, v: bv}; }
    if (!mayTake(w, t, n, j) || !knows(n, j)) continue; // v8 item 5: a trade they have no belief about cannot be imagined (their calling is always known: perceive)
    const master = SELF_JOBS.includes(j) && n.skill[j] < MIND.apprenticeDone ? masters[j] || null : null;
    const v = value(j, master ? MIND.apprenticeMult : 1) * (1 + MIND.decisionNoise * (0.5 + n.tr.bold) * spread(w.seed, n.id, 200 + j, d));
    if (table) table.push({job: JOBS[j], pay: +n.bp[j].toFixed(2), confidence: +n.conf[j].toFixed(2), skill: Math.floor(n.skill[j]), crowding: +crowdK(t.need[j], count[j] + 1).toFixed(2), value: +v.toFixed(2), master: !!master});
    if (!best || v > best.v) best = {j, v, master, cur};
  }
  seen.best = best;
  if (!best || best.v <= 0) return done(null, "none", "no job they may take is worth anything to them");
  const ahead = {best: JOBS[best.j], bestValue: +best.v.toFixed(2)};
  if (n.job === J.idle) return done(best, "idle", "they are out of work, so they take the best job they know: " + JOBS[best.j] + ", worth " + best.v.toFixed(1) + " to them", ahead);
  const vacant = ID.v9.vacancy ? vacancyJob(w, t, n, count, cur) : null; // vacancy (econ7): the gates (hurdle, settled, satisfied, trigger, courage) do not stand between a person and a posted job nobody holds
  if (vacant !== null) return done({j: vacant, v: value(vacant, 1), master: null, cur, trigger: null, sat: 0}, "vacancy", "the town posts " + JOBS[vacant] + " and nobody does it: they take it (their own job pays " + cur.toFixed(1) + ", below the town's " + t.wageEma.toFixed(1) + ")", {...ahead, vacancy: JOBS[vacant]});
  if (best.v <= cur * (1 + hurdle)) return done(null, "hurdle", "the best other job (" + JOBS[best.j] + ", worth " + best.v.toFixed(1) + ") does not beat their own (" + cur.toFixed(1) + ") by the " + Math.round(hurdle * 100) + "% a change needs", ahead);
  // jobGap: the best trade has cleared the hurdle above, so the gap is the test and no commit clock holds the person
  if (!ID.v9.jobGap && settledIn(w, n, hungry, best.j, t)) { const days = ID.v9.settleRule ? settleDaysOf(t, n.job) : commitDaysOf(n); return done(null, "settled", "they are still giving their job a fair try (" + (w.day - n.jobSince) + " of " + Math.round(days) + " days)", {...ahead, sinceJob: w.day - n.jobSince, commit: +days.toFixed(1)}); }
  const ref = ID.v9.bestRef ? best.v / (1 + hurdle) : t.wageEma; // bestRef (theory9 GL1 step 2): the reference is the best job they MAY take, less the switching cost, not the town average
  const sat = satisfactionOf(n, cur, ref);
  if (sat >= ID.satLow) return done(null, "satisfied", "they are satisfied (" + sat.toFixed(2) + ", they look elsewhere below " + ID.satLow + ")", {...ahead, satisfaction: +sat.toFixed(2), satLow: ID.satLow});
  const needConf = ID.altConf * (1.5 - curvedBold(n, "switch_job")); // curves: boldness acts through the switch_job draw below instead // v8 L7: the bold act on thinner word than the timid (0.5 x ID.altConf for the boldest, 1.5 x for the shyest)
  if (n.conf[best.j] < needConf) { n.wonder = {job: best.j, day: d}; return done(null, "hearsay", "all they have of " + JOBS[best.j] + " is hearsay (confidence " + n.conf[best.j].toFixed(2) + ", it needs " + needConf.toFixed(2) + "): they ask around first", {...ahead, satisfaction: +sat.toFixed(2), confidence: +n.conf[best.j].toFixed(2), altConf: +needConf.toFixed(2)}); } // hearsay opens the question; asking (ask) settles it
  const trigger = triggerOf(n, {pay: cur, ref, ratio: best.v / Math.max(cur, 1e-9), best: best.j, opening: HIRED_JOBS.includes(best.j) && t.openings[best.j] > 0, offer: !!best.master}, d);
  const numbers = {...ahead, satisfaction: +sat.toFixed(2), confidence: +n.conf[best.j].toFixed(2), ratio: +(best.v / Math.max(cur, 1e-9)).toFixed(2)};
  if (!trigger) return done(null, "no trigger", "nothing has happened to make them leave (no bad season, hurt, opening or offer; " + JOBS[best.j] + " is worth " + best.v.toFixed(1) + " against " + cur.toFixed(1) + ")", numbers);
  const draw = curved("switch_job") ? curveYes(w.seed, "switch_job", n, best.j, yearOf(w)) : null; // curves: even with every reason, most people do not leave a trade unless bold (one draw per trade per year)
  if (draw && !draw.yes) return done(null, "courage", "they have every reason to change to " + JOBS[best.j] + " but courage " + n.tr.bold.toFixed(2) + " gives only " + Math.round(draw.p * 100) + "% of daring it (draw " + draw.roll.toFixed(2) + "): they stay", {...numbers, ...curveNumbers("switch_job", draw)});
  return done({...best, trigger, sat: +sat.toFixed(2)}, "change", "they change to " + JOBS[best.j] + " (worth " + best.v.toFixed(1) + " against " + cur.toFixed(1) + "): " + triggerText(trigger) + "; satisfaction " + sat.toFixed(2) + (draw ? "; courage " + n.tr.bold.toFixed(2) + " gives " + Math.round(draw.p * 100) + "% (draw " + draw.roll.toFixed(2) + ")" : ""), draw ? {...numbers, ...curveNumbers("switch_job", draw)} : numbers);
}

/**
 * Query (switch vacancy; econ7, not approved by the owner). The self-employed job the town's board posts (openings > 0) with nobody holding it (count 0) that person n may take and knows,
 * when their own job pays them below the town's wage average (t.wageEma, standing in for the median) and is not a food job (a farmer, fisher or baker never leaves food for a vacancy). Otherwise null.
 * @example vacancyJob(w, t, ann, count, 3) // J.smith (t.openings[smith] 3, count[smith] 0, ann knows smith, wageEma 6)
 * @example vacancyJob(w, t, ann, count, 9) // null (her own job pays above the town's average)
 */
function vacancyJob(w, t, n, count, cur) {
  if (cur >= t.wageEma || (n.job !== J.idle && FOODS.includes(G[JOB[JOBS[n.job]].out]))) return null;
  return SELF_JOBS.find(j => t.openings[j] > 0 && count[j] === 0 && mayTake(w, t, n, j) && knows(n, j)) ?? null;
}

/**
 * Query. The orders a possessed person may be given at a job decision (the same rules as the automated policy): stay, rest (stop work), any job they may
 * take (not while settled in a new job, except food jobs in a hungry town), and an apprenticeship with each master they could learn from.
 */
export function jobOptions(w, t, n, count, workers) {
  const out = n.job === J.idle ? [{kind: "stay"}] : [{kind: "stay"}, {kind: "rest"}], hungry = !n.naive && t.foodRatio < MIND.hungryFood ? n.hunger + MIND.hungerPull : 0;
  const masters = n.naive ? {} : mastersFor(n, workers);
  for (const j of n.naive ? JOBS.map((_, k) => k).filter(k => k !== J.idle && k !== J.musician && t.openings[k] > 0) : CHOICES) {
    if (!mayTake(w, t, n, j) || (!n.naive && (!knows(n, j) || settledIn(w, n, hungry, j, t)))) continue;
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
      : why.src === "own" ? (n.sex === "f" ? "she" : "he") + " did well as " + aJob(c.j) + " before" : (n.sex === "f" ? "she" : "he") + " guesses " + JOBS[c.j] + "s earn about " + n.bp[c.j].toFixed(1);
    const now = (from === J.idle ? "no work" : JOBS[from] + " pays " + (n.sex === "f" ? "her" : "him") + " about " + c.cur.toFixed(1)) + (c.trigger ? " (" + triggerText(c.trigger) + "; satisfaction " + c.sat + ")" : "");
    const term = termFor(w, n, c), m = term ? term.master : c.master; // v8 item 4: a first job before ADULT_AGE is a term with a master (schedule.js)
    if (term) n.termed = true;
    if (m) {
      n.plan = {kind: "apprentice", job: c.j, master: m.id, since: d};
      const text = term ? termText(nameOf(n), nameOf(m), term.kind, JOBS[c.j], ID.termYears) + " (skill " + Math.floor(m.skill[c.j]) + "): " : nameOf(n) + " goes to learn the " + JOBS[c.j] + "'s craft from " + nameOf(m) + " (skill " + Math.floor(m.skill[c.j]) + "): ";
      n.plan.ev = log(w, term ? term.kind : "apprentice", t.id, [n.id, m.id], why.ev ?? -1, text + reason + "; " + now, {job: JOBS[c.j], master: m.id, expect: +c.v.toFixed(2), now: +c.cur.toFixed(2), ...(term ? {termEnd: term.end, years: ID.termYears} : {})});
      if (term) {
        n.term = {kind: term.kind, master: m.id, job: c.j, start: d, end: term.end};
        const days = term.end - d; // commitments.js: the person owes the master their working days for the term; the master owes the teaching beside them, the same days (their work IS the practice: one block of time, not two)
        cm.record(w, {debtor: n.id, creditor: m.id, give: [{kind: "work", task: term.kind + " " + JOBS[c.j], unit: "day", amount: days}], ask: [{kind: "work", task: "teach the " + JOBS[c.j] + "'s craft beside them", unit: "teacher-day", amount: days}], due: term.end, where: t.id, witnesses: [], source: "term", token: n.term});
      }
      tie(n, m.id, MIND.apprenticeTie); tie(m, n.id, MIND.apprenticeTie); remember(w, n, "apprenticed", n.plan.ev);
    } else {
      if (n.plan && n.plan.kind === "apprentice") dropPlan(w, t, n, "changed trade");
      n.plan = null;
      const ev = log(w, "plan", t.id, [n.id], why.ev ?? -1, nameOf(n) + " will work as " + aJob(c.j) + ": " + reason + "; " + now, {plan: "job", job: JOBS[c.j], from: JOBS[from], expect: +c.v.toFixed(2), now: +c.cur.toFixed(2), why: why.src, trigger: c.trigger ?? null, satisfaction: c.sat ?? null});
      remember(w, n, "plan", ev);
    }
  }
  if (from !== J.idle) count[from]--;
  count[c.j]++;
  hire(w, t, n, c.j);
}

/** Command. After a smart person decides to stay: an apprenticeship that is learned ends (the master taught one more), and greedy people save for tools. */
function afterThink(w, t, n) {
  if (n.plan && n.plan.kind === "apprentice" && !n.term && n.skill[n.plan.job] >= MIND.apprenticeDone) { // a term ends by its own contract (schedule.js term), not when learned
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
  if (j === J.idle || !JOB[JOBS[j]].tools || n.tool > 0 || !((ID.v9.toolNeed && ID.v9.farmV2) || (curved("save_tools") ? curveYes(w.seed, "save_tools", n, j, n.jobSince).yes : n.tr.greed >= MIND.saveGreed)) || ageOf(w, n) < ADULT_AGE) { // curves: one draw per trade spell (jobSince) on the greed curve
    if (n.plan && n.plan.kind === "tools") dropPlan(w, t, n, "no longer needs them");
    return;
  }
  if (n.hold && takeUpTool(n)) return; // goods.js: a tool in their household store (inherited) is theirs to work with
  const price = t.price[G.tools], goal = Math.ceil(MIND.toolSave * price);
  if (!n.plan && n.coin < price) { // v8: only someone who cannot pay now is "saving" (v7 logged "64 of 21 coin")
    n.plan = {kind: "tools", coin: goal, since: w.day};
    n.plan.ev = log(w, "plan", t.id, [n.id], -1, nameOf(n) + " is saving for " + (n.sex === "f" ? "her" : "his") + " own tools (" + n.coin + " of " + goal + " coin): a " + JOBS[j] + " with tools makes more", {plan: "tools", coin: goal, have: n.coin});
    return;
  }
  if ((n.plan && n.plan.kind !== "tools") || n.coin < price) return;
  if (t.stock[G.tools] < Q) { if (ID.v9.order && !waitingForTool(w, t, n) && orderTool(w, t, n)) n.plan = null; return; } // toolorder.js: none on the stall: a deposit with a smith (switch order)
  if (n.tOrder) return; // they already paid a smith for one
  const worth = (MIND.toolBonus - 1) * n.bp[n.job] * MIND.toolLife; // v9: what a tool is worth to them: its extra output over its life at the pay they believe the trade gives
  const bought = buyNow(w, t, n, G.tools, Q, Math.min(worth, n.coin)); // a deal with the tool's owner on the stall at the midpoint of what they would pay (never more than their coin) and the ask; the tool goes into their household store and wears there
  if (bought.q < Q) return;
  const c = bought.cost;
  n.tool = toolLifeOf(n);
  log(w, "plan_done", t.id, [n.id], n.plan ? n.plan.ev : -1, nameOf(n) + " bought " + (n.sex === "f" ? "her" : "his") + " own tools for " + c + " coin", {plan: "tools", coin: c});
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
      if (id < 0) continue; // the player (-1, tabs.js noteOfPlayer) is nobody's home contact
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
}

/**
 * Command. A possessed person's chosen talk (possess.js command talk): listener o hears speaker n now, as in an evening talk. Returns the
 * result the villager gets back: {to, name, said: [each thing passed on, in words], nothing: true when nothing was passed on, trust:
 * {before, after} (the listener's trust in the speaker), coin: lent to the listener (0 if none), heard: false when o is a control person who does not listen}.
 * @example talkTo(w, t, n, o) // {to: 7, name: "Ana Reed", said: ["the road between Ash and Birch is dangerous (fear 0.60)"], nothing: false, trust: {before: 0.2, after: 0.3}, coin: 0, heard: true}
 */
export function talkTo(w, t, n, o) {
  const said = [], before = +(o.ties[n.id] || 0).toFixed(2), coin = o.coin;
  if (!o.naive) hear(w, t, o, n, said);
  return {to: o.id, name: nameOf(o), said, nothing: said.length === 0, trust: {before, after: +(o.ties[n.id] || 0).toFixed(2)}, coin: o.coin - coin, heard: !o.naive};
}

/** Command. Listener n hears speaker s (beliefs move toward the speaker's; trust grows a little with every talk). `said`, if given, receives a line for each thing passed on (talkTo). */
function hear(w, t, n, s, said = null) {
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
    if (said) said.push("the road between " + w.towns[w.edges[+e].a].name + " and " + w.towns[w.edges[+e].b].name + " is dangerous (fear " + now.toFixed(2) + ")");
  }
  const restless = n.fear > MIND.restless || n.hunger > MIND.restless || n.job === J.idle || n.job === J.trader; // they ask about other towns (v7: traders ask about markets)
  if (restless) for (const id in s.bt) {
    if (+id === t.id || s.bt[id].via !== s.id || (n.bt[id] && n.bt[id].day >= s.bt[id].day)) continue; // first-hand and newer only
    const before = n.bt[id] ? +n.bt[id].pay.toFixed(2) : null;
    n.bt[id] = {...s.bt[id], via: s.id};
    act(w, t, "inform", s, n, {topic: "town", town: +id, townName: w.towns[+id].name, pay: s.bt[id].pay}, {belief: "town", town: +id, before, after: +s.bt[id].pay.toFixed(2)}, -1, {kind: "need", ref: n.fear > MIND.restless ? "safety" : n.hunger > MIND.restless ? "food" : "work"}); // a restless listener asked
    if (said) said.push("what " + w.towns[+id].name + " pays and what its market is like");
    break;
  }
  if (s.job !== J.idle && n.job !== s.job && s.conf[s.job] === 1 && d - (n.asked[s.job] ?? -1e9) >= DAYS_PER_YEAR) { // a worker's own pay is news only to someone far off about it; heard about once a year per job (as asking)
    const j = s.job, told = s.bp[j];
    if (!knows(n, j)) n.bp[j] = told; // first they hear of the trade: the told pay is all they have
    const before = n.bp[j];
    if (!knows(n, j) || Math.abs(told - before) > MIND.newsGap * Math.max(MIND.payFloor, before)) {
      n.asked[j] = d;
      n.bp[j] += Math.min(1, k) * (told - before);
      n.conf[j] = Math.max(n.conf[j], MIND.confAsked * Math.min(1, trust));
      const ev = act(w, t, "inform", s, n, {topic: "pay", job: j, told}, {belief: "pay", job: JOBS[j], before: +before.toFixed(2), after: +n.bp[j].toFixed(2), actual: +t.jobPay[j].toFixed(2)}, -1, {kind: "belief", ref: "pay " + JOBS[j]}); // the listener was far off
      n.why[j] = {src: "gossip", who: s.id, ev};
      if (said) said.push(JOBS[j] + "s earn about " + told.toFixed(1) + " a day");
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
  const fear = n.naive ? 0 : roadDanger(n.br[c.e.id], w.day) * (curved("risky_road") ? 1 - curveP("risky_road", n) : 1.2 - n.tr.bold), loss = fear * MIND.raidLoss * c.b.cargo; // curves: the share of a road's danger they are not talked out of by the risky_road curve
  const withEscort = loss * MIND.escortCut + MIND.escortFee;
  const escort = !n.naive && withEscort < loss && n.coin >= MIND.escortFee;
  return {e: c.e, v: c.b.value - (c.b.meals || 0) - (escort ? withEscort : loss), escort, fear};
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
  const pr = n.projects.find(p => p.kind === "workshop"), goal = n.plan && n.plan.kind === "tools" ? n.plan.coin : pr ? pr.coin : 0, cause = pr ? pr.ev ?? -1 : n.plan ? n.plan.ev ?? -1 : -1; // borrowing for a start for the children would be circular (as v7 comfort savings)
  if (!goal || n.coin >= goal || (s.ties[n.id] || 0) < MIND.friendTie || s.coin <= 2 * COMFORT_BUFFER) return;
  const amt = Math.min(goal - n.coin, Math.floor((s.coin - COMFORT_BUFFER) * MIND.loanShare));
  if (amt <= 0) return;
  if (Object.keys(n.debts).length) return; // one debt at a time
  payOut(w, s, n, amt, "loan", t.id);
  const by = w.day + MIND.loanDays;
  const ev = act(w, t, "request", s, n, {topic: "loan", coin: amt, days: MIND.loanDays}, {coin: amt, promise: {by}}, cause, {kind: "plan", ref: cause}); // saving for a goal or tools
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
    payOut(w, n, lender, debt.coin, "repay", t.id);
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
export function comfortCoin(t) { return Math.ceil(MIND.comfortDays * Math.min(...FOODS.map(g => mealCostOf(t.price[g], g, false)))); }

/** Pure function. Key of the largest value. @example lead({a: 1, b: 3}) // "b" */
function lead(v) { let b = null; for (const k in v) if (b === null || v[k] > v[b]) b = k; return b; }

/** Query. How much recent trouble weighs on a person (0..1): robberies, hunger and losses in the last MIND.traumaYears, newer heavier. */
function traumaOf(w, n) {
  let x = 0;
  for (const r of n.mem) if (r.kind === "robbed" || r.kind === "hunger" || r.kind === "loss") x = Math.max(x, 1 - (w.day - r.day) / (MIND.traumaYears * DAYS_PER_YEAR));
  return Math.max(0, x);
}

/**
 * Command (generator: a possessed person is asked before a voluntary project drop, dropDecision). A person's long life: needs (logged as need_shift when the leading need changes, with the reason), debts repaid, the life
 * goal chosen from the leading need, its steps checked (plan_step), finished (plan_done), failed or revised with a reason.
 */
function* life(w, t, n) {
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
  if ((d + n.id) % DAYS_PER_YEAR === 0) yield* giftDecision(w, t, n); // v8 L7: once a year, the kind give to poor kin (kin.js)
  if (!(n.job === J.idle && age >= WORK_AGE[1])) { // v8 projects (projects.js): end what has ended, then set at most one new project
    for (const v of verdicts(w, t, n)) if (!(v.voluntary && possessed(w, n)) || (yield* dropDecision(w, t, n, v))) endProject(w, t, n, v); // a possessed person is asked before giving one up (dropDecision); hard verdicts (done, ended) apply to everyone
    const p = startProject(w, t, n);
    if (p) announce(w, t, n, p);
  }
  const rest = n.projects.find(p => p.kind === "rest");
  if (rest && rest.step < 1 && n.coin >= COMFORT_BUFFER && n.job !== J.idle) { rest.step = 1; log(w, "plan_step", t.id, [n.id], rest.ev, nameOf(n) + " stopped work to rest", {goal: "rest", step: 1}); setJob(w, t, n, J.idle, true); }
}

/**
 * Command. A new project is told to the person closest to them (spouse, else best friend at home): a friend who can teach the craft
 * offers to (trust grows), otherwise the friend is told and trusts them a little more (speech acts with the project as the motive).
 */
function announce(w, t, n, p) {
  const sp = n.spouse >= 0 ? w.npcs[n.spouse] : null, close = sp && sp.alive && sp.town === t.id ? sp : bestFriend(w, t, n);
  if (!close || close.naive || close.id === p.subject.id) return;
  if (p.kind === "master" && close.job === p.subject.id && close.skill[p.subject.id] >= MIND.masterSkill) {
    const before = +(n.ties[close.id] || 0).toFixed(2); tie(n, close.id, MIND.masterTrust);
    act(w, t, "offer", close, n, {topic: "teach", job: p.subject.id}, {trust: {before, after: +(n.ties[close.id] || 0).toFixed(2)}}, p.ev, {kind: "plan", ref: p.ev});
  } else {
    const before = +(close.ties[n.id] || 0).toFixed(2); tie(close, n.id, MIND.talkTie);
    act(w, t, "inform", n, close, {topic: "goal", text: they(n) + " wants " + projectText(p, w)}, {trust: {before, after: +(close.ties[n.id] || 0).toFixed(2)}}, p.ev, {kind: "plan", ref: p.ev});
  }
}

/** Pure function. Coin a person is saving toward (own tools, a start for their children or a workshop), 0 if none. @example savingGoal({plan: {kind: "tools", coin: 30}, projects: [], coin: 5}) // 30 */
export function savingGoal(n) {
  return n.plan && n.plan.kind === "tools" ? n.plan.coin : savingFor(n);
}

/**
 * Command. Before deciding, a person asks someone in town who does the job they think pays best (and have not asked about this year)
 * what it really pays: speech act inform, the listener's belief moves toward the worker's own (weighted by trust), and the decision
 * that follows names it as the reason.
 */
function ask(w, t, n, workers) {
  let j = n.wonder && SELF_JOBS.includes(n.wonder.job) && n.wonder.job !== n.job ? n.wonder.job : -1; // v8: hearsay opened a question: ask about that job first
  if (j < 0) for (const k of SELF_JOBS) if (k !== n.job && knows(n, k) && (j < 0 || n.bp[k] > n.bp[j])) j = k;
  if (j < 0 || w.day - (n.asked[j] ?? -1e9) < DAYS_PER_YEAR * (curved("ask_trades") ? 1 : 1.5 - n.tr.curious)) return; // v8 L7: the curious ask about a trade again sooner (curves: once a year for all, and a draw on the curiosity curve, below)
  if (curved("ask_trades") && !curveYes(w.seed, "ask_trades", n, j, yearOf(w)).yes) return;
  let s = null; for (const m of workers) if (m !== n && m.job === j && !m.naive && m.away < 0 && (!s || (n.ties[m.id] || 0) > (n.ties[s.id] || 0))) s = m;
  if (!s) return;
  n.asked[j] = w.day; if (n.wonder && n.wonder.job === j) n.wonder = null;
  const k = MIND.askWeight * Math.max(0, MIND.baseTrust + (n.ties[s.id] || 0)), before = n.bp[j], told = s.bp[j];
  n.bp[j] += Math.min(1, k) * (told - before);
  n.conf[j] = Math.max(n.conf[j], MIND.confAsked * Math.min(1, MIND.baseTrust + Math.max(0, n.ties[s.id] || 0)));
  const ev = act(w, t, "inform", s, n, {topic: "pay", job: j, told}, {belief: "pay", job: JOBS[j], before: +before.toFixed(2), after: +n.bp[j].toFixed(2), actual: +t.jobPay[j].toFixed(2)}, -1, {kind: "plan", ref: "job choice"}); // asked before choosing a job
  n.why[j] = {src: "asked", who: s.id, ev};
  tie(n, s.id, MIND.talkTie);
}

/** Query. A person's most trusted friend at home in town t, or null. */
function bestFriend(w, t, n) {
  let b = null; for (const id in n.ties) { if (+id < 0) continue; const p = w.npcs[+id]; if (n.ties[id] > 0 && p.alive && p.town === t.id && p.away < 0 && (!b || n.ties[id] > n.ties[b.id])) b = p; }
  return b;
}
