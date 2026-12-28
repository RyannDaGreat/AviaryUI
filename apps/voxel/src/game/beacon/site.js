/**
 * Light Gardens (code name beacon): a rare, large, natural structure. A square garden of stone towers stands on levelled ground; a lantern tower
 * sends a beam along the lattice at one height, and the mirror, splitter, filter and lamp towers are the puzzle of beacon/plan.js, generated
 * UNSOLVED. Every tower that turns light has a built-in spiral stair up to a platform beside its mirror, and a crank at its foot that turns the same
 * mirror from the ground. South of the garden lies a paved plaza with an altar, five kneeling Lightkeepers (they tell the lore of beacon/lore.js),
 * and the reward feature of beacon/rewards.js, which changes when the lamps all burn (beacon/runtime.js).
 *
 * Plans are a pure function of the seed and a grid cell, like every natural structure; a cell holds nothing, one garden, or a constellation of
 * three to five gardens within about two kilometres of each other, which together call down the sky (their reward kind is "star").
 *
 * Frame (structures/kit.js makeFrame): local north is -v. Lattice node (c, r) is at local ((c - mid) * SPACING, (r - mid) * SPACING); the plaza is at +v.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {gradeTarget, rectDistance, SKIRT_SLOPE} from "../structures/grade.js";
import {footing, levelTerrain, makeFrame, rotateOffset, localRect, growRect, rectsOverlap, stairId, turnFacing, Y_MAX} from "../structures/kit.js";
import {blocked, groundPoints, insideCell, medianOf, poiPart, siteRng, spread, survey} from "../structures/finds/common.js";
import {turnPartFacing, framePart} from "../light/worldparts.js";
import {QUARTER_TURN} from "../light/constants.js";
import {HEIGHT_MIN, HEIGHT_SPAN, SPACING, planPuzzle} from "./plan.js";
import {ALL_KINDS, REWARDS, SINGLE_KINDS, spiralStair} from "./rewards.js";
import {STORIES} from "./lore.js";

/**
 * Grid cell (blocks), share of cells that hold gardens, share of those that are a constellation, tries to place one garden, hash salt. A cell is 3072 blocks
 * (9.4 km2) and every cell tries: one garden (70 percent) or a constellation of three to five (30 percent). The dry flat ground a garden needs, and the other
 * structures it keeps clear of, thin that out: tests/beacon_site.mjs measures one garden per 15.6 km2 in the real world (one per 5.1 km2 with no other
 * structures). The tries bound the planner (it must end); they are cheap because a puzzle is rolled once per cell (POOL) and a bad spot is dropped by a five sample check first.
 */
export const BEACON_GRID = {cell: 3072, chance: 1, clusterShare: 0.3, tries: 2500, salt: 7760};
/** A constellation has 3 to 5 gardens, all within this many blocks of its middle (about two kilometres across), none closer than GARDEN_GAP to another. */
export const CLUSTER = {min: 3, span: 3, radius: 1000};
const GARDEN_GAP = 24;
/** Puzzles rolled for a cell up front; a try takes one by its number (a puzzle is the dearest part of a try, and nothing needs a different one at each try). */
const POOL = 8;
/** How far (blocks) the grade reaches past the pads: the apron climbs SKIRT_SLOPE a block per block (structures/grade.js). */
const APRON = 16;
/** The tallest hill or hollow (blocks) the ground samples may differ by (the whole garden is levelled to one height). */
const SITE_RANGE = 8;
/** Blocks above the sea the lowest ground sample must stand. */
const DRY_MARGIN = 2;
/** Blocks cleared over the pads (trees and bushes) and spacing of the ground samples. */
const CLEAR_ABOVE = 22, SURVEY_STEP = 12;
/** Kinds of structure a garden keeps clear of, beyond the finds' own list (the same as the portal shrine, plus the shrine itself). */
const KEEP_CLEAR = ["library", "undermere", "wonder", "vault", "works", "shrine", "vignette", "secret", "story", "wizard", "testlab", "army_camp", "police_station", "gun_shop", "checkpoint", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "portal_shrine", "dinoland"];
/** Highest block a garden writes (its tallest thing is the cap above a lamp: the beam height + 1) and the headroom the engine needs above it: structures stop at Y_MAX, and light/beam.js cellKey holds y below 128. */
const TOP_MARGIN = 2;
/** Plaza: half width, rows (v from the garden's south edge + gap). The altar is at row 1, the kneelers on rows 2 and 3, the reward feature's middle on row 9. */
const PLAZA_HALF = 9, PLAZA_ROWS = 14, PLAZA_GAP = 2, ALTAR_ROW = 1, FEATURE_ROW = 9;
/** Where the five Lightkeepers kneel, local [u, row]: two beside the altar, two behind them, one between. */
const KNEELERS = [[-3, 2], [3, 2], [-5, 3], [5, 3], [0, 3]];
/** Robe and hood colours of the Lightkeepers (muted, one family per garden). */
const ROBES = [["#6a5a8a", "#d8d0b0"], ["#8a5a5a", "#e0c8a0"], ["#5a7a6a", "#d0d8c0"], ["#8a7a4a", "#e8e0c8"], ["#5a6a8a", "#c8d0e0"]];
/** Seconds a Places visit shows the plaza from, how far back from the plaza's south end, and the downward tilt. */
const VIEW_BACK = 1, VIEW_PITCH = 0.08;
/** The tinted glass over a target that wants a colour, by light bin (red, amber, green, blue); a white target has clear glass. */
const CAP_GLASS = {0: "glass_red", 1: "glass_amber", 2: "glass_green", 4: "glass_blue"};
/** One in this many paving stones is mossy. */
const MOSS_ONE_IN = 5;

/**
 * Pure function. The geometry of a garden in its own frame: the lattice's middle node, the garden's extent, the plaza and the whole pad.
 *
 * @param {{G: number}} puzzle
 * @returns {{mid: number, lo: number, hi: number, plazaV0: number, plazaV1: number, base: number[]}} base: pad rectangle [u0, v0, u1, v1]
 *
 * @example gardenLayout({G: 5}).lo // -19
 * @example gardenLayout({G: 5}).plazaV0 // 21
 */
export function gardenLayout({G}) {
  const mid = Math.floor(G / 2), lo = -mid * SPACING - 3, hi = (G - 1 - mid) * SPACING + 3, plazaV0 = hi + PLAZA_GAP, plazaV1 = plazaV0 + PLAZA_ROWS - 1;
  return {mid, lo, hi, plazaV0, plazaV1, base: [Math.min(lo, -PLAZA_HALF), lo, Math.max(hi, PLAZA_HALF), plazaV1]};
}

/** Pure function. A tower's local middle cell [u, v]. @example towerCell({c: 3, r: 1}, 2) // [8, -8] */
export const towerCell = (t, mid) => [(t.c - mid) * SPACING, (t.r - mid) * SPACING];

/**
 * Pure function. A part's facing in the world: mirrors, lanterns and the like turn with the frame by two per quarter turn; a splitter's plane (0..3,
 * two-sided) turns by two too, but stays in 0..3.
 *
 * @example worldFacing("mirror", 3, 1) // 5
 * @example worldFacing("splitter", 3, 1) // 1
 * @example worldFacing("lamp", 0, 3) // 6
 */
export const worldFacing = (part, facing, rot) => (part === "splitter" ? (facing + 2 * rot) & 3 : turnPartFacing(facing, rot));

/** Pure function. The local facing that `framePart` turns into a given world splitter plane (it adds 2 per turn, mod 8). */
const localPlaneFor = (plane, rot) => (plane - 2 * rot) & 7;

/**
 * Pure function. Ground sample points over a rectangle, SURVEY_STEP apart, edges included. @example gridPoints([0, 0, 24, 12], 12).length // 6
 */
const gridPoints = ([x0, z0, x1, z1], step) => {
  const xs = [], zs = [], out = [];
  for (let x = x0; x < x1; x += step) xs.push(x);
  for (let z = z0; z < z1; z += step) zs.push(z);
  xs.push(x1); zs.push(z1);
  for (const z of zs) for (const x of xs) out.push({x, z});
  return out;
};

/**
 * Query. Dry, fairly flat ground over a pad: the level to build at (median height of the pad), or null. A cliff, a pond or a bay inside the pad
 * rules it out; round the pad only the HEIGHT must be within the apron's reach of that level (the grade joins the land there without a wall), water
 * and all.
 *
 * @param {object} gen
 * @param {number[]} pad - the pad's world rectangle
 * @returns {{L: number}|null}
 */
function padSite(gen, pad) {
  const [x0, z0, x1, z1] = pad, quick = survey(gen, [{x: (x0 + x1) >> 1, z: (z0 + z1) >> 1}, {x: x0, z: z0}, {x: x1, z: z0}, {x: x0, z: z1}, {x: x1, z: z1}]);
  if (quick.bad || Math.min(...quick.ys) < SEA + DRY_MARGIN || spread(quick.ys) > SITE_RANGE) return null; // five samples first: most tries fail here (the full check below only adds samples)
  const {ys, bad, biomes} = survey(gen, gridPoints(pad, SURVEY_STEP));
  if (bad || biomes.has(BIOME.BAY) || Math.min(...ys) < SEA + DRY_MARGIN || spread(ys) > SITE_RANGE) return null;
  const L = medianOf(ys), round = survey(gen, gridPoints(growRect(pad, APRON), SURVEY_STEP).filter(({x, z}) => rectDistance(x, z, pad) > 0));
  return round.bad || round.ys.some(y => Math.abs(y - L) > SITE_RANGE) ? null : {L};
}

/**
 * Pure function. The local cell of the crank at the foot of a turning tower (a free cell of its stair ring), or null for a tower that does not turn.
 *
 * @param {{turn: number, c: number, r: number}} t - tower
 * @param {number} mid - the lattice's middle node
 * @param {number} height - blocks from the ground level up to the part (the beam height)
 * @returns {number[]|null} [u, v]
 *
 * @example crankCell({turn: 2, c: 2, r: 2}, 2, 10) // [0, 2]
 * @example crankCell({turn: 0, c: 2, r: 2}, 2, 10) // null
 */
export function crankCell(t, mid, height) {
  if (!t.turn) return null;
  const [u, v] = towerCell(t, mid), [cu, cv] = spiralStair(height).crank;
  return [u + cu, v + cv];
}

/**
 * Command. Draws one tower of the garden into a frame: pavement, shaft, the part on top, and for a tower that turns light (or holds the lantern) the
 * spiral stair, platform and crank.
 *
 * @param {object} f - frame
 * @param {object} t - tower of the puzzle
 * @param {object} s - site: {L, Y, mid, rot}
 */
function drawTower(f, t, s) {
  const [u, v] = towerCell(t, s.mid), {L, Y} = s, climbs = !!t.turn || t.role === "source", reach = climbs ? 2 : 1;
  if (!f.hitsLocal(u - reach - 1, v - reach - 1, u + reach + 1, v + reach + 1)) return;
  for (let dv = -reach; dv <= reach; dv++) for (let du = -reach; du <= reach; du++) f.set(u + du, L, v + dv, (u + du + v + dv) % MOSS_ONE_IN === 0 ? ID.mossy_brick : ID.stone_brick);
  for (let y = L + 1; y <= (climbs ? Y - 2 : Y - 1); y++) f.set(u, y, v, ID.pillar);
  if (climbs) {
    for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) f.set(u + du, Y - 1, v + dv, t.role === "source" && du && dv ? ID.sunstone_ore : ID.polished);
    for (const step of spiralStair(Y - L).steps) {
      const [su, sv] = [u + step.cell[0], v + step.cell[1]], y = L + step.rise;
      for (let yy = L + 1; yy < y; yy++) f.set(su, yy, sv, ID.stone_brick);
      f.set(su, y, sv, stairId("stone_brick", f.face(step.facing)));
    }
    const crank = crankCell(t, s.mid, Y - L);
    if (crank) f.set(crank[0], L + 1, crank[1], ID.age_crank);
  }
  const extra = t.turn ? {b: QUARTER_TURN} : undefined;
  framePart(f, t.part, u, Y, v, t.part === "splitter" ? localPlaneFor(worldFacing("splitter", t.start, f.rot), f.rot) : t.start, extra);
  if (t.role === "source") f.set(u, Y + 1, v, ID.crystal_amber);
  if (t.role === "target") f.set(u, Y + 1, v, ID[t.need ? CAP_GLASS[t.need[0]] : "glass"]);
}

/**
 * Command. Draws the plaza: paving, the altar, lamp posts at the corners, the five Lightkeepers; returns nothing. Records go through `f.prop`.
 */
function drawPlaza(f, s, lay, seed, x, z) {
  const {L} = s, v0 = lay.plazaV0;
  for (let v = v0; v < v0 + PLAZA_ROWS; v++) for (let u = -PLAZA_HALF; u <= PLAZA_HALF; u++) {
    if (!f.inside(u, v)) continue;
    const ring = Math.abs(u) <= 1 && Math.abs(v - (v0 + ALTAR_ROW)) <= 1, moss = hash3(seed, f.wx(u, v), f.wz(u, v), BEACON_GRID.salt + 3) % MOSS_ONE_IN === 0;
    f.set(u, L, v, ring ? ID.polished : moss ? ID.mossy_brick : ID.stone_brick);
  }
  f.set(0, L + 1, v0 + ALTAR_ROW, ID.pillar); f.set(0, L + 2, v0 + ALTAR_ROW, ID.lumen);
  for (const [u, v] of [[-PLAZA_HALF, v0], [PLAZA_HALF, v0], [-PLAZA_HALF, v0 + PLAZA_ROWS - 1], [PLAZA_HALF, v0 + PLAZA_ROWS - 1]]) {
    for (let y = L + 1; y <= L + 3; y++) f.set(u, y, v, ID.pillar);
    f.set(u, L + 4, v, ID.lantern);
  }
  const focus = [f.wx(0, lay.lo + (lay.hi - lay.lo) / 2 | 0) + 0.5, f.wz(0, lay.lo + (lay.hi - lay.lo) / 2 | 0) + 0.5];
  const [robe, hood] = ROBES[hash3(seed, x, z, BEACON_GRID.salt + 4) % ROBES.length];
  KNEELERS.forEach(([u, row], role) => f.prop("worshipper", u, L + 1, v0 + row, {focus, tunic: robe, hat: hood, robe: true, phase: role, site: s.key, role}));
}

/**
 * Command (pushes into `steps`). The context a reward draws with (see rewards.js): `put` writes a block of the unsolved state, `later` queues a step of
 * the solved one in WORLD coordinates (kept only when `steps` is an array: the column that holds the altar).
 */
function rewardContext(f, s, lay, steps) {
  const cell = ([u, v]) => [f.wx(u, v), f.wz(u, v)];
  const place = ([u, y, v, id]) => { const [x, z] = cell([u, v]); return [x, y, z, id]; };
  const effect = ({name, at: [u, y, v]}) => { const [x, z] = cell([u, v]); return {name, at: [x + 0.5, y, z + 0.5]}; };
  return {
    L: s.L, rot: f.rot, FC: [0, lay.plazaV0 + FEATURE_ROW],
    put: (u, y, v, id) => f.set(u, y, v, id),
    later: (t, step) => {
      if (!steps) return;
      const {blocks, fx, ...rest} = step;
      steps.push({t, ...rest, ...(blocks ? {blocks: blocks.map(place)} : {}), ...(fx ? {fx: effect(fx)} : {})});
    },
  };
}

/**
 * Query. The plan of one garden at a site: the pad, towers, plaza and reward, and the records the main thread needs.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot: number, puzzle: object, reward: string, story: number, cluster: object|null}} spec
 * @returns {{kind: string, rect: number[], centre: number[], radius: number, view: object, parts: object[], key: string}}
 */
export function planGarden(gen, spec) {
  const {x, z, L, rot, puzzle, reward, story, cluster} = spec, lay = gardenLayout(puzzle);
  const H = HEIGHT_MIN + hash3(gen.seed, x, z, BEACON_GRID.salt + 5) % HEIGHT_SPAN, Y = L + H, key = `${x},${z}`;
  const pad = localRect(x, z, rot, ...lay.base), rect = growRect(pad, APRON);
  const site = {L, Y, mid: lay.mid, rot, key};
  const targetOf = (wx, wz, g) => {
    const d = rectDistance(wx, wz, pad);
    if (d > APRON) return null;
    const t = gradeTarget(L, g, d);
    return d > 0 && t === g ? null : t;
  };
  const view = (() => {
    const [lx, lz] = rotateOffset(0, -1, rot), wx = x + rotateOffset(0, lay.plazaV1 - VIEW_BACK, rot)[0] + 0.5, wz = z + rotateOffset(0, lay.plazaV1 - VIEW_BACK, rot)[1] + 0.5;
    return {x: wx, y: L + 1, z: wz, yaw: Math.atan2(-lx, -lz), pitch: VIEW_PITCH};
  })();
  const draw = b => {
    const f = makeFrame(b, x, z, rot), altar = [0, lay.plazaV0 + ALTAR_ROW], wantSteps = f.inside(altar[0], altar[1]);
    levelTerrain(b, targetOf, CLEAR_ABOVE);
    for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) if (rectDistance(x, z, pad) <= APRON) footing(b, x, b.groundAt(x, z), z, ID.dirt); // a thin crust over a cave must not leave the pad hollow
    for (const t of puzzle.towers) drawTower(f, t, site);
    for (const p of puzzle.pylons) { const [u, v] = towerCell(p, lay.mid); if (f.hitsLocal(u, v, u, v)) for (let y = L + 1; y <= Y + 1; y++) f.set(u, y, v, ID.pillar); }
    drawPlaza(f, site, lay, gen.seed, x, z);
    const steps = wantSteps ? [] : null;
    REWARDS[reward](rewardContext(f, site, lay, steps));
    if (!wantSteps) return;
    const at = ([u, v]) => [f.wx(u, v), f.wz(u, v)];
    const info = puzzle.towers.map(t => {
      const [u, v] = towerCell(t, lay.mid), [wx, wz] = at([u, v]);
      return {id: t.id, role: t.role, kind: t.part, x: wx, y: Y, z: wz, solved: worldFacing(t.part, t.solved, rot), start: worldFacing(t.part, t.start, rot), turn: t.turn, states: t.states, need: t.need ?? null};
    });
    const cx = puzzle.towers.filter(t => t.turn).map(t => { const [wx, wz] = at(crankCell(t, lay.mid, H)); return {x: wx, y: L + 1, z: wz, tower: t.id}; });
    const src = info[puzzle.source.tower];
    f.prop("beacon_site", altar[0], L + 1, altar[1], {
      key, x, z, rot, L, Y, story, reward, mode: puzzle.mode, colours: puzzle.colours, splits: puzzle.towers.some(t => t.role === "splitter"), cluster,
      source: {tower: src.id, x: src.x, y: Y, z: src.z, facing: src.solved}, towers: info, targets: puzzle.targets, cranks: cx, steps,
      altar: [...at(altar), L + 1], pad: [...at([0, lay.plazaV0 + FEATURE_ROW + 1]), L + 1],
    });
  };
  return {kind: "beacon", key, rect, centre: [x, z], radius: Math.max(rect[2] - rect[0], rect[3] - rect[1]) / 2, view, parts: [{rect, draw}, poiPart(Math.round(view.x), L + 1, Math.round(view.z), "shrine", "Light Garden")]};
}

/**
 * Query. The puzzle, story and (for a lone garden) reward kind a roll of the dice takes, all by the seed; a constellation's gardens are all stars (the caller decides).
 *
 * @param {number} seedHash - 32 bit hash of the site (forced) or of the cell and a pool index (natural)
 * @param {object} [want] - puzzle shape (see plan.js planPuzzle)
 * @returns {{puzzle: object, reward: string, story: number}}
 */
function rollSpec(seedHash, want = {}) {
  const rnd = rng(seedHash), puzzle = planPuzzle(rnd, want);
  let pick = rnd() * SINGLE_KINDS.reduce((a, [, w]) => a + w, 0), reward = SINGLE_KINDS[0][0];
  for (const [name, w] of SINGLE_KINDS) { pick -= w; if (pick < 0) { reward = name; break; } }
  return {puzzle, reward, story: (seedHash >>> 8) % STORIES.length};
}

/**
 * Query. The natural plan of one grid cell: nothing, a garden, or a constellation of gardens, each on dry flat ground clear of everything else. Cheap checks
 * first (the cell's chance, then up to `tries` anchors each tested against the other structures, then five ground samples, then the full survey).
 *
 * @param {object} gen
 * @param {number} ix @param {number} iz - cell
 * @param {Function} near - plans of earlier kinds touching a rectangle
 * @returns {object|null} a plan whose `parts` hold every garden, and `gardens`: [{key, x, z, rect, reward, cluster}]
 */
export function planNaturalBeacon(gen, ix, iz, near) {
  const {cell, chance, clusterShare, tries, salt} = BEACON_GRID, rnd = siteRng(gen.seed, ix, iz, salt);
  if (rnd() >= chance) return null;
  const wantCluster = rnd() < clusterShare, count = wantCluster ? CLUSTER.min + Math.floor(rnd() * CLUSTER.span) : 1, margin = 120;
  const centre = [ix * cell + margin + CLUSTER.radius + rnd() * (cell - 2 * (margin + CLUSTER.radius)), iz * cell + margin + CLUSTER.radius + rnd() * (cell - 2 * (margin + CLUSTER.radius))];
  const pool = Array.from({length: POOL}, (_, i) => rollSpec(hash3(gen.seed, ix, iz, salt + 10 + i))); // the cell's dice: a try takes one by its number, so a try costs no puzzle
  const placed = [];
  for (let k = 0; k < count; k++) {
    for (let attemptNo = 0; attemptNo < tries; attemptNo++) {
      const x = wantCluster ? Math.round(centre[0] + (rnd() * 2 - 1) * CLUSTER.radius) : ix * cell + margin + Math.floor(rnd() * (cell - 2 * margin));
      const z = wantCluster ? Math.round(centre[1] + (rnd() * 2 - 1) * CLUSTER.radius) : iz * cell + margin + Math.floor(rnd() * (cell - 2 * margin)), rot = Math.floor(rnd() * 4);
      const spec = {...pool[(k * tries + attemptNo) % POOL], x, z, rot}, lay = gardenLayout(spec.puzzle), pad = localRect(x, z, rot, ...lay.base), rect = growRect(pad, APRON);
      if (!insideCell(rect, ix, iz, cell) || placed.some(p => rectsOverlap(growRect(p.rect, GARDEN_GAP), rect))) continue;
      const site = padSite(gen, pad); // before `blocked`: most spots fail on the ground (five samples), and `blocked` plans every earlier kind round the spot (cold, in a worker, over the whole cell: gigabytes)
      if (!site || site.L + HEIGHT_MIN + HEIGHT_SPAN + TOP_MARGIN > Y_MAX || blocked(near, rect, APRON, x, z, KEEP_CLEAR)) continue;
      placed.push({...spec, L: site.L, rect, lay});
      break;
    }
  }
  if (!placed.length) return null;
  const cluster = placed.length >= 2 ? {id: `${placed[0].x},${placed[0].z}`, members: placed.map(p => [p.x, p.z])} : null; // one garden alone is a lone garden
  const gardens = placed.map(p => planGarden(gen, {...p, cluster, reward: cluster ? "star" : p.reward}));
  const rects = gardens.map(g => g.rect), rect = [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])), Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))];
  return {kind: "beacon", rect, centre: gardens[0].centre, radius: gardens[0].radius, view: gardens[0].view, parts: gardens.flatMap(g => g.parts), gardens: gardens.map((g, i) => ({key: g.key, x: placed[i].x, z: placed[i].z, rect: g.rect, reward: cluster ? "star" : placed[i].reward, cluster}))};
}

/**
 * Query. A garden at a forced place (a demo, a Places visit, a test): {x, z, rot?, reward?, story?, seed?, mirrors?, mode?, splitters?, colours?}. The ground is
 * levelled to the height of the land at the middle of the pad.
 *
 * @param {object} gen
 * @param {object} req
 */
export function forcedBeacon(gen, req) {
  const rot = req.rot ?? 0, h = hash3(gen.seed, req.x, req.z, BEACON_GRID.salt + 1), want = {mirrors: req.mirrors, mode: req.mode, splitters: req.splitters, colours: req.colours, decoys: req.decoys, pylons: req.pylons};
  const base = rollSpec(h, want), puzzle = base.puzzle, L = gen.surfaceY(req.x, req.z);
  return planGarden(gen, {...base, x: req.x, z: req.z, rot, puzzle, L, reward: req.reward ?? base.reward, story: req.story ?? base.story, cluster: req.cluster ?? null});
}

export {ALL_KINDS};
