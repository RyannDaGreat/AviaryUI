/**
 * Talks with villagers at run time (`game.talks`). A gnome with nothing to trade talks when right clicked with an empty hand (a trader opens its trade window at once, interact.js;
 * the trade window has a Talk button). The talk window (ui/Talk.svelte) opens with ONE line made from the real state of the person and the world (talk/facts.js, talk/lines.js),
 * then two to four replies: two topics (directions first), Trade when the person trades, and Goodbye. Each reply gets one line; Goodbye says nothing.
 *
 * What a person remembers of you is one "talk" deed in the world's memory (alive/memory.js), keyed by the person's spawn point, saved with the world:
 * how many talks, the last topic, the day, and the lines already said (so a person does not repeat a line before it has said every fitting one).
 * Where lines point at a place, the Find system (places.js) is asked for the real nearest one and the answer is kept for the session.
 *
 * The window is the vignette talk window: this class sends the same `vg-talk` event with {name, lines, choices: [{text, index}]}.
 */
import {gather, factsFrom} from "./facts.js";
import {menuFor, menuChoices, opening, answer, landmarkOrder} from "./convo.js";
import {placeKinds, locateSlowly} from "../places.js";
import {directionText} from "../stories/compass.js";
import {LANDMARKS} from "./lines.js";

/** Kinds asked of the Find system for one answer, at most: each one is a search of the terrain, so a talk stays quick (the nearest of these that exists is used). */
const LOOKUPS_PER_ANSWER = 3;
/** The chance that a rumour points at a place (the rest are about the town and its people). */
const RUMOUR_PLACE_CHANCE = 0.5;
/** What the person says while the Find system searches. */
const THINKING = ["Let me think..."];

export class Talks {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.talk = null; // the talk in progress: {m, key, facts, said, asked, topic, record, token}
    this.pointers = new Map(); // "kind@x,z" -> {where, place} | null (a lookup of the Find system)
  }

  /** Query. Whether a talk is open. */
  get active() { return this.talk !== null; }

  /**
   * Command. Opens a talk with a gnome (sets the talk window). Returns false for one that does not talk this way (a cave folk person has its own window).
   * @param {object} m - the gnome mob
   * @returns {boolean}
   */
  open(m) {
    if (m.folk) return false;
    const g = this.g, key = m.spawnKey ?? null, facts = factsFrom(gather(g, m, key));
    const prev = key ? g.alive.memory.deed("talk", key) : null, said = prev?.said ? [...prev.said] : [];
    const record = key ? g.alive.memory.record("talk", key, g.alive.worldDay(), {name: m.gnomeName ?? null, topic: prev?.topic ?? null, said}) : null; // counts this talk; `said` and `topic` are kept up to date below
    const talk = this.talk = {m, key, facts, said: record?.said ?? said, asked: [], record, token: 0, trader: this.g.interact.tradesWith(m)};
    if (!facts.name) throw new Error(`talk: a gnome without a name (spawn ${key}) cannot introduce itself`);
    const rand = Math.random, first = opening(facts, talk.said, rand);
    this.remember(first.ids);
    this.show(first.lines, menuChoices(menuFor([], rand), rand, talk.trader));
    return true;
  }

  /** Command. The player picked reply `index`. */
  choose(index) {
    const t = this.talk;
    if (!t) return;
    const pick = t.choices[index];
    if (!pick) throw new Error(`talk: no reply ${index}`);
    if (pick.act === "trade") { this.abandon(); this.g.interact.openTrade(t.m); return; } // the trade window replaces this one (the talk window is dropped without a close event)
    if (pick.act === "bye") { this.end(); return; } // Goodbye says nothing: a goodbye line carries nothing
    this.ask(pick.act);
  }

  /** Command. Answers a topic: the lines now, or after the Find system has looked for a place. */
  async ask(topic) {
    const t = this.talk, token = ++t.token, rand = Math.random;
    t.asked.push(topic); t.record && (t.record.topic = topic);
    const wantsPlace = topic === "where" || (topic === "rumour" && (t.facts.meteor || rand() < RUMOUR_PLACE_CHANCE));
    let find = null;
    if (wantsPlace) {
      this.show(THINKING, []);
      find = await this.lookup(t, landmarkOrder(t.facts, rand));
      if (this.talk !== t || t.token !== token) return; // the window was closed or another reply came while the search ran
    }
    const out = answer(topic, t.facts, t.said, rand, find);
    this.remember(out.ids);
    this.show(out.lines, menuChoices(menuFor(t.asked, rand), rand, t.trader));
  }

  /**
   * Command (asks the Find system; slow the first time). The nearest of the first few landmark kinds that exists, as {kind, where, place}, or null when none does.
   * @param {object} t - the talk @param {string[]} order - Places kind ids, best first
   */
  async lookup(t, order) {
    const from = {x: t.m.body.x, z: t.m.body.z}, found = [];
    for (const kind of order.slice(0, LOOKUPS_PER_ANSWER)) {
      const hit = await this.pointerTo(kind, from);
      if (hit) found.push(hit);
    }
    return found.sort((p, q) => p.steps - q.steps)[0] ?? null;
  }

  /** Command (asks the Find system the first time for a kind and place, then remembers). @returns {Promise<{kind: string, where: string, place: string, steps: number}|null>} */
  async pointerTo(kind, from) {
    const id = `${kind}@${Math.round(from.x / 16)},${Math.round(from.z / 16)}`; // one answer for everyone standing in the same 16-block cell
    if (!this.pointers.has(id)) {
      if (!placeKinds().some(k => k.id === kind)) throw new Error(`talk: "${kind}" is not a Places kind`);
      const spot = await locateSlowly(kind, this.g.world.terrain, from);
      this.pointers.set(id, spot ? {kind, where: directionText(from, spot), steps: Math.hypot(spot.x - from.x, spot.z - from.z)} : null);
    }
    const hit = this.pointers.get(id);
    return hit && {...hit, place: LANDMARKS.find(l => l.kind === kind).name};
  }

  /** Command. Remembers template ids as said (newest last, no id twice), in the talk and in the person's record. */
  remember(ids) {
    const t = this.talk;
    for (const id of ids) { const at = t.said.indexOf(id); if (at >= 0) t.said.splice(at, 1); t.said.push(id); }
  }

  /** Command. Sets the window: the person's lines and the replies. */
  show(lines, choices) {
    const t = this.talk;
    t.choices = choices;
    this.g.emit("vg-talk", {name: t.m.gnomeName ?? t.m.job?.tag, lines, choices: choices.map((c, index) => ({text: c.text, index}))});
  }

  /** Command. The talk window was closed or replaced by the player: the talk is over; nothing is sent. */
  abandon() { this.talk = null; }

  /** Command. The talk ends by itself (a Goodbye): closes the window. */
  end() {
    if (!this.talk) return;
    this.talk = null;
    this.g.emit("vg-talk", null);
  }

  /** Command. A world ends: forgets the talk and the Find answers (they belong to that world's terrain). */
  clear() { this.talk = null; this.pointers.clear(); }
}
