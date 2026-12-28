/**
 * A full-size pool table while it is near the player: the same game as the small table (poolsite.js, pool.js: the same rules, balls and fixed-step physics), drawn 2 blocks to
 * the table unit, so the table is 4 blocks long and 2 wide (a cloth of 3.25 by 1.25) over a cabinet of 4 by 2 blocks (bigpoolblocks.js). The cloth, rails, pockets, spots and sights are painted on one
 * flat picture over the cabinet's top, the balls are round, and a cue shows behind the cue ball while it is your turn.
 */
import * as THREE from "three";
import {PoolSite} from "./poolsite.js";
import {Site} from "./site.js";
import {makeFrame, toWorld} from "./frame.js";
import {LENGTH, WIDTH, RAIL, BALL_R, POCKETS, HEAD, FOOT, BALL_COUNT, groupOf} from "./pool.js";
import {TABLE_K, TABLE_CELLS, TOP_HEIGHT} from "./bigpoolblocks.js";
import {ballGeometry, paintedTexture} from "./alleymeshes.js";
import {ID, FACING_STEP} from "../blocks.js";

/** Pure function. The eight cells [x, z] of the table whose corner block is at (x, z) facing `facing`: four along the long side (a quarter turn clockwise of the facing), two from the front rail back.
 *  @example bigTableCells(10, 5, 0).map(c => c.join(",")).join(" ") // "10,5 11,5 12,5 13,5 10,6 11,6 12,6 13,6"
 *  @example bigTableCells(10, 5, 1).map(c => c.join(",")).join(" ") // "10,5 10,6 10,7 10,8 9,5 9,6 9,7 9,8" */
export function bigTableCells(x, z, facing) {
  const [ax, az] = FACING_STEP[(facing + 1) % 4], [dx, dz] = FACING_STEP[(facing + 2) % 4], cells = [];
  for (let j = 0; j < TABLE_CELLS.wide; j++) for (let i = 0; i < TABLE_CELLS.long; i++) cells.push([x + i * ax + j * dx, z + i * az + j * dz]);
  return cells;
}

/** Blocks the cloth's picture floats over the cabinet's top (so the two do not fight). */
const DECAL_LIFT = 0.006;
/** Pixels per table unit of the painted top. */
const TOP_PX = 320;
/** Colours: the wood of the rails, the cushion edge, the cloth, the pocket, the sights on the rail, the spots and the line across the table. */
const WOOD = "#70462a", CUSHION = "#1e5c3c", CLOTH = "#2a8650", POCKET = "#0c0c0e", SIGHT = "#e2d6b0", SPOT = "#1c6040";
/** The cushion's width and a pocket's painted share of its reach (units), the sights along the long and the short rail, and a sight's size and a spot's size (units). */
const EDGE = 0.04, POCKET_PAINT = 0.8, SIGHTS_LONG = 8, SIGHTS_SHORT = 4, SIGHT_R = 0.014, SPOT_R = 0.012;
/** Colours of the balls by group (reds, yellows, black, cue ball), the cue's shaft and tip, its length and thickness (blocks) and how far its tip stays from the cue ball (blocks). */
const GROUP_COLOURS = [0xd23a32, 0xe8c93a, 0x1a1a1e, 0xf4f0e6], CUE_SHAFT = 0xc9a066, CUE_TIP = 0x4a7fd0, CUE_LENGTH = 1.7, CUE_THICK = 0.035, CUE_GAP = 0.12;
/** Radius of the sphere geometry that ballGeometry makes (alley.js BALL_R), to scale it to a pool ball. */
const SPHERE_R = 0.31;

/**
 * Command. Paints the top of the table: wood, the cushion, the cloth, the pockets, the sights, the head and foot spots.
 *
 * @param {CanvasRenderingContext2D} ctx @param {number} width @param {number} height - pixels for LENGTH by WIDTH units
 */
export function paintTable(ctx, width, height) {
  const sx = width / LENGTH, sy = height / WIDTH, rect = (u0, v0, u1, v1, c) => { ctx.fillStyle = c; ctx.fillRect(u0 * sx, v0 * sy, (u1 - u0) * sx, (v1 - v0) * sy); };
  rect(0, 0, LENGTH, WIDTH, WOOD);
  rect(RAIL - EDGE, RAIL - EDGE, LENGTH - RAIL + EDGE, WIDTH - RAIL + EDGE, CUSHION);
  rect(RAIL, RAIL, LENGTH - RAIL, WIDTH - RAIL, CLOTH);
  ctx.fillStyle = SIGHT;
  for (let i = 1; i < SIGHTS_LONG; i++) for (const v of [RAIL / 2, WIDTH - RAIL / 2]) { ctx.beginPath(); ctx.arc(i * LENGTH / SIGHTS_LONG * sx, v * sy, SIGHT_R * sx, 0, Math.PI * 2); ctx.fill(); }
  for (let i = 1; i < SIGHTS_SHORT; i++) for (const u of [RAIL / 2, LENGTH - RAIL / 2]) { ctx.beginPath(); ctx.arc(u * sx, i * WIDTH / SIGHTS_SHORT * sy, SIGHT_R * sx, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = SPOT;
  for (const [u, v] of [HEAD, FOOT]) { ctx.beginPath(); ctx.arc(u * sx, v * sy, SPOT_R * sx, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillRect(HEAD[0] * sx - 1, RAIL * sy, 2, (WIDTH - 2 * RAIL) * sy);
  ctx.fillStyle = POCKET;
  for (const [u, v, reach] of POCKETS) { ctx.beginPath(); ctx.arc(u * sx, v * sy, reach * POCKET_PAINT * sx, 0, Math.PI * 2); ctx.fill(); }
}

export class BigPoolSite extends PoolSite {
  /** @param {object} leisure @param {{x: number, y: number, z: number, facing: number}} anchor - the Pool Table (the corner block) */
  constructor(leisure, anchor) {
    super(leisure, anchor);
    const [ax, az] = FACING_STEP[(anchor.facing + 1) % 4], [dx, dz] = FACING_STEP[(anchor.facing + 2) % 4];
    this.k = TABLE_K; this.top = anchor.y + TOP_HEIGHT; this.lift = BALL_R * TABLE_K;
    this.frame = makeFrame(anchor.x + 0.5 - ax / 2 - dx / 2, anchor.z + 0.5 - az / 2 - dz / 2, ax, az, TABLE_K); // u along the table, v from the front rail to the back
    this.cells = bigTableCells(anchor.x, anchor.z, anchor.facing);
    this.buildLooks();
    toWorld(this.frame, LENGTH / 2, WIDTH + 0.3, this.tmp);
    this.board.place(this.tmp[0], anchor.y + 1.7, this.tmp[1]);
    this.refresh(); this.resetView();
  }

  /** Command (allocates once per table). The painted top, round balls in place of the small table's cubes, and the cue. */
  buildLooks() {
    for (const m of this.balls) { this.group.remove(m); m.geometry.dispose(); }
    const sphere = ballGeometry(), scale = BALL_R * TABLE_K / SPHERE_R, materials = GROUP_COLOURS.map(color => new THREE.MeshBasicMaterial({vertexColors: true, color}));
    this.balls = Array.from({length: BALL_COUNT}, (_, i) => { const m = new THREE.Mesh(sphere, materials[groupOf(i)]); m.scale.setScalar(scale); this.group.add(m); return m; });
    const texture = paintedTexture(LENGTH * TOP_PX, WIDTH * TOP_PX, paintTable, false), c = [[0, 0], [LENGTH, 0], [LENGTH, WIDTH], [0, WIDTH]].map(([u, v]) => { const w = toWorld(this.frame, u, v, []); return [w[0], this.top + DECAL_LIFT, w[1]]; });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.flat()), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2})));
    this.cue = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(CUE_LENGTH, CUE_THICK, CUE_THICK), new THREE.MeshBasicMaterial({color: CUE_SHAFT})), tip = new THREE.Mesh(new THREE.BoxGeometry(CUE_THICK * 2, CUE_THICK, CUE_THICK), new THREE.MeshBasicMaterial({color: CUE_TIP}));
    tip.position.x = CUE_LENGTH / 2; this.cue.add(shaft, tip); this.cue.rotation.order = "YXZ"; this.cue.visible = false; this.group.add(this.cue);
  }

  /** Command. Looks for the other five cells again (they can be added or broken); a table that is broken under a player stands them up. */
  refresh() {
    const {y} = this.anchor, cell = ID.pool_table_cell;
    this.cells = bigTableCells(this.anchor.x, this.anchor.z, this.anchor.facing);
    this.complete = this.cells.slice(1).every(([x, z]) => this.g.world.getBlock(x, y, z) === cell);
    if (!this.complete && this.seated) this.stand();
  }

  /** Query. Whether a block cell belongs to this table (the cells only once all six stand). */
  owns(x, y, z) { return y === this.anchor.y && this.cells.some(([cx, cz], i) => cx === x && cz === z && (i === 0 || this.complete)); }

  /** Command. Sits the player down, unless the table lacks cells. */
  join() {
    if (!this.complete) { this.g.say("Fill the 4 by 2 with Pool Table Cells beside this block to finish the table"); return false; }
    return Site.prototype.join.call(this);
  }

  /** Command. The aim line (the small table's) and the cue behind the cue ball along it. */
  tickView(dt) {
    super.tickView(dt);
    const g = this.guide, cue = this.cue;
    cue.visible = g.visible;
    if (!g.visible) return;
    const dirX = Math.cos(g.rotation.y), dirZ = -Math.sin(g.rotation.y), reach = g.scale.x / 2 + CUE_GAP + CUE_LENGTH / 2; // the guide's middle minus half its length is the cue ball
    cue.position.set(g.position.x - dirX * reach, g.position.y, g.position.z - dirZ * reach);
    cue.rotation.y = g.rotation.y;
  }
}
