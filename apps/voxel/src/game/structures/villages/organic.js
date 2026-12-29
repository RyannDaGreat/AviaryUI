/**
 * Organic village: the way an old market village grows, not a plan drawn on a ruler. It starts from a crooked square with a well and
 * grows outward along a web of lanes: two to four winding roads come in from the country and meet at the square, side lanes branch off
 * them, some bend back and join another lane (back alleys), some stop at a field gate. Every lane follows the ground (it climbs one block
 * a cell, steps where it is steep, keeps out of water). Houses are then plotted along the lanes, each turned to face the lane at that spot,
 * so the fronts follow the bends. Each stretch of lane has its own character (tall merchant houses and terraces near the square, cottages and
 * farmsteads further out), each house has its own size, storeys, roof, setback, front garden and age (patched roofs, mended walls), and gaps
 * between houses fill with kitchen gardens, wood piles, haystacks and fields, or stay as odd bits of meadow. The church stands on the square,
 * the forge on the road in, the windmill on the high ground at the edge.
 *
 * `planOrganic` is a pure plan of (seed, centre, ground): the random stream is seeded by the site, so a village is the same every run.
 */
import {SEA} from "../../constants.js";
import {atLeast, ERA_FACING} from "../../world/era.js";
import {drawFlagpole, pickFlag} from "../../flags/blocks.js";
import {ID} from "../../blocks.js";
import {makeFrame, pick, facingToward, rectsOverlap, rotateOffset} from "../kit.js";
import {drawWell, drawLamp} from "../buildings.js";
import {vocabFor} from "./vocab.js";
import {cellSet, cellKey} from "./grid.js";
import {planLane} from "./lanes.js";
import {lotsAlong, tangentAt, lotOf} from "./lots.js";
import {itemSpec, itemSize, homeItem} from "./items.js";
import {STOREY} from "./homes.js";
import {ROW_CHANCE, STEP_ROOFLINE, joinParty} from "./rows.js";
import {BACK_HW, BACK_D, COURT_D} from "./arch.js";
import {spreadAngles, blob, thicken, assignHeights, stairFacings, rimCells} from "./growth.js";
import {lanePart, itemParts, walkersPart, finishPlan} from "./assemble.js";

/** The plan rectangle reaches this far from the centre (the reach of the old round green: fence 24, plateau margin 3, blend 6). Nothing may lie outside it. */
const PLAN_REACH = 33;
/** Lanes stay within this many cells of the centre along each axis (their cells and the cost search), and house lots within HOUSE_HALF, so that lots and their roofs (two cells more) are inside the plan rectangle. */
const LANE_HALF = 31, HOUSE_HALF = 29;
/** The square: its centre may lie this far from the village centre; its mean radius runs between these (cells); how much its edge wobbles (share of the radius). */
const SQUARE_OFFSET = 3, SQUARE_RADIUS = [5.2, 6.8], SQUARE_WOBBLE = 0.3;
/** Roads in from the country: how many (2 + up to this many extra), how far out they start (cells), the most a road wanders sideways, and its waypoints. */
const ENTRY_EXTRA = 2, ENTRY_OUT = [25, 30], ENTRY_SWAY = 7, ENTRY_WAYPOINTS = 3;
/** Side lanes: how many (min + up to span extra), how long (cells), how far they turn from square-on (radians), the chance one runs on to join another lane, and how far it looks for one. */
const BRANCH_COUNT = [3, 3], BRANCH_LEN = [8, 16], BRANCH_TURN = 0.6, LOOP_CHANCE = 0.45, LOOP_RANGE = 18, BRANCH_SWAY = 3;
/** Cells from the centre of the square inside which an entry road is cobbled (past it the road is a dirt track), and the radius that splits a road into its inner and outer stretch. */
const COBBLE_RADIUS = 13, INNER_RADIUS = 14;
/** A house that does not fit is tried again this many times, each time its depth shorter by this share of the first try, and never shallower than MIN_DEPTH (a ladder and a door need that). */
const HOUSE_TRIES = 4, SHRINK = 0.2, MIN_DEPTH = 3;
/** Chance that a row of attached houses has an arch house in it (a carriage way through to a courtyard), when it has none yet: per house added to the row; never on the outer road. */
const ARCH_CHANCE = 0.16;
/** Cells of clear air over lanes (trees come down). */
const LANE_CLEAR = 9;
/** Houses on the square sit this many cells in from its edge on the rim path (so a front that faces the square stands on its edge). */
const RIM_INSET = 2;
/** Cells between the rim path and the front of a house on the square: at least one, so the front stands outside the square and the lot does not cover its cobbles. */
const RIM_YARD = [1, 3];
/** Chance of each landmark: a church on the square, a forge on a road in, a windmill at the edge. */
const CHURCH_CHANCE = 0.9, FORGE_CHANCE = 0.65, MILL_CHANCE = 0.5;
/** The forge stands on a road where the distance from the square's centre is in this range (cells); the mill on the first this many cells of a road (the edge end). */
const FORGE_BAND = [7, 16], MILL_SPAN = 16;
/** Market stalls in the square: how many to try (the first that fits is always manned), how far in from the edge of the square a stall's back stands, and the half size of the clear ground round the well. */
const STALLS = 3, STALL_INSET = 3.5, WELL_KEEP_OUT = 2;
/** One small plot (garden, woodpile, haystack, field) per this many cells of lane: the rest stays meadow. */
const INFILL_EVERY = 9;
/** Lamp posts on the square, and the flag beside the well (cells of pole; salt of the flag pick). */
const SQUARE_LAMPS = 4, FLAG_POLE = 7, FLAG_SALT = 4410;
/** Gnomes standing in the square, as offsets from the well. */
const SQUARE_GNOMES = [[-3, 2], [3, -2], [2, 3]];

/**
 * House characters, one per kind of street. hw, d: house half widths and depths; storeys: weights; modes: storey shapes (jetty = upper floors overhang the street);
 * gap: free cells round each lot (0 = eaves touch the next house); yard: [min, max] cells from the lane to the front; gapAfter: cells left before the next house
 * (picked at random); ages: 0 new, 1 patched roof, 2 old; flat: share of flat roofs; chimney, balcony, leanTo: chances; attach: how much of the ROW_CHANCE of the street
 * the character keeps (1 = terraces and merchants join into rows as the street does, 0 = always stands free); sideOn: chance a house of the character stands gable-end to the lane, its door
 * facing along the lane (era 20, lots.js `sideOn`).
 */
export const CHARACTERS = {
  merchants: {hw: [2, 3, 3], d: [6, 7, 8], storeys: [[2, 3], [3, 3]], modes: [["jetty", 3], ["plain", 1]], gap: 1, yard: [0, 1], gapAfter: [0, 0, 1], ages: [1, 2, 2], flat: 0.4, chimney: 0.6, balcony: 0.35, leanTo: 0.1, attach: 1, sideOn: 0},
  terrace: {hw: [1, 2, 2], d: [4, 5, 6, 7], storeys: [[2, 4], [3, 2], [1, 1]], modes: [["plain", 2], ["jetty", 2]], gap: 0, yard: [0, 1], gapAfter: [0, 0, 0, 1, 3], ages: [0, 1, 2, 2], flat: 0.2, chimney: 0.5, balcony: 0.2, leanTo: 0, attach: 1, sideOn: 0.2},
  cottages: {hw: [1, 1, 2, 2], d: [3, 4, 5, 6], storeys: [[1, 5], [2, 1]], modes: [["plain", 1]], gap: 1, yard: [1, 3], gapAfter: [1, 2, 3, 5, 7], ages: [0, 1, 1, 2], flat: 0, chimney: 0.8, balcony: 0, leanTo: 0.35, attach: 0.8, sideOn: 0.5},
  farmsteads: {hw: [2, 3], d: [6, 7, 8, 9], storeys: [[1, 3], [2, 2]], modes: [["plain", 3], ["jetty", 1]], gap: 1, yard: [1, 3], gapAfter: [3, 5, 8], ages: [0, 1, 2], flat: 0, chimney: 0.75, balcony: 0.1, leanTo: 0.4, attach: 0, sideOn: 0.5},
  // variety295: two more kinds of house so that a village has more than one size class of cottage and farm: a long low house (barn-house, hall), and a manor of the biggest family on the lane
  longhouses: {hw: [2, 2, 3], d: [9, 10, 11, 12], storeys: [[1, 4], [2, 1]], modes: [["plain", 1]], gap: 1, yard: [1, 2], gapAfter: [2, 4, 6], ages: [0, 1, 2], flat: 0, chimney: 0.9, balcony: 0, leanTo: 0.3, attach: 0, sideOn: 0.6},
  manors: {hw: [3, 4, 4], d: [8, 9, 10], storeys: [[2, 3], [3, 2]], modes: [["plain", 2], ["jetty", 1]], gap: 1, yard: [2, 3], gapAfter: [3, 5, 8], ages: [0, 1], flat: 0.1, chimney: 1, balcony: 0.3, leanTo: 0.1, attach: 0, sideOn: 0.3},
};
/** Characters by where a stretch of lane lies: on the square, the inner stretch of a road, its outer stretch, a side lane. */
const CHARACTER_BY_PLACE = {rim: ["merchants", "terrace", "manors"], inner: ["merchants", "terrace", "terrace", "cottages", "manors"], outer: ["cottages", "farmsteads", "cottages", "longhouses"], side: ["cottages", "terrace", "farmsteads", "cottages", "longhouses"]};
/** Small plots by place, with weights: [[kind, weight], ...]. */
const INFILL = {inner: [["garden", 3], ["bench", 1], ["woodpile", 2], ["haystack", 1]], outer: [["garden", 2], ["field", 3], ["woodpile", 1], ["haystack", 2]]};

/** The sizes tried for a church, largest first (half width, depth of the nave): a smaller nave when the big one does not fit. */
const CHURCH_SIZES = [{hw: 3, d: 11}, {hw: 3, d: 9}, {hw: 2, d: 9}];
/** The landmark kinds (items.js itemSpec). */
const LANDMARK_KINDS = ["church", "forge", "mill"];

/** Pure function. Distance between two [x, z] cells. @example dist([0, 0], [3, 4]) // 5 */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Pure function of the random stream. One entry of a weighted list `[[value, weight], ...]`.
 *
 * @example weightedPick([["a", 1], ["b", 3]], () => 0.9) // "b"
 */
const weightedPick = (table, rnd) => {
  let t = rnd() * table.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of table) { if (t < w) return v; t -= w; }
  return table[table.length - 1][0];
};

/**
 * Pure function. The loop of rim cells turned `shift` places, so the same square starts its run of lots in a different place.
 *
 * @example turned([1, 2, 3, 4], 1) // [2, 3, 4, 1]
 */
const turned = (list, shift) => [...list.slice(shift), ...list.slice(0, shift)];

/**
 * Query. Plans an organic village.
 *
 * @param {object} site - assemble.makeSite result (gen, cx, cz, rnd, survey, palette, seed)
 * @returns {object} plan record (see assemble.finishPlan) with `streets` ([[x, z], ...] lane cells outside the square), `layout` (one record per home) and `landmarks`
 */
export function planOrganic(site) {
  const {gen, cx, cz, rnd, survey, seed, palette} = site;
  const blocked = (x, z) => survey.wet(x, z) || Math.max(Math.abs(x - cx), Math.abs(z - cz)) > LANE_HALF;

  /* ---------- the square ---------- */
  const pc = [cx + Math.round((rnd() * 2 - 1) * SQUARE_OFFSET), cz + Math.round((rnd() * 2 - 1) * SQUARE_OFFSET)];
  const plazaY = Math.max(SEA + 2, survey.mean(pc[0], pc[1], 2));
  const square = blob(pc[0], pc[1], SQUARE_RADIUS[0] + rnd() * (SQUARE_RADIUS[1] - SQUARE_RADIUS[0]), rnd, SQUARE_WOBBLE);
  const squareReach = Math.ceil(SQUARE_RADIUS[1] * (1 + SQUARE_WOBBLE)) + 1; // no cell of the square lies further out than this

  /* ---------- the web of lanes ---------- */
  const web = new Map(), surfaces = new Map(), laneKeys = new Set(), lanes = [];
  const addCells = (cells, surfaceOf, isLane) => { // a lane cell may lie in the square: it stays a square cell, but counts as a way through
    for (const c of cells) {
      const k = cellKey(c[0], c[1]);
      if (isLane) laneKeys.add(k);
      if (web.has(k)) continue;
      web.set(k, c); surfaces.set(k, surfaceOf(c));
    }
  };
  addCells(square.cells.map(([x, z]) => [x, z, plazaY, plazaY]), () => "cobble", false);
  const route = (a, b, o) => planLane(survey, rnd, seed, a, b, {stairs: false, blocked, ...o}).cells;
  for (const a of spreadAngles(2 + Math.floor(rnd() * (ENTRY_EXTRA + 1)), rnd, 0.25)) {
    const out = ENTRY_OUT[0] + rnd() * (ENTRY_OUT[1] - ENTRY_OUT[0]), edge = [Math.round(cx + Math.cos(a) * out), Math.round(cz + Math.sin(a) * out)];
    if (blocked(edge[0], edge[1])) continue; // a road that would start in water is not built: a lake keeps the road out
    const cells = route(edge, pc, {width: 2, sway: ENTRY_SWAY, waypoints: ENTRY_WAYPOINTS});
    lanes.push({cells, entry: true});
    addCells(thicken(cells, 2, survey.h), c => (dist(c, pc) <= COBBLE_RADIUS ? "cobble" : "dirt"), true);
  }
  for (let n = BRANCH_COUNT[0] + Math.floor(rnd() * (BRANCH_COUNT[1] + 1)); n > 0 && lanes.length; n--) {
    const parent = lanes[Math.floor(rnd() * lanes.length)], i = Math.floor(parent.cells.length * (0.2 + rnd() * 0.65)), from = parent.cells[i];
    const [tx, tz] = tangentAt(parent.cells, i), side = rnd() < 0.5 ? -1 : 1, len = BRANCH_LEN[0] + rnd() * (BRANCH_LEN[1] - BRANCH_LEN[0]);
    const angle = Math.atan2(tx * side, -tz * side) + (rnd() * 2 - 1) * BRANCH_TURN; // square on to the parent lane, turned a little
    let to = [Math.round(from[0] + Math.cos(angle) * len), Math.round(from[1] + Math.sin(angle) * len)];
    if (rnd() < LOOP_CHANCE) { // run on to the nearest cell of another lane: a back alley between two roads
      const near = lanes.filter(l => l !== parent).flatMap(l => l.cells).filter(c => dist(c, to) <= LOOP_RANGE).sort((p, q) => dist(p, to) - dist(q, to))[0];
      if (near) to = near;
    }
    if (blocked(to[0], to[1]) || dist(from, pc) <= squareReach + 1) continue; // a lane that would end in water or leave the village is not built; side lanes start on a road, not in the square
    const cells = route(from, to, {width: 1, sway: BRANCH_SWAY, waypoints: 1}), surface = rnd() < 0.5 ? "dirt" : "gravel";
    lanes.push({cells, entry: false});
    addCells(thicken(cells, 1, survey.h), () => surface, true);
  }
  const web_ = [...web.values()], ys = assignHeights(web_), stairs = stairFacings(web_, ys), laneSet = cellSet();
  web_.forEach(([x, z], i) => laneSet.set(x, z, {y: ys[i], stair: stairs[i], surface: surfaces.get(cellKey(x, z))}));

  /* ---------- plots ---------- */
  const taken = [], items = [];
  const inSquare = r => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].every(([x, z]) => web.get(cellKey(x, z))?.length === 4 && !laneKeys.has(cellKey(x, z)));
  const fits = r => r[0] >= cx - HOUSE_HALF && r[2] <= cx + HOUSE_HALF && r[1] >= cz - HOUSE_HALF && r[3] <= cz + HOUSE_HALF;
  const run = (cells, size, spec, opt) => { const got = lotsAlong({survey, rnd, cells, laneSet, taken, fits, size, spec, opt: {dry: true, ...opt}}); items.push(...got); return got; };
  const plain = vocabFor(palette);
  const landmark = (kind, cells, sizes, opt) => run(cells, t => sizes[t], sz => ({...itemSpec(kind, rnd, plain), hw: sz.hw, d: sz.d}), {gap: 1, yard: [0, 1], max: 1, start: 0, tries: sizes.length, ...opt});
  const rim = turned(rimCells(pc[0], pc[1], square.radiusAt, RIM_INSET), Math.floor(rnd() * 20));
  const entries = lanes.filter(l => l.entry), landmarks = [];

  if (rnd() < CHURCH_CHANCE && landmark("church", rim, CHURCH_SIZES).length) landmarks.push("church");
  if (entries.length && rnd() < FORGE_CHANCE) {
    const lane = entries[Math.floor(rnd() * entries.length)], cells = lane.cells.filter(c => dist(c, pc) >= FORGE_BAND[0] && dist(c, pc) <= FORGE_BAND[1]);
    if (cells.length > 4 && landmark("forge", cells, [itemSize("forge")]).length) landmarks.push("forge");
  }
  if (entries.length && rnd() < MILL_CHANCE) {
    const lane = entries.reduce((best, l) => (survey.h(...l.cells[0]) > survey.h(...best.cells[0]) ? l : best)); // the road that starts on the highest ground
    if (landmark("mill", lane.cells.slice(0, MILL_SPAN), [itemSize("mill")], {yard: [1, 2]}).length) landmarks.push("mill");
  }
  /* Market stalls stand in the square itself, facing the well; the first is always manned. */
  const wellKeepOut = [pc[0] - WELL_KEEP_OUT, pc[1] - WELL_KEEP_OUT, pc[0] + WELL_KEEP_OUT, pc[1] + WELL_KEEP_OUT];
  for (const a of spreadAngles(STALLS, rnd, 0.3)) {
    const r = square.radiusAt(a) - STALL_INSET, ox = Math.round(pc[0] + Math.cos(a) * r), oz = Math.round(pc[1] + Math.sin(a) * r), rot = facingToward(ox, oz, pc[0], pc[1]);
    const it = {...itemSpec("stall", rnd, plain), ox, oz, rot, L: plazaY, pad: false}, lot = lotOf(it, 0);
    if (!inSquare(lot) || rectsOverlap(lot, wellKeepOut) || taken.some(t => rectsOverlap(lot, t))) continue;
    if (!items.some(i => i.kind === "stall")) it.seed |= 1;
    taken.push(lot); items.push(it);
  }

  const homeVocabs = new Map(), vocabOf = name => {
    if (!homeVocabs.has(name)) { const c = CHARACTERS[name]; homeVocabs.set(name, vocabFor(palette, {storeys: c.storeys, modes: c.modes, chimney: c.chimney, balcony: c.balcony, stairs: 0.2, leanTo: c.leanTo, flowers: 0.6, spawnChance: 0.6, flat: c.flat})); }
    return homeVocabs.get(name);
  };
  const houses = (cells, place) => {
    const name = pick(CHARACTER_BY_PLACE[place], Math.floor(rnd() * 100)), c = CHARACTERS[name], v = vocabOf(name);
    const size = t => ({hw: Math.max(1, pick(c.hw, Math.floor(rnd() * 100)) - (t > 0 ? 1 : 0)), d: Math.max(MIN_DEPTH, Math.round(pick(c.d, Math.floor(rnd() * 100)) * (1 - SHRINK * t)))});
    const spec = sz => ({...homeItem(rnd, sz, v), ceiling: true, gapAfter: pick(c.gapAfter, Math.floor(rnd() * 100)), age: pick(c.ages, Math.floor(rnd() * 100)), seed: Math.floor(rnd() * 4294967296), character: name});
    const rowChance = ROW_CHANCE[place] * c.attach;
    /** Command (random stream). The neighbour a row takes on: another house of the street, now and then an arch house; a neighbour of the same height is re-rolled (a stepped roofline). */
    const next = (row, t) => {
      if (t === 0 && rnd() >= rowChance) return null;
      if (t === 0 && place !== "outer" && !row.some(r => r.kind === "arch") && rnd() < ARCH_CHANCE) return {sz: itemSize("arch"), h: {...itemSpec("arch", rnd, v), gapAfter: 0, age: pick(c.ages, Math.floor(rnd() * 100)), character: "arch"}};
      const sz = size(t); let h = spec(sz);
      if (h.storeys === row[row.length - 1].storeys && rnd() < STEP_ROOFLINE) h = spec(sz);
      return {sz, h};
    };
    return run(cells, size, spec, {gap: c.gap, yard: place === "rim" ? RIM_YARD : c.yard, maxRange: 4, sideOn: atLeast(gen, ERA_FACING) ? c.sideOn : 0, start: 2 + Math.floor(rnd() * 5), tries: HOUSE_TRIES, growYard: true, attach: rowChance > 0 ? {next, join: joinParty} : undefined, endHouse: place === "side"});
  };
  houses(rim, "rim");
  for (const lane of lanes) {
    if (!lane.entry) { houses(lane.cells, "side"); continue; }
    const split = lane.cells.findIndex(c => dist(c, pc) < INNER_RADIUS);
    houses(lane.cells.slice(0, split < 0 ? lane.cells.length : split), "outer");
    if (split >= 0) houses(lane.cells.slice(split), "inner");
  }
  for (const lane of lanes) { // the gaps: kitchen gardens, wood piles, haystacks and fields, but not everywhere: odd bits of meadow stay
    const table = INFILL[lane.entry ? "outer" : "inner"];
    let kind = null;
    const size = t => { if (t === 0) kind = weightedPick(table, rnd); return itemSize(kind); };
    run(lane.cells, size, () => ({...itemSpec(kind, rnd, plain), gapAfter: 2 + Math.floor(rnd() * 3)}), {gap: 0, yard: [0, 1], max: Math.ceil(lane.cells.length / INFILL_EVERY), start: 2 + Math.floor(rnd() * 6), maxRange: 4});
  }

  /* ---------- parts ---------- */
  const lampCells = spreadAngles(SQUARE_LAMPS, rnd, 0.2).map(a => [Math.round(pc[0] + Math.cos(a) * (square.radiusAt(a) - 0.5)), Math.round(pc[1] + Math.sin(a) * (square.radiusAt(a) - 0.5))])
    .filter(([x, z]) => ![-1, 0, 1].some(dz => [-1, 0, 1].some(dx => laneKeys.has(cellKey(x + dx, z + dz))))); // never on the way in
  const squarePart = {rect: [pc[0] - squareReach, pc[1] - squareReach, pc[0] + squareReach, pc[1] + squareReach], draw: b => {
    drawWell(makeFrame(b, pc[0], pc[1], 0), plazaY);
    for (const [x, z] of lampCells) if (b.inside(x, z)) drawLamp(makeFrame(b, x, z, 0), 0, plazaY, 0);
    drawFlagpole((x, y, z, id) => b.set(x, y, z, id), ID, pc[0] + 2, plazaY + 1, pc[1] + 2, FLAG_POLE, pickFlag(gen.hashAt(pc[0], plazaY, pc[1], FLAG_SALT)));
    for (const [dx, dz] of SQUARE_GNOMES) b.spawn("gnome", pc[0] + dx, plazaY + 1, pc[1] + dz);
  }};
  const homes = items.filter(h => h.kind === "home"), arches = items.filter(h => h.kind === "arch");
  const parts = [lanePart(laneSet, {surface: "dirt", clear: LANE_CLEAR}), ...itemParts(items), squarePart, ...entries.map(l => walkersPart(l.cells, laneSet, 1))];
  const rect = [cx - PLAN_REACH, cz - PLAN_REACH, cx + PLAN_REACH, cz + PLAN_REACH];
  const record = h => ({ox: h.ox, oz: h.oz, rot: h.rot, hw: h.hw, d: h.d, L: h.L, storeys: h.storeys, height: h.storeys * STOREY, roof: h.roof.kind === "flat" ? "flat" : h.roof.family, wall: h.walls[0], age: h.age, character: h.character, yard: h.yard, front: h.front, lot: h.lot, attached: !!(h.party?.l || h.party?.r), laneEnd: !!h.laneEnd});
  const backHouse = a => { const [du, dv] = rotateOffset(0, a.d + COURT_D, a.rot); return record({...a.back, ox: a.ox + du, oz: a.oz + dv, rot: a.rot, hw: BACK_HW, d: BACK_D, L: a.L, character: "court", lot: a.lot, party: null}); }; // the house at the back of an arch court faces the arch (and so the lane)
  const layout = [...homes.map(record), ...arches.flatMap(a => [record({...a, roof: {kind: "gable", family: a.roof.family}, character: "arch"}), backHouse(a)])];
  const streets = [...laneKeys].map(k => web.get(k)).filter(c => c.length === 3).map(([x, z]) => [x, z]); // lane cells outside the square
  return finishPlan(site, parts, {rect, houses: layout.length, radius: PLAN_REACH, level: plazaY, flag: pickFlag(gen.hashAt(pc[0], plazaY, pc[1], FLAG_SALT)), layout, streets, landmarks, landmarkSites: items.filter(h => LANDMARK_KINDS.includes(h.kind)).map(({kind, ox, oz, rot, hw, d, L, lot}) => ({kind, ox, oz, rot, hw, d, L, lot})), square: pc});
}
