/**
 * A bowling lane while it is near the player: ten pin meshes on the pin deck, the ball, an aim line, and the score board. The lane is the row of Bowling Lane
 * blocks that leads out of the open end of a Pin Deck (bowlblocks.js). Right click with an empty hand starts a game; while it is your turn, right click again
 * to roll: the ball is released at the near end of the lane where you stand and rolls toward the spot of the lane you are looking at.
 *
 * The meshes are plain boxes (a pin is one merged box mesh, ten of them in all, and one ball), in square pixels like the fairground games. Nothing is
 * allocated per frame: the pins and the ball only have their positions set, and only while a roll runs.
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {Site} from "./site.js";
import {makeFrame, toLocal, toWorld, planePoint} from "./frame.js";
import {
  SPOTS, PIN, BALL, PIN_COUNT, BALL_R, PIT_U, ROLL_STEP, makeRoll, stepRoll, isSettled, standingAfter, freshRack, newGame, applyRoll, scoreLines, nextBall, launchToward, resultLine,
} from "./bowling.js";
import {ID, FACING_STEP} from "../blocks.js";

/** Heights above the block floor (blocks): the lane surface, and the gutter floor. */
export const LANE_TOP = 2 / 16, GUTTER_FLOOR = 1 / 16;
/** A player can roll from this far (blocks) from the foul line. */
const PLAY_REACH = 5;
/** Seconds between updates of the aim line while it is your turn. */
const GUIDE_PERIOD = 0.05;
/** Where the score board hangs: blocks above the floor, and how far along the pin deck (u). */
const BOARD_LIFT = 1.9, BOARD_U = 0.7;
/** The pin: [width, height, bottom, colour] of its parts, a pin being 0.24 blocks tall. The mesh origin is the middle of the pin. */
const PIN_HEIGHT = 0.24, PIN_LIE_HEIGHT = 0.04, PIN_PARTS = [[0.058, 0.07, 0, 0], [0.075, 0.06, 0.07, 0], [0.078, 0.02, 0.115, 1], [0.04, 0.05, 0.13, 0], [0.055, 0.06, 0.18, 0]];
const PIN_COLOURS = [[0.96, 0.94, 0.9], [0.8, 0.15, 0.12]];
/** Ball colours of the first and the second player, and the aim line. */
const BALL_COLOURS = [0x2f66d6, 0xd6552f], GUIDE_COLOUR = 0xfff0a8;
/** The ball is a cube a little smaller than its collision circle, so it does not look bigger than it plays. */
const BALL_BOX = BALL_R * 1.8;
/** The aim line's thickness and height above the lane. */
const GUIDE_THICK = 0.014, GUIDE_LIFT = 0.01;

/**
 * Query. The lane of a pin deck: how many lane blocks run out of its open end in a row (the same axis, the same height), counted until a block that is not one.
 *
 * @param {Function} get - (x, y, z) => block id @param {{x: number, y: number, z: number, facing: number}} deck
 * @returns {number}
 */
export function laneLength(get, deck) {
  const [fx, fz] = FACING_STEP[deck.facing], key = fz !== 0 ? "bowling_lane" : "bowling_lane_x";
  let n = 0;
  while (get(deck.x + fx * (n + 1), deck.y, deck.z + fz * (n + 1)) === ID[key]) n++;
  return n;
}

/** Command (allocates once per lane). One merged box mesh of a pin: white body, red stripe. */
function pinGeometry() {
  const parts = PIN_PARTS.map(([w, h, bottom, colour]) => {
    const g = new THREE.BoxGeometry(w, h, w);
    g.translate(0, bottom + h / 2 - PIN_HEIGHT / 2, 0);
    const rgb = PIN_COLOURS[colour];
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => rgb[i % 3]), 3));
    return g;
  });
  const merged = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return merged;
}

export class BowlSite extends Site {
  /** @param {object} leisure @param {{x: number, y: number, z: number, facing: number}} deck */
  constructor(leisure, deck) {
    super(leisure, "bowl", deck, newGame);
    this.label = "lane"; this.step = ROLL_STEP; this.deck = deck; this.laneLen = 0;
    const [fx, fz] = FACING_STEP[deck.facing];
    this.front = [fx, fz];
    this.frame = makeFrame(deck.x + 0.5 + fx * 0.5, deck.z + 0.5 + fz * 0.5, -fx, -fz); // u runs from the deck's front edge toward its back wall
    const pins = pinGeometry();
    this.pins = SPOTS.map(() => { const m = new THREE.Mesh(pins, new THREE.MeshBasicMaterial({vertexColors: true})); m.rotation.order = "YXZ"; this.group.add(m); return m; });
    this.heading = new Float64Array(PIN_COUNT);
    this.ball = new THREE.Mesh(new THREE.BoxGeometry(BALL_BOX, BALL_BOX, BALL_BOX), new THREE.MeshBasicMaterial({color: BALL_COLOURS[0]}));
    this.ball.rotation.order = "YXZ"; this.group.add(this.ball);
    this.guide = new THREE.Mesh(new THREE.BoxGeometry(1, GUIDE_THICK, GUIDE_THICK), new THREE.MeshBasicMaterial({color: GUIDE_COLOUR, transparent: true, opacity: 0.8}));
    this.guide.rotation.order = "YXZ"; this.guide.visible = false; this.group.add(this.guide);
    this.out = [0, 0]; this.local = [0, 0]; this.tmp = [0, 0]; this.lastX = 0; this.lastZ = 0;
    toWorld(this.frame, BOARD_U, 0, this.tmp);
    this.board.place(this.tmp[0], deck.y + BOARD_LIFT, this.tmp[1]);
    this.refresh(); this.resetView();
  }

  /* ---------------- the lane ---------------- */

  /** Command. Counts the lane blocks again (they can be added or broken); called every time the scan passes the deck. */
  refresh() { this.laneLen = laneLength((x, y, z) => this.g.world.getBlock(x, y, z), this.deck); }

  /** Query. Whether a block cell is part of this lane (the deck or a lane block in front of it). */
  owns(x, y, z) {
    if (y !== this.deck.y) return false;
    const [fx, fz] = this.front;
    for (let k = 0; k <= this.laneLen; k++) if (x === this.deck.x + fx * k && z === this.deck.z + fz * k) return true;
    return false;
  }

  /** Query. Blocks from a body to the middle of the foul line (the near end of the lane). */
  distanceTo(body) {
    toWorld(this.frame, -this.laneLen, 0, this.out);
    return Math.sqrt((body.x - this.out[0]) ** 2 + (body.z - this.out[1]) ** 2);
  }

  /* ---------------- the player clicks ---------------- */

  /** Command. A right click by a seated player: roll the ball toward where they look. Always true (the click is used). */
  click(eye, dir) {
    if (this.match.game.over) { this.join(); return true; } // the game is over: a right click sits down again for a new one
    if (this.run) { this.g.say("The ball is still rolling"); return true; }
    if (!this.myTurn) { this.g.say(`Wait for ${this.names()[this.match.game.turn]}`); return true; }
    const body = this.g.player.body;
    if (this.distanceTo(body) > PLAY_REACH) { this.g.say("Walk to the near end of the lane to roll"); return true; }
    if (!planePoint(eye, dir, this.deck.y + LANE_TOP, this.out)) { this.g.say("Look down the lane to aim"); return true; }
    toLocal(this.frame, this.out[0], this.out[1], this.local);
    const [ua, va] = this.local, [, pv] = toLocal(this.frame, body.x, body.z, this.out);
    const launch = launchToward(-this.laneLen, pv, ua, va);
    if (!launch) { this.g.say("Look down the lane to aim"); return true; }
    this.shoot([launch.u, launch.v, launch.du, launch.dv]);
    return true;
  }

  /** Command. The player sat down: say how it works. */
  joined() {
    this.g.say(this.match.players.length > 1 ? "Two players: you take a frame each. Right click to roll" : "Look down the lane and right click to roll. Sneak and right click to step away");
  }

  /* ---------------- a roll ---------------- */

  /** Command. Starts a roll from its launch numbers [u, v, du, dv]. */
  begin(s) {
    const turn = this.match.game.turn;
    this.run = {sim: makeRoll(this.match.game.standing, {u: s[0], v: s[1], du: s[2], dv: s[3]}), hit: false, gutter: false, player: turn};
    this.acc = 0; this.lastX = s[0]; this.lastZ = s[1];
    this.ball.material.color.setHex(BALL_COLOURS[turn % BALL_COLOURS.length]);
    this.guide.visible = false;
    this.g.sound("pickup", ...this.at(s[0], s[1], 0.3), {volume: 0.5});
  }

  /** Command. One fixed step. */
  tick() {
    const {sim} = this.run;
    stepRoll(sim, ROLL_STEP);
    if (sim.hit && !this.run.hit) { this.run.hit = true; this.g.sound("impact_stone", ...this.at(sim.x[sim.hit], sim.z[sim.hit], 0.2), {volume: 0.9}); }
    if (sim.ball === BALL.gutter && !this.run.gutter) { this.run.gutter = true; this.g.sound("bounce", ...this.at(sim.x[0], sim.z[0], 0.1), {volume: 0.4}); }
  }

  /** Query. Whether the roll has come to rest. */
  isDone() { return isSettled(this.run.sim); }

  /** Query. World [x, y, z] of a deck-local spot, `up` blocks above the lane surface. Allocates (used for sounds on events only). */
  at(u, v, up) { const w = toWorld(this.frame, u, v, []); return [w[0], this.deck.y + LANE_TOP + up, w[1]]; }

  /** Command. Puts the pins and the ball where the roll has them. */
  draw() {
    const {sim} = this.run, f = this.frame;
    for (let i = 0; i < PIN_COUNT; i++) {
      const mesh = this.pins[i], mode = sim.mode[i + 1];
      mesh.visible = mode === PIN.standing || mode === PIN.knocked;
      if (!mesh.visible) continue;
      toWorld(f, sim.x[i + 1], sim.z[i + 1], this.out);
      if (mode === PIN.knocked) {
        const wx = sim.vx[i + 1] * f.ax - sim.vz[i + 1] * f.az, wz = sim.vx[i + 1] * f.az + sim.vz[i + 1] * f.ax;
        if (wx !== 0 || wz !== 0) this.heading[i] = Math.atan2(wx, wz);
        mesh.rotation.set(Math.PI / 2, this.heading[i], 0);
        mesh.position.set(this.out[0], this.deck.y + LANE_TOP + PIN_LIE_HEIGHT, this.out[1]);
      } else mesh.position.set(this.out[0], this.deck.y + LANE_TOP + PIN_HEIGHT / 2, this.out[1]);
    }
    const ball = this.ball;
    ball.visible = sim.ball !== BALL.gone;
    if (ball.visible) {
      toWorld(f, sim.x[0], sim.z[0], this.out);
      const moved = Math.sqrt((sim.x[0] - this.lastX) ** 2 + (sim.z[0] - this.lastZ) ** 2);
      this.lastX = sim.x[0]; this.lastZ = sim.z[0];
      ball.position.set(this.out[0], this.deck.y + (sim.ball === BALL.gutter ? GUTTER_FLOOR : LANE_TOP) + BALL_BOX / 2, this.out[1]);
      ball.rotation.y = Math.atan2(sim.vx[0] * f.ax - sim.vz[0] * f.az, sim.vx[0] * f.az + sim.vz[0] * f.ax);
      ball.rotation.x = (ball.rotation.x + moved / BALL_R) % (Math.PI * 2); // it turns as far as it rolls
    }
  }

  /** Command. The roll is over: the rules run, the next rack and turn are shown. */
  finish() {
    const {sim, player} = this.run, game = this.match.game;
    this.run = null;
    const next = applyRoll(game, standingAfter(sim));
    this.match.game = next; this.match.shot++;
    const names = this.names(), last = next.last;
    this.g.sound(last.text === "Strike!" ? "level" : "impact_stone", ...this.at(0.3, 0, 0.3), {volume: 0.7});
    let say = `${names[player]}: ${last.text}`;
    if (next.over) say += `. Game over: ${resultLine(next, names)}`;
    else if (next.turn !== player) say += `. ${names[next.turn]} to roll`;
    this.g.say(say);
    this.resetView(); this.refreshBoard();
  }

  /* ---------------- looks ---------------- */

  /** Command. Shows the pins standing as the game has them, and no ball. */
  resetView() {
    const standing = this.match?.game.standing ?? freshRack(), f = this.frame;
    SPOTS.forEach(([u, v], i) => {
      const mesh = this.pins[i];
      mesh.visible = standing[i]; mesh.rotation.set(0, 0, 0);
      toWorld(f, u, v, this.out);
      mesh.position.set(this.out[0], this.deck.y + LANE_TOP + PIN_HEIGHT / 2, this.out[1]);
    });
    this.ball.visible = false; this.guide.visible = false;
  }

  /** Command. The score board shows the game while someone sits at the lane. */
  refreshBoard() {
    if (!this.match || !this.match.players.length) { this.board.set([]); return; }
    const game = this.match.game, names = this.names();
    const status = game.over ? `Game over: ${resultLine(game, names)}` : (() => { const b = nextBall(game.rolls[game.turn]); return `${names[game.turn]}: frame ${b.frame}, ball ${b.ball}`; })();
    this.board.set([...scoreLines(game, names), status]);
  }

  /** Command. While it is your turn the aim line shows where the ball will go (20 times a second). */
  tickView(dt) {
    if (!this.myTurn) { this.guide.visible = false; return; }
    this.guideT -= dt;
    if (this.guideT > 0) return;
    this.guideT = GUIDE_PERIOD;
    const p = this.g.player, body = p.body;
    if (this.distanceTo(body) > PLAY_REACH || !planePoint(p.eye, p.dir, this.deck.y + LANE_TOP, this.out)) { this.guide.visible = false; return; }
    toLocal(this.frame, this.out[0], this.out[1], this.local);
    const [, pv] = toLocal(this.frame, body.x, body.z, this.out), launch = launchToward(-this.laneLen, pv, this.local[0], this.local[1]);
    if (!launch) { this.guide.visible = false; return; }
    // a line from the release spot toward the aim point, as far as the pin deck's pit
    const reach = (PIT_U - launch.u) / launch.du * Math.sqrt(launch.du * launch.du + launch.dv * launch.dv), f = this.frame, start = toWorld(f, launch.u, launch.v, this.tmp);
    const wx = launch.du * f.ax - launch.dv * f.az, wz = launch.du * f.az + launch.dv * f.ax, len = Math.sqrt(wx * wx + wz * wz);
    const g = this.guide;
    g.visible = true; g.scale.x = reach;
    g.position.set(start[0] + wx / len * reach / 2, this.deck.y + LANE_TOP + GUIDE_LIFT, start[1] + wz / len * reach / 2);
    g.rotation.y = -Math.atan2(wz, wx);
  }
}
