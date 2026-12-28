/**
 * Where the Survey's finds stand in a level. Sites are chosen from the cells a player can walk to from the arrival (novelty.js `explore`, on the level as the plain
 * generator makes it), so every one of them can be reached on foot. Each level gets: a REEL box (a chest and the level's note), an OUTPOST (a safe room: a chest, a lamp,
 * a sofa) and a SCRAP (a stray note about the way out); the Yellow Rooms also get the Way Out DOOR. A site is a pure function of (level, seed).
 */
import {B} from "../frame.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {explore, REACH} from "../novelty.js";
import {reelNote, scrapNote} from "./story.js";

/** A site is no nearer than this to the arrival (the first room is for looking round) nor to another site (blocks). */
export const MIN_FROM_ARRIVAL = 20, SITE_GAP = 14;
/** Free rows over a site's floor cell, and the radius of the free patch round it (3 x 3: no site can close a way). */
const ROWS = 2, RADIUS = 1;
/** The kinds in the order they are placed: each picks a cell by its own hash. */
export const KINDS_OF = {yellowrooms: ["reel", "outpost", "scrap", "door"], chasm: ["reel", "outpost", "scrap"], hotel: ["reel", "outpost", "scrap"], utility: ["reel", "outpost", "scrap"], stacks: ["reel", "outpost", "scrap"]};
/** What each kind stands of: [dx, dz, block key] round the site's centre cell (all inside the free 3 x 3). */
export const LAYOUT = {
  reel: [[0, 0, "vault_chest"], [1, 0, "story_note"], [-1, 0, "lamp_floor_white"]],
  outpost: [[0, 0, "vault_chest"], [1, 0, "lamp_floor_white"], [-1, 0, "sofa_gray"], [-1, 1, "trash_bin"]],
  scrap: [[0, 0, "story_note"], [0, 1, "chair_office_black"], [1, 1, "lamp_floor_white"]],
  door: [[0, 0, "lim_survey_door"], [-1, 0, "lamp_floor_white"], [1, 0, "lamp_floor_white"]],
};
/** The loot table of a kind's chest. */
export const TABLE_OF = {reel: "backrooms_reel", outpost: "backrooms_outpost"};

const h = (seed, a, b, salt) => rand01(hash3(seed ^ salt, a, salt, b));

/**
 * Query. The sites of a level.
 *
 * @param {string} levelId
 * @param {(cx: number, cz: number) => {blocks: Uint16Array}} column - the plain level's column function
 * @param {number} seed - integer seed of the home world
 * @param {number[]} spawn - [x, y, z] of the arrival
 * @returns {{kind: string, x: number, y: number, z: number}[]} y: the standing height of the centre cell
 */
export function planSites(levelId, column, seed, spawn) {
  const cols = new Map();
  const blockAt = (x, y, z) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = cx + "," + cz;
    if (!cols.has(k)) cols.set(k, column(cx, cz).blocks);
    const c = cols.get(k);
    return y < 0 || y >= c.length / (CS * CS) ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
  };
  const free = (x, y, z) => { for (let dz = -RADIUS; dz <= RADIUS; dz++) for (let dx = -RADIUS; dx <= RADIUS; dx++) for (let r = 0; r < ROWS; r++) if (blockAt(x + dx, y + r, z + dz) !== 0) return false; return true; };
  const [sx, sy, sz] = spawn, cells = explore(blockAt, {x: Math.floor(sx), y: Math.floor(sy), z: Math.floor(sz)});
  const near = cells.filter(c => Math.hypot(c.x - sx, c.z - sz) >= MIN_FROM_ARRIVAL && Math.hypot(c.x - sx, c.z - sz) <= REACH - 2 && free(c.x, c.y, c.z));
  const sites = [];
  (KINDS_OF[levelId] ?? []).forEach((kind, i) => {
    for (let t = 0; t < near.length; t++) {
      const c = near[(Math.floor(h(seed, i, t, 9100 + i) * near.length) + t) % near.length];
      if (sites.every(s => Math.hypot(s.x - c.x, s.z - c.z) >= SITE_GAP)) { sites.push({kind, x: c.x, y: c.y, z: c.z}); return; }
    }
    throw new Error(`survey: no free cell for the ${kind} of ${levelId} (${near.length} candidates)`);
  });
  return sites;
}

/**
 * Pure function. The blocks of a site as [x, y, z, block key] list.
 * @example siteBlocks({kind: "scrap", x: 10, y: 41, z: 20}).map(b => b.join(",")).join(" ") // "10,41,20,story_note 10,41,21,chair_office_black 11,41,21,lamp_floor_white"
 */
export function siteBlocks(site) {
  const out = LAYOUT[site.kind].map(([dx, dz, key]) => [site.x + dx, site.y, site.z + dz, key]);
  if (site.kind === "door") out.push([site.x, site.y + 1, site.z, "lim_survey_door"]);
  return out;
}

/** Pure function. The note a site's story block says, by block position: {title, text}, or null. */
export function noteOfSite(site, levelId, x, y, z) {
  const note = site.kind === "reel" ? reelNote(levelId) : site.kind === "scrap" ? scrapNote(levelId) : null;
  if (!note) return null;
  const at = siteBlocks(site).find(b => b[3] === "story_note");
  return at && at[0] === x && at[1] === y && at[2] === z ? note : null;
}

/**
 * Command. Writes a site into a column's blocks (cells outside the column are left to the column that holds them).
 * @param {{blocks: Uint16Array, x0: number, z0: number}} at
 */
export function stampSite(at, site) {
  for (const [x, y, z, key] of siteBlocks(site)) {
    if (x < at.x0 || x >= at.x0 + CS || z < at.z0 || z >= at.z0 + CS) continue;
    at.blocks[colIndex(x - at.x0, y, z - at.z0)] = B(key);
  }
}
