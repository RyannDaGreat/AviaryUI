/**
 * What a dungeon shows on the surface (agents/plans/dungeons.md section 4): the entrance shrine over the stair shaft (a stepped platform and a
 * small tower in the kind's stone, each kind with its own dress) and the exit hatch over the ladder from the escape run.
 */
import {bid, SHRINE_ROOF} from "./draw.js";
import {GRID} from "./constants.js";
import {SHRINE_HALF, SHRINE_H, HATCH_H, SHRINE_STAND, APPROACH_HALF} from "./plan.js";
import {hashInts, FACINGS} from "./geometry.js";
import {kindById} from "./kinds.js";

/** Foundation under the platform (rows of rock below the ground, so a slope never shows a gap). */
const FOOTING = 6;
/** Half sizes: the shaft tower (STAIR_SIDE + walls) and the pyramid cap's base. */
const TOWER = 3, CAP = 2;
/** Obelisk height (sand) and corner post height (wind) over the platform. */
const OBELISK_H = 6, POST_H = 9;

/**
 * Pure function. Where the exit hatch stands: the middle of the exit room's cell, and its ground.
 *
 * @param {object} site
 * @returns {{x: number, z: number}}
 * @example // exitSpot(site) // {x: 1234, z: -560}
 */
export function exitSpot(site) {
  const e = site.layout.exit;
  return {x: Math.floor((e.x0 + e.x1) / 2), z: Math.floor((e.z0 + e.z1) / 2)};
}

/**
 * Pure function. The highest y the site needs in the surface band of a column at (x0, z0) (vast/index.js top): the shrine, the hatch, or 0.
 */
export function siteTop(site, x0, z0) {
  const near = (x, z, r) => x0 <= x + r && x0 + 15 >= x - r && z0 <= z + r && z0 + 15 >= z - r;
  let top = 0;
  if (near(site.x, site.z, SHRINE_HALF + SHRINE_STAND + 1)) top = site.yg + SHRINE_H; // the platform and its cut path
  const e = exitSpot(site);
  if (near(e.x, e.z, 2)) top = Math.max(top, site.high + HATCH_H);
  return top;
}

/**
 * Query (reads the world). Whether a site was built: any corner of its shrine's foundation, under the platform's edge, holds the kind's brick.
 * The main thread asks this instead of plan.js clearOfStructures, whose structure planners are too slow for it; a column not loaded yet
 * answers false, so the caller asks again later.
 *
 * @param {{getBlock: Function}} world
 * @param {object} site
 * @returns {boolean}
 * @example // shrineStands(game.world, site) // true once the shrine's columns are loaded
 */
export function shrineStands(world, site) {
  const brick = bid(`dg_${kindById(site.kind).short}_brick`), H = SHRINE_HALF;
  return [[-H, -H], [H, -H], [H, H], [-H, H]].some(([dx, dz]) => world.getBlock(site.x + dx, site.yg - 1, site.z + dz) === brick);
}

/**
 * Command. The entrance shrine's base, drawn before the stair shaft: air over the platform, a foundation, the platform with steps on every side.
 */
export function drawShrineBase(w, kind, site) {
  const {x, z, yg} = site, s = kind.short, H = SHRINE_HALF, id = role => bid(`dg_${s}_${role}`), R = H + SHRINE_STAND + 1;
  if (!w.hits([x - R, z - R, x + R, z + R])) return;
  w.fill(x - H, yg + 1, z - H, x + H, yg + SHRINE_H, z + H, 0);
  w.fill(x - H, yg - FOOTING, z - H, x + H, yg, z + H, id("brick"));
  w.fill(x - H + 1, yg + 1, z - H + 1, x + H - 1, yg + 1, z + H - 1, id("floor"));
  for (let k = -H + 1; k <= H - 1; k++) {
    w.set(x + k, yg + 1, z - H, bid(`dg_${s}_stair_s`)); w.set(x + k, yg + 1, z + H, bid(`dg_${s}_stair_n`));
    w.set(x - H, yg + 1, z + k, bid(`dg_${s}_stair_e`)); w.set(x + H, yg + 1, z + k, bid(`dg_${s}_stair_w`));
  }
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.set(x + dx * H, yg + 1, z + dz * H, id("brick")); // the step ring's corners: no notch
  drawApproach(w, kind, site);
}

/**
 * Command. The path cut out from the door to where a visit stands: open sky over it like over the platform (a hill in front is cut
 * away), a paved floor level with the ground at the platform's foot, and a foundation under it (a slope that falls away shows a causeway).
 */
function drawApproach(w, kind, site) {
  const {x, z, yg} = site, [fx, fz] = FACINGS[site.layout.entryFacing], [rx, rz] = [-fz, fx], id = role => bid(`dg_${kind.short}_${role}`);
  for (let k = SHRINE_HALF + 1; k <= SHRINE_HALF + SHRINE_STAND + 1; k++) for (let a = -APPROACH_HALF; a <= APPROACH_HALF; a++) {
    const cx = x + fx * k + rx * a, cz = z + fz * k + rz * a;
    w.fill(cx, yg + 1, cz, cx, yg + SHRINE_H, cz, 0);
    w.fill(cx, yg - FOOTING, cz, cx, yg - 1, cz, id("brick"));
    w.set(cx, yg, cz, id("floor"));
  }
}

/**
 * Command. The entrance shrine's dress, drawn after the shaft (whose walls are the tower): corner pillars, a band, lamps by the door, a
 * stepped cap, and the kind's own dress.
 */
export function drawShrine(w, kind, site) {
  const {x, z, yg} = site, s = kind.short, H = SHRINE_HALF, id = role => bid(`dg_${s}_${role}`);
  if (!w.hits([x - H - 1, z - H - 1, x + H + 1, z + H + 1])) return;
  const f = site.layout.entryFacing;
  const roof = yg + 1 + SHRINE_ROOF;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.fill(x + dx * (TOWER + 1), yg + 2, z + dz * (TOWER + 1), x + dx * (TOWER + 1), roof + 1, z + dz * (TOWER + 1), id("pillar"));
  for (let k = -TOWER; k <= TOWER; k++) for (const [ax, az] of [[k, -TOWER], [k, TOWER], [-TOWER, k], [TOWER, k]]) {
    w.set(x + ax, yg + 5, z + az, id("carved"));
    w.set(x + ax, roof, z + az, id("trim"));
  }
  for (let r = CAP, y = roof + 1; r >= 0; r--, y++) w.fill(x - r, y, z - r, x + r, y, z + r, r === 0 ? id("lamp") : id("brick"));
  const [fx, fz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], [rx, rz] = [-fz, fx];
  for (const side of [-2, 2]) w.set(x + fx * TOWER + rx * side, yg + 3, z + fz * TOWER + rz * side, id("lamp"));
  for (let k = -1; k <= 1; k++) w.set(x + fx * (TOWER + 1) + rx * k, yg + 5, z + fz * (TOWER + 1) + rz * k, id("trim"));
  dress(w, kind, site, roof);
}

/**
 * Command. The kind's own dress on the shrine: overgrowth, obelisks, bones, chimneys, tall posts, snow.
 */
function dress(w, kind, site, roof) {
  const {x, z, yg} = site, H = SHRINE_HALF, s = kind.short, h = (a, b) => hashInts(site.seed, a, b, 313);
  const corners = [[-H + 1, -H + 1], [H - 1, -H + 1], [H - 1, H - 1], [-H + 1, H - 1]];
  if (kind.id === "vine") {
    for (let dz = -TOWER - 1; dz <= TOWER + 1; dz++) for (let dx = -TOWER - 1; dx <= TOWER + 1; dx++) {
      const v = h(dx, dz) % 7;
      if (v < 3) w.set(x + dx, roof + 1 + (v === 0 ? 1 : 0), z + dz, bid("oak_leaves"));
      if ((Math.abs(dx) === TOWER + 1 || Math.abs(dz) === TOWER + 1) && v < 3) for (let y = roof; y > roof - 2 - v; y--) w.set(x + dx, y, z + dz, bid("hangvine"));
    }
    for (let dz = -H + 1; dz <= H - 1; dz++) for (let dx = -H + 1; dx <= H - 1; dx++) if (h(dx + 50, dz) % 5 === 0 && Math.max(Math.abs(dx), Math.abs(dz)) > TOWER + 1) w.set(x + dx, yg + 1, z + dz, bid("mossstone"));
  } else if (kind.id === "sand") {
    for (const [dx, dz] of corners) { w.fill(x + dx, yg + 2, z + dz, x + dx, yg + 1 + OBELISK_H, z + dz, bid(`dg_${s}_pillar`)); w.set(x + dx, yg + 2 + OBELISK_H, z + dz, bid(`dg_${s}_trim`)); }
    for (let dz = -H; dz <= H; dz++) for (let dx = -H; dx <= H; dx++) if (h(dx, dz) % 6 === 0 && Math.max(Math.abs(dx), Math.abs(dz)) > TOWER + 1) w.set(x + dx, yg + 2, z + dz, bid("sand"));
  } else if (kind.id === "crypt") {
    for (const [dx, dz] of corners) { w.set(x + dx, yg + 2, z + dz, bid(`dg_${s}_pillar`)); w.set(x + dx, yg + 3, z + dz, bid(`dg_${s}_lamp`)); }
    for (let dz = -H + 1; dz <= H - 1; dz++) for (let dx = -H + 1; dx <= H - 1; dx++) if (h(dx, dz) % 9 === 0 && Math.max(Math.abs(dx), Math.abs(dz)) > TOWER + 1) w.set(x + dx, yg + 2, z + dz, bid(h(dz, dx) % 2 ? "dg_bones" : "dg_skull"));
  } else if (kind.id === "anvil") {
    for (const [dx, dz] of [[-2, -2], [2, 2]]) w.fill(x + dx, roof + 1, z + dz, x + dx, roof + 5, z + dz, bid(`dg_${s}_brick`));
    const [fx, fz] = FACINGS[site.layout.entryFacing], door = (ax, az) => ax === fx * TOWER && az === fz * TOWER; // the band runs at door height: not across it
    for (let k = -TOWER; k <= TOWER; k++) for (const [ax, az] of [[k, -TOWER], [k, TOWER], [-TOWER, k], [TOWER, k]]) if (!door(ax, az)) w.set(x + ax, yg + 3, z + az, bid(`dg_${s}_trim`));
  } else if (kind.id === "wind") {
    for (const [dx, dz] of corners) { w.fill(x + dx, yg + 2, z + dz, x + dx, yg + 1 + POST_H, z + dz, bid(`dg_${s}_pillar`)); w.set(x + dx, yg + 2 + POST_H, z + dz, bid(`dg_${s}_lamp`)); }
  } else if (kind.id === "frost") {
    for (let dz = -TOWER - 1; dz <= TOWER + 1; dz++) for (let dx = -TOWER - 1; dx <= TOWER + 1; dx++) if (h(dx, dz) % 3) w.set(x + dx, roof + 1 + (Math.max(Math.abs(dx), Math.abs(dz)) <= CAP ? CAP + 1 - Math.max(Math.abs(dx), Math.abs(dz)) : 0), z + dz, bid("snow"));
    for (const [dx, dz] of corners) w.fill(x + dx, yg + 2, z + dz, x + dx, yg + 4, z + dz, bid("ice"));
  }
}

/**
 * Command. The exit hatch over the ladder: a low ring of wall round the shaft's top with a gap to climb out by, corner posts and a lamp.
 */
export function drawHatch(w, kind, site, gen) {
  const {x, z} = exitSpot(site), s = kind.short;
  if (!w.hits([x - 2, z - 2, x + 2, z + 2])) return;
  const g = gen.surfaceY(x, z);
  w.fill(x - 1, g + 1, z - 1, x + 1, g + 2, z + 1, bid(`dg_${s}_brick`));
  const f = site.layout.exit.facing, [bx, bz] = [[0, 1], [-1, 0], [0, -1], [1, 0]][f]; // the ladder hangs on the front wall; climb out at the back
  w.fill(x, g + 1, z, x, g + 2, z, bid(`ladder_${"nesw"[f]}`));
  w.fill(x + bx, g + 1, z + bz, x + bx, g + 2, z + bz, 0);
  for (const [dx, dz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) w.fill(x + dx, g + 1, z + dz, x + dx, g + 3, z + dz, bid(`dg_${s}_pillar`));
  w.set(x - 2, g + 4, z - 2, bid(`dg_${s}_lamp`));
}

export {GRID};
