/**
 * A pool table while it is near the player: sixteen ball meshes on the cloth, an aim line, and the score board. The table is a Pool Table Right block with a Pool
 * Table Left block beside it (poolblocks.js). Right click with an empty hand sits you down; on your turn, look at the spot of the cloth you want to hit and right
 * click: the cue ball goes from where it lies toward that spot, harder the farther the spot is from the cue ball (the aim line shows how hard).
 *
 * The meshes are plain boxes, sixteen of them with four shared materials, and nothing is allocated per frame: balls only have their positions set, and only while
 * a shot runs.
 */
import * as THREE from "three";
import {Site} from "./site.js";
import {makeFrame, toLocal, toWorld, planePoint} from "./frame.js";
import {
  BALL_COUNT, CUE, BALL_R, LENGTH, WIDTH, POOL_STEP, FULL_POWER_REACH, startBalls, newGame, applyShot, poolLines, strokeToward, makeShot, stepShot, isStill, shotReport, groupOf,
} from "./pool.js";
import {CLOTH_HEIGHT, poolKey} from "./poolblocks.js";
import {ID, FACING_STEP} from "../blocks.js";

/** A player can shoot from this far (blocks) from the middle of the table. */
const PLAY_REACH = 5;
/** Seconds between updates of the aim line while it is your turn. */
const GUIDE_PERIOD = 0.05;
/** The score board hangs behind the table: blocks behind the back rail and above the floor. */
const BOARD_BEHIND = 0.2, BOARD_LIFT = 1.2;
/** A ball is a cube a little smaller than its collision circle, so it does not look bigger than it plays. */
const BALL_BOX = BALL_R * 1.8;
/** The colours by group (reds, yellows, black, cue ball), and the aim line when the stroke is soft and when it is full. */
const GROUP_COLOURS = [0xd23a32, 0xe8c93a, 0x1a1a1e, 0xf4f0e6], GUIDE_SOFT = 0xfff0a8, GUIDE_FULL = 0xff8a5a;
/** The aim line's thickness. */
const GUIDE_THICK = 0.012;

export class PoolSite extends Site {
  /** @param {object} leisure @param {{x: number, y: number, z: number, facing: number}} anchor - the right half */
  constructor(leisure, anchor) {
    super(leisure, "pool", anchor, newGame);
    this.label = "table"; this.step = POOL_STEP; this.complete = false;
    const [ax, az] = FACING_STEP[(anchor.facing + 1) % 4], [fx, fz] = FACING_STEP[anchor.facing];
    this.along = [ax, az]; this.top = anchor.y + CLOTH_HEIGHT; this.k = 1; this.lift = BALL_BOX / 2; // k: blocks per table unit (1 here; a full-size table is larger, bigpoolsite.js); lift: the middle of a ball above the cloth
    this.frame = makeFrame(anchor.x + 0.5 - ax / 2 + fx / 2, anchor.z + 0.5 - az / 2 + fz / 2, ax, az); // u runs along the table, v from the front rail to the back one
    const geometry = new THREE.BoxGeometry(BALL_BOX, BALL_BOX, BALL_BOX), materials = GROUP_COLOURS.map(color => new THREE.MeshBasicMaterial({color}));
    this.balls = Array.from({length: BALL_COUNT}, (_, i) => { const m = new THREE.Mesh(geometry, materials[groupOf(i)]); this.group.add(m); return m; });
    this.guide = new THREE.Mesh(new THREE.BoxGeometry(1, GUIDE_THICK, GUIDE_THICK), new THREE.MeshBasicMaterial({color: GUIDE_SOFT, transparent: true, opacity: 0.8}));
    this.guide.rotation.order = "YXZ"; this.guide.visible = false; this.group.add(this.guide);
    this.out = [0, 0]; this.local = [0, 0]; this.tmp = [0, 0];
    toWorld(this.frame, LENGTH / 2, WIDTH + BOARD_BEHIND, this.tmp);
    this.board.place(this.tmp[0], anchor.y + BOARD_LIFT, this.tmp[1]);
    this.refresh(); this.resetView();
  }

  /* ---------------- the table ---------------- */

  /** Command. Looks for the left half again (it can be added or broken); called every time the scan passes the right half. A table that is broken under a player stands them up. */
  refresh() {
    const {x, y, z, facing} = this.anchor, [ax, az] = this.along;
    this.complete = this.g.world.getBlock(x + ax, y, z + az) === ID[poolKey(1, facing)];
    if (!this.complete && this.seated) this.stand();
  }

  /** Query. Whether a block cell belongs to this table (the left half only once it stands). */
  owns(x, y, z) {
    const a = this.anchor, [ax, az] = this.along;
    return y === a.y && ((x === a.x && z === a.z) || (this.complete && x === a.x + ax && z === a.z + az));
  }

  /** Query. Blocks from a body to the middle of the table. */
  distanceTo(body) {
    toWorld(this.frame, LENGTH / 2, WIDTH / 2, this.out);
    return Math.sqrt((body.x - this.out[0]) ** 2 + (body.z - this.out[1]) ** 2);
  }

  /** Command. Sits the player down, unless the table has no left half yet. */
  join() {
    if (!this.complete) { this.g.say("Set a Pool Table Left beside this half to finish the table"); return false; }
    return super.join();
  }

  /** Command. The player sat down: say how it works. */
  joined() {
    this.g.say(this.match.players.length > 1 ? "Two players: pot your colour, then the black. Right click to shoot" : "Look at the cloth and right click to shoot. A far spot is a hard shot. Sneak and right click to step away");
  }

  /* ---------------- the player clicks ---------------- */

  /** Command. A right click by a seated player: a new game when this one is over, else the shot toward where they look. Always true (the click is used). */
  click(eye, dir) {
    if (this.match.game.over) { this.join(); return true; }
    if (this.run) { this.g.say("The balls are still rolling"); return true; }
    if (!this.myTurn) { this.g.say(`Wait for ${this.names()[this.match.game.turn]}`); return true; }
    if (this.distanceTo(this.g.player.body) > PLAY_REACH) { this.g.say("Walk up to the table to shoot"); return true; }
    if (!planePoint(eye, dir, this.top, this.out)) { this.g.say("Look at the cloth to aim"); return true; }
    toLocal(this.frame, this.out[0], this.out[1], this.local);
    const cue = this.match.game.balls[CUE], stroke = strokeToward(cue, this.local);
    if (!stroke) { this.g.say("Aim away from the cue ball"); return true; }
    this.shoot([stroke[0], stroke[1], cue[0], cue[1]]);
    return true;
  }

  /* ---------------- a shot ---------------- */

  /**
   * Command. Starts a shot from its launch numbers [vx, vz, cue u, cue v]. The cue ball position is not needed to run the shot (the game has it); it is sent so that
   * a table that has drifted from the sender's is found at once instead of showing two different games.
   */
  begin(s) {
    const game = this.match.game, cue = game.balls[CUE];
    if (cue[0] !== s[2] || cue[1] !== s[3]) this.L.report(new Error(`the cue ball is at ${cue} here and at ${s[2]},${s[3]} for the player who shot`), "a pool shot"); // exact: both come from the same rounded numbers
    this.run = {sim: makeShot(game.balls, s[0], s[1]), player: game.turn, pots: 0, touched: false};
    this.acc = 0; this.guide.visible = false;
    this.g.sound("impact_stone", ...this.at(cue[0], cue[1]), {volume: 0.6});
  }

  /** Command. One fixed step. */
  tick() {
    const {sim} = this.run, run = this.run;
    stepShot(sim, POOL_STEP);
    if (sim.first >= 0 && !run.touched) { run.touched = true; this.g.sound("impact_stone", ...this.at(sim.x[sim.first], sim.z[sim.first]), {volume: 0.8}); }
    if (sim.pots > run.pots) { run.pots = sim.pots; const i = sim.potted[sim.pots - 1]; this.g.sound("pickup", ...this.at(sim.x[i], sim.z[i]), {volume: 0.7}); }
  }

  /** Query. Whether every ball has stopped. */
  isDone() { return isStill(this.run.sim); }

  /** Query. World [x, y, z] of a table-local spot on the cloth. Allocates (used for sounds on events only). */
  at(u, v) { const w = toWorld(this.frame, u, v, []); return [w[0], this.top, w[1]]; }

  /** Command. Puts the balls where the shot has them. */
  draw() {
    const {sim} = this.run;
    for (let i = 0; i < BALL_COUNT; i++) {
      const mesh = this.balls[i];
      mesh.visible = sim.on[i] === 1;
      if (!mesh.visible) continue;
      toWorld(this.frame, sim.x[i], sim.z[i], this.out);
      mesh.position.set(this.out[0], this.top + this.lift, this.out[1]);
    }
  }

  /** Command. The shot is over: the rules run, the balls are shown where they lie. */
  finish() {
    const {sim} = this.run, game = this.match.game;
    this.run = null;
    const next = applyShot(game, shotReport(sim), this.names());
    this.match.game = next; this.match.shot++;
    this.g.say(next.last.text);
    this.resetView(); this.refreshBoard();
  }

  /* ---------------- looks ---------------- */

  /** Command. Shows the balls as the game has them (racked when nobody plays), no aim line. */
  resetView() {
    const balls = this.match?.game.balls ?? startBalls();
    balls.forEach((b, i) => {
      const mesh = this.balls[i];
      mesh.visible = b !== null;
      if (b) { toWorld(this.frame, b[0], b[1], this.out); mesh.position.set(this.out[0], this.top + this.lift, this.out[1]); }
    });
    this.guide.visible = false;
  }

  /** Command. The score board shows the game while someone sits at the table. */
  refreshBoard() {
    if (!this.match || !this.match.players.length) { this.board.set([]); return; }
    this.board.set(poolLines(this.match.game, this.names()));
  }

  /** Command. While it is your turn the aim line shows where the cue ball will go and how hard (20 times a second). */
  tickView(dt) {
    if (!this.myTurn || this.match.game.over) { this.guide.visible = false; return; }
    this.guideT -= dt;
    if (this.guideT > 0) return;
    this.guideT = GUIDE_PERIOD;
    const p = this.g.player, cue = this.match.game.balls[CUE];
    if (this.distanceTo(p.body) > PLAY_REACH || !planePoint(p.eye, p.dir, this.top, this.out)) { this.guide.visible = false; return; }
    toLocal(this.frame, this.out[0], this.out[1], this.local);
    const du = this.local[0] - cue[0], dv = this.local[1] - cue[1], d = Math.sqrt(du * du + dv * dv);
    if (d < BALL_R) { this.guide.visible = false; return; }
    const f = this.frame, length = Math.min(d, FULL_POWER_REACH), wx = (du * f.ax - dv * f.az) / d, wz = (du * f.az + dv * f.ax) / d, start = toWorld(f, cue[0], cue[1], this.tmp), g = this.guide;
    g.visible = true; g.scale.x = length * this.k; g.material.color.setHex(d >= FULL_POWER_REACH ? GUIDE_FULL : GUIDE_SOFT);
    g.position.set(start[0] + wx * length * this.k / 2, this.top + this.lift, start[1] + wz * length * this.k / 2);
    g.rotation.y = -Math.atan2(wz, wx);
  }
}
