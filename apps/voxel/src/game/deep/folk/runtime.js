/**
 * Cave folk at run time (roles.js has the rules, site.js builds the camps): what happens when you talk to a person of a camp, the standing you have with each camp, its
 * jobs, the bell each camp rings, Lantern Night, and the courier you can walk to another camp.
 *
 *  - Talk: right click the trader for the trade window: the jobs first (escort pay, nest job, request, escort: the shop list below them is long and the window scrolls), then the goods at your
 *    standing's prices and (from Trusted) a back shelf; a guard only talks (talk.js).
 *  - Standing: the numbers of the town standing (shops/standing.js), one total per camp, saved with the shops (the `@folk` key of shops/runtime.js toJSON).
 *    A trade earns points, a job earns more, killing a person of the camp costs MURDER_PENALTY. Unwelcome sends the camp's guards after you (alive/soldiers.js).
 *  - Jobs: a request is a trade offer (bring the goods, take the coins). A nest job is taken when you open the window; each creature of the kind that you kill within
 *    NEST_RADIUS blocks of the camp counts, and the pay is an offer that opens when the count is full. An escort starts from an offer too: a courier (a guard gnome) comes out and
 *    follows you (escort.js); when it stands at the other camp's post the job is done, and that camp's trader pays (an offer that opens then).
 *  - Known camps: every camp whose people the game has heard of (a spawn point with a `folk` record) is remembered and saved: they are the escort's ends and the road a person tells of.
 *  - Bell: a trader within BELL_RANGE blocks of you rings its camp's note once in a while (the caravan bell, pitched by `chime`); on Lantern Night it rings a chord more often.
 *  - Lantern Night (festival.js): lantern sparks of the camp's colour rise over the post for you within FESTIVAL_RANGE, the stall asks less and pays more, trades count twice.
 */
import {items, ITEM} from "../../items.js";
import {KINDS} from "../../mobs.js";
import {BIOMES} from "../biomes/index.js";
import {COIN, sellOffer} from "../../shops/offers.js";
import {gnomeName} from "../../alive/villages.js";
import {isThreat, CULPRIT_REACH} from "../../alive/soldiers.js";
import {levelOf, progressOf, priceFactors, tradePoints, MURDER_PENALTY} from "../../shops/standing.js";
import {lightSales} from "../../flashlights/trades.js";
import {CAMPS, ROLES, campName, greeting, offersAt, backRoomOf, requestOf, nestJobOf, jobPoints, JOB_DAYS} from "./roles.js";
import {isNight} from "./talk.js";
import {isFestival, FESTIVAL_ASK, FESTIVAL_PAY, FESTIVAL_POINTS, FESTIVAL_RANGE, FESTIVAL_CHORD, CHORD_GAP} from "./festival.js";
import {escortCoins, nearestOther, arrived, LOST_BLOCKS, LOST_SECONDS} from "./escort.js";

/** Blocks from the camp's post within which a kill counts for its nest job; and the longest distance (blocks) at which you hear a camp's bell. */
export const NEST_RADIUS = 80, BELL_RANGE = 36;
/** Seconds between two looks at the camps near you (bells, sparks, an escort's way), and the average seconds between two rings of one trader (a quarter of it on Lantern Night). */
const LOOK_EVERY = 1, BELL_EVERY = 45, FESTIVAL_BELL_FACTOR = 4;
/** Seconds between two looks through the spawn points for camps not yet known. */
const KNOWN_EVERY = 5;
/** Lantern sparks a camp sends up each second of Lantern Night: how many, how high they start (blocks above the post), how wide they scatter, how fast they rise, how big they are, and how long they live (seconds). */
const SPARKS_PER_SECOND = 14, SPARK_HEIGHT = 3, SPARK_SPREAD = 3.5, SPARK_RISE = 0.8, SPARK_SIZE = 0.09, SPARK_LIFE = 4;
/** The sparks' gravity: a little under zero so they float up (effects.js Particles.add). */
const SPARK_GRAVITY = -0.15;
/** Semitones to a pitch factor. */
const SEMITONE = 2 ** (1 / 12);
/** Blocks from the trader at which a courier steps out, toward the player. */
const COURIER_OFFSET = 1.3;

/**
 * Pure function. The centre post of a camp from its site id.
 *
 * @param {string} id - "folk:x,y,z"
 * @returns {number[]} [x, y, z]
 * @example sitePosition("folk:12,-300,-4") // [12, -300, -4]
 */
export const sitePosition = id => id.slice("folk:".length).split(",").map(Number);

/**
 * Pure function. The hostile creatures of a nook that a nest job can name, with their health.
 *
 * @param {{spawns?: Array<[string, number, object?]>}} biome - a BIOMES record
 * @param {Object<string, {hostile?: boolean, health: number}>} kinds - the creature table (mobs.js KINDS)
 * @returns {{kind: string, health: number}[]}
 * @example nestOf({spawns: [["mite", 3], ["pale_frog", 1]]}, {mite: {hostile: true, health: 6}, pale_frog: {health: 4}}) // [{kind: "mite", health: 6}]
 */
export const nestOf = (biome, kinds) => (biome.spawns ?? []).filter(([kind, , flags]) => kinds[kind]?.hostile && !flags?.water).map(([kind]) => ({kind, health: kinds[kind].health}));

export class Folk {
  /** @param {object} game @param {() => number} day - whole days since the world began (shops/runtime.js day) */
  constructor(game, day) {
    this.g = game;
    this.day = day;
    /** @type {Map<string, number>} camp id to the player's points with it */
    this.points = new Map();
    /** Keys of the requests and escorts the player filled. */
    this.filled = new Set();
    /** @type {Map<string, {key: string, got: number, mob: string, count: number, nook: string, paid?: string}>} camp id to the nest job taken there */
    this.nest = new Map();
    /** @type {Map<string, string>} camp id to its nook id: every camp the game has heard of */
    this.known = new Map();
    /** @type {Map<string, {key: string, coins: number}>} camp id to an escort delivered there and not yet paid */
    this.owed = new Map();
    /** The escort under way, or null: {from, fromNook, to, toNook, key, coins, mob, lostT}. Not saved: a courier does not outlive the session. */
    this.escort = null;
    /** @type {Map<string, number>} camp id to how many times the player spoke to a person of it */
    this.talks = new Map();
    /** Lantern Nights the player was told of this session ("id|day"). */
    this.told = new Set();
    this.lookT = 0; this.knownT = 0;
  }

  /** Command. A world starts. @param {{points: object, filled: string[], nest: object, known: object, owed: object}|null|undefined} saved */
  start(saved) {
    this.points = new Map(Object.entries(saved?.points ?? {}));
    this.filled = new Set(saved?.filled ?? []);
    this.nest = new Map(Object.entries(saved?.nest ?? {}));
    this.known = new Map(Object.entries(saved?.known ?? {}));
    this.owed = new Map(Object.entries(saved?.owed ?? {}));
  }

  /** Command. Leaving a world. An escort under way ends with it (its courier goes with the mobs). */
  clear() { this.points.clear(); this.filled.clear(); this.nest.clear(); this.talks.clear(); this.known.clear(); this.owed.clear(); this.told.clear(); this.escort = null; }

  /** Query. Save data: the points (two decimals), the requests and escorts filled in the jobs' window, the nest jobs taken, the camps known, the escort pay owed. */
  toJSON() {
    const period = Math.floor(this.day() / JOB_DAYS), recent = key => Number(key.split("|")[1]) >= period - 1;
    return {points: Object.fromEntries([...this.points].map(([id, p]) => [id, Math.round(p * 100) / 100])), filled: [...this.filled].filter(recent), nest: Object.fromEntries(this.nest),
      known: Object.fromEntries(this.known), owed: Object.fromEntries(this.owed)};
  }

  /** Query. The player's points with a camp (0 when never met). */
  standing(id) { return this.points.get(id) ?? 0; }

  /** Command. Standing changes by some points; a new level is said aloud. */
  earn(id, nook, points) {
    const before = levelOf(this.standing(id));
    this.points.set(id, this.standing(id) + points);
    const after = levelOf(this.standing(id));
    const name = campName(nook, id);
    if (after !== before && points > 0) this.g.say(`${name}: you are now known as ${after.name}.`);
    if (after !== before && points < 0) this.g.say(`${name}: they look at you differently now. You are ${after.name}.`);
  }

  /** Query. Whether it is Lantern Night at a camp now (festival.js). */
  festivalAt(id) { return isFestival(id, this.day(), this.g.timeOfDay); }

  /** Query. The nearest other camp known, `minBlocks` or more away (escort.js nearestOther), or null. */
  otherCamp(id, minBlocks) { return nearestOther(this.known, id, sitePosition(id), sitePosition, minBlocks); }

  /**
   * Command. The player talks to a person of a camp (interact.js): opens the trade window for a trader, a card for a guard or a courier.
   *
   * @param {object} m - the gnome mob (m.folk is {id, nook})
   */
  talk(m) {
    const {id, nook} = m.folk, camp = CAMPS[nook], name = campName(nook, id), pts = this.standing(id), talks = this.talks.get(id) ?? 0, who = m.gnomeName ?? "A gnome";
    if (m.escort) { this.g.emit("trade", {mob: m, offers: [], shop: null, card: {title: `${who}, courier`, lines: this.courierLines(m)}, readables: []}); return; }
    this.talks.set(id, talks + 1);
    this.known.set(id, nook);
    const {level, next, toNext} = progressOf(pts), festival = this.festivalAt(id), near = this.otherCamp(id, 1);
    const road = near && {name: campName(near.nook, near.id), blocks: Math.round(near.blocks / 10) * 10, toward: near.toward};
    const lines = [`"${greeting(nook, pts, talks, {id, guard: !m.shop, festival, night: isNight(this.g.timeOfDay), road})}"`, `Standing with ${name}: ${level.name}${next ? `, ${toNext} points to ${next.name}` : ""}.`];
    if (festival) lines.push(`Lantern Night: the stall asks ${Math.round((1 - FESTIVAL_ASK) * 100)} percent less, pays ${Math.round((FESTIVAL_PAY - 1) * 100)} percent more and every trade counts ${FESTIVAL_POINTS} times for standing.`);
    if (!m.shop) { this.g.emit("trade", {mob: m, offers: [], shop: null, card: {title: `${who}, guard of ${name}`, lines}, readables: []}); return; }
    const role = camp.role, nestJob = this.takeNest(id, nook), nestRows = nestJob ? [this.nestOffer(id, nook, nestJob)] : [], request = this.requestOffer(id, nook, role), escort = this.escortOffer(id, nook, m);
    lines.push(`Request: ${this.requestText(request)}`, ...(nestJob ? [`Nest job: clear ${nestJob.count} ${KINDS[nestJob.mob].name}s (${this.nest.get(id).got} of ${nestJob.count}).`] : []), this.escortText(escort.job));
    const pay = this.owed.has(id) ? [this.escortPayOffer(id, nook)] : [];
    this.g.emit("trade", {mob: m, offers: [...pay, ...nestRows, request, escort.offer, ...this.shopOffers(id, nook, role, festival)], shop: ROLES[role].title, card: {title: `${who}, ${ROLES[role].title} of ${name}`, lines}, readables: []});
  }

  /** Query. The shop part of the window: sells, buys and the back shelf, at the prices of the standing (and of the festival); each trade earns points (twice on Lantern Night). */
  shopOffers(id, nook, role, festival) {
    const pts = this.standing(id), f = priceFactors(pts), ask = f.ask * (festival ? FESTIVAL_ASK : 1), {sells, buys} = offersAt(role, ask, f.pay * (festival ? FESTIVAL_PAY : 1));
    for (const [item, n] of lightSales(role, this.g.world.terrain)) sells.push(sellOffer(item, n, ask)); // the lights the folk sell in worlds that have them (flashlights/trades.js, era 16)
    const earning = (o, coins) => ({...o, done: () => this.earn(id, nook, tradePoints(coins) * (festival ? FESTIVAL_POINTS : 1))});
    const shelf = backRoomOf(id, role, pts, this.day()).map(({offer}) => ({...earning(offer, offer.give[1]), tag: "Back shelf"}));
    return [...sells.map(o => earning(o, o.give[1])), ...buys.map(o => earning(o, o.get[1])), ...shelf];
  }

  /** Query. The request of the day as a trade offer: the goods for the coins, once; it earns the points of a job. */
  requestOffer(id, nook, role) {
    const r = requestOf(id, role, this.day());
    return {give: [r.item, r.n], get: [COIN, r.coins], tag: "Request", key: r.key, blocked: () => (this.filled.has(r.key) ? "Done" : ""), done: () => { this.filled.add(r.key); this.earn(id, nook, jobPoints(r.coins)); }};
  }

  /** Pure function. The line a request shows. */
  requestText(offer) { return `${offer.give[1]} ${items[ITEM[offer.give[0]]].name} for ${offer.get[1]} coins.`; }

  /**
   * Command. The nest job of the day at a camp; takes it (starts the count) when it is new. A nook with no hostile land creature (ember_orchard, clay_beds, sinter_springs) has no nest to clear:
   * there is no job, and nestJobOf (which needs at least one creature) is not called.
   * @returns {{key: string, mob: string, count: number, coins: number}|null} null when the nook has no nest
   */
  takeNest(id, nook) {
    const nest = nestOf(BIOMES.find(b => b.id === nook), KINDS);
    if (!nest.length) return null;
    const job = nestJobOf(id, nest, this.day());
    if (this.nest.get(id)?.key !== job.key) this.nest.set(id, {key: job.key, got: 0, mob: job.mob, count: job.count, nook});
    return job;
  }

  /** Query. The pay of a nest job as an offer that opens when the count is full: no coins go in, the reward comes out, once. */
  nestOffer(id, nook, job) {
    const state = () => this.nest.get(id);
    return {give: [COIN, 0], get: [COIN, job.coins], tag: "Nest job", blocked: () => (state().paid === job.key ? "Done" : state().got < job.count ? `${job.count - state().got} still to clear` : ""), done: () => { state().paid = job.key; this.earn(id, nook, jobPoints(job.coins)); }};
  }

  /**
   * Query. The escort of the day at a camp as an offer: a free row (no coins either way) that sends a courier out with you to the nearest other camp you know. It says why it cannot
   * when there is no such camp, when an escort is under way, when you did it already, or when the camp does not trust you.
   *
   * @param {string} id @param {string} nook @param {object} trader - the trader's mob (the courier steps out beside it)
   * @returns {{offer: object, job: {key: string, to: object|null, coins: number}}}
   */
  escortOffer(id, nook, trader) {
    const key = `${id}|${Math.floor(this.day() / JOB_DAYS)}|escort`, to = this.otherCamp(id), coins = to ? escortCoins(to.blocks) : 0;
    const blocked = () => (this.escort ? "An escort is under way" : this.filled.has(key) ? "Done" : levelOf(this.standing(id)).name === "Unwelcome" ? "They do not trust you" : !to ? "No other camp known yet" : "");
    return {job: {key, to, coins}, offer: {give: [COIN, 0], get: [COIN, 0], tag: "Escort", blocked, done: () => this.startEscort(id, nook, trader, {key, to, coins})}};
  }

  /** Pure function. The line an escort shows on the card. */
  escortText({to, coins}) { return to ? `Escort: walk a courier to ${campName(to.nook, to.id)}, ${Math.round(to.blocks / 10) * 10} blocks ${to.toward}. It pays ${coins} coins there.` : "Escort: no other camp known yet. Find one first."; }

  /** Query. What a courier's card says: where it goes and how far is left. */
  courierLines(m) {
    const e = this.escort, to = sitePosition(m.escort.to), b = m.body, left = Math.round(Math.hypot(to[0] - b.x, to[2] - b.z));
    return [`"Lead on. I will keep up."`, `To ${campName(m.escort.toNook, m.escort.to)}: ${left} blocks to go${e ? "" : " (this job has ended)"}.`];
  }

  /** Command. The courier steps out beside the trader, toward the player, and follows from then on. */
  startEscort(id, nook, trader, {key, to, coins}) {
    const tb = trader.body, p = this.g.player.body, away = Math.hypot(p.x - tb.x, p.z - tb.z) || 1;
    const x = tb.x + (p.x - tb.x) / away * COURIER_OFFSET, z = tb.z + (p.z - tb.z) / away * COURIER_OFFSET;
    const mob = this.g.mobs.spawn("gnome", x, tb.y, z, {home: [x, z], guard: true, folk: {id, nook}, escort: {to: to.id, toNook: to.nook, coins, key}});
    mob.gnomeName = gnomeName(`courier:${key}`, 0);
    this.escort = {from: id, fromNook: nook, to: to.id, toNook: to.nook, key, coins, mob, lostT: 0};
    this.g.say(`${mob.gnomeName} follows you to ${campName(to.nook, to.id)}, ${Math.round(to.blocks / 10) * 10} blocks ${to.toward}.`);
  }

  /** Command. The escort ends without a delivery: the courier is gone (it fell, or you left it behind). @param {string} why - said aloud */
  failEscort(why) {
    const e = this.escort; this.escort = null;
    if (e.mob && !e.mob.removed) { e.mob.escort = null; this.g.mobs.remove(e.mob); }
    this.g.say(why);
  }

  /** Command. The courier stands at the other camp's post: the job is done, the courier joins that camp, its own camp is paid in standing now and the pay waits at the other trader. */
  deliver() {
    const e = this.escort; this.escort = null;
    const post = sitePosition(e.to), m = e.mob;
    m.escort = null; m.folk = {id: e.to, nook: e.toNook}; m.home = [post[0], post[2]];
    this.filled.add(e.key); this.owed.set(e.to, {key: e.key, coins: e.coins});
    this.known.set(e.to, e.toNook);
    this.earn(e.from, e.fromNook, jobPoints(e.coins));
    this.g.say(`${m.gnomeName} has arrived. The trader of ${campName(e.toNook, e.to)} pays ${e.coins} coins.`);
  }

  /** Query. The pay of a delivered escort as an offer that opens at the camp it was brought to: no coins go in, the reward comes out, once. */
  escortPayOffer(id, nook) {
    const o = this.owed.get(id);
    return {give: [COIN, 0], get: [COIN, o.coins], tag: "Escort pay", blocked: () => (this.owed.has(id) ? "" : "Done"), done: () => { this.owed.delete(id); this.earn(id, nook, jobPoints(o.coins)); }};
  }

  /** Command. A creature died (alive/runtime.js `died`): the courier's death ends the escort; a kill by the player counts for the nest jobs near it; killing a person of a camp costs standing. @param {object} m */
  onDeath(m) {
    if (m.escort && this.escort?.mob === m) this.failEscort(`${m.gnomeName ?? "The courier"} has fallen. The job is lost.`);
    if (!(m.provoked > 0)) return;
    if (m.folk) { if (!this.slainByCreature(m)) this.earn(m.folk.id, m.folk.nook, -MURDER_PENALTY); return; }
    for (const [id, st] of this.nest) {
      const [x, , z] = sitePosition(id);
      if (st.paid === st.key || st.got >= st.count || st.mob !== m.kind || Math.hypot(m.body.x - x, m.body.z - z) > NEST_RADIUS) continue;
      st.got++;
      this.g.say(st.got >= st.count ? `Nest cleared. Go back to ${campName(st.nook, id)} for the pay.` : `Nest job: ${st.got} of ${st.count} ${KINDS[st.mob].name}s.`);
    }
  }

  /**
   * Query. Whether a hostile creature stands within CULPRIT_REACH blocks of a body that has just died (the soldier code's own rule for who struck a blow, alive/soldiers.js culpritOf):
   * a guard that a creature killed is not the player's murder. A creature that kills from farther off (a spitter) is not seen, and the player is blamed.
   */
  slainByCreature(m) { return this.g.mobs.list.some(o => o !== m && isThreat(o) && Math.hypot(o.body.x - m.body.x, o.body.z - m.body.z) <= CULPRIT_REACH); }

  /** Command. Looks through the spawn points for camps not yet known (a spawn point with a `folk` record is a camp's person). */
  learnCamps() { for (const s of this.g.mobs.spawnPoints.values()) if (s.folk) this.known.set(s.folk.id, s.folk.nook); }

  /** Command. Once a frame: the courier's way, and now and then a look at the camps near you for bells and sparks. @param {number} dt */
  update(dt) {
    this.knownT += dt;
    if (this.knownT >= KNOWN_EVERY) { this.knownT = 0; this.learnCamps(); }
    if (this.escort) this.watchEscort(dt);
    this.lookT += dt;
    if (this.lookT < LOOK_EVERY) return;
    const step = this.lookT; this.lookT = 0;
    const p = this.g.player.body;
    for (const m of this.g.mobs.list) {
      if (!m.folk || !m.shop || m.removed) continue;
      const near = Math.hypot(m.body.x - p.x, m.body.z - p.z), {id, nook} = m.folk, festival = near <= FESTIVAL_RANGE && this.festivalAt(id);
      if (festival) this.celebrate(id, nook, step);
      if (near <= BELL_RANGE && Math.random() < step / (BELL_EVERY / (festival ? FESTIVAL_BELL_FACTOR : 1))) this.ring(m, festival);
    }
  }

  /** Command. Rings a trader's bell: its camp's note, or on Lantern Night its chord. */
  ring(m, festival) {
    const chime = CAMPS[m.folk.nook].chime, b = m.body;
    FESTIVAL_CHORD.slice(0, festival ? FESTIVAL_CHORD.length : 1).forEach((up, i) => this.g.sound("caravan_bell", b.x, b.y + 1.5, b.z, {pitch: SEMITONE ** (chime + up), delay: i * CHORD_GAP}));
  }

  /** Command. Lantern Night at a camp, `step` seconds of it: tells the player once, and sends sparks of the camp's colour up over the post. */
  celebrate(id, nook, step) {
    const told = `${id}|${this.day()}`;
    if (!this.told.has(told)) { this.told.add(told); this.g.say(`Lantern Night at ${campName(nook, id)}.`); }
    const [x, y, z] = sitePosition(id), glow = CAMPS[nook].glow;
    for (let i = 0; i < SPARKS_PER_SECOND * step; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * SPARK_SPREAD;
      this.g.particles.add([x + 0.5 + Math.cos(a) * r, y + SPARK_HEIGHT * Math.random(), z + 0.5 + Math.sin(a) * r], [0, SPARK_RISE, 0], glow, SPARK_SIZE, SPARK_LIFE * (0.5 + Math.random() / 2), SPARK_GRAVITY);
    }
  }

  /** Command. Every frame of an escort: the courier arrived, or lost (you left it behind too long, or it was removed). @param {number} dt */
  watchEscort(dt) {
    const e = this.escort, m = e.mob;
    if (m.removed) { this.failEscort(`The courier is gone. The job is lost.`); return; }
    if (arrived(m.body, sitePosition(e.to))) { this.deliver(); return; }
    const p = this.g.player.body, far = Math.hypot(m.body.x - p.x, m.body.z - p.z) > LOST_BLOCKS;
    e.lostT = far ? e.lostT + dt : 0;
    if (e.lostT >= LOST_SECONDS) this.failEscort(`${m.gnomeName} lost you and went back. The job is lost.`);
  }
}
