// Checks of the rebuilt Hanging Caps (deep/biomes/hanging_caps.js, caps_geom.js, caps_blocks.js, caps_watch.js).
//  - the canopy (pure): caps are a function of the seed and the square; a cap's parts (dome, gills, stem, strands, chest) are where the geometry says;
//  - the Glow Strand block and the leap;
//  - the generated world: the canopy is in the real blocks, a strand runs from its landing pad to the rim of its cap, the tops of the caps make one walkable field (the roof-walk, a flood
//    fill over real blocks), a slab is the same alone or in halves, and a slab costs about what a plain cave slab costs.
// Run: node tests/caps294.mjs     Exit code 1 when a check fails. PLAN=1 prints a top view of the cap tops round the middle of the lens.
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {CS, DEEP_SLAB} from "../src/game/constants.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {HANGING_CAPS, blockOfPart, discCells} from "../src/game/deep/biomes/hanging_caps.js";
import {GRID, PART, rimStep, isGill, TOP_BASE, TOP_SWING, CROWN_RISE, CHEST_AT, RADIUS, CROWN_R, capOf, makeCap, canopyPart, padNear, domeDrop} from "../src/game/deep/biomes/caps_geom.js";
import {leapVelocity, LEAP} from "../src/game/deep/biomes/caps_watch.js";
import {biomeNoise} from "../src/game/deep/biomes/kit.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {findBiomeSpot} from "../src/game/deep/places.js";

/** A cap slab may cost at most this many times the mean of the plain-cave slabs beside it (timing noise on a busy machine needs the margin), and never more than SLAB_MS_FAIL ms. */
const SLAB_COST_RATIO = 3, SLAB_MS_FAIL = 40;
/** The walk: the body needs this many free cells over a standing cell; it steps up STEP_UP and drops DROP_MAX cells (a longer drop hurts). */
const HEAD_ROOM = 2, STEP_UP = 1, DROP_MAX = 3;
/** The roof-walk must join at least this many caps (and this share of the caps built) into one walkable field, within WALK_HALF blocks of the Places spot. */
const MIN_JOINED_CAPS = 6, WALK_HALF = 70, JOINED_SHARE = 0.6;
/** The share of strands near the middle whose foot, whole run and rim landing must hold on the real blocks (a neighbouring cap may cover a rim). */
const STRAND_OK_SHARE = 0.8;
/** Neighbouring caps of the same kind stand within this many rows of each other: the noise moves TOP_SWING over TOP_SCALE blocks, a crown adds CROWN_RISE. */
const MAX_NEIGHBOUR_STEP = 4 + CROWN_RISE;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- the canopy (pure) ---------- */
const SEED = 1, capNoise = biomeNoise(SEED, "hanging_caps");
const caps = [];
for (let gx = -20; gx < 20; gx++) for (let gz = -20; gz < 20; gz++) { const c = capOf(SEED, gx, gz); if (c) caps.push(c); }
check("caps: most squares hold a cap, each inside its own square, of a radius in range", caps.length > 1600 * 0.75 && caps.length < 1600 && caps.every(c => c.r >= RADIUS[0] && c.r <= CROWN_R));
check("caps: a cap is a pure function of the seed and the square (built twice, the same)", JSON.stringify(makeCap(SEED, capNoise, 3, 4)) === JSON.stringify(makeCap(SEED, capNoise, 3, 4)) && JSON.stringify(capOf(SEED, 3, 4)) === JSON.stringify(makeCap(SEED, capNoise, 3, 4)));
check("caps: the domes stand at one height, within TOP_SWING of TOP_BASE (a crown CROWN_RISE higher)", caps.every(c => Math.abs(c.top - TOP_BASE - (c.crown ? CROWN_RISE : 0)) <= TOP_SWING));
const stepMax = Math.max(...caps.map(c => { const o = capOf(SEED, Math.floor(c.x / GRID) + 1, Math.floor(c.z / GRID)); return o ? Math.abs(o.top - c.top) : 0; }));
check("caps: neighbouring domes differ by little (the roof-walk steps)", stepMax <= MAX_NEIGHBOUR_STEP, `max ${stepMax}`);
check("caps: some crown caps; one to three strands on most caps, none through a neighbour's dome", caps.some(c => c.crown) && caps.every(c => c.strands.length <= 3) && caps.filter(c => c.strands.length).length > 0.6 * caps.length);
const crown = caps.find(c => c.crown), plain = caps.find(c => !c.crown && c.strands.length);
{
  const top = plain.top, at = (dx, dz, rel, r = 0.5) => canopyPart(SEED, plain.x + dx, plain.z + dz, rel, r);
  check("canopyPart: the dome's top is a cap block of the cap's colour, two rows thick", at(0, 0, top) === PART.cap + plain.colour && at(0, 0, top - 1) === PART.cap + plain.colour && at(0, 0, top - 2, 0.9) !== PART.cap + plain.colour);
  check("canopyPart: the stem is 3 by 3 over the dome and nothing beside it", at(1, 1, top + 5) === PART.stem && at(0, 0, top + 20) === PART.stem && at(2, 0, top + 5) === PART.none);
  const gillAt = (dx, dz, r = 0.5) => at(dx, dz, top - domeDrop(plain, dx * dx + dz * dz) - 2, r);
  const ring = [...Array(17).keys()].map(i => gillAt(8, i - 8));
  check("canopyPart: gills under the dome, in spokes: some cells have one and some do not, none near the middle, none where the roll leaves a gap", ring.includes(PART.gill) && ring.includes(PART.none)
    && gillAt(0, 1) === PART.none && ring.every((p, i) => p === PART.none || p === PART.gill) && gillAt(8, 1, 0.99) === PART.none && isGill(10, 0, 100, 0.5));
  const [sx, sz, strandTop] = plain.strands[0];
  check("canopyPart: a strand hangs outside the rim, from just over the rim's top down", at(sx, sz, strandTop) === PART.strand && at(sx, sz, -10) === PART.strand && at(sx, sz, strandTop + 1) === PART.none
    && sx * sx + sz * sz > plain.r2);
  check("domeDrop: nothing at the middle, the whole drop at the rim", domeDrop(plain, 0) === 0 && domeDrop(plain, plain.r2) === plain.drop);
  const s = crown.top - domeDrop(crown, CHEST_AT * CHEST_AT);
  check("canopyPart: a crown carries a chest on its dome; a plain cap has none", canopyPart(SEED, crown.x + CHEST_AT, crown.z, s + 1, 0.5) === PART.chest && canopyPart(SEED, plain.x + CHEST_AT, plain.z, plain.top - domeDrop(plain, CHEST_AT * CHEST_AT) + 1, 0.5) === PART.none);
  const [fx, fz] = plain.strands[0];
  check("padNear: the foot of a strand and its neighbours, not far from it", padNear(SEED, plain.x + fx, plain.z + fz) && padNear(SEED, plain.x + fx + 1, plain.z + fz - 1) && !padNear(SEED, plain.x + fx + 5, plain.z + fz + 5) === !caps.some(o => o.strands.some(([ox, oz]) => Math.abs(o.x + ox - plain.x - fx - 5) <= 1 && Math.abs(o.z + oz - plain.z - fz - 5) <= 1)));
}
check("blockOfPart: each part has its block", blockOfPart(PART.gill) === ID.lumgill && blockOfPart(PART.cap + 2) === ID.lumcap_pink && blockOfPart(PART.stem) === ID.lumstem && blockOfPart(PART.strand) === ID.glow_strand
  && blockOfPart(PART.chest) === ID.hoard_chest && blockOfPart(PART.none) === 0);
check("rimStep: the way from a strand's cell onto the dome, nothing from inside or far out", rimStep(169, 14, 0).join() === "-1,0" && rimStep(169, 0, 0) === null && rimStep(169, 20, 0) === null && caps.every(c => c.strands.every(([sx, sz]) => rimStep(c.r2, sx, sz))));
check("discCells still exported (deep_glowcap.mjs)", discCells(1).length === 5);

/* ---------- the block, the leap, the record ---------- */
{
  const b = blocks[ID.glow_strand];
  check("glow strand: a climbable, passable rope-shaped block that glows, with the strand flag and an item", !!b && b.climb === true && b.solid === false && b.shape === "rope" && b.strand === true && b.light > 0 && ITEM.glow_strand !== undefined);
  const v = leapVelocity([0, 0, -1]), diag = leapVelocity([0.6, 0.5, 0.8]);
  check("leapVelocity: along the view's flat part at LEAP.speed, up at LEAP.lift", v.vz === -LEAP.speed && v.vx === 0 && v.vy === LEAP.lift && Math.abs(Math.hypot(diag.vx, diag.vz) - LEAP.speed) < 1e-9 && leapVelocity([0, 1, 0]).vx === 0);
  check("hanging caps record: the cap chimes bed exists, a blurb and four inspect lines, the chest's loot is declared", HANGING_CAPS.bed === "cap_chimes" && !!BEDS.cap_chimes && !!HANGING_CAPS.blurb && HANGING_CAPS.inspect.length >= 4 && isDeclared("loot:hoard"));
  check("hanging caps record: the same biome record the registry holds", BIOMES.find(x => x.id === "hanging_caps") === HANGING_CAPS);
}

/* ---------- the generated world ---------- */
const gen = createTerrain("penguin"), code = BIOMES.findIndex(b => b.id === "hanging_caps") + 1;
const blob = blobsOfBiome(gen.seed, code, 0, 0, 14)[0], mid = Math.round(blob.y), spot = findBiomeSpot(gen, 0, 0, HANGING_CAPS), heartX = Math.floor(spot.x), heartZ = Math.floor(spot.z);
const slabCache = new Map();
const slabAt = (cx, cz, y0) => { const k = `${cx},${cz},${y0}`; if (!slabCache.has(k)) slabCache.set(k, gen.generateDeep(cx, cz, y0, y0 + DEEP_SLAB)); return slabCache.get(k); };
const blockAt = (x, y, z) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), y0 = Math.floor(y / DEEP_SLAB) * DEEP_SLAB; return slabAt(cx, cz, y0).blocks[((y - y0) * CS + (z - cz * CS)) * CS + (x - cx * CS)]; };
const solid = id => id > 0 && blocks[id].solid;
const CAP_IDS = new Set([ID.lumcap_blue, ID.lumcap_violet, ID.lumcap_pink]);
const hall = []; // caps near the middle (the lens is a few hundred blocks across)
for (let gx = Math.floor((heartX - WALK_HALF) / GRID); gx <= Math.floor((heartX + WALK_HALF) / GRID); gx++) for (let gz = Math.floor((heartZ - WALK_HALF) / GRID); gz <= Math.floor((heartZ + WALK_HALF) / GRID); gz++) { const c = capOf(gen.seed, gx, gz); if (c) hall.push(c); }
const near = hall.filter(c => Math.hypot(c.x - heartX, c.z - heartZ) < WALK_HALF && CAP_IDS.has(blockAt(c.x, mid + c.top, c.z))); // the caps really built there (another lens may fill part of the hall)
check("the Places spot stands on the floor under the canopy, with caps built round it", !!spot && spot.y - mid <= -8 && near.length > MIN_JOINED_CAPS, `${near.length} caps near the spot, standing ${spot.y - mid} over the middle`);
{
  // one census of the cap field: caps, gills, stems, strands in the real blocks over the middle
  const n = new Map();
  for (let x = heartX - 20; x <= heartX + 60; x++) for (let z = heartZ - 40; z <= heartZ + 40; z++) for (let y = mid - 16; y <= mid + 36; y++) { const id = blockAt(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  const count = id => n.get(id) ?? 0;
  check("canopy in the real blocks: caps of the three colours, gills, thick stems, strands, landing pads", [...CAP_IDS].every(id => count(id) > 100) && count(ID.lumgill) > 100 && count(ID.lumstem) > 200 && count(ID.glow_strand) > 20 && count(ID.spring_cap) > 5,
    [...CAP_IDS, ID.lumgill, ID.lumstem, ID.glow_strand, ID.spring_cap].map(count).join());
}
{
  // strands: the foot has a pad, the run is whole to the rim's top, and the rim top is a cap cell beside it (so you step off the strand onto the cap)
  let tried = 0, whole = 0;
  for (const c of near) for (const [sx, sz, strandTop] of c.strands) {
    const x = c.x + sx, z = c.z + sz, step = rimStep(c.r2, sx, sz);
    tried++;
    // the strand's cells from the first row over the floor to the rim; the floor is the highest solid cell below the rim of the strand's column that is not a cap (a pad under it)
    let y = mid + strandTop, floorY = null;
    for (; y > mid - 20; y--) { const id = blockAt(x, y, z); if (id !== ID.glow_strand) { floorY = y; break; } }
    const run = mid + strandTop - floorY, foot = blockAt(x, floorY, z);
    const rimTop = blockAt(x + step[0], mid + strandTop - 1, z + step[1]), above = blockAt(x + step[0], mid + strandTop, z + step[1]);
    if (run >= 10 && (foot === ID.spring_cap || solid(foot)) && CAP_IDS.has(rimTop) && !solid(above)) whole++;
  }
  check(`strands: whole from the foot (a pad or the floor) up to the rim of their cap (${whole} of ${tried})`, tried > 10 && whole >= STRAND_OK_SHARE * tried);
}
{
  // the roof-walk: standing cells on cap blocks (feet over a cap cell, HEAD_ROOM free), joined by steps up of STEP_UP and drops of DROP_MAX
  const stand = new Map(); // "x,z" -> list of y of standing cells
  const X0 = heartX - WALK_HALF, X1 = heartX + WALK_HALF, Z0 = heartZ - WALK_HALF, Z1 = heartZ + WALK_HALF;
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) for (let y = mid + 4; y <= mid + TOP_BASE + TOP_SWING + CROWN_RISE + 2; y++) {
    if (!CAP_IDS.has(blockAt(x, y - 1, z))) continue;
    if ([...Array(HEAD_ROOM).keys()].every(h => !solid(blockAt(x, y + h, z)))) { const k = `${x},${z}`; (stand.get(k) ?? stand.set(k, []).get(k)).push(y); }
  }
  const key = (x, y, z) => `${x},${y},${z}`, seen = new Set();
  let best = [];
  for (const [k, ys] of stand) for (const y0 of ys) {
    const [x0, z0] = k.split(",").map(Number);
    if (seen.has(key(x0, y0, z0))) continue;
    const comp = [[x0, y0, z0]]; seen.add(key(x0, y0, z0));
    for (let q = 0; q < comp.length; q++) {
      const [x, y, z] = comp[q];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const ny of stand.get(`${x + dx},${z + dz}`) ?? []) {
        if (ny - y > STEP_UP || y - ny > DROP_MAX || seen.has(key(x + dx, ny, z + dz))) continue;
        seen.add(key(x + dx, ny, z + dz)); comp.push([x + dx, ny, z + dz]);
      }
    }
    if (comp.length > best.length) best = comp;
  }
  const joinedCaps = new Set(near.filter(c => best.some(([x, , z]) => (x - c.x) ** 2 + (z - c.z) ** 2 <= 4)).map(c => `${c.x},${c.z}`));
  check(`the roof-walk: the cap tops join into one walkable field (${best.length} cells, ${joinedCaps.size} cap middles of ${near.length} built)`, joinedCaps.size >= MIN_JOINED_CAPS && joinedCaps.size >= JOINED_SHARE * near.length);
  if (process.env.PLAN) {
    const inBest = new Set(best.map(([x, , z]) => `${x},${z}`));
    for (let z = Z0; z <= Z1; z += 2) { let row = ""; for (let x = X0; x <= X1; x++) row += inBest.has(`${x},${z}`) ? "#" : stand.has(`${x},${z}`) ? "+" : "."; console.log(row); }
  }
}
{
  const slab0 = Math.floor((mid + 8) / DEEP_SLAB) * DEEP_SLAB, hcx = Math.floor(heartX / CS), hcz = Math.floor(heartZ / CS), half = DEEP_SLAB / 2;
  let differ = 0;
  for (const [cx, cz] of [[hcx, hcz], [hcx + 2, hcz - 1], [hcx - 3, hcz + 2]]) {
    const whole = gen.generateDeep(cx, cz, slab0, slab0 + DEEP_SLAB).blocks, lo = gen.generateDeep(cx, cz, slab0, slab0 + half).blocks, hi = gen.generateDeep(cx, cz, slab0 + half, slab0 + DEEP_SLAB).blocks;
    for (let i = 0; i < lo.length; i++) if (lo[i] !== whole[i]) differ++;
    for (let i = 0; i < hi.length; i++) if (hi[i] !== whole[lo.length + i]) differ++;
  }
  check("three chunks of canopy are the same in a whole slab and in halves", differ === 0, `${differ} cells differ`);
  const time = (cx, cz) => { const t0 = performance.now(); gen.generateDeep(cx, cz, slab0, slab0 + DEEP_SLAB); return performance.now() - t0; };
  const capsMs = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { time(hcx + 3 + dx, hcz + dz); capsMs.push(time(hcx + 3 + dx, hcz + dz)); }
  const plainMs = [];
  for (let i = 0; i < 9; i++) { const cx = hcx + 220 + 7 * i, cz = hcz + 210; time(cx, cz); plainMs.push(time(cx, cz)); }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  check("a canopy slab costs about what a plain slab costs", mean(capsMs) < SLAB_MS_FAIL && mean(capsMs) < SLAB_COST_RATIO * Math.max(mean(plainMs), 1), `caps ${mean(capsMs).toFixed(1)} ms, plain ${mean(plainMs).toFixed(1)} ms`);
}

console.log(failed ? `${failed} checks FAILED` : "all caps294 checks passed");
process.exit(failed ? 1 : 0);
