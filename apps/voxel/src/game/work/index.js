/**
 * Village work (owner msg 253): the seam between the game and the work of villagers. Plowlands with an ox, a farmer and a beekeeper are props of the
 * generated land (scenes.js, drawn by homestead.js); dog walkers go along the roads the people system knows (dogwalk.js). This class hands the
 * world to the props, runs the dog walks, and answers a right click aimed at one of these people with a line. Hooked in gaps/index.js.
 */
import {host} from "./host.js";
import {clearHives} from "./hives.js";
import {useHive, clearHoney} from "./honey.js";
import {DogWalks} from "./dogwalk.js";
import {hitPerson} from "./scenes.js";
import {gnomeName} from "../alive/villages.js";

/** How far (blocks) a click reaches to talk to someone, like the lamplighter's. */
const TALK_REACH = 5;
/** What each kind of worker says, by title. Plain words, one line at a time, picked by the worker's own number. */
const LINES = {
  farmer: ["Three days round: cut it, plow it, sow it, then wait. The ox sets the pace.", "Don't walk on the rows. I just sowed them.", "The ox thinks it is her field. I let her think so."],
  beekeeper: ["Crops near a hive ripen sooner. Craft one from a hay bale, planks and sticks.", "The bees go to the bluebells first. Every time.", "Stand still and they ignore you."],
  "dog walker": ["He pulls. I let him. It is a short leash and a long road.", "She stops at every post. I stopped arguing.", "Two laps of the road and we are both tired. Only one of us says so."],
};

/**
 * Pure function. A line for a worker: picked by a number from the key, so the same person always says the same thing first.
 *
 * @param {string} title - "farmer", "beekeeper" or "dog walker" @param {number} n - how many times they have been talked to
 * @param {string} key @returns {string}
 *
 * @example lineFor("beekeeper", 0, "a").length > 0 // true
 */
export function lineFor(title, n, key) {
  const list = LINES[title], h = [...key].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  return list[(h + n) % list.length];
}

export class Work {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.dogs = null;
    this.talked = new Map();
  }

  /** Command. One frame: gives the props the world and the day length, and runs the dog walks. */
  update(dt) {
    const g = this.g, f = g.finds, people = f.people;
    if (!people) return;
    host.world = g.world; host.daySeconds = f.daySeconds;
    this.dogs ??= new DogWalks(g.renderer.scene);
    this.dogs.update(dt, f.clock, f.daySeconds, g.player.body, people);
  }

  /** Query. Everyone who can be talked to now: the figures of the plowlands near and the dog walkers. */
  talkers() {
    const out = [...(this.dogs?.talkers() ?? [])];
    for (const rec of this.g.finds.props?.records.values() ?? []) if (rec.live?.talkers) out.push(...rec.live.talkers());
    return out;
  }

  /**
   * Command. A right click: when the aimed ray meets a worker before any block, the worker says a line. True when it did.
   *
   * @param {{t: number, x: number, y: number, z: number, id: number}|null} target - block hit @param {object|null} held
   */
  use(target, held) {
    if (useHive(this.g, target, held)) return true; // a Beehive gives its honey (honey.js)
    const g = this.g, eye = g.player.eye, dir = g.player.dir;
    let best = null;
    for (const p of this.talkers()) { const t = hitPerson(eye, dir, p, TALK_REACH); if (t !== null && (!best || t < best.t)) best = {p, t}; }
    if (!best || (target && target.t < best.t)) return false;
    const {p} = best, n = this.talked.get(p.key) ?? 0;
    this.talked.set(p.key, n + 1);
    g.sound("mob_gnome_hello", p.x, p.y + 1, p.z);
    g.say(`${gnomeName(p.key, 0)}, ${p.title}: ${lineFor(p.title, n, p.key)}`);
    return true;
  }

  /** Command. Forgets what runs in the background (a new world). */
  clear() {
    this.dogs?.clear(); this.dogs = null;
    this.talked.clear();
    clearHives(); clearHoney();
    host.world = null;
  }
}
