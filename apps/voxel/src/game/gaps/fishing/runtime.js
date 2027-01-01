/**
 * Fishing at play time. Right click water with a Fishing Rod to cast: the bobber flies out and lands on the surface. A while later (bait
 * shortens it) the bobber dips under with a sound: right click within a moment to reel in the fish; later and it gets away. Right click
 * with nothing biting reels the line in for nothing. Walking too far, switching items, dying or draining the water pulls the line in.
 *
 * Nothing here is sent to other players: a catch is the fisher's own, and only the fisher sees the bobber (said in the report).
 */
import {blocks} from "../../blocks.js";
import {ITEM, items} from "../../items.js";
import {CAST_RANGE, FLIGHT_SECONDS, ARC_SHARE, waitSeconds, stepLine, reelResult, pickCatch, catchLine, bobberOffset, arcPoint, rodTip, columnSurface, lineHolds} from "./rules.js";
import {BobberView, FLOAT_HEIGHT} from "./view.js";

/** The hint when a cast has no water to land on. */
const AIM_HINT = "Aim at water to cast";
/** Splashes (effects/water.js `splash` strength): the bobber landing, a bite, a fish landed. */
export const LAND_SPLASH = 0.3, BITE_SPLASH = 0.25, CATCH_SPLASH = 0.6;
/** Ring on the water (effects/ripples.js): strength, radius in blocks and life in seconds, for a landing and a bite. */
export const LAND_RING = {strength: 0.5, radius: 1.2, life: 1.2}, BITE_RING = {strength: 0.35, radius: 0.8, life: 0.9};
/** Droplets thrown up where a fish is landed: colour, count, speed (blocks per second), size (blocks), life (seconds), gravity. */
export const DROPLETS = {rgb: [0.7, 0.85, 1], n: 14, speed: 2.8, size: 0.06, life: 0.6, gravity: 9};
/** How far in from the edge of a water cell a cast lands (blocks), so the bobber never sits on a cell's seam where a neighbour could be land. */
const EDGE_MARGIN = 0.15;
/** A reel in is the click that pulls a line, not a cast: the line must have been out this long (seconds) so a double click does not cast and reel in at once. */
const MIN_LINE_SECONDS = 0.25;

export class Fishing {
  /**
   * @param {object} game - needs player, world, inventory, interact, hand, renderer.scene, fx.water, fx.ripples, particles, sound(), say(), drop()
   * @param {{random?: () => number, makeView?: (scene: object) => {show: Function, dispose: Function}}} [parts] - a stand-in random source and view for tests
   */
  constructor(game, {random = Math.random, makeView = scene => new BobberView(scene)} = {}) {
    this.g = game; this.random = random; this.makeView = makeView;
    this.line = null; this.view = null;
  }

  /** Query. Whether a line is out. */
  get out() { return this.line !== null; }

  /**
   * Command. Right click with the Fishing Rod: cast when no line is out (needs water in view), reel in when one is. Returns true when it handled the click.
   *
   * @param {object|null} held - item definition in hand
   */
  use(held) {
    if (held?.key !== "fishing_rod") return false;
    if (!this.line) return this.cast();
    if (this.line.clock < MIN_LINE_SECONDS) return true;
    this.reel();
    return true;
  }

  /** Query. The water a cast along the view would land on: {x, z, surface, t} (where it lands, the water height there, the distance along the view) or null. */
  aim() {
    const g = this.g, p = g.player, hit = g.world.raycast(p.eye, p.dir, CAST_RANGE, true);
    if (!hit || blocks[hit.id].liquid !== "water") return null;
    const clamp = (v, cell) => Math.min(cell + 1 - EDGE_MARGIN, Math.max(cell + EDGE_MARGIN, v));
    const x = clamp(p.eye[0] + p.dir[0] * hit.t, hit.x), z = clamp(p.eye[2] + p.dir[2] * hit.t, hit.z);
    return {x, z, surface: columnSurface(this.waterLevel, hit.x, hit.y, hit.z), t: hit.t};
  }

  /** Query. The water level of a cell, 0 for no water up to 8 (what `columnSurface` reads). */
  waterLevel = (x, y, z) => { const d = blocks[Math.max(0, this.g.world.getBlock(x, y, z))]; return d.liquid === "water" ? d.level : 0; };

  /** Query. Whether a boat you could board is under the crosshair, in front of the water (the click is for the boat then; boats/ boards it). */
  boatInTheWay(distance) {
    const g = this.g, p = g.player;
    return Boolean(g.boats && !g.boats.riding && g.boats.aim(p.eye, p.dir, distance));
  }

  /** Command. Casts: the line goes out with bait when the pack has some. False when the click is not a cast: no water to cast to (with a hint), or a boat to board. */
  cast() {
    const g = this.g, p = g.player;
    if (p.dead || p.underwater) return false;
    const target = this.aim();
    if (target && this.boatInTheWay(target.t)) return false;
    if (!target) { g.say(AIM_HINT); return false; }
    const baited = g.inventory.count("bait") > 0;
    if (baited && p.mode !== "creative") g.inventory.remove("bait", 1);
    this.line = {x: target.x, z: target.z, surface: target.surface, flight: 0, clock: 0, roll: this.random(), state: {phase: "wait", left: waitSeconds(this.random(), baited), baited}};
    this.view = this.makeView(g.renderer.scene);
    g.hand.swingNow(); g.sound("rod_cast");
    if (baited) g.say("Bait on the hook");
    return true;
  }

  /** Command. Reels in: lands whatever bites, or brings the line back empty. */
  reel() {
    const g = this.g, line = this.line, at = this.bobberAt(), landed = line.flight >= 1, result = landed ? reelResult(line.state) : "empty";
    g.hand.swingNow(); g.sound("reel_in");
    if (result === "catch") this.land(at);
    this.remove();
  }

  /** Command. A fish is landed: the pack gets it (or it drops at your feet), the water splashes, the rod wears. */
  land(at) {
    const g = this.g, p = g.player, got = pickCatch(this.random(), this.random()), id = ITEM[got.key];
    const left = g.inventory.add(id, got.n);
    if (left) g.drop(got.key, left, p.body.x, p.body.y + 0.5, p.body.z);
    g.say(catchLine(got.group, items[id].name, got.n));
    g.sound("fish_catch", at[0], at[1], at[2]);
    g.fx.water.splash(at[0], this.line.surface, at[2], CATCH_SPLASH);
    g.particles.burst([at[0], this.line.surface, at[2]], DROPLETS.rgb, DROPLETS.n, DROPLETS.speed, DROPLETS.size, DROPLETS.life, DROPLETS.gravity);
    if (g.interact.wearHeld(1)) g.say("Your Fishing Rod broke");
  }

  /** Command. Takes the line in without a word: frees the view. */
  remove() {
    this.view?.dispose();
    this.line = null; this.view = null;
  }

  /** Command. Pulls the line in with a reason said aloud (the player did not ask for it). */
  pullIn(reason) {
    this.g.say(reason);
    this.g.sound("line_slack");
    this.remove();
  }

  /** Command. Forgets the line (a new world). */
  clear() { this.remove(); }

  /** Query. Where the bobber is now: the cast arc while it flies, else on the water with its bob. [x, y, z] */
  bobberAt() {
    const line = this.line, g = this.g, p = g.player;
    if (line.flight < 1) {
      const rest = [line.x, line.surface + FLOAT_HEIGHT, line.z], from = rodTip(p.eye, p.dir), distance = Math.hypot(rest[0] - from[0], rest[2] - from[2]);
      return arcPoint(from, rest, line.flight, distance * ARC_SHARE);
    }
    return [line.x, line.surface + FLOAT_HEIGHT + bobberOffset(line.state.phase, line.clock), line.z];
  }

  /** Query. The HUD pill while a line is out ({text, note}), or null. */
  readout() {
    if (!this.line || this.line.flight < 1) return null;
    return this.line.state.phase === "bite" ? {text: "A bite!", note: "right click now"} : {text: "Line out", note: "right click to reel in"};
  }

  /** Command. One frame: the cast flies and lands, the wait runs down to a bite, the line is pulled in when it must be, the view follows. Nothing runs without a line. */
  update(dt) {
    const line = this.line;
    if (!line) return;
    const g = this.g, p = g.player;
    if (p.dead || g.interact.held?.key !== "fishing_rod") { this.remove(); return; } // the rod is put away: the line comes in quietly
    line.clock += dt;
    if (line.flight < 1) {
      line.flight = Math.min(1, line.flight + dt / FLIGHT_SECONDS);
      if (line.flight >= 1) this.landing();
    } else if (this.followWater()) this.step(dt);
    else return;
    if (!lineHolds(p.eye, this.bobberAt())) { this.pullIn("The line pulled free"); return; }
    const at = this.bobberAt(), cell = g.world.getLight(Math.floor(at[0]), Math.floor(at[1]), Math.floor(at[2]));
    this.view.show(rodTip(p.eye, p.dir), at, {sky: (cell?.sky ?? 15) / 15, block: (cell?.block ?? 0) / 15});
  }

  /** Command. The bobber lands: a plop, a splash and a ring on the water. */
  landing() {
    const g = this.g, line = this.line;
    g.sound("bobber_land", line.x, line.surface, line.z);
    g.fx.water.splash(line.x, line.surface, line.z, LAND_SPLASH);
    g.fx.ripples.ring([line.x, line.surface, line.z], LAND_RING);
  }

  /** Command. Reads the water under the bobber again (flowing water changes level). False, with the line pulled in, when the water is gone. */
  followWater() {
    const line = this.line, surface = columnSurface(this.waterLevel, Math.floor(line.x), Math.floor(line.surface), Math.floor(line.z));
    if (surface === null) { this.pullIn("The water is gone"); return false; }
    line.surface = surface;
    return true;
  }

  /** Command. Runs the wait and the bite: a bite splashes and sounds, an escape lets the line go slack. */
  step(dt) {
    const g = this.g, line = this.line, {line: next, event} = stepLine(line.state, dt, line.roll);
    line.state = next;
    if (event === "bite") {
      g.sound("bobber_bite", line.x, line.surface, line.z);
      g.fx.water.splash(line.x, line.surface, line.z, BITE_SPLASH);
      g.fx.ripples.ring([line.x, line.surface, line.z], BITE_RING);
      g.say("A bite! Right click now");
    }
    if (event === "escaped") { line.roll = this.random(); g.sound("line_slack"); g.say("It got away"); }
  }
}
