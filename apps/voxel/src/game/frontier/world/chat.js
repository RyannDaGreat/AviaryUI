/**
 * Talk between the Frontier's residents. Two residents who stand near each other (the market square, a workshop door, the hall in the
 * evening) stop, face each other and say a few lines in turn, shown in a bubble over the speaker's head. The lines are built from the sim's
 * real numbers (prices, stock, bandit camps) and from its recent events (a marriage, a birth, a death, a festival): the sim has no
 * conversation of its own yet, so `convoLines` is the one place to replace when it does. What a resident hears is kept, and they
 * repeat it when the player speaks to them (runtime.js talk).
 * Every number and wording here is invented, not approved by owner.
 *
 * Glossary: convo = one talk between two entries (life.js) of three lines; news = a recent sim event told as gossip; heard = the last line
 * a resident heard from someone else; frozen = a talking resident stands where they were (they pick up the schedule after).
 */
import * as THREE from "three";
import {hash01, legAt} from "./schedule.js";
import {JOB_GOOD} from "./goods.js";
import {diagnose, priceRatios, DEAR, CHEAP} from "./diagnose.js";

/** Seconds a line stays up (about 60 characters at a readable pace), and lines per convo. */
const LINE_SECONDS = 5, LINES = 3;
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
const HEAD_HEIGHT = 2.6, LAYER = 4;
const BUBBLE_CSS = "position:absolute;left:0;top:0;max-width:30ch;padding:2px 8px;background:var(--surface, rgba(16,18,24,0.88));color:var(--text, #e8e8e8);border:1px solid var(--line, #5a6070);font-size:var(--font-size-small, 13px);line-height:1.3;pointer-events:none;z-index:" + LAYER + ";display:none;";
/** Words that close a talk, and that join one's answer to the other's line. */
const CLOSERS = ["Hm. Well, back to it.", "So it goes.", "I will think on that.", "Is that so? Good day to you."];
const JOINERS = ["Mm. ", "True. ", "Aye. ", "Funny you say so. "];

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
 * Pure function. The three lines of a talk between two residents: the first brings up a topic, the second answers with a topic of their own,
 * the third closes. The topics are picked by `seed`, so one pair talks the same way for the same seed.
 *
 * @param {{person: object, town: object}} a @param {{person: object, town: object}} b - residents with their snapshot town
 * @param {{snap: object, events: object[], jobGood: Object<string, string>}} ctx @param {number} seed
 * @returns {Array<{who: 0|1, text: string}>}
 * @example convoLines({person: {job: "farmer"}, town: t}, {person: {job: "fisher"}, town: t}, {snap, events: [], jobGood}, 3).map(l => l.who) // [0, 1, 0]
 */
export function convoLines(a, b, ctx, seed) {
  const pick = (xs, k) => xs[Math.floor(hash01(seed, k) * xs.length)];
  const ta = topicsOf(a.person, a.town, ctx.snap, news(ctx.events, ctx.snap.day, a.town.id), ctx.jobGood);
  const tb = topicsOf(b.person, b.town, ctx.snap, news(ctx.events, ctx.snap.day, b.town.id), ctx.jobGood);
  const first = pick(ta.length ? ta : ["Fine weather."], 1), second = pick(tb.filter(t => t !== first).length ? tb.filter(t => t !== first) : ["Fine weather."], 2);
  return [{who: 0, text: first}, {who: 1, text: pick(JOINERS, 3) + second}, {who: 0, text: pick(CLOSERS, 4)}];
}

export class Chat {
  /** @param {object} rt - the FrontierRuntime (g, state, events, avatars, speed, timeOfDay) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.convos = []; this.lookT = 0; this.rest = new Map(); // person id -> time they may talk again
    this.host = rt.g.canvas.parentElement ?? document.body;
    this.v = new THREE.Vector3();
  }

  /** Query. Game seconds on the one clock (runtime.js clock): talks and rests are timed on it, so they follow the speed with everything else. */
  get now() { return this.rt.clock * this.g.ages.daySeconds; }

  /** Command. One game step: ends talks that are over or broken, starts new ones now and then, shows the current lines. @param {number} dt */
  update(dt) {
    for (const c of [...this.convos]) this.step(c);
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = LOOK_EVERY; this.look(); }
  }

  /** Command. Starts talks between free, standing pairs near the player. */
  look() {
    const av = this.rt.avatars, p = this.g.player.body, tod = this.rt.timeOfDay(), day = this.rt.state.snap.day;
    const stable = (LINES * LINE_SECONDS + LEG_MARGIN) / this.g.ages.daySeconds; // fraction of a day the talk and its margin take
    const free = [];
    for (const e of av.entries.values()) {
      if (!e.mob || e.chat || (this.rest.get(e.person.id) ?? 0) > this.now) continue;
      if (Math.hypot(e.mob.body.x - p.x, e.mob.body.z - p.z) > SHOW_RADIUS) continue;
      const w = av.placeAt(e, tod);
      if (w.moving || w.hidden || w.doing === "is asleep" || legAt((tod + stable) % 1) !== legAt(tod)) continue; // only a resident who stands, and whose schedule keeps them here through the talk
      free.push({e, w});
    }
    const taken = new Set();
    for (const a of free) {
      if (taken.has(a.e) || this.convos.length >= MAX_TALKS) continue;
      const b = free.find(o => o.e !== a.e && !taken.has(o.e) && Math.hypot(o.w.x - a.w.x, o.w.z - a.w.z) <= PAIR_RADIUS);
      if (!b || hash01(a.e.person.id * 7919 + b.e.person.id, Math.floor(this.now / LOOK_EVERY)) > TALK_CHANCE) continue;
      taken.add(a.e); taken.add(b.e);
      this.start(a, b, day);
    }
  }

  /** Command. Begins a talk: both residents stand where they are and face each other. */
  start(a, b, day) {
    const rt = this.rt, snap = rt.state.snap, face = (from, to) => ({x: from.w.x, z: from.w.z, dx: to.w.x - from.w.x, dz: to.w.z - from.w.z});
    a.e.chat = {...face(a, b), with: b.e}; b.e.chat = {...face(b, a), with: a.e};
    const lines = convoLines({person: a.e.person, town: snap.towns[a.e.town.id]}, {person: b.e.person, town: snap.towns[b.e.town.id]}, {snap, events: rt.events, jobGood: JOB_GOOD}, a.e.person.id * 31 + b.e.person.id + day);
    const bubble = Object.assign(document.createElement("div"), {style: BUBBLE_CSS});
    this.host.appendChild(bubble);
    this.convos.push({pair: [a.e, b.e], lines, t0: this.now, said: -1, bubble});
  }

  /** Command. Advances one talk: shows the line due, remembers what each heard, ends it when done or when a resident left the world. */
  step(c) {
    const i = Math.floor((this.now - c.t0) / LINE_SECONDS), [a, b] = c.pair;
    if (i >= LINES || !a.mob || !b.mob) { this.end(c); return; }
    const line = c.lines[i], speaker = c.pair[line.who], hearer = c.pair[1 - line.who];
    speaker.chat.speaking = true; hearer.chat.speaking = false; // the figure's gestures follow who is talking (activities.js)
    if (i !== c.said) {
      c.said = i; c.bubble.textContent = line.text;
      if (i < LINES - 1) hearer.heard = {from: speaker.person.name, text: line.text}; // the closing line is no news
    }
    const m = speaker.mob, p = this.v.set(m.body.x, m.body.y + HEAD_HEIGHT, m.body.z).project(this.g.renderer.camera);
    const box = this.g.canvas.getBoundingClientRect();
    c.bubble.style.display = p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && this.inSight(m) ? "block" : "none";
    c.bubble.style.transform = `translate(calc(${(p.x + 1) / 2 * box.width}px - 50%), calc(${(1 - p.y) / 2 * box.height}px - 100%))`;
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
