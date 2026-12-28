/**
 * The Hesper at run time (loaded on demand through vast/runtime.js): the beam between the station's pad and the ship's beam room (stand
 * on a pad a moment, or right click it: the screen fades, the player is moved, the new place loads, the screen comes back), and the crew
 * near the player for the resident manager.
 */
import {ID} from "../../blocks.js";
import {crewOf} from "./crew.js";
import {shipModel} from "./model.js";
import {beamPads} from "./site.js";
import {U, V0, V1, NH} from "./layout.js";
import {routineAt} from "../residents.js";

/** Seconds between two looks for the nearest ship (sites are memoized; this only spares the ring walk). */
const SEARCH_PERIOD = 1;
/** Seconds on a pad before the beam goes, and the fade out and in (ages/manager.js fades the same way). */
const BEAM_WAIT = 0.8, FADE_SECONDS = 0.6;
/** The crew comes to life when the player is this close to the ship's box (blocks), and only members whose spot is this close. */
const SHIP_NEAR = 40, CREW_NEAR = 36;
/** Feet are on a pad when the cell this far under them is a pad. */
const FEET_PROBE = 0.05;

export class ShipRuntime {
  /** Command. @param {object} host - the Vast runtime (host.g is the game, host.residents the resident manager) */
  constructor(host) { this.host = host; this.reset(); }

  /** Command. Forgets the ship, the crew and any beam under way. */
  reset() { this.site = null; this.crew = null; this.search = 0; this.onPad = 0; this.armed = true; this.beam = null; }

  /** Command. A world starts. */
  start() { this.reset(); }

  /** Command. The world stops (a beam cut short gives the screen back). */
  stop() { if (this.beam) this.host.g.emit("fade", {on: false, seconds: 0}); this.reset(); }

  /** Command. One frame: looks for the nearest ship now and then, runs a beam under way or starts one from a pad. */
  update(dt) {
    const g = this.host.g, b = g.player.body;
    this.search -= dt;
    if (this.search <= 0) {
      this.search = SEARCH_PERIOD;
      const site = g.world.terrain.vast.nearest("ship", b.x, b.z);
      if (site !== this.site) { this.site = site; this.crew = null; }
    }
    if (this.beam) { this.stepBeam(dt); return; }
    const pad = this.padAt(Math.floor(b.x), Math.floor(b.y - FEET_PROBE), Math.floor(b.z));
    if (!pad) { this.onPad = 0; this.armed = true; return; }
    if (!this.armed) return;
    this.onPad += dt;
    if (this.onPad >= BEAM_WAIT) this.startBeam(pad);
  }

  /**
   * Query. Which pad a cell is: "ship" or "station" when it is a beam pad of the nearest ship, else null.
   */
  padAt(x, y, z) {
    if (!this.site || this.host.g.world.getBlock(x, y, z) !== ID.ship_beam_pad) return null;
    const pads = beamPads(this.site), hit = cells => cells.some(c => c[0] === x && c[1] === y && c[2] === z);
    return hit(pads.ship.cells) ? "ship" : hit(pads.station.cells) ? "station" : null;
  }

  /** Command. Starts a beam from a pad ("ship" goes down to the station, "station" goes up to the ship). */
  startBeam(from) {
    const g = this.host.g, pads = beamPads(this.site);
    this.beam = {t: 0, to: from === "ship" ? pads.station.land : pads.ship.land, moved: false};
    g.emit("fade", {on: true, seconds: FADE_SECONDS});
    g.sound("link_whoosh");
    g.say(from === "ship" ? "Beaming down to the station" : "Beaming up to the Hesper");
  }

  /** Command. A beam under way: after the fade out the player is moved and the new place loads; the next frame after loading fades back in. */
  stepBeam(dt) {
    const g = this.host.g, beam = this.beam;
    beam.t += dt;
    if (!beam.moved) {
      if (beam.t < FADE_SECONDS) return;
      const [x, y, z] = beam.to;
      g.player.teleport(x + 0.5, y, z + 0.5);
      g.needsGround = false; g.loading = true; // the loading screen waits for the columns there (game.js update)
      beam.moved = true; this.armed = false; this.onPad = 0;
      return;
    }
    g.emit("fade", {on: false, seconds: FADE_SECONDS});
    this.beam = null;
  }

  /** Command. Right click on a block; a beam pad of the ship or its station beams at once. True when handled. */
  use(t) {
    if (this.beam || !t) return false;
    const pad = this.padAt(t.x, t.y, t.z);
    if (!pad) return false;
    this.startBeam(pad);
    return true;
  }

  /** Query. The crew members near the player (the resident manager gives each a body). */
  wanted() {
    const g = this.host.g, b = g.player.body, s = this.site;
    if (!s) return [];
    const near = b.x > s.x - U - SHIP_NEAR && b.x < s.x + U + SHIP_NEAR && b.z > s.z + V0 - SHIP_NEAR && b.z < s.z + V1 + SHIP_NEAR && b.y > s.keel - SHIP_NEAR && b.y < s.keel + NH + SHIP_NEAR;
    if (!near) return [];
    this.crew ??= crewOf(s, shipModel().rooms);
    const t = g.timeOfDay;
    return this.crew.filter(r => {
      const at = r.path ? r.path(t) : r.spots[routineAt(r.routine, t)[0]] ?? r.spots.home;
      return Math.hypot(at[0] - b.x, at[1] - b.y, at[2] - b.z) < CREW_NEAR;
    });
  }
}
