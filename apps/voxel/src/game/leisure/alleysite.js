/**
 * A full-size bowling lane while it is near the player (alley.js): the lane is plain blocks laid out by leisure/hall.js (or by a player) with a Pinsetter in the middle
 * of the pit; around it this draws the painted boards, ten voxel pins on the pin deck, the pinsetter hood with its sweep bar, the masking unit, an overhead score
 * screen, the ball, and the ball's way back on the ball return. Nothing is allocated per frame: the pins, the ball and the bar only have their positions set.
 *
 * How it is played (leisure/alleyhand.js drives the player's side): take a ball (right click a rack or the ball return), stand on the approach, hold the right
 * button to throw harder, turn while holding to curve the ball, let go to throw. The shot (five numbers, alley.js) goes to the other players; every machine rolls it
 * with the same fixed-step simulation. After the roll the pinsetter sweeps and sets the pins and the ball rides the return back to its hood.
 */
import * as THREE from "three";
import {Site} from "./site.js";
import {newMatch, seat as seatAt} from "./match.js";
import {makeFrame, toLocal, toWorld} from "./frame.js";
import {
  SPOTS, BALLS, BALL_R, PIN_H, PIN_R, PIT_U, HEAD_U, ANCHOR_U, LANE_HALF, ALLEY_STEP, makeAlley, stepAlley, alleySettled, previewBall, patronShot,
} from "./alley.js";
import {PIN, BALL, PIN_COUNT, newGame, applyRoll, standingAfter, freshRack, resultLine, scoreGame} from "./bowling.js";
import {pinGeometry, ballGeometry, holesGeometry, boxesGeometry, paintedTexture, LANE_PX} from "./alleymeshes.js";
import {paintScreen, SCREEN_W, SCREEN_H} from "./alleyscreen.js";
import {LANE_STYLES, styleOfFloor, BANNER_PX, BANNER_BLOCKS} from "./lanestyle.js";
import {FACING_STEP, blocks} from "../blocks.js";

/** Blocks from the pinsetter block's floor to the lane's surface: the pit is one block lower than the boards, and the block under the boards is one thick. */
export const SURFACE_ABOVE_ANCHOR = 2;
/** The approach: blocks behind the foul line a player can throw from, and the half width across it (the lane and its two gutters, and a block more each side). */
export const APPROACH_LEN = 8, APPROACH_HALF = 3.5;
/** Blocks from the foul line to the ball return's hood, and from the lane's middle to the middle of the divider the return runs along (a gutter and a half). */
const HOOD_U = -0.5, DIVIDER_V = 3;
/** Heights above the boards (blocks): the top of the divider that the ball rides on, and how far a ball sits from the hood's middle toward its own lane. */
const DIVIDER_TOP = 0.5, DOCK_OFFSET = 0.33;
/** Blocks per second the ball rides back on the return, and the seconds it waits in the pit before it comes up. */
const RETURN_SPEED = 6, RETURN_WAIT = 0.8;
/** The pinsetter sweep after a roll (seconds in all): the bar comes down, sweeps the deck and goes up; standing pins are lifted and set down again. */
const SWEEP_S = 1.8, BAR_DOWN_S = 0.3, BAR_SWEEP_END_S = 1.0, BAR_UP_END_S = 1.3, LIFT = 1.5, SET_FROM_S = 1.3;
/** Seconds a pin takes to tip over, and the height of the sweep bar when it is up. */
const FALL_S = 0.3, BAR_HOME = 2.1;
/** Where the overhead screen hangs: blocks from the foul line, the height of its bottom edge, its width and height. */
const SCREEN = {u: 8, bottom: 4.4, width: 5, height: SCREEN_H / SCREEN_W * 5};
/** The masking unit: bottom edge and height above the boards, and its width. */
const MASK = {bottom: 2.2, height: 4, width: 5.2};
/** The banner of the lane's style over the approach: blocks behind the foul line, and the height of its bottom edge above the boards. */
const BANNER = {u: -1.2, bottom: 4};
/** Blocks in front of the foul line where the floor block that tells the lane's style is read (the middle board). */
const STYLE_U = 1;
/** The aim line: how many cubes mark the path (the longest path is the lane's length over the preview step), their size, and the seconds between points of the preview. */
const GUIDE_DOTS = 64, GUIDE_SIZE = 0.16, GUIDE_STEP = 0.05;
/** Patrons (a lane the hall marks, hall.js): the seconds before the first throw and between throws, how long a ball stays in the return before the patron takes it, the pairs of names. */
const PATRON_FIRST_S = 2, PATRON_GAP_S = 4, PATRON_GAP_RANGE_S = 8, PATRON_TAKE_S = 2.5;
const PATRON_NAMES = [["Pip", "Dot"], ["Moss", "Wren"], ["Juno", "Ash"], ["Bea", "Rook"], ["Tam", "Fern"]];
/** Seconds between the rumbles of a ball on the boards, its volume and its pitch. */
const RUMBLE_EVERY_S = 0.45, RUMBLE_VOLUME = 0.4, RUMBLE_PITCH = 0.6;
/** Colours of the hood and its stripe, the sweep bar, the screen's frame, and the aim cubes. */
const HOOD = [0.28, 0.3, 0.38], STRIPE = [0.95, 0.78, 0.2], BAR = [0.75, 0.2, 0.18], FRAME = [0.12, 0.12, 0.16], GUIDE_COLOUR = 0xfff0a8;

/** Pure function. Smooth 0 to 1 over [a, b]. @example smooth(0.5, 0, 1) // 0.5 */
const smooth = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

export class AlleySite extends Site {
  /** @param {object} leisure @param {{x: number, y: number, z: number, facing: number}} anchor - the Pinsetter block */
  constructor(leisure, anchor) {
    super(leisure, "alley", anchor, newGame);
    this.label = "lane"; this.step = ALLEY_STEP;
    const [fx, fz] = FACING_STEP[anchor.facing];
    this.front = [fx, fz]; this.surface = anchor.y + SURFACE_ABOVE_ANCHOR;
    this.frame = makeFrame(anchor.x + 0.5 + fx * ANCHOR_U, anchor.z + 0.5 + fz * ANCHOR_U, -fx, -fz); // u from the foul line toward the pit
    this.out = [0, 0]; this.tmp = [0, 0]; this.local = [0, 0];
    this.hood = null; this.dock = -1; this.ret = null; this.sweep = null; this.flash = null; this.guideShot = null; this.guideT = 0;
    this.fallAt = new Float64Array(PIN_COUNT).fill(-1); this.heading = new Float64Array(PIN_COUNT); this.lastU = 0; this.lastV = 0;
    const pair = PATRON_NAMES[Math.abs(anchor.x + anchor.z) % PATRON_NAMES.length];
    this.patron = leisure.patronLanes?.has(this.key) ? {wait: PATRON_FIRST_S + Math.random() * PATRON_GAP_RANGE_S, take: 0, names: pair} : null; // somebody is bowling here until the player sits down
    this.styleKey = this.readStyle(); this.style = LANE_STYLES[this.styleKey]; this.jammed = false;
    this.buildFixtures(); this.buildMovers();
    this.restore(leisure.lanes.get(this.key));
    this.refresh(); this.resetView();
  }

  /* ---------------- meshes ---------------- */

  /** Command. World [x, y, z] of a lane point: u along the lane, v across, `up` above the boards. Writes and returns `out`. */
  point(u, v, up, out) { toWorld(this.frame, u, v, this.tmp); out[0] = this.tmp[0]; out[1] = this.surface + up; out[2] = this.tmp[1]; return out; }

  /**
   * Command (allocates). A flat picture on a vertical plane across the lane at `u` (facing the approach): v from -half to +half, `bottom` to `bottom + height` above the boards.
   * DoubleSide, so the winding does not matter.
   */
  wallPicture(texture, u, half, bottom, height) {
    const c = [[-half, bottom], [half, bottom], [half, bottom + height], [-half, bottom + height]].map(([v, up]) => this.point(u, v, up, [0, 0, 0]));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.flat()), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide}));
    this.group.add(mesh); return mesh;
  }

  /** Query. The key of the lane's style (lanestyle.js), from the block the middle board is laid with. */
  readStyle() {
    toWorld(this.frame, STYLE_U, 0, this.out);
    return styleOfFloor(blocks[this.g.world.getBlock(Math.floor(this.out[0]), this.surface - 1, Math.floor(this.out[1]))]?.key);
  }

  /** Command. The lane was laid with another block (a player rebuilt it): the pictures are painted again in the new style. */
  restyle(key) {
    this.styleKey = key; this.style = LANE_STYLES[key]; this.bumpers = this.style.bumpers;
    const redo = (tex, paint) => { const c = tex.image; paint(c.getContext("2d"), c.width, c.height); tex.needsUpdate = true; };
    redo(this.laneTex, this.style.paintLane); redo(this.maskTex, this.style.paintMask); redo(this.bannerTex, this.style.paintBanner);
    this.pinMaterial.color.setHex(this.style.pinTint ?? 0xffffff);
    this.refreshBoard();
  }

  /** Command (allocates once per lane). The parts that never move: painted boards, hood, masking unit, the banner, the overhead screen and its frame. */
  buildFixtures() {
    const px = LANE_PX, st = this.style, laneTex = this.laneTex = paintedTexture(Math.round(2 * LANE_HALF * px), Math.round(PIT_U * px), st.paintLane, true);
    this.bumpers = st.bumpers;
    const c = [[0, -LANE_HALF], [0, LANE_HALF], [PIT_U, LANE_HALF], [PIT_U, -LANE_HALF]].map(([u, v]) => this.point(u, v, 0.02, [0, 0, 0]));
    const lane = new THREE.BufferGeometry();
    lane.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.flat()), 3));
    lane.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); // uv y 1 is the canvas top: the pit end
    lane.setIndex([0, 1, 2, 0, 2, 3]);
    const boards = new THREE.Mesh(lane, new THREE.MeshBasicMaterial({map: laneTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
    this.group.add(boards);
    this.maskTex = paintedTexture(512, 410, st.paintMask, false);
    this.wallPicture(this.maskTex, PIT_U + 0.97, MASK.width / 2, MASK.bottom, MASK.height);
    this.bannerTex = paintedTexture(BANNER_PX.w, BANNER_PX.h, st.paintBanner, false);
    this.wallPicture(this.bannerTex, BANNER.u, BANNER_BLOCKS.w / 2, BANNER.bottom, BANNER_BLOCKS.h);
    this.screenTex = paintedTexture(SCREEN_W, SCREEN_H, () => {}, false);
    this.screenCtx = this.screenTex.image.getContext("2d");
    this.wallPicture(this.screenTex, SCREEN.u, SCREEN.width / 2, SCREEN.bottom, SCREEN.height);
    // the hood over the pin deck and the frame of the screen: lane-local boxes turned into world boxes
    const box = (u0, u1, v0, v1, y0, y1, rgb) => {
      const a = this.point(u0, v0, y0, [0, 0, 0]), b = this.point(u1, v1, y1, [0, 0, 0]);
      return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), rgb];
    };
    const half = SCREEN.width / 2 + 0.15;
    const parts = [
      box(HEAD_U - 0.8, PIT_U + 0.95, -2.6, 2.6, 2.4, 3.4, HOOD), box(HEAD_U - 0.9, HEAD_U - 0.8, -2.6, 2.6, 2.4, 2.7, STRIPE),
      box(SCREEN.u + 0.05, SCREEN.u + 0.25, -half, half, SCREEN.bottom - 0.15, SCREEN.bottom + SCREEN.height + 0.15, FRAME),
    ];
    this.group.add(new THREE.Mesh(boxesGeometry(parts), new THREE.MeshBasicMaterial({vertexColors: true})));
  }

  /** Command (allocates once per lane). The parts that move: pins, ball and its holes, the returning ball, the sweep bar, the aim cubes. */
  buildMovers() {
    const pins = pinGeometry(), pinMaterial = this.pinMaterial = new THREE.MeshBasicMaterial({vertexColors: true, color: this.style.pinTint ?? 0xffffff});
    this.pins = SPOTS.map(() => { const m = new THREE.Mesh(pins, pinMaterial); m.rotation.order = "YXZ"; this.group.add(m); return m; });
    const sphere = ballGeometry(), holes = holesGeometry(), holeMaterial = new THREE.MeshBasicMaterial({vertexColors: true});
    const ball = () => {
      const pivot = new THREE.Group(), body = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})), spin = new THREE.Mesh(holes, holeMaterial);
      pivot.add(body, spin); pivot.visible = false; this.group.add(pivot);
      return {pivot, body, spin};
    };
    this.ball = ball(); this.back = ball();
    const bar = boxesGeometry([[-LANE_HALF - 0.1, 0, -0.1, LANE_HALF + 0.1, 0.25, 0.1, BAR]]);
    this.bar = new THREE.Mesh(bar, new THREE.MeshBasicMaterial({vertexColors: true})); this.bar.visible = false; this.group.add(this.bar);
    const dot = new THREE.BoxGeometry(GUIDE_SIZE, GUIDE_SIZE, GUIDE_SIZE);
    this.guide = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({color: GUIDE_COLOUR}), GUIDE_DOTS);
    this.guide.count = 0; this.guide.frustumCulled = false; this.group.add(this.guide);
    this.path = new Float64Array(GUIDE_DOTS * 2); this.matrix = new THREE.Matrix4();
  }

  /* ---------------- the lane in the world ---------------- */

  /** Command. Looks again for the ball return beside the approach (it can be added or broken); called every time the scan passes the pinsetter. */
  refresh() {
    const style = this.readStyle();
    if (style !== this.styleKey) this.restyle(style);
    this.hood = null;
    for (const side of [1, -1]) {
      toWorld(this.frame, HOOD_U, side * DIVIDER_V, this.out);
      const x = Math.floor(this.out[0]), z = Math.floor(this.out[1]);
      if (blocks[this.g.world.getBlock(x, this.surface, z)]?.bowl === "return") this.hood = {x, y: this.surface, z, side};
    }
    if (!this.hood) this.dock = -1;
  }

  /** Query. Whether a block cell is the ball return of this lane (the only thing of the lane a right click takes something from). */
  isHood(x, y, z) { return !!this.hood && x === this.hood.x && y === this.hood.y && z === this.hood.z; }

  /** Query. The lane cell a click can sit you down at: the boards and the approach in front of them. */
  owns(x, y, z) {
    if (y < this.surface - 2 || y > this.surface + 1) return false;
    toLocal(this.frame, x + 0.5, z + 0.5, this.local);
    return this.local[0] > -APPROACH_LEN && this.local[0] < PIT_U && Math.abs(this.local[1]) < APPROACH_HALF;
  }

  /** Query. Blocks from a body to the middle of the foul line. */
  distanceTo(body) { toWorld(this.frame, 0, 0, this.out); return Math.sqrt((body.x - this.out[0]) ** 2 + (body.z - this.out[1]) ** 2); }

  /** Query. Where a body stands on the lane: [u, v], and whether that is the approach (behind the foul line and not past the gutters), where a ball can be thrown from. Allocates. */
  placeOf(body) {
    const [u, v] = toLocal(this.frame, body.x, body.z, []);
    return {u, v, onApproach: u > -APPROACH_LEN && u < 1 && Math.abs(v) < APPROACH_HALF};
  }

  /* ---------------- the player's side ---------------- */

  /** Command. Sits the player down quietly (a throw does it). Returns whether the player has a seat. */
  seat() { return this.seated || this.join(); }

  /** Command. A right click by a seated player is never a throw (the hand throws, leisure/alleyhand.js). */
  click() { return false; }

  /** Command. The player sits down: any patrons leave the lane first, so the game starts fresh and is the player's. */
  join() {
    if (this.patron) { this.patron = null; this.match = null; this.run = null; this.overAt = null; }
    return super.join();
  }

  /** Command. Patrons are not players on the network: nobody is checked for having left. */
  watch() { if (!this.patron) super.watch(); }

  /** Command. The player sat down: nothing is said, the picture hints show what to do. */
  joined() {}

  /**
   * Command. Throws: the shot is sent to the other players and starts here. Returns false when it is not this player's turn or the lane is busy.
   *
   * @param {number[]} shot - alley.js makeShot
   */
  throwBall(shot) {
    if (this.jammed) { this.g.say("Out of order: the mechanic is fixing the pinsetter"); return false; }
    if (!this.seat()) return false;
    if (!this.myTurn) { this.g.say(this.run ? "The ball is still rolling" : `Wait for ${this.names()[this.match.game.turn]}`); return false; }
    this.shoot(shot);
    return true;
  }

  /** Command. Takes the ball waiting in the return. Returns its number of BALLS, or -1 when there is none. */
  takeDocked() { const b = this.dock; this.dock = -1; this.drawDock(); return b; }

  /** Command. Shows (or hides) the aim cubes of a shot the player is about to throw, or clears them with null. Updated by the hand, about 20 times a second. */
  showGuide(shot) {
    this.guideShot = shot;
    if (!shot) { this.guide.count = 0; return; }
    const n = previewBall(shot, GUIDE_STEP, this.path, this.bumpers), m = this.matrix;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = this.point(this.path[2 * i], this.path[2 * i + 1], (this.path[2 * i + 1] > LANE_HALF || this.path[2 * i + 1] < -LANE_HALF ? -1 : 0) + GUIDE_SIZE / 2 + 0.03, [0, 0, 0]);
      m.makeTranslation(x, y, z); this.guide.setMatrixAt(i, m);
    }
    this.guide.count = n; this.guide.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- a roll ---------------- */

  /** Command. Starts a roll from its shot numbers. */
  begin(s) {
    const turn = this.match.game.turn;
    this.sweep = null; this.flash = null; this.guide.count = 0; this.bar.visible = false;
    this.run = {sim: makeAlley(this.match.game.standing, s, this.bumpers), ball: s[4], hit: false, gutter: false, player: turn, rumbleAt: 0};
    this.acc = 0; this.lastU = 0; this.lastV = s[0]; this.fallAt.fill(-1);
    this.ball.body.material.color.setHex(BALLS[s[4]].colour);
    this.ball.pivot.visible = true; this.ball.spin.rotation.x = 0;
    this.refreshBoard();
    this.g.sound("pickup", ...this.at(0, s[0], 0.3), {volume: 0.5});
  }

  /** Command. One fixed step, and the sounds of the first pin hit and of the gutter. */
  tick() {
    const {sim} = this.run;
    stepAlley(sim, ALLEY_STEP);
    if (sim.ball === BALL.rolling && sim.time - this.run.rumbleAt >= RUMBLE_EVERY_S) { this.run.rumbleAt = sim.time; this.g.sound("step_wood", ...this.at(sim.x[0], sim.z[0], 0.1), {volume: RUMBLE_VOLUME, pitch: RUMBLE_PITCH}); }
    if (sim.hit && !this.run.hit) { this.run.hit = true; this.g.sound("impact_stone", ...this.at(sim.x[sim.hit], sim.z[sim.hit], 0.2), {volume: 0.9}); }
    if (sim.ball === BALL.gutter && !this.run.gutter) { this.run.gutter = true; this.g.sound("bounce", ...this.at(sim.x[0], sim.z[0], -0.5), {volume: 0.5}); }
  }

  /** Query. Whether the roll has come to rest. */
  isDone() { return alleySettled(this.run.sim); }

  /** Query. World [x, y, z] of a lane spot, `up` blocks above the boards. Allocates (used for sounds on events only). */
  at(u, v, up) { return this.point(u, v, up, [0, 0, 0]); }

  /** Command. Puts the pins and the ball where the roll has them; pins tip over as they are hit. */
  draw() {
    const {sim} = this.run, f = this.frame, out = this.out;
    for (let i = 0; i < PIN_COUNT; i++) {
      const mesh = this.pins[i], mode = sim.mode[i + 1];
      mesh.visible = mode === PIN.standing || mode === PIN.knocked;
      if (!mesh.visible) continue;
      toWorld(f, sim.x[i + 1], sim.z[i + 1], out);
      if (mode === PIN.knocked) {
        if (this.fallAt[i] < 0) this.fallAt[i] = sim.time;
        const tilt = smooth(sim.time, this.fallAt[i], this.fallAt[i] + FALL_S) * Math.PI / 2;
        const wx = sim.vx[i + 1] * f.ax - sim.vz[i + 1] * f.az, wz = sim.vx[i + 1] * f.az + sim.vz[i + 1] * f.ax;
        if (wx !== 0 || wz !== 0) this.heading[i] = Math.atan2(wx, wz);
        mesh.rotation.set(tilt, this.heading[i], 0);
        mesh.position.set(out[0], this.surface + Math.cos(tilt) * PIN_H / 2 + Math.sin(tilt) * PIN_R, out[1]);
      } else mesh.position.set(out[0], this.surface + PIN_H / 2, out[1]);
    }
    const b = this.ball, visible = sim.ball !== BALL.gone;
    b.pivot.visible = visible;
    if (!visible) return;
    toWorld(f, sim.x[0], sim.z[0], out);
    const moved = Math.sqrt((sim.x[0] - this.lastU) ** 2 + (sim.z[0] - this.lastV) ** 2);
    this.lastU = sim.x[0]; this.lastV = sim.z[0];
    b.pivot.position.set(out[0], this.surface + (sim.ball === BALL.gutter ? -1 : 0) + BALL_R, out[1]);
    b.spin.rotation.y = Math.atan2(sim.vx[0] * f.ax - sim.vz[0] * f.az, sim.vx[0] * f.az + sim.vz[0] * f.ax);
    b.spin.rotation.x = (b.spin.rotation.x + moved / BALL_R) % (Math.PI * 2); // it turns as far as it rolls
  }

  /** Command. The roll is over: the rules run, the pinsetter sweeps, the ball starts back on the return. */
  finish() {
    const {sim, player, ball} = this.run, game = this.match.game, kept = standingAfter(sim);
    this.run = null; this.ball.pivot.visible = false;
    const next = applyRoll(game, kept);
    this.match.game = next; this.match.shot++;
    const names = this.names(), last = next.last;
    this.flash = last.text === "Strike!" ? "X" : last.text === "Spare!" ? "/" : last.knocked === 0 ? "-" : null;
    this.g.sound(last.text === "Strike!" ? "level" : "impact_stone", ...this.at(HEAD_U, 0, 0.3), {volume: 0.7});
    let say = `${names[player]}: ${last.text}`;
    if (next.over) say += `. Game over: ${resultLine(next, names)}`;
    else if (next.turn !== player) say += `. ${names[next.turn]} to roll`;
    if (!this.patron) this.g.say(say);
    if (next.over && !this.patron) this.L.gameOver?.(this, this.match.players.map((p, i) => ({mine: p.id === this.me.id, score: scoreGame(next.rolls[i]).total})));
    this.sweep = {t: 0, kept, fresh: next.standing.every(Boolean)};
    this.sendBallBack(ball);
    this.refreshBoard();
  }

  /** Command. The ball goes into the pit; a moment later it rides the return to the hood. With no hood it goes back to the thrower's hands. */
  sendBallBack(ball) {
    if (this.hood) this.ret = {ball, t: -RETURN_WAIT};
    else this.L.giveBall?.(ball);
  }

  /* ---------------- looks ---------------- */

  /** Command. Shows the pins standing as the game has them, and no ball in flight. */
  resetView() {
    const standing = this.match?.game.standing ?? freshRack();
    SPOTS.forEach(([u, v], i) => {
      const mesh = this.pins[i];
      mesh.visible = standing[i]; mesh.rotation.set(0, 0, 0);
      toWorld(this.frame, u, v, this.out);
      mesh.position.set(this.out[0], this.surface + PIN_H / 2, this.out[1]);
    });
    this.ball.pivot.visible = false; this.guide.count = 0; this.sweep = null; this.bar.visible = false;
    this.refreshBoard();
  }

  /** Command. The score screen shows the game while someone sits at the lane, and an empty screen's title otherwise. */
  refreshBoard() {
    const game = this.match?.game ?? newGame(1), names = this.match?.players.length ? this.names() : ["You"];
    paintScreen(this.screenCtx, {game, names, flash: this.flash, over: game.over ? resultLine(game, names) : null, ink: this.style.ink, notice: this.jammed ? "OUT OF ORDER" : null});
    this.screenTex.needsUpdate = true;
  }

  /** Command. Puts the ball that waits in the return into its cradle, or hides it. */
  drawDock() {
    const b = this.back;
    if (this.dock < 0 || !this.hood) { if (!this.ret) b.pivot.visible = false; return; }
    this.placeBack(HOOD_U, 0);
    b.body.material.color.setHex(BALLS[this.dock].colour); b.pivot.visible = true;
  }

  /** Command. Puts the returning ball at `u` on the divider, heading along the lane, with its holes turned by `roll` radians. */
  placeBack(u, roll) {
    const side = this.hood.side, v = side * DIVIDER_V - side * DOCK_OFFSET;
    toWorld(this.frame, u, v, this.out);
    this.back.pivot.position.set(this.out[0], this.surface + DIVIDER_TOP + BALL_R, this.out[1]);
    this.back.spin.rotation.set(roll, Math.atan2(-this.frame.ax, -this.frame.az), 0);
  }

  /** Command. Every frame: the sweep, the return, and the dock; the roll itself is `draw`. */
  tickView(dt) {
    const jammed = this.L.jammed.has(this.key);
    if (jammed !== this.jammed) { this.jammed = jammed; this.refreshBoard(); }
    if (this.patron && !this.jammed) this.patronStep(dt);
    if (this.ret) this.rideBack(dt);
    if (this.sweep) this.sweepStep(dt);
  }

  /**
   * Command. A patron bowls: when the lane is quiet, after a pause, the pair of patrons start a game if there is none (or the last one is over), and throw a random shot; the ball
   * they take from the return is not shown. It is the real roll (the same pins, rules and screen), on this machine only: it is never sent to other players.
   */
  patronStep(dt) {
    const p = this.patron;
    if (this.run || this.overAt !== null || this.sweep || this.ret) return;
    if (this.dock >= 0 && (p.take += dt) >= PATRON_TAKE_S) { p.take = 0; this.takeDocked(); }
    if ((p.wait -= dt) > 0) return;
    p.wait = PATRON_GAP_S + Math.random() * PATRON_GAP_RANGE_S;
    if (!this.match?.players.length || this.match.game.over) {
      this.match = p.names.reduce((m, name, i) => seatAt(m, {id: `patron_${i}`, name}, newGame).match, newMatch("alley", this.key, newGame));
      this.reset();
    }
    this.begin(patronShot(Math.random));
  }

  /** Command. The ball rides the return from the pit to the hood, then waits in the cradle. */
  rideBack(dt) {
    const r = this.ret, b = this.back;
    r.t += dt;
    if (r.t < 0) return;
    const start = PIT_U + 0.5, u = start - r.t * RETURN_SPEED;
    b.body.material.color.setHex(BALLS[r.ball].colour);
    if (u <= HOOD_U) { this.dock = r.ball; this.ret = null; this.drawDock(); return; }
    b.pivot.visible = true; this.placeBack(u, (r.t * RETURN_SPEED / BALL_R) % (Math.PI * 2));
  }

  /** Command. The pinsetter sweep: the bar comes down, sweeps the deck and goes up; pins that stand are lifted out of the way and set down again, and a fresh rack comes down from the hood. */
  sweepStep(dt) {
    const s = this.sweep; s.t += dt;
    const lift = (1 - smooth(s.t, SET_FROM_S, SWEEP_S)) * LIFT * smooth(s.t, 0, BAR_DOWN_S), barU = HEAD_U - 1 + smooth(s.t, BAR_DOWN_S, BAR_SWEEP_END_S) * 4.5;
    const down = smooth(s.t, 0, BAR_DOWN_S) - smooth(s.t, BAR_SWEEP_END_S, BAR_UP_END_S);
    this.bar.visible = s.t < BAR_UP_END_S;
    toWorld(this.frame, barU, 0, this.out);
    this.bar.position.set(this.out[0], this.surface + BAR_HOME - down * (BAR_HOME - 0.1), this.out[1]);
    this.bar.rotation.y = Math.atan2(this.frame.ax, this.frame.az) + Math.PI / 2;
    if (s.t >= SWEEP_S) { this.resetView(); return; }
    const fresh = s.fresh && s.t >= SET_FROM_S;
    this.pins.forEach((mesh, i) => {
      if (!s.kept[i] && !fresh) { mesh.visible = mesh.visible && s.t < BAR_DOWN_S + 0.3; return; }
      mesh.visible = true; mesh.rotation.set(0, 0, 0);
      toWorld(this.frame, SPOTS[i][0], SPOTS[i][1], this.out);
      mesh.position.set(this.out[0], this.surface + PIN_H / 2 + (fresh ? (1 - smooth(s.t, SET_FROM_S, SWEEP_S)) * LIFT : lift), this.out[1]);
    });
  }

  /**
   * Query. What the lane keeps when the player walks away or saves: the patrons' game (who is bowling and the scores so far). Plain data (JSON).
   * @returns {{patron: boolean, match: object|null}}
   */
  keep() { return {patron: !!this.patron, match: this.patron ? this.match : null}; }

  /** Command. Takes up what `keep` gave (a lane that was near before, or a saved world): the patrons carry on with their game and the pins stand as they were. */
  restore(rec) {
    if (!rec?.patron || !rec.match || !this.patron) return;
    this.match = rec.match; this.patron.names = rec.match.players.map(p => p.name);
    this.resetView();
  }

  /** Command. Frees the meshes and the textures; the lane's game is kept in the Leisure manager. */
  dispose() {
    this.L.lanes.set(this.key, this.keep());
    this.group.traverse(o => o.material?.map?.dispose());
    super.dispose();
  }
}

