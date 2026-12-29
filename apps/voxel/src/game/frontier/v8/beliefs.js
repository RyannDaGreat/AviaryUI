// Frontier v8 beliefs with a source (report section 25, item 5). A person's pay belief for a trade exists only if they lived it, were told,
// saw it, inherited it or like it; no belief (confidence 0) means the trade cannot be imagined: it is never a candidate for them.
// Each belief's source is n.why[j].src, shown as one of SOURCES (see srcOf). Pure helpers and small commands; no world state of their own.
import {rand} from "./rng.js";
import {ID, JOBS, J, CH, MIND} from "./data.js";
import {LIKES} from "./identity.js";

/** The source kinds a belief shows, by the raw why.src the mind code writes (own: lived it; told: heard from someone; saw: market, notice, workers here; road: seen on trips; family: inherited; likes: their calling; start: known when the world began). */
export const SOURCES = {own: "own", gossip: "told", asked: "told", market: "saw", notice: "saw", gap: "road", road: "road", family: "family", likes: "likes", start: "start"};

/**
 * Pure function. The source kind of person n's belief about job j; throws when they believe it with no recorded source (a bug).
 * @example srcOf({conf: [0, 1], why: {1: {src: "asked"}}}, 1) // "told"
 */
export function srcOf(n, j) {
  const w = n.why[j];
  if (!w || !(w.src in SOURCES)) throw new Error("frontier v8: belief about " + JOBS[j] + " of person " + n.id + " has no known source: " + JSON.stringify(w));
  return SOURCES[w.src];
}

/** Pure function. Whether person n has a belief about job j. @example knows({conf: [0, 0.2]}, 1) // true */
export function knows(n, j) { return n.conf[j] > 0; }

/**
 * Pure function. The beliefs a person has, each {job, pay, confidence, src}, and the trades they cannot imagine (names).
 * @example split({bp: [0, 6], conf: [0, 1], why: {1: {src: "own"}}, id: 1}) // {known: [{job: "farmer", pay: 6, confidence: 1, src: "own"}], unknown: [...the rest]}
 */
export function split(n) {
  const known = [], unknown = [];
  JOBS.forEach((name, j) => {
    if (j === J.idle) return;
    if (knows(n, j)) known.push({job: name, pay: +n.bp[j].toFixed(2), confidence: +n.conf[j].toFixed(2), src: srcOf(n, j)});
    else unknown.push(name);
  });
  return {known, unknown};
}

/** Command. Sets person n's belief about job j: pay, confidence and where it came from (why = {src, ...}). */
export function believe(n, j, pay, conf, why) { n.bp[j] = pay; n.conf[j] = conf; n.why[j] = why; }

/** Command. A person's own day at their job j was paid: the belief is lived (source own) from now on. */
export function markOwn(n, j) { if (!n.why[j] || n.why[j].src !== "own") n.why[j] = {src: "own"}; }

/** Pure function. A starting pay guess in town t for job j: the town's usual pay, wrong by up to MIND.startNoise either way. @example startPay(w, t, n, 0) // about 6 (4.2 to 7.8) */
export function startPay(w, t, n, j) { return Math.max(0, t.wageEma * (1 + MIND.startNoise * (2 * rand(w.seed, CH.mind, n.id, 100 + j, w.day) - 1))); }

/**
 * Pure function. The trades a person likes: their calling and every like that is a trade (a like of writing is the scribe's trade).
 * @example likedJobs({calling: -1, likes: ["wood", "music"]}) // [J.woodcutter]
 */
export function likedJobs(n) {
  if (!ID.fix.likes) return n.calling >= 0 ? [n.calling] : [];
  const jobs = n.likes.map(l => LIKES[l]).filter(j => j !== null && j !== undefined);
  return n.calling >= 0 && !jobs.includes(n.calling) ? [n.calling, ...jobs] : jobs;
}

/** Command. A person likes a trade (their calling or a like that is a trade): they know it exists, a little, even when nobody here does it (source likes). Skips trades they know. */
export function knowCalling(w, t, n) {
  for (const j of likedJobs(n)) if (!knows(n, j)) believe(n, j, startPay(w, t, n, j), ID.callingConf, {src: "likes"});
}

/**
 * Pure function. How many people of `people` do each job (index = job). @example practisedIn([{job: 1}, {job: 1}, {job: 3}])[1] // 2
 */
export function practisedIn(people) {
  const count = JOBS.map(() => 0);
  for (const p of people) count[p.job]++;
  return count;
}

/**
 * Command. An adult at the start (or a newcomer) knows the trades practised in their town (the residents' jobs, `practised`): a guess
 * at the usual pay with MIND.confGuess, source start (their own job: own). Trades nobody does here stay unknown.
 */
export function knowTrades(w, t, n, practised) {
  JOBS.forEach((_, j) => { if (j !== J.idle && practised[j] > 0 && !knows(n, j)) believe(n, j, startPay(w, t, n, j), MIND.confGuess, {src: j === n.job ? "own" : "start"}); });
}

/**
 * Command. A child takes over what their household believes: for every trade a parent knows, the mean pay of the parents who know it
 * at ID.familyShare of the best parent's confidence (source family). Never above what the child already believes.
 */
export function inheritBeliefs(n, parents) {
  JOBS.forEach((_, j) => {
    const who = parents.filter(p => knows(p, j));
    if (!who.length || knows(n, j)) return;
    believe(n, j, who.reduce((s, p) => s + p.bp[j], 0) / who.length, ID.familyShare * Math.max(...who.map(p => p.conf[j])), {src: "family"});
  });
}
