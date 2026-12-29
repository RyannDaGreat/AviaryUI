// Frontier v8 activities (report section 25.2 step A): how a person spends the blocks of a month. For each block they consider the few
// activities open to them, imagine each a few times from their OWN beliefs (what it pays, how it feels given their traits and values, the
// weather, who would be there) and take the best imagined outcome. It chooses how to spend the month INSIDE the long-term job decision and
// projects; it does not replace them. The sim step is one month ("day"), so a block is a week (ID.act.blocks). Every number is invented,
// not approved by owner (ID.act).
//
// Two registries make it extensible without touching the chooser:
//   TERMS: one entry per thing that makes an option better or worse (pay, rain, company...): the need it serves, the activities it applies
//          to, a value function and the words for the logged reason. A new need is one new entry.
//   ACTIVITIES: one entry per option: the need it serves, when it is open, who it is with, what it does to the world.
import {rand, mix} from "./rng.js";
import {ID, J, JOBS, CH, MIND, ADULT_AGE, WORK_AGE, COMFORT_BUFFER, DAYS_PER_YEAR, SEASON_DAYS, OUTDOOR_JOBS, SKILL_GAIN} from "./data.js";
import {ageOf} from "./world.js";
import {holds} from "./identity.js";
import {expectedPay, tie} from "./mind.js";
import {log, nameOf, learn, practise} from "./sim.js";
import {trainBase} from "./skills.js";

const A = ID.act;
/** How many months one chosen month stands for (ID.act.every): effects are scaled by it, so a person chooses every `every` months (see activities). */
let every = 1;
const OUTDOOR = new Set(OUTDOOR_JOBS.map(j => J[j]));
const FOOD_JOBS = new Set([J.farmer, J.fisher]);
/** Pure function. How short the town's food is, 0 (enough) to 1 (none): a food worker then works for the town's table, not only for pay. @example shortOfFood({foodRatio: 0.75}) // 0.25 @example shortOfFood({foodRatio: 1.4}) // 0 */
const shortOfFood = t => Math.min(1, dry(1 - t.foodRatio));
const dry = x => Math.max(0, x || 0);
/** Pure function. A share of the gap to full trust: what a block with someone adds to a tie. @example closeGap(0) // 0.03 @example closeGap(1) // 0 */
const closeGap = x => A.tie * (1 - dry(x)) * every;
/** Bits of one 32-bit hash given to each imagined sample (the samples of an option share one hash). */
const SAMPLE_BITS = Math.floor(32 / A.samples), SAMPLE_RANGE = 2 ** SAMPLE_BITS;

// ---- terms: {name, need, kinds (null: all), byWork (changes once the usual work is done), value(k, c, wet, worked, who) -> number, words(c, k, who) -> string}. k = index in KINDS.
// c = the person's context for the month (contextOf), wet = it rains this block, worked = work blocks already taken, who = {p, fond, kin, home} or null.
const VALUE_OF = {work: "craft", rest: "freedom", market: "adventure", court: "family", teach: "community", practice: "craft"};
/** Pure function. The value (of VALUES) that makes an activity worth more to someone who holds it, or null. @example valueFor("rest", null) // "freedom" @example valueFor("visit", {kin: true}) // "family" */
const valueFor = (kind, who) => (kind === "visit" || kind === "game" ? (who.kin ? "family" : "community") : VALUE_OF[kind] ?? null);
export const TERMS = [
  {name: "pay", need: "income", kinds: ["work"], byWork: true, words: () => "the work pays",
    value: (k, c, wet, worked) => (worked < A.workNormal ? A.pay * c.payRatio * (A.payBase + A.payGreed * c.n.tr.greed) * (c.n.coin < COMFORT_BUFFER ? 1 + A.poor : 1) : 0)},
  {name: "duty", need: "duty", kinds: ["work"], byWork: true, words: () => "people count on my work", value: (k, c, wet, worked) => (worked < A.workNormal ? A.duty : 0)},
  {name: "hunger", need: "food", kinds: ["work"], byWork: true, words: () => "the town is short of food", value: (k, c, wet, worked) => (worked < A.workNormal ? A.famine * c.famine * (1 + c.n.hunger) : 0)},
  {name: "heart", need: "purpose", kinds: ["work", "practice"], words: () => "it is my calling", value: (k, c) => (c.n.calling === c.n.job ? A.heart : 0)},
  {name: "company", need: "company", kinds: ["visit", "game", "court"], words: (c, k, who) => "I care for " + who.p.name,
    value: (k, c, wet, worked, who) => (k === K.court ? A.court * (0.6 + (c.n.ties[who.p.id] || 0)) : (k === K.game ? A.gameCompany : 1) * A.company * (A.companyBase + c.n.tr.social) * who.fond)},
  {name: "lonely", need: "company", kinds: ["visit", "game"], words: () => "I have been lonely", value: (k, c) => (k === K.game ? A.gameCompany : 1) * A.lonely * c.lonely},
  {name: "fun", need: "curiosity", kinds: ["game", "market"], words: () => "it is fun",
    value: (k, c) => (k === K.game ? A.fun * (A.funBase + A.funCurious * c.n.tr.curious) : A.market * (A.marketBase + A.marketCurious * c.n.tr.curious))},
  {name: "rest", need: "health", kinds: ["rest"], words: () => "I need rest", value: (k, c) => A.rest * (1 + A.tired * (1 - c.n.health))},
  {name: "wet", need: "comfort", kinds: ["work", "visit", "market", "court"], words: () => "rain outside",
    value: (k, c, wet) => (wet && ACTIVITY_LIST[k].outdoors(c.n) ? -A.wet * (k === K.work ? A.jobWet : 1) : 0)},
  {name: "value", need: "values", kinds: null, words: (c, k, who) => "I value " + valueFor(KINDS[k], who), value: (k, c, wet, worked, who) => { const v = valueFor(KINDS[k], who); return v && holds(c.n, v) ? A.value : 0; }},
  {name: "trait", need: "temperament", kinds: ["work", "rest", "visit", "market", "teach", "practice"], words: () => "it suits me", value: (k, c) => {
    const tr = c.n.tr;
    return k === K.work ? A.workTrait * (tr.patient - 0.5) : k === K.rest ? A.restTrait * (0.5 - tr.bold) : k === K.visit ? A.kindVisit * (tr.kind - 0.5) : k === K.market ? A.marketBold * (tr.bold - 0.5)
      : k === K.teach ? A.teach * (0.4 + tr.kind) : A.practice * (A.practiceBase + tr.patient); }},
];
const NT = TERMS.length, WET = TERMS.findIndex(t => t.name === "wet");

/**
 * Command. A block with someone: both trust each other a little more (closeGap), they have now spent time together (n.together). Returns
 * {first: it was their first time together, friends: the trust crossed the friendship line}.
 */
function meet(n, p) {
  const before = n.ties[p.id] || 0, first = !(p.id in n.together);
  tie(n, p.id, closeGap(before)); tie(p, n.id, closeGap(p.ties[n.id] || 0));
  n.together[p.id] = (n.together[p.id] || 0) + 1;
  return {first, friends: before < MIND.friendTie && n.ties[p.id] >= MIND.friendTie};
}

// ---- activities: {need, avail(c), who(c, h) (h: one 32-bit hash for the month), outdoors(n), did(n, p), place(t, wet), effect(w, t, n, p, list, c, b) -> meet result | null}
export const ACTIVITIES = {
  work: {need: "income: pay and skill, scaled by the share of the usual work blocks done (timeShare, read by work in sim.js)", avail: c => c.canWork, who: () => null, outdoors: n => OUTDOOR.has(n.job),
    did: n => "worked as " + JOBS[n.job], place: () => "at work", effect: () => null},
  rest: {need: "health: a rest block heals ID.act.restHealth", avail: () => true, who: () => null, outdoors: () => false, did: () => "stayed in and rested", place: () => "at home",
    effect: (w, t, n) => { n.health = Math.min(1, n.health + A.restHealth * every); return null; }},
  visit: {need: "company: trust with the person visited rises (kin or friend, not of the same house)", avail: c => c.away.length > 0, who: (c, h) => pickOf(c.away, h, 0), outdoors: () => true,
    did: (n, p) => "went to see " + nameOf(p), place: () => "out", effect: (w, t, n, p) => meet(n, p)},
  game: {need: "company and fun: trust with the other rises", avail: c => c.cand.length > 0, who: (c, h) => pickOf(c.cand, h, PICK_BITS), outdoors: () => false,
    did: (n, p) => "played dice with " + nameOf(p), place: (t, wet) => (t.venue && !wet ? "at the " + t.venue : "at home"), effect: (w, t, n, p) => meet(n, p)},
  market: {need: "news and company: they meet someone in the market (small trust gain)", avail: () => true, who: () => null, outdoors: () => true, did: () => "went to the market", place: () => "at the market",
    effect: (w, t, n, p, list, c, b) => {
      const r = list[Math.floor(rand(w.seed, CH.activity, n.id, 120 + b, w.day) * list.length)];
      if (r !== n && ageOf(w, r) >= ADULT_AGE) { tie(n, r.id, closeGap(n.ties[r.id]) * A.marketTie); tie(r, n.id, closeGap(r.ties[n.id]) * A.marketTie); }
      return null; }},
  court: {need: "a marriage: trust with the one courted rises", avail: c => !!c.courtee, who: c => c.courtee, outdoors: () => true, did: (n, p) => "went courting " + nameOf(p), place: () => "out", effect: (w, t, n, p) => meet(n, p)},
  teach: {need: "a pupil's skill and trust: the pupil of a teach project gains skill", avail: c => !!c.pupil, who: c => c.pupil, outdoors: () => false, did: (n, p) => "taught " + nameOf(p), place: () => "at the workshop",
    effect: (w, t, n, p) => { trainBase(p, n.projects.find(x => x.kind === "teach").job, SKILL_GAIN * A.teachK * every); return meet(n, p); }},
  practice: {need: "skill: the trade (or music) gains ID.act.practiceK of a month's work", avail: c => c.canPractice, who: () => null, outdoors: () => false, did: () => "practised", place: () => "at home",
    effect: (w, t, n) => { if (n.job !== J.idle) learn(w, t, n, n.job, A.practiceK * every); if (n.musical) practise(w, t, n, every); return null; }},
};
export const KINDS = Object.keys(ACTIVITIES);
const ACTIVITY_LIST = Object.values(ACTIVITIES);
const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
const NK = KINDS.length;
/** For each activity, the indexes of the terms that apply to it. */
const TERMS_FOR = KINDS.map(kind => TERMS.map((t, i) => (t.kinds === null || t.kinds.includes(kind) ? i : -1)).filter(i => i >= 0));
for (const t of TERMS) for (const kind of t.kinds ?? []) if (!(kind in ACTIVITIES)) throw new Error("frontier v8: term " + t.name + " names an unknown activity " + kind);

/**
 * Pure function. Whether it is wet (rain, or snow in the cold) in town t in block `block` of the month `day`: a seeded draw against the
 * town's biome chance times the season's factor. Deterministic from (seed, town, day, block).
 * @example isWet(5, {id: 2, biome: "desert"}, 7, 1) // false (deserts are almost always dry)
 * @example isWet(5, {id: 2, biome: "coast"}, 0, 0) === isWet(5, {id: 2, biome: "coast"}, 0, 0) // true
 */
export function isWet(seed, t, day, block) {
  const season = Math.floor((day % DAYS_PER_YEAR) / SEASON_DAYS);
  return rand(seed, CH.weather, t.id, block, day) < A.wetBase[t.biome] * A.wetSeason[season];
}

/** Pure function. Block numbers 0..blocks-1 with the dry ones first (work and walks take the dry blocks), each group in order. @example dryFirst([true, false, false, true]) // [1, 2, 0, 3] */
export function dryFirst(wet) { return [...wet.keys()].sort((a, b) => wet[a] - wet[b] || a - b); }

/** Bits of a month's hash given to each partner pick (visit takes the low bits, game the high). */
const PICK_BITS = 16;
/**
 * Pure function. A candidate chosen by 16 bits of hash h (from bit `shift`) among the first A.pool of the list.
 * @example pickOf([{p: 1}, {p: 2}], 0xE0000000, 16) // {p: 2}
 * @example pickOf([{p: 1}, {p: 2}], 0x00010000, 16) // {p: 1}
 */
export function pickOf(list, h, shift) { return list[Math.floor(((h >>> shift) % 2 ** PICK_BITS) / 2 ** PICK_BITS * Math.min(list.length, A.pool))]; }

/**
 * Pure function (fills `out` with each term's value, nothing else). The value of activity k for one block: the sum of the terms that apply to it.
 * @example valueOf(1, {n: {health: 1, values: [], tr: {bold: 0.5}}}, false, 0, null, new Float64Array(11)) // 0.45 (a healthy, middling-bold person resting)
 */
export function valueOf(k, c, wet, worked, who, out) {
  out.fill(0);
  let sum = 0;
  for (const i of TERMS_FOR[k]) sum += out[i] = TERMS[i].value(k, c, wet, worked, who);
  return sum;
}

/** The candidate records of each person's loved list, built once per list (a person's loved list is replaced yearly), so a month only checks who is at home. Not saved (a WeakMap). */
const LOVED_CANDIDATES = new WeakMap();

/**
 * Query. People n loves who are at home (alive, same town, not away) as candidates {p, fond, kin, home}: most loved first, then the subject of a court or befriend project.
 * Returns {cand, away} (away: the candidates not of n's own house). The records of the loved are reused between months (their `home` flag is refreshed).
 */
function candidates(w, n) {
  const cand = [], away = [];
  if (!n.loved.length && !n.projects.length) return {cand, away};
  let rec = LOVED_CANDIDATES.get(n);
  if (!rec || rec.loved !== n.loved) { rec = {loved: n.loved, list: n.loved.map(l => ({p: w.npcs[l.id], fond: l.weight, kin: l.kind !== "friend", home: false}))}; LOVED_CANDIDATES.set(n, rec); }
  const add = r => { cand.push(r); if (!r.home) away.push(r); };
  for (const r of rec.list) { const p = r.p; if (p.alive && p.town === n.town && p.away < 0 && p.id !== n.id) { r.home = n.home >= 0 && p.home === n.home; add(r); } }
  for (const pr of n.projects) if (pr.subject.type === "person" && (pr.kind === "court" || pr.kind === "befriend")) {
    const p = w.npcs[pr.subject.id];
    if (p.alive && p.town === n.town && p.away < 0 && p.id !== n.id && !cand.some(x => x.p === p)) add({p, fond: A.projectFond + dry(n.ties[p.id]), kin: false, home: n.home >= 0 && p.home === n.home});
  }
  return {cand, away};
}

/** Query. The subject of n's project of this kind if they are at home, as a candidate, else null. */
function projectWith(w, n, kind) {
  for (const pr of n.projects) if (pr.kind === kind) { const p = w.npcs[pr.subject.id]; if (p.alive && p.town === n.town && p.away < 0) return {p, fond: 1, kin: false, home: false}; }
  return null;
}

/**
 * Query. The context of a person's choice this month: what they believe work pays against the town's usual (their own pay belief and skill),
 * how lonely they are (recent company under ID.act.companyRef) and who they could be with. No job or an age outside WORK_AGE leaves work out.
 */
function contextOf(w, t, n) {
  const age = ageOf(w, n), canWork = n.job !== J.idle && age >= WORK_AGE[0] && age < WORK_AGE[1], {cand, away} = candidates(w, n);
  return {n, t, canWork, payRatio: canWork ? Math.min(A.payCap, dry(expectedPay(n, n.job, 1) / Math.max(t.wageEma, MIND.payFloor))) : 0, famine: FOOD_JOBS.has(n.job) ? shortOfFood(t) : 0,
    lonely: dry(A.companyRef - n.company), cand, away, courtee: projectWith(w, n, "court"), pupil: projectWith(w, n, "teach"), canPractice: n.job !== J.idle || n.musical};
}

/** Per activity this month: who it is with, its imagined noise, its value terms in the plain state (dry, work still needed) and in the state after the usual work is done, and what rain costs it. Reused for every person. */
const month = {avail: new Array(NK), who: new Array(NK), noise: new Float64Array(NK), base: new Float64Array(NK), full: new Float64Array(NK), wetCost: new Float64Array(NK),
  terms: Array.from({length: NK}, () => new Float64Array(NT)), termsFull: Array.from({length: NK}, () => new Float64Array(NT)), repeats: new Array(NK)};
const BY_WORK = KINDS.map((kind, k) => TERMS_FOR[k].some(i => TERMS[i].byWork));

/**
 * Command (fills `month`). What person n imagines of each open activity: the partner (one for the month, by one hash), the mean of A.samples noisy draws (one hash,
 * SAMPLE_BITS each; spread A.feelNoise, work more when they doubt its pay), the value terms dry before and after the usual work, and the cost of rain. The weather
 * and the work done only add to these per block (pickBlock), so each activity's terms are worked out once a month, not once a block.
 */
function imagine(w, c) {
  const n = c.n, h = mix(w.seed, CH.activity, n.id, NK, w.day), M = month;
  for (let k = 0; k < NK; k++) {
    if (!(M.avail[k] = ACTIVITY_LIST[k].avail(c))) continue;
    const g = mix(w.seed, CH.activity, n.id, k, w.day), who = M.who[k] = ACTIVITY_LIST[k].who(c, h);
    let u = 0;
    for (let s = 0; s < A.samples; s++) u += 2 * ((g >>> (s * SAMPLE_BITS)) % SAMPLE_RANGE) / SAMPLE_RANGE - 1;
    M.noise[k] = A.feelNoise * (1 + (k === K.work ? 1 - n.conf[n.job] : 0)) * u / A.samples;
    M.base[k] = valueOf(k, c, false, 0, who, M.terms[k]);
    M.full[k] = BY_WORK[k] ? valueOf(k, c, false, A.workNormal, who, M.termsFull[k]) : M.base[k];
    M.wetCost[k] = TERMS[WET].kinds.includes(KINDS[k]) ? TERMS[WET].value(k, c, true, 0, who) : 0;
  }
}

/** One record per block, in the order chosen; reused for every person (read before the next person is chosen). */
const picks = Array.from({length: A.blocks}, () => ({k: 0, who: null, wet: false, sum: 0, terms: new Float64Array(NT), alt: -1, altWet: 0}));

/** Command (fills pk). The best and the runner-up activity for a block (wet or not) given the work blocks already taken and the kinds already chosen (A.repeat each). */
function pickBlock(wet, worked, pk) {
  const M = month, done = worked >= A.workNormal;
  let best = -Infinity, second = -Infinity, bk = -1, sk = -1;
  for (let k = 0; k < NK; k++) {
    if (!M.avail[k]) continue;
    const v = (done ? M.full[k] : M.base[k]) + (wet ? M.wetCost[k] : 0) + M.noise[k] - (k === K.work ? 0 : A.repeat * M.repeats[k]);
    if (v > best) { second = best; sk = bk; best = v; bk = k; }
    else if (v > second) { second = v; sk = k; }
  }
  pk.k = bk; pk.who = M.who[bk]; pk.wet = wet; pk.sum = best; pk.alt = sk; pk.altWet = sk >= 0 && wet ? M.wetCost[sk] : 0;
  pk.terms.set(done && BY_WORK[bk] ? M.termsFull[bk] : M.terms[bk]);
  if (wet) pk.terms[WET] = M.wetCost[bk];
}

/**
 * Command. Chooses the month's blocks for person n (dry blocks first, so outdoor work and walks take the dry ones), applies their effects
 * (applyWeek), sets n.timeShare (the share of the usual work blocks they did, at most 1), joy and recent company.
 */
function weekOf(w, t, n, list, order, inverse) {
  const c = contextOf(w, t, n);
  imagine(w, c);
  month.repeats.fill(0);
  let worked = 0, joy = 0, company = 0;
  for (let i = 0; i < order.length; i++) {
    const pk = picks[i];
    pickBlock(t.wet[order[i]], worked, pk);
    month.repeats[pk.k]++; joy += pk.sum;
    if (pk.k === K.work) worked++;
    if (pk.who) company++;
  }
  applyWeek(w, t, n, c, list, inverse);
  n.timeShare = c.canWork ? Math.min(1, worked / A.workNormal) : 1;
  n.joy += Math.min(1, A.joyEma * every) * (joy / A.blocks - n.joy);
  n.company += Math.min(1, A.companyEma * every) * (company / A.blocks - n.company);
}

/**
 * Command. Applies the effects of the month's blocks to person n, in time order (inverse[b] = the pick of block b): each activity's own effect, rain on an
 * outdoor block costs health, counts blocks (n.blocks, w.acts), and logs at most one notable `activity` event (a first time together, friends made,
 * or a rainy-day stay-in with someone that changed the choice). The last block in time becomes n.activity.
 */
function applyWeek(w, t, n, c, list, inverse) {
  let news = -1, why = "";
  for (let b = 0; b < inverse.length; b++) {
    const i = inverse[b], pk = picks[i], k = pk.k, act = ACTIVITY_LIST[k], p = pk.who && pk.who.p, out = act.outdoors(n);
    n.blocks[k] += every; w.acts.kinds[k] += every; n.week[b] = k;
    w.acts.rain[(pk.wet ? 2 : 0) + (out ? 1 : 0)] += every;
    if (pk.wet && out) n.health -= A.wetHealth * every;
    const met = act.effect(w, t, n, p, list, c, b);
    if (met && news < 0) {
      const rain = pk.wet && !out && pk.alt >= 0 && ACTIVITY_LIST[pk.alt].outdoors(n) && pk.altWet < 0 && w.day - n.rainDay >= A.rainLogYears * DAYS_PER_YEAR;
      if (met.first || met.friends || rain) { news = i; why = met.first ? "first" : met.friends ? "friends" : "rain"; }
    }
  }
  n.activity = (n.activity ?? new Activity()).set(t, n, picks[inverse[inverse.length - 1]]);
  if (news >= 0) {
    if (why === "rain") n.rainDay = w.day;
    const rec = new Activity().set(t, n, picks[news]);
    log(w, "activity", t.id, [n.id, rec.with], -1, nameOf(n) + " " + rec.did + ": " + rec.reason, {kind: rec.kind, with: rec.with, place: rec.place, why, numbers: rec.numbers});
  }
}

/** Pure function. A number with its sign for a reason. @example signed(0.6) // "+0.6" */
const signed = x => (x >= 0 ? "+" : "") + x.toFixed(1);

/**
 * The record of one chosen block: {kind, with (person id or -1), place, did, reason, numbers}. Built cheaply (the numbers are kept raw); `did`,
 * `reason` (in words, with the numbers behind it: the two biggest terms of the chosen option and, when rain made the runner-up worse, what it
 * would have cost) and `numbers` are worked out when read. toJSON writes them all out, so a saved world keeps them.
 * @example new Activity().set(t, n, pick).reason // "I care for Emil (+0.5), I have been lonely (+0.3), rain outside would cost the walk (-0.4)"
 */
class Activity {
  constructor() { this.k = 0; this.who = null; this.wet = false; this.sum = 0; this.alt = -1; this.altWet = 0; this.terms = new Array(NT).fill(0); this.n = null; this.place = ""; }
  /** Command. Takes the pick's values (a person's record is reused every month); returns itself. */
  set(t, n, pk) {
    this.k = pk.k; this.who = pk.who && pk.who.p; this.wet = pk.wet; this.sum = pk.sum; this.alt = pk.alt; this.altWet = pk.altWet; this.n = n; this.place = ACTIVITY_LIST[pk.k].place(t, pk.wet);
    for (let i = 0; i < NT; i++) this.terms[i] = pk.terms[i];
    return this;
  }
  get kind() { return KINDS[this.k]; }
  get with() { return this.who ? this.who.id : -1; }
  get did() { return ACTIVITY_LIST[this.k].did(this.n, this.who); }
  get top() { return this.terms.map((v, i) => i).filter(i => this.terms[i] !== 0 && i !== WET).sort((a, b) => Math.abs(this.terms[b]) - Math.abs(this.terms[a])).slice(0, 2); }
  get reason() {
    const parts = this.top.map(i => TERMS[i].words({n: this.n}, this.k, this.who && {p: this.who, kin: this.n.loved.some(l => l.id === this.who.id && l.kind !== "friend")}) + " (" + signed(this.terms[i]) + ")");
    if (this.altWet < 0) parts.push("rain outside would cost the walk (" + signed(this.altWet) + ")");
    return parts.join(", ");
  }
  get numbers() { return {value: +this.sum.toFixed(2), terms: Object.fromEntries(this.top.map(i => [TERMS[i].name, +this.terms[i].toFixed(2)])), runnerUp: this.alt >= 0 ? KINDS[this.alt] : null, rain: this.wet, wetCost: +this.altWet.toFixed(2), samples: A.samples}; }
  /** Pure function. The record in words, for a view: {kind, did, with, place, reason, numbers} (names as they are now). */
  view() { return {kind: this.kind, did: this.did, with: this.with, place: this.place, reason: this.reason, numbers: this.numbers}; }
  /** Pure function. The raw values, for saving (the words are worked out again when read, so a loaded world gives the same text). */
  toJSON() { return {k: this.k, who: this.with, wet: this.wet, sum: this.sum, alt: this.alt, altWet: this.altWet, terms: this.terms, place: this.place}; }
  /** Pure function. A record rebuilt from what toJSON wrote, for person n in world w. */
  static revive(w, n, raw) { const a = new Activity(); Object.assign(a, raw, {who: raw.who >= 0 ? w.npcs[raw.who] : null, n}); return a; }
}
/** Command. Turns the plain records of a loaded world back into Activity records (index.js loadWorld). */
export function reviveActivities(w) { for (const n of w.npcs) if (n.activity) n.activity = Activity.revive(w, n, n.activity); }

/**
 * Command. The month's blocks for every adult at home in town t (called once a month before work): fills t.wet (rain per block), n.timeShare (the
 * share of a month's work they do, read by work in sim.js), n.activity and the counters in w.acts. Children, travellers and the control group (naive) keep timeShare 1.
 */
export function activities(w, t, list) {
  t.wet = Array.from({length: A.blocks}, (_, b) => isWet(w.seed, t, w.day, b));
  const order = dryFirst(t.wet), inverse = [];
  order.forEach((b, i) => { inverse[b] = i; });
  every = A.every;
  for (const n of list) {
    if (n.naive || n.away >= 0 || ageOf(w, n) < ADULT_AGE) { n.timeShare = 1; continue; }
    if (every > 1 && (w.day + n.id) % every !== 0) continue; // not their month to choose: the last choice (timeShare, activity) stands, and the chosen month's effects are scaled by `every`
    weekOf(w, t, n, list, order, inverse);
  }
}
