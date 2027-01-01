/**
 * Talk between the Frontier's residents, only when there is a reason for it: workmates at the same trade talk shop at the workshop, a seller and a buyer haggle at the
 * stall in market hours, and a guard or trader warns of the road after a raid. Nobody chats just because they stand close. The two stop,
 * face each other and say three lines in turn, shown in a bubble over the speaker's head. Lines are built from the sim's real numbers (prices, stock) and events (raids, festivals):
 * the sim has no conversation of its own yet, so `reasonLines` is the one place to replace when it does. What a resident hears is kept, and they repeat it when the player speaks
 * to them (runtime.js talk). Every number and wording here is invented, not approved by owner.
 *
 * Glossary: reason = why two residents talk (work, haggle, warning); convo = one talk between two entries (life.js) of three lines; news = a recent sim event told as gossip;
 * heard = the last line a resident heard from someone else; frozen = a talking resident stands where they were (they pick up the schedule after).
 */
import * as THREE from "three";
import {townOf} from "./townof.js";
import {hash01, legAt} from "./schedule.js";
import {JOB_GOOD} from "./goods.js";
import {diagnose, priceRatios, DEAR, CHEAP} from "./diagnose.js";
import {clausesOf, groundOf} from "./thoughts.js";
import {MEAL_KINDS} from "./meals/choice.js";

/** Game seconds a line stays up (about 60 characters at a readable pace), and lines per convo. */
const LINE_SECONDS = 5, LINES = 3;
/** Real seconds a line stays up at least: the talk runs on the game clock, and at a fast clock (x10, x100) a 5 game second line would flash by too fast to read. Invented, not approved by owner. */
const LINE_REAL_SECONDS = 3;
/** The meal phases in which a diner sits at the table with the dish in front (meals/mealpose.js): they talk then. */
const TABLE_PHASES = ["eat", "linger", "open", "wrap"]; // at the table or on the ground at a picnic: sitting with the dish or pack
/** Blocks within which two standing residents may talk, and within which of the player a convo is started (a crowd of bubbles far away is wasted work). */
const PAIR_RADIUS = 5, SHOW_RADIUS = 30;
/** Talks at once: every bubble is a page element moved each frame, and more than a handful of speech bubbles on one screen cannot be read. */
const MAX_TALKS = 4;
/** Seconds between looks for new pairs; the chance a free pair talks at one look; seconds a resident rests after a talk. */
const LOOK_EVERY = 1, TALK_CHANCE = 0.25, REST_SECONDS = 90;
/** Seconds of margin: a talk starts only if the resident's schedule leg lasts this long after the talk ends (so nobody is pulled away mid-sentence). */
const LEG_MARGIN = 10;
/** News is an event this many sim days old at most (a few sim years). */
const NEWS_DAYS = 36;
/** Event kinds worth gossip (sim events: v3 log kinds). */
const NEWS_KINDS = ["married", "born", "died", "festival", "building_done", "wall_done", "road_done", "camp_formed", "raid", "camp_cleared", "book_written"];
/** Height above a resident's feet where the bubble sits (blocks), and the bubble's layer over the canvas. */
const HEAD_HEIGHT = 2.2, LAYER = 4; // 2.2: just above a standing figure's head (invented, not approved by owner)
export const BUBBLE_CSS = "position:absolute;left:0;top:0;max-width:30ch;padding:2px 8px;background:var(--surface, rgba(16,18,24,0.88));color:var(--text, #e8e8e8);border:1px solid var(--line, #5a6070);font-size:var(--font-size-small, 13px);line-height:1.3;pointer-events:none;z-index:" + LAYER + ";display:none;";
/** The topic line over a bubble's words: small and muted. */
const TAIL_SIZE = 6, EDGE_GAP = 4; // px: the tail's half width and height; the least gap kept between a bubble and the edge of the view (invented, not approved by owner)
const TAIL_CSS = `position:absolute;top:100%;width:0;height:0;border:${TAIL_SIZE}px solid transparent;border-top-color:var(--line, #5a6070);border-bottom:0;pointer-events:none;`; // points down at the speaker's head
const WHO_CSS = "font-weight:bold;margin-bottom:2px"; // the speaker's name: whose line it is
const TOPIC_CSS = "font-size:0.8em;opacity:0.7;margin-bottom:2px";
/** Words that close a talk, and that join one's answer to the other's line. */
/** Sim days a raid or a new camp is fresh enough to warn about (one year). */
const WARN_DAYS = 12;
/** What a resident at the market does: sellers stand behind a stall, everyone else shops. */
const AT_MARKET = ["is selling at the stall", "is at the market"];
/** Blocks within which two workmates, or a seller and a buyer, are at the same workshop or stall. */
const SAME_PLACE = 6;
/** The share of the asking price a buyer offers when the good is dear, and the jobs that know the roads and warn others. */
const HAGGLE_OFFER = 0.8, ROAD_JOBS = ["guard", "trader"];
/** Game seconds a speech event of the sim waits for both speakers to be near the player and free, and the blocks within which they may be apart (they stop and face each other where they are). */
const SPEECH_WAIT = 180, SPEECH_APART = 20;
/** Kinds of clause (thoughts.js clausesOf) a person tells a workmate: what happened to them, what they want, what they believe; not a debt, and not the family line a child would say. */
const TELLABLE = ["story", "goal", "plan", "belief", "bereaved", "robbed", "newborn", "hungry", "fear"];

/** Pure function. A coin amount for words. @example coins(1.5) // "1.50 coin" */
const coins = v => (Number.isInteger(v) ? `${v} coin` : `${v.toFixed(2)} coin`);
/** Pure function. @example cap("grain") // "Grain" */
const cap = s => s[0].toUpperCase() + s.slice(1);

/**
 * Pure function. Recent events worth telling, newest last.
 * @param {Array<{day: number, kind: string, text: string, town: number}>} events @param {number} day - sim day now @param {number} townId
 * @returns {string[]} sentences, those of the resident's own town first
 * @example news([{day: 1199, kind: "married", text: "Clara Carter married Cyril Carter", town: 0}], 1200, 0) // ["Did you hear? Clara Carter married Cyril Carter."]
 */
export function news(events, day, townId) {
  const fresh = events.filter(e => NEWS_KINDS.includes(e.kind) && day - e.day <= NEWS_DAYS && e.day <= day);
  const own = fresh.filter(e => e.town === townId), rest = fresh.filter(e => e.town !== townId);
  return [...own, ...rest].map(e => `Did you hear? ${e.text}.`);
}

/**
 * Pure function. Everything a resident might bring up, each true of the sim now: their trade's price, the town's trouble, the road, news.
 *
 * @param {{job: string}} person @param {object} town - snapshot town @param {object} snap @param {string[]} gossip - news() sentences @param {Object<string, string>} jobGood
 * @returns {string[]}
 * @example topicsOf({job: "farmer"}, {id: 0, name: "A", pop: 9, stock: {grain: 5}, price: {grain: 9}, bounties: []}, {towns: [{pop: 9, price: {grain: 3}}], edges: [], camps: []}, [], {farmer: "grain"})
 *   // ["Grain is 9 coin here. Too dear for most.", "Food is dear: grain costs 9 coin."]
 */
export function topicsOf(person, town, snap, gossip, jobGood) {
  const out = [], good = jobGood[person.job], ratio = priceRatios(town, snap.towns);
  if (good && town.price[good] !== undefined) out.push(`${cap(good)} is ${coins(town.price[good])} here. ${ratio[good] >= DEAR ? "Too dear for most." : ratio[good] <= CHEAP ? "Nobody wants it." : "Fair enough."}`);
  const d = diagnose(town, snap).filter(l => !l.startsWith("Nothing is wrong"));
  return [...out, ...d, ...gossip];
}

/**
 * Pure function. The lines of a talk from one of the sim's own speech events (iterations with minds, v6: kind "speech", data {act, payload, effect, motive}): the words of the act, in
 * the order they were said. `who` is 0 for actors[0] (the speaker of the act) and 1 for actors[1] (the listener). Acts without words here fall back to the event's own text.
 *
 * @param {{text: string, data: {act: string, payload: object, effect: object}}} e
 * @returns {Array<{who: 0|1, text: string}>}
 * @example speechLines({text: "T", data: {act: "inform", payload: {topic: "pay", told: 2}, effect: {job: "smith"}}}).map(l => l.who).join() // "1,0,1"
 * @example speechLines({text: "A did a thing", data: {act: "offer", payload: {topic: "x"}, effect: {}}})[0].text // "A did a thing"
 */
export function speechLines(e) {
  const {act, payload: p, effect: f} = e.data;
  if (act === "inform" && p.topic === "pay") return [{who: 1, text: `What does ${f.job} work pay?`}, {who: 0, text: `About ${p.told.toFixed(1)} coin a day.`}, {who: 1, text: "Thank you."}];
  if (act === "inform" && p.topic === "town") return [{who: 1, text: "How is work in the other towns?"}, {who: 0, text: `In ${p.townName} it pays about ${p.pay.toFixed(1)} coin a day.`}, {who: 1, text: "Good to know."}];
  if (act === "inform" && p.topic === "goal") return [{who: 0, text: p.text}, {who: 1, text: "I wish you luck."}];
  if (act === "warn" && p.topic === "road") return [{who: 0, text: `Take care: the road between ${p.a} and ${p.b} is held by ${p.water ? "pirates" : "bandits"}.`}, {who: 1, text: "Thank you. I will think twice."}, {who: 0, text: "Mind how you go."}];
  if (act === "request" && p.topic === "loan") return [{who: 1, text: `Can you lend me ${p.coin} coin? I will repay it within ${p.days} days.`}, {who: 0, text: "Agreed."}];
  if (act === "thank" && p.topic === "repay") return [{who: 0, text: `Thank you for paying back the ${p.coin} coin on time.`}, {who: 1, text: "A debt is a debt."}];
  return [{who: 0, text: e.text}];
}

/**
 * Pure function. The thoughtOf context of one resident of a talk: their snapshot town, the snapshot, the event log, the lives index and the people of their town.
 * @param {{town: object}} r - a talk's resident view @param {object} ctx - {events, jobGood, lives?, folkOf?} @param {object} snap
 * @returns {object}
 * @example personCtx({town: {id: 0}}, {events: [], jobGood: {}}, {towns: []}).events // []
 */
export const personCtx = (r, ctx, snap) => ({town: r.town, snap, events: ctx.events, jobGood: ctx.jobGood, lives: ctx.lives, folk: ctx.folkOf?.(r.town.id)});

/**
 * Pure function. What a resident could tell a workmate, heaviest first: the clauses of their own state that a person tells (TELLABLE), each said in the first person from what the sim
 * holds of them (their events, goal, plan, beliefs, losses), nothing drawn at random.
 * @param {{person: object, town: object}} r @param {object} ctx @param {object} snap
 * @returns {Array<{weight: number, kind: string, text: string}>}
 * @example tellable({person: {id: 1, name: "A B", job: "farmer", age: 30}, town: {price: {}}}, {events: [], jobGood: {}}, {day: 0, daysPerYear: 12, towns: [], edges: []}) // []
 */
export const tellable = (r, ctx, snap) => clausesOf(r.person, personCtx(r, ctx, snap)).filter(c => TELLABLE.includes(c.kind)).sort((x, y) => y.weight - x.weight);

/**
 * Pure function. Why two residents who stand near each other would talk, and what they say (three lines, speakers 0, 1, 0), or null when they have no reason. Tried both ways round
 * by the caller (the warner is `a`, the seller is `a`).
 *
 * @param {{person: object, town: object, doing: string, x: number, z: number}} a @param {{person: object, town: object, doing: string, x: number, z: number}} b - residents with their snapshot town, schedule word and place
 * @param {{snap: object, events: object[], jobGood: Object<string, string>}} ctx @param {number} seed
 * @returns {{reason: string, lines: Array<{who: 0|1, text: string}>}|null}
 * @example reasonLines({person: {job: "baker"}, town: t, doing: "is selling at the stall", x: 0, z: 0}, {person: {job: "farmer"}, town: t, doing: "is at the market", x: 2, z: 0}, {snap, events: [], jobGood: {baker: "bread"}}, 1).reason // "haggle"
 * @example reasonLines({person: {job: "farmer"}, town: t, doing: "is out and about", x: 0, z: 0}, {person: {job: "farmer"}, town: t, doing: "is out and about", x: 1, z: 0}, {snap, events: [], jobGood: {}}, 1) // null
 */
export function reasonLines(a, b, ctx, seed) {
  const {snap, events, jobGood} = ctx, pick = (xs, k) => xs[Math.floor(hash01(seed, k) * xs.length)], near = Math.hypot(a.x - b.x, a.z - b.z) <= SAME_PLACE;
  const fresh = (kinds, days) => events.filter(e => kinds.includes(e.kind) && e.town === a.town.id && e.day <= snap.day && snap.day - e.day <= days).at(-1);
  const say = (...texts) => texts.map((text, i) => ({who: i === 1 ? 1 : 0, text}));
  const raid = fresh(["raid", "camp_formed"], WARN_DAYS);
  if (raid && ROAD_JOBS.includes(a.person.job) && a.doing !== "is asleep") return {reason: "warning", lines: say(`Take care on the roads. ${raid.text}.`, pick(["Thank you. I will keep to the town.", "Then I will not take that road.", "I had heard. Stay safe too."], 1), "Mind how you go.")};
  const good = jobGood[a.person.job], price = a.town.price[good];
  if (a.doing === "is selling at the stall" && AT_MARKET.includes(b.doing) && near && good && price !== undefined && b.person.job !== a.person.job) {
    const dear = priceRatios(a.town, snap.towns)[good] >= DEAR, offer = coins(Math.round(price * HAGGLE_OFFER * 100) / 100);
    return {reason: "haggle", lines: say(`${cap(good)}, ${coins(price)} a unit.`, dear ? `That is dear. ${offer}?` : `A fair price. I will take some.`, dear ? "Done, but only for you." : "Gladly.")};
  }
  if ((a.doing === MEAL_KINDS.table.doing || a.doing === MEAL_KINDS.picnic.doing) && b.doing === a.doing && near) { // the household at its table, or the workmates at their picnic: each tells what is on their mind, from their own state (tellable), nothing invented
    const told = tellable(a, ctx, snap), reply = tellable(b, ctx, snap);
    if (told.length && reply.length) return {reason: "meal", lines: say(told[0].text, reply[0].text, told[1]?.text ?? groundOf(a.person, personCtx(a, ctx, snap)))};
  }
  if (a.doing === "works" && b.doing === a.doing && near && a.person.job === b.person.job) {
    const told = tellable(a, ctx, snap), reply = tellable(b, ctx, snap);
    if (told.length && reply.length) return {reason: "work", lines: say(told[0].text, reply[0].text, told[1]?.text ?? groundOf(a.person, personCtx(a, ctx, snap)))};
  }
  return null;
}

/** What a talk is about, in plain words, per reason of reasonLines (wording invented, not approved by owner). */
const REASON_TOPIC = {warning: "a warning about the road", haggle: "haggling over a price", meal: "what is on their minds, at the table", work: "talking shop"};
/** What a talk of the sim's own speech event is about, per topic of its payload (wording invented, not approved by owner). */
const SPEECH_TOPIC = {pay: "what the work pays", town: "work in other towns", goal: "a plan or a wish", road: "a warning about the road", loan: "asking for a loan", repay: "thanks for a repaid loan"};

/**
 * Pure function. The plain-words topic of a talk.
 * @param {{reason: string, topic?: string}} talk @returns {string}
 * @example topicWords({reason: "haggle"}) // "haggling over a price"
 * @example topicWords({reason: "inform: x", topic: "what the work pays"}) // "what the work pays"
 * @example topicWords({reason: "other"}) // "something on their minds"
 */
export const topicWords = talk => talk.topic ?? REASON_TOPIC[talk.reason] ?? "something on their minds";

/**
 * Pure function. The topic words of one of the sim's speech events.
 * @param {{data: {payload: {topic: string}}}} e @returns {string|undefined} undefined for a topic with no words here
 * @example speechTopic({data: {payload: {topic: "loan"}}}) // "asking for a loan"
 */
export const speechTopic = e => SPEECH_TOPIC[e.data.payload.topic];

/**
 * Pure function. Which line of a talk is up: the game clock decides, except that no line goes by faster than LINE_REAL_SECONDS of real time (a fast clock must not make a bubble unreadable).
 * @param {number} gameElapsed - game seconds since the talk began @param {number} realElapsed - real seconds since it began @returns {number} line index (below 0: the clock went back)
 * @example lineIndex(7, 7) // 1  (at x1 game and real time agree: the second line starts after 5 seconds)
 * @example lineIndex(70, 7) // 2  (at x10 seven real seconds are 70 game seconds, but lines hold 3 real seconds each)
 * @example lineIndex(0, 100) // 0  (paused: the game clock stands still, the line stays)
 */
export const lineIndex = (gameElapsed, realElapsed) => Math.floor(Math.min(gameElapsed / LINE_SECONDS, realElapsed / LINE_REAL_SECONDS));

export class Chat {
  /** @param {object} rt - the FrontierRuntime (g, state, events, avatars, speed, timeOfDay) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.convos = []; this.lookT = 0; this.pending = []; this.seen = 0; this.sawSpeech = false; this.rest = new Map(); // person id -> time they may talk again
    this.host = rt.g.canvas.parentElement ?? document.body;
    this.v = new THREE.Vector3();
  }

  /** Query. Game seconds on the one clock (runtime.js clock): talks and rests are timed on it, so they follow the speed with everything else. */
  get now() { return this.rt.clock * this.g.ages.daySeconds; }

  /** Command. One game step: ends talks that are over or broken, starts new ones now and then, shows the current lines. @param {number} dt */
  update(dt) {
    const ms = performance.now(), realDt = this.lastMs === undefined ? 0 : (ms - this.lastMs) / 1000; this.lastMs = ms;
    if (this.rt.speed !== 0) for (const c of this.convos) c.real += realDt; // a paused game keeps the line on screen: real time counts only while the clock runs
    for (const c of [...this.convos]) this.step(c);
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = LOOK_EVERY; this.look(); }
  }

  /** Command. Starts talks between free, standing pairs near the player. */
  look() {
    const av = this.rt.avatars, p = this.g.player.body, tod = this.rt.timeOfDay(), day = this.rt.state.snap.day;
    const stable = (LINES * LINE_SECONDS + LEG_MARGIN) / this.g.ages.daySeconds; // fraction of a day the talk and its margin take
    const free = [], busy = new Set(this.convos.flatMap(c => c.pair)); // busy: at a table talk (the diners keep their seats: they have no e.chat)
    for (const e of av.entries.values()) {
      if (!e.mob || e.chat || busy.has(e) || (this.rest.get(e.person.id) ?? 0) > this.now) continue;
      if (Math.hypot(e.mob.body.x - p.x, e.mob.body.z - p.z) > SHOW_RADIUS) continue;
      const w = av.placeAt(e, tod);
      if (w.rig?.act.startsWith("shop:") && w.rig.mode !== "done") continue; // a workshop worker with a piece of work under way or a tool in hand does not stop to talk (shopcrew.js: the plan runs on, and the pose would be frozen)
      if (w.meal ? !TABLE_PHASES.includes(w.meal.phase) : w.moving || w.hidden || w.doing === "is asleep" || legAt((tod + stable) % 1) !== legAt(tod)) continue; // only a resident who stands whose schedule keeps them here through the talk, or a diner at the table (they talk sitting: the meal keeps them)
      free.push({e, w});
    }
    const taken = new Set();
    const fresh = this.rt.events.slice(this.seen).filter(e => e.kind === "speech"); // the sim's own talk, when the iteration has any (v6): it replaces the templates
    this.seen = this.rt.events.length;
    if (fresh.length) this.sawSpeech = true;
    this.pending = [...this.pending.filter(q => this.now - q.at < SPEECH_WAIT), ...fresh.map(e => ({e, at: this.now}))];
    for (const q of [...this.pending]) {
      if (this.convos.length >= MAX_TALKS) break;
      const a = free.find(f => f.e.person.id === q.e.actors[0] && !taken.has(f.e)), b = free.find(f => f.e.person.id === q.e.actors[1] && !taken.has(f.e));
      if (!a || !b || Math.hypot(a.w.x - b.w.x, a.w.z - b.w.z) > SPEECH_APART) continue;
      taken.add(a.e); taken.add(b.e); this.pending.splice(this.pending.indexOf(q), 1);
      this.start(a, b, {reason: `${q.e.data.motive.kind}: ${q.e.data.motive.ref}`, topic: speechTopic(q.e), lines: speechLines(q.e)});
    }
    const tableOnly = this.sawSpeech; // the sim talks for itself (v6 and later): only the household at its table, which the sim does not script, is given lines here
    const ctx = {snap: this.rt.state.snap, events: this.rt.events, jobGood: JOB_GOOD, lives: this.rt.lives, folkOf: id => this.rt.state.people[id]}, snapTown = e => townOf(ctx.snap, e.town.id);
    const view = f => ({person: f.e.person, town: snapTown(f.e), doing: f.w.doing, x: f.w.x, z: f.w.z});
    for (const a of free) {
      if (taken.has(a.e) || this.convos.length >= MAX_TALKS || (tableOnly && !a.w.meal)) continue;
      for (const b of free) {
        if (b.e === a.e || taken.has(b.e) || taken.has(a.e) || Math.hypot(b.w.x - a.w.x, b.w.z - a.w.z) > PAIR_RADIUS || a.w.meal?.lot !== b.w.meal?.lot) continue; // diners talk with their own household only
        const seed = a.e.person.id * 31 + b.e.person.id + day, talk = reasonLines(view(a), view(b), ctx, seed);
        const swapped = talk ? null : reasonLines(view(b), view(a), ctx, seed), first = swapped ? b : a, second = swapped ? a : b, found = talk ?? swapped;
        if (!found || hash01(a.e.person.id * 7919 + b.e.person.id, Math.floor(this.now / LOOK_EVERY)) > TALK_CHANCE) continue;
        taken.add(a.e); taken.add(b.e);
        this.start(first, second, found);
      }
    }
  }

  /** Command. Begins a talk: both residents stand where they are and face each other. */
  start(a, b, talk) {
    const face = (from, to) => ({x: from.w.x, z: from.w.z, dx: to.w.x - from.w.x, dz: to.w.z - from.w.z});
    if (talk.reason !== "meal") { a.e.chat = {...face(a, b), with: b.e}; b.e.chat = {...face(b, a), with: a.e}; } // diners stay in their seats (meals/), so they are not frozen standing
    const lines = talk.lines;
    const bubble = Object.assign(document.createElement("div"), {style: BUBBLE_CSS});
    bubble.append(Object.assign(document.createElement("div")), Object.assign(document.createElement("div"), {style: TAIL_CSS})); // [0] the words, [1] the tail
    this.host.appendChild(bubble);
    this.convos.push({pair: [a.e, b.e], reason: talk.reason, topic: topicWords(talk), lines, t0: this.now, real: 0, said: -1, bubble});
  }

  /** Command. Advances one talk: shows the line due, remembers what each heard, ends it when done or when a resident left the world. */
  step(c) {
    const i = lineIndex(this.now - c.t0, c.real), [a, b] = c.pair;
    if (i < 0 || i >= c.lines.length || !a.mob || !b.mob) { this.end(c); return; } // i < 0: the clock went back (a test, or a loaded state)
    const line = c.lines[i], speaker = c.pair[line.who], hearer = c.pair[1 - line.who];
    if (speaker.chat) { speaker.chat.speaking = true; hearer.chat.speaking = false; } // the figure's gestures follow who is talking (activities.js)
    if (i !== c.said) {
      c.said = i; c.bubble.firstChild.replaceChildren(Object.assign(document.createElement("div"), {textContent: speaker.person.name, style: WHO_CSS}), Object.assign(document.createElement("div"), {textContent: c.topic, style: TOPIC_CSS}), line.text);
      speaker.lastTalk = {with: hearer.person.name, topic: c.topic, line: line.text}; hearer.lastTalk = {with: speaker.person.name, topic: c.topic, line: null}; // the card keeps what was said (a talk flashes by at a fast clock)
      if (i < c.lines.length - 1) hearer.heard = {from: speaker.person.name, text: line.text}; // the closing line is no news
    }
    const m = speaker.mob, p = this.v.set(m.body.x, m.body.y + HEAD_HEIGHT, m.body.z).project(this.g.renderer.camera);
    const box = this.g.canvas.getBoundingClientRect();
    const bubble = c.bubble, onScreen = p.z < 1 && this.inSight(m); // behind the camera or behind a wall: hidden; off the edge of the view: pinned to the edge, its tail still points at the head
    bubble.style.display = onScreen ? "block" : "none";
    if (!onScreen) return;
    const headX = (p.x + 1) / 2 * box.width, headY = (1 - p.y) / 2 * box.height, w = bubble.offsetWidth, h = bubble.offsetHeight;
    const left = Math.min(Math.max(headX - w / 2, EDGE_GAP), box.width - w - EDGE_GAP), top = Math.min(Math.max(headY - h - TAIL_SIZE, EDGE_GAP), box.height - h - TAIL_SIZE - EDGE_GAP);
    bubble.style.transform = `translate(${left}px, ${top}px)`;
    bubble.lastChild.style.left = `${Math.min(Math.max(headX - left - TAIL_SIZE, TAIL_SIZE), w - 3 * TAIL_SIZE)}px`;
  }

  /** Query. Whether nothing solid lies between the player's eyes and a speaker's head (a bubble must not show through a wall). */
  inSight(m) {
    const eye = this.g.player.eye, head = [m.body.x, m.body.y + HEAD_HEIGHT, m.body.z], d = [head[0] - eye[0], head[1] - eye[1], head[2] - eye[2]], len = Math.hypot(...d);
    return len < 1e-6 || this.g.world.firstSolidT(eye, d.map(v => v / len), len) === Infinity;
  }

  /** Command. Ends a talk: the bubble goes, both residents may walk on and rest a while. */
  end(c) {
    c.bubble.remove();
    for (const e of c.pair) { e.chat = null; this.rest.set(e.person.id, this.now + REST_SECONDS); }
    this.convos.splice(this.convos.indexOf(c), 1);
  }

  /** Command. Ends every talk (leaving the world, or time too fast). */
  clear() { for (const c of [...this.convos]) this.end(c); }

  /** Command. Removes everything. */
  dispose() { this.clear(); }
}
