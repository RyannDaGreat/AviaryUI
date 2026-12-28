/**
 * One table of a game (a pin deck with its lane, a pool table) while it is near the player: who sits, the shot that is rolling, the messages of the other
 * player, and the clock that steps the simulation. The game-specific parts (what the meshes are, how a click becomes a shot, how a shot ends) are in the
 * subclasses bowlsite.js and poolsite.js.
 *
 * Every player who sits or watches runs the same fixed-step simulation of a shot (see match.js), so a shot starts when its numbers arrive and ends when
 * the simulation is settled; the rules (`applyRoll`, `applyShot`) then run on every machine and agree.
 */
import * as THREE from "three";
import {Board} from "./board.js";
import {newMatch, seat, leave, whoseTurn, mayShoot, tableKey} from "./match.js";

/**
 * The most simulation steps run in one frame. A hard technical reason: the step is fixed (so every machine gets the same result), and a very slow frame
 * would otherwise run hundreds of steps and be slower still; the shot just plays slower than real time until the frame rate recovers.
 */
const MAX_STEPS_PER_FRAME = 24;
/** Seconds between checks that the other player is still there and the tables are still blocks. */
const WATCH_PERIOD = 1;
/** Blocks from the table a player can walk before they are taken to have left the game. */
export const LEAVE_DISTANCE = 14;
/** Seconds the pins and balls are left lying where they stopped before the rules run and the table is set up again. */
const HOLD_S = 0.9;

export class Site {
  /**
   * @param {object} leisure - the Leisure manager (game, send)
   * @param {string} kind - "bowl" or "pool"
   * @param {{x: number, y: number, z: number}} anchor - the block the table is found by
   * @param {Function} makeGame - (players) => the game state
   * @param {Function} step - (shot) => advance by the fixed step @param {Function} settled - (shot) => bool
   */
  constructor(leisure, kind, anchor, makeGame) {
    this.L = leisure; this.g = leisure.g; this.kind = kind; this.anchor = anchor; this.makeGame = makeGame;
    this.key = tableKey(anchor.x, anchor.y, anchor.z);
    this.match = null; this.run = null; this.overAt = null; this.pending = []; this.acc = 0; this.watchT = 0; this.guideT = 0; this.clock = 0;
    this.group = new THREE.Group(); this.g.renderer.scene.add(this.group);
    this.board = new Board(this.g.renderer.scene);
  }

  /* ---------------- who is who ---------------- */

  /** Query. The local player as a seat: the transport id online (a fixed word offline) and the display name. */
  get me() { const net = this.g.net; return {id: net?.selfId ?? "local", name: net?.me?.display || "You"}; }

  /** Query. Whether the local player has a seat here. */
  get seated() { return !!this.match?.players.some(p => p.id === this.me.id); }

  /** Query. The names of the players, in seat order (the local player is "You" when alone). */
  names() { return this.match.players.map(p => this.match.players.length === 1 && p.id === this.me.id ? "You" : p.name); }

  /** Query. Whether it is the local player's turn and nothing is rolling. */
  get myTurn() { return this.seated && !this.run && whoseTurn(this.match)?.id === this.me.id; }

  /* ---------------- sitting down and standing up ---------------- */

  /**
   * Command. The local player sits down (or starts the game again when it is over). Says so to the other players.
   * Returns whether the local player is now seated.
   */
  join() {
    this.match ??= newMatch(this.kind, this.key, this.makeGame);
    if (this.seated && !this.match.game.over) return true;
    if (this.seated) this.stand(false); // a finished game: stand up and sit down again for a fresh one (the other player sees both)
    const result = seat(this.match, this.me, this.makeGame);
    if (result.status === "full") { this.g.say(`${this.match.players.map(p => p.name).join(" and ")} are playing here`); return false; }
    this.match = result.match; this.reset();
    this.L.send({a: "join", g: this.kind, t: this.key, name: this.me.name});
    this.joined();
    return true;
  }

  /** Command. The local player stands up. */
  stand(say = true) {
    if (!this.seated) return;
    this.match = leave(this.match, this.me.id, this.makeGame);
    this.L.send({a: "leave", g: this.kind, t: this.key});
    this.reset();
    if (say) this.g.say("You step away from the table");
  }

  /** Command. The game starts afresh (someone sat or left): nothing is rolling, the view shows the start. */
  reset() { this.run = null; this.overAt = null; this.pending = []; this.acc = 0; this.resetView(); this.refreshBoard(); }

  /* ---------------- messages ---------------- */

  /**
   * Command. A `play` message about this table from another player (already checked by match.js parsePlay).
   *
   * @param {{id: string, display: string}} peer @param {object} m
   */
  receive(peer, m) {
    if (m.a === "join") {
      this.match ??= newMatch(this.kind, this.key, this.makeGame);
      const was = this.seated, result = seat(this.match, {id: peer.id, name: peer.display}, this.makeGame);
      if (result.status === "full") { if (was) this.L.send({a: "full", g: this.kind, t: this.key}, peer.id); return; }
      if (result.status === "already") return;
      this.match = result.match; this.reset();
      if (was && !m.re) this.L.send({a: "join", g: this.kind, t: this.key, name: this.me.name, re: 1}, peer.id);
      this.g.say(`${peer.display} sat down at the ${this.label}`);
    } else if (m.a === "full") {
      if (this.seated) { this.match = leave(this.match, this.me.id, this.makeGame); this.reset(); this.g.say("The table is taken: two people are playing"); }
    } else if (m.a === "leave") {
      if (!this.match) return;
      const before = this.match; this.match = leave(this.match, peer.id, this.makeGame);
      if (this.match !== before) { this.reset(); this.g.say(`${peer.display} left the ${this.label}`); }
    } else if (m.a === "shot") {
      if (!this.match) return;
      this.pending.push({id: peer.id, n: m.n, s: m.s});
      this.startPending();
    }
  }

  /** Command. Starts the oldest waiting remote shot when nothing is rolling. A shot that is not the one expected is reported and dropped. */
  startPending() {
    if (this.run || !this.pending.length) return;
    const shot = this.pending.shift(), why = mayShoot(this.match, shot.id, shot.n);
    if (why) { this.L.report(new Error(`a ${this.kind} shot was refused: ${why}`), "a table shot"); return; }
    this.begin(shot.s);
  }

  /**
   * Command. The local player takes a shot with these launch numbers: it is sent to the others and starts here.
   *
   * @param {number[]} s - four numbers, as the game defines them
   */
  shoot(s) {
    const why = mayShoot(this.match, this.me.id, this.match.shot);
    if (why) { this.g.say(why.includes("turn") ? `Wait for ${whoseTurn(this.match)?.name ?? "your turn"}` : why); return; }
    this.L.send({a: "shot", g: this.kind, t: this.key, n: this.match.shot, s});
    this.begin(s);
  }

  /* ---------------- the clock ---------------- */

  /** Command. One frame: steps a running shot, watches the other player, keeps the aim guide (`tickView`). */
  update(dt) {
    this.clock += dt;
    if (this.run) this.advance(dt);
    if (this.match && (this.watchT -= dt) <= 0) { this.watchT = WATCH_PERIOD; this.watch(); }
    this.tickView(dt);
  }

  /** Command. Steps the running shot by whole fixed steps for the time passed; when it is settled it is left lying for HOLD_S seconds, then it ends. */
  advance(dt) {
    if (this.overAt !== null) {
      if (this.clock - this.overAt >= HOLD_S) { this.overAt = null; this.finish(); this.startPending(); }
      return;
    }
    this.acc += dt;
    for (let n = 0; n < MAX_STEPS_PER_FRAME && this.acc >= this.step; n++) {
      this.acc -= this.step;
      this.tick();
      if (this.isDone()) break;
    }
    if (this.acc > this.step * MAX_STEPS_PER_FRAME) this.acc = 0; // the shot plays slower for now instead of piling up time
    this.draw();
    if (this.isDone()) this.overAt = this.clock;
  }

  /** Command. Looks at who is still online and whether the player has walked away. */
  watch() {
    const peers = this.g.net?.online?.hiPeers?.().map(p => p.id) ?? [];
    for (const p of [...this.match.players]) {
      if (p.id === this.me.id || (this.g.net?.transport && peers.includes(p.id))) continue;
      this.match = leave(this.match, p.id, this.makeGame); this.reset(); this.g.say(`${p.name} left the ${this.label}`);
    }
    if (this.seated && this.distanceTo(this.g.player.body) > LEAVE_DISTANCE) this.stand();
  }

  /** Command. Frees the meshes. */
  dispose() {
    if (this.seated) this.stand(false);
    this.g.renderer.scene.remove(this.group);
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.board.dispose();
  }
}
