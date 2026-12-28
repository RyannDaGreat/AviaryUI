/**
 * Light Gardens on the main thread (`game.finds.beacons`). The world workers draw each garden and drop one `beacon_site` record (beacon/site.js);
 * this manager keeps the loaded gardens and does what the generator cannot: drives the lantern of a sun or sweeping garden, turns a mirror from the
 * crank at its foot, notices when every lamp has burned for a moment (and latches it), plays the reward the record carries (blocks, sounds, effects),
 * makes the Lightkeepers glad, and answers a whole constellation with a pod from the sky. What is solved is saved in `snapshot()`; the reward
 * blocks themselves are ordinary edits of the world and save with it.
 */
import {cellLight} from "../shaders/mob.js";
import * as THREE from "three";
import {ID, blocks} from "../blocks.js";
import {DOWN} from "../light/constants.js";
import {skyState} from "../render.js";
import {part} from "../animals.js";
import {buildFigure} from "../finds/figures.js";
import {HOLD_SECONDS, sourceHeading, targetLit} from "./plan.js";
import {linesFor} from "./lore.js";

/** Sky light level of the open sky (the world's top level). */
const FULL_SKY = 15;

/** Seconds between checks of a garden, and how far (blocks) from the player a garden is looked after (beyond it the light engine has nothing loaded to trace). */
const CHECK_PERIOD = 0.25, ACTIVE_RADIUS = 220;
/** The daylight share (skyState day) above which a sun lantern burns. */
const SUN_UP = 0.35;
/** Blocks the pod starts above its landing, seconds it takes to come down, and how long it rests with its jets off before it opens. */
const POD_HEIGHT = 70, POD_DESCENT = 9, POD_REST = 1.6;
/** Seconds a beam of light stands over a solved star garden, spacing of its particles (blocks) and the height it reaches. */
const BEAM_SECONDS = 12, BEAM_STEP = 2.2, BEAM_TOP = 110;
/** The Keepers' lamps lit when the garden is solved: offsets from the altar in world cells. */
const LAMP_CELLS = [[2, 2], [-2, 2], [2, -2], [-2, -2]];
/** Colours of effects (rgb 0..1). */
const GOLD = [1, 0.82, 0.3], GREEN = [0.5, 0.9, 0.4], WATER = [0.5, 0.75, 1], STAR = [1, 0.95, 0.7];

/** Pure function. Whether a block may be replaced by a reward step: air and plants always, anything when the step forces it. @example canReplace(0, false) // true */
export const canReplace = (old, force) => force || old === 0 || (old > 0 && (!!blocks[old].replaceable || blocks[old].cat === "plants"));

/** Query. The parts of the pod: a capsule with a glowing band, a cap, four legs and a jet below that is hidden once it has landed. */
const podParts = () => [
  part("hull", "root", [1.5, 1.8, 1.5], [0, 1.3, 0], [0, 0, 0], "#c8d0e8"),
  part("band", "hull", [1.62, 0.22, 1.62], [0, 0.1, 0], [0, 0, 0], "#ffd878", {glow: true}),
  part("cap", "hull", [0.9, 0.6, 0.9], [0, 1.15, 0], [0, 0, 0], "#e8ecf8"),
  part("tip", "cap", [0.3, 0.5, 0.3], [0, 0.5, 0], [0, 0, 0], "#ffd878", {glow: true}),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => part(`leg${i}`, "hull", [0.14, 1.0, 0.14], [a * 0.85, -0.7, b * 0.85], [0, -0.2, 0], "#7a7f90", {rot: [b * 0.25, 0, -a * 0.25]})),
  part("jet", "hull", [0.9, 1.6, 0.9], [0, -1.7, 0], [0, 0, 0], "#ffb040", {glow: true}),
];

export class Beacons {
  /**
   * @param {object} game - the Game
   * @param {{solved?: string[], done?: string[], stars?: string[]}|null} saved - what `snapshot()` returned
   */
  constructor(game, saved) {
    this.g = game;
    /** @type {Map<string, object>} garden key -> {spec, col, solved, hold, played, done, wasLit} */
    this.sites = new Map();
    /** Crank cell "x,y,z" -> {site, tower}. */
    this.cranks = new Map();
    this.solvedKeys = new Set(saved?.solved ?? []);
    this.doneKeys = new Set(saved?.done ?? []);
    this.starsDone = new Set(saved?.stars ?? []);
    this.plays = [];
    this.beams = [];
    this.pods = [];
    this.checkT = 0;
  }

  /** Query. What to keep in the save file. */
  snapshot() { return {solved: [...this.solvedKeys], done: [...this.doneKeys], stars: [...this.starsDone]}; }

  /** Command. Frees every figure. */
  dispose() { for (const pod of this.pods) this.g.renderer.scene.remove(pod.fig.group); this.pods = []; this.plays = []; this.beams = []; this.sites.clear(); this.cranks.clear(); }

  /** Command. A garden's record from a generated column. Kept once; the Keepers are glad at once if it was solved before. */
  add(spec, colKey) {
    if (this.sites.has(spec.key)) return;
    const solved = this.solvedKeys.has(spec.key);
    this.sites.set(spec.key, {spec, col: colKey, solved, hold: 0, played: solved, done: this.doneKeys.has(spec.key)});
    for (const c of spec.cranks) this.cranks.set(`${c.x},${c.y},${c.z}`, {key: spec.key, tower: c.tower});
    if (solved) this.g.finds.people.joy.add(spec.key);
  }

  /** Command. A column was unloaded: its gardens go with it (their solved state stays in `solvedKeys`). */
  removeColumn(colKey) {
    for (const [key, site] of this.sites) {
      if (site.col !== colKey) continue;
      this.sites.delete(key);
      for (const c of site.spec.cranks) this.cranks.delete(`${c.x},${c.y},${c.z}`);
      this.g.finds.people.joy.delete(key);
    }
  }

  /**
   * Command. A right click on a crank at the foot of a tower turns that tower's mirror a quarter turn (sneak: the other way). Returns true when used.
   * @param {{x: number, y: number, z: number}} target
   * @param {boolean} sneaking
   */
  useCrank(target, sneaking) {
    const crank = this.cranks.get(`${target.x},${target.y},${target.z}`);
    if (!crank) return false;
    const site = this.sites.get(crank.key), t = site.spec.towers[crank.tower], net = this.g.light.net, mirror = net.partAt(t.x, t.y, t.z);
    if (!mirror) { this.g.say("The crank does not move. The tower it belongs to is not here."); return true; }
    if (!net.rotate(mirror, sneaking)) return true;
    this.g.sound("stone_scrape", target.x + 0.5, target.y + 0.5, target.z + 0.5, {volume: 0.4});
    this.g.sound("equip", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.35, pitch: 1.3});
    return true;
  }

  /** Command. The Keeper's words (a click on a kneeling figure): the lines of their part of the story, one at a time. */
  talk(w) {
    const g = this.g, {spec} = w, site = this.sites.get(spec.site);
    if (!site) return false;
    const s = site.spec, lines = linesFor({story: s.story, source: s.mode, colours: s.colours, splits: s.splits, reward: s.reward}, spec.role, site.solved);
    w.said = (w.said ?? -1) + 1;
    g.sound("mob_gnome_hello", spec.x, spec.y + 1, spec.z);
    g.say(`Keeper: ${lines[w.said % lines.length]}`);
    return true;
  }

  /** Query. The lantern's heading for a garden now (-1 sends nothing, turned into DOWN, where the platform takes the beam). */
  headingNow(site) {
    const g = this.g, s = site.spec, day = skyState(g.timeOfDay).day > SUN_UP;
    const h = sourceHeading({mode: s.mode, facing: s.source.facing}, g.finds.clock, day);
    return h < 0 ? DOWN : h;
  }

  /**
   * Command. Every frame: advances the reward plays, the beams and the pods; every CHECK_PERIOD looks after the gardens near the player.
   * @param {number} dt - seconds
   */
  update(dt) {
    this.advancePlays(dt); this.advanceBeams(dt); this.advancePods(dt);
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = CHECK_PERIOD;
    const g = this.g, p = g.player.body, net = g.light.net;
    for (const site of this.sites.values()) {
      const s = site.spec;
      if (Math.hypot(s.x - p.x, s.z - p.z) > ACTIVE_RADIUS) continue;
      const parts = s.towers.map(t => net.partAt(t.x, t.y, t.z));
      if (parts.some(q => !q)) continue; // not all of it is loaded
      const lantern = parts[s.source.tower], want = site.solved ? s.source.facing : this.headingNow(site); // a solved garden burns for good
      if (lantern.facing !== want) { lantern.facing = want; delete lantern.fresh; net.invalidateCell(lantern.key); net.partsVersion++; }
      if (!site.solved) this.watch(site, parts, net, CHECK_PERIOD);
      else if (!site.done) this.catchUp(site);
      if (site.solved) this.checkStars(site);
    }
  }

  /** Command. Counts how long every lamp of an unsolved garden has been lit; the solve latches after HOLD_SECONDS. */
  watch(site, parts, net, dt) {
    const s = site.spec, lit = s.targets.every(id => {
      const t = s.towers[id], r = net.readings.get(parts[id].key);
      return !!r && targetLit(t.need, r.inBins);
    });
    site.hold = lit ? site.hold + dt : 0;
    if (site.hold >= HOLD_SECONDS) this.solve(site);
  }

  /** Command. The lamps burn: latches the garden, starts its reward, makes the Keepers glad and lights their lamps. */
  solve(site) {
    const g = this.g, s = site.spec;
    site.solved = true; this.solvedKeys.add(s.key);
    g.finds.people.joy.add(s.key);
    g.sound("crystal_grow", s.altar[0], s.altar[2], s.altar[1], {volume: 0.8});
    for (const [dx, dz] of LAMP_CELLS) this.place(s.altar[0] + dx, s.altar[2], s.altar[1] + dz, ID.lantern, false);
    g.particles.burst([s.altar[0] + 0.5, s.altar[2] + 2, s.altar[1] + 0.5], STAR, 40, 3, 0.12, 1.2, -0.5);
    this.plays.push({site, steps: [...s.steps].sort((a, b) => a.t - b.t), t: 0, i: 0});
  }

  /** Command. A solved garden whose reward was cut short (saved or left mid-play): puts every block of it in place now. */
  catchUp(site) {
    if (this.plays.some(q => q.site === site)) return;
    for (const step of site.spec.steps) for (const [x, y, z, id] of step.blocks ?? []) this.place(x, y, z, id, step.force);
    this.finish(site);
  }

  /** Command. Marks a garden's reward as fully given. */
  finish(site) { site.done = true; this.doneKeys.add(site.spec.key); }

  /**
   * Command. Writes one reward block: air and plants give way, anything else only when forced. Unloaded cells are left (the catch-up fills them).
   * @returns {boolean} whether the cell was loaded
   */
  place(x, y, z, id, force) {
    const w = this.g.world, old = w.getBlock(x, y, z);
    if (old === -1) return false;
    if (old !== id && (id === 0 || canReplace(old, force))) w.setBlock(x, y, z, id);
    return true;
  }

  /** Command. Plays the queued steps of every solved garden: blocks, a sound, a line, an effect. */
  advancePlays(dt) {
    for (const play of this.plays) {
      play.t += dt;
      while (play.i < play.steps.length && play.steps[play.i].t <= play.t) this.step(play.site, play.steps[play.i++]);
    }
    const finished = this.plays.filter(q => q.i >= q.steps.length);
    for (const q of finished) this.finish(q.site);
    if (finished.length) this.plays = this.plays.filter(q => q.i < q.steps.length);
  }

  /** Command. One step of a reward. */
  step(site, step) {
    const g = this.g;
    for (const [x, y, z, id] of step.blocks ?? []) this.place(x, y, z, id, step.force);
    if (step.sound) { const [x, z, y] = site.spec.pad; g.sound(step.sound, x, y, z, {volume: 0.9}); }
    if (step.say) g.say(step.say);
    if (step.fx) this.effect(site, step.fx);
  }

  /** Command. The named effects of the rewards (see beacon/rewards.js): sparks of a colour, creatures let go, a beam of light. */
  effect(site, {name, at}) {
    const g = this.g, burst = (rgb, count, speed, size, life, gravity) => g.particles.burst(at, rgb, count, speed, size, life, gravity);
    if (name === "bloom") burst(GREEN, 50, 3, 0.12, 1.4, -0.4);
    else if (name === "splash") burst(WATER, 60, 4, 0.1, 1, 6);
    else if (name === "gold") { burst(GOLD, 70, 3.5, 0.14, 1.6, -0.3); g.sound("crystal_grow", ...at, {volume: 0.8}); }
    else if (name === "pedestal") burst(GOLD, 30, 2, 0.1, 1.2, -0.2);
    else if (name === "release") {
      g.mobs.spawn("deer", at[0], at[1], at[2], {});
      for (let k = 0; k < 3; k++) g.mobs.spawn("glowmoth", at[0] + k - 1, at[1] + 1.5, at[2] + 1, {});
      burst(GOLD, 40, 3, 0.12, 1.4, -0.3);
    } else if (name === "beam") this.beams.push({x: at[0], z: at[2], y: at[1], t: 0, acc: 0});
    else throw new Error(`beacon: unknown effect "${name}"`);
  }

  /** Command. Beams of particles that climb into the sky over a solved star garden. */
  advanceBeams(dt) {
    for (const b of this.beams) {
      b.t += dt; b.acc += dt;
      if (b.acc < 0.12) continue;
      b.acc = 0;
      for (let y = b.y; y < BEAM_TOP; y += BEAM_STEP) this.g.particles.burst([b.x, y + ((b.t * 14) % BEAM_STEP), b.z], STAR, 1, 0.25, 0.18, 0.6, 0);
    }
    this.beams = this.beams.filter(b => b.t < BEAM_SECONDS);
  }

  /** Command. When every garden of a constellation is solved, the sky answers once: a pod comes down to the pad of the garden that was solved last. */
  checkStars(site) {
    const c = site.spec.cluster;
    if (!c || this.starsDone.has(c.id) || this.pods.some(p => p.cluster === c.id)) return;
    if (!c.members.every(([x, z]) => this.solvedKeys.has(`${x},${z}`))) return;
    const [padX, padZ, y] = site.spec.pad, x = padX + 0.5, z = padZ + 0.5, fig = buildFigure(podParts()); // the middle of the pad cell
    cellLight(fig.lit, {sky: FULL_SKY, block: 0, r: 0, g: 0, b: 0}, 0); fig.bright.color.setScalar(1); // a pod in the open sky
    fig.group.position.set(x, y + POD_HEIGHT, z);
    this.g.renderer.scene.add(fig.group);
    this.g.say("Every garden here has burned. Look up.");
    this.pods.push({cluster: c.id, fig, x, z, y, t: 0, landed: -1, trail: 0});
  }

  /** Command. Brings pods down on their jets, lets them rest, then opens them: the pod goes and a vault chest stands in its place. */
  advancePods(dt) {
    const g = this.g;
    for (const pod of this.pods) {
      pod.t += dt;
      const k = Math.min(1, pod.t / POD_DESCENT), eased = 1 - (1 - k) ** 3, y = pod.y + POD_HEIGHT * (1 - eased);
      pod.fig.group.position.y = y;
      pod.fig.group.rotation.y += dt * 0.4 * (1 - eased);
      pod.trail -= dt;
      if (k < 1 && pod.trail <= 0) { pod.trail = 0.05; g.particles.burst([pod.x, y - 0.2, pod.z], [1, 0.7, 0.3], 3, 1.5, 0.14, 0.7, 1); }
      if (k >= 1 && pod.landed < 0) { pod.landed = pod.t; pod.fig.parts.jet.visible = false; g.sound("stone_scrape", pod.x, pod.y, pod.z, {volume: 1}); g.particles.burst([pod.x, pod.y + 0.3, pod.z], [0.85, 0.8, 0.7], 40, 3, 0.2, 1, 1); }
      if (pod.landed >= 0 && pod.t - pod.landed >= POD_REST) this.openPod(pod);
    }
    this.pods = this.pods.filter(p => !p.open);
  }

  /** Command. The pod opens: its hull is replaced by a vault chest (the loot of the vault table, rolled when it is first opened) and a burst of light. */
  openPod(pod) {
    const g = this.g, x = Math.floor(pod.x), z = Math.floor(pod.z);
    pod.open = true;
    g.renderer.scene.remove(pod.fig.group);
    this.place(x, pod.y, z, ID.vault_chest, true);
    g.sound("chest_open", pod.x, pod.y, pod.z, {volume: 1});
    g.particles.burst([pod.x, pod.y + 1, pod.z], STAR, 80, 4, 0.14, 1.6, -0.4);
    this.starsDone.add(pod.cluster);
    g.say("The pod opens. There is a chest inside.");
  }
}
