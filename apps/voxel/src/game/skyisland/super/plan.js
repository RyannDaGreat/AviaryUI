/**
 * The plan of a super island: where everything stands. Pure data from the site and its body (shape.js); build.js draws it.
 *
 * The island is a market town in the middle (a round square with twelve houses round it: the inn, the stable and ten shops), six avenues that run out from the square (one to the
 * gate where the climbable chain arrives, one to the airship harbour, four to the farms), and farmsteads (a farmhouse, a barn, a pen, a field or an orchard) between and beyond, with windmills on
 * the rim and a few pastures. Everything is claimed on a raster first so nothing overlaps; the ground under every claimed place is levelled by a pad that feathers back into the meadow
 * (`padHeights`), so nothing hovers and nothing is cut.
 */
import {rng} from "../../noise.js";
import {Frame, facingTo} from "./frame.js";

/** The market square's radius, the radius of the level district round it, and its feather (blocks). */
const PLAZA_RADIUS = 15, DISTRICT_RADIUS = 28, DISTRICT_FEATHER = 10, HOUSE_FEATHER = 5;
/** Blocks kept free between the level district and the next pad (a pad of another level needs room to slope). */
const PAD_GAP = 1;
/** Pads other than the district's are levelled to this share of the meadow's height, at most this many blocks up or down (so pads of different places differ by at most 4). */
const PAD_LEVEL_SHARE = 0.4, PAD_LEVEL_LIMIT = 2;
/** A place must lie inside this share of the outline (the rim is worn and fenced). */
const EDGE_OK = 0.9;
/** Avenues: the corridor kept clear of buildings (blocks wide), and the distance from the middle out to which a corridor is kept clear for every avenue (the gate's and the harbour's are kept clear all the way). */
const AVENUE_CLEAR = 6, AVENUE_KEEP = 40;
/** Ring houses: the first front wall stands this far (blocks) from the middle, how far a house is pushed out when its spot is taken, and the tries. */
const RING_START = 17, RING_PUSH_TRIES = 30, RING_JITTER = [0, 0.12, -0.12, 0.25, -0.25];
/** Ring shops in order of the avenue arcs. `inn` and `stable` are the big special houses; the rest are shop keys of shops/kinds.js. */
const RING = ["inn", "bakery", "butcher", "greengrocer", "smith", "grocer", "stable", "provisions", "weaponsmith", "outfitter", "bookshop", "potion"];
/** Farmsteads wanted, the tries to place them, the nearest and farthest start (blocks from the middle; the farthest is a share of the radius), and field lengths tried (longest first). */
const FARMS = 9, FARM_TRIES = 3000, FARM_NEAREST = 40, FARM_FARTHEST = 0.7, FIELD_LENGTHS = [28, 22, 16, 10];
/** Farmstead layout in its frame: half width, house and barn size and place, yard depth, pen size, margin kept clear round it. */
export const FARM = {hw: 12, houseU: -7, barnU: 6, barnW: 9, barnD: 11, yard: 18, pen: [-11, -3, 8, 15], margin: 2, feather: 5};
/** Windmills wanted, their share of the radius, and the clear square (half side) they need. */
const MILLS = 3, MILL_RING = 0.8, MILL_CLEAR = 7;
/** Pastures standing alone: wanted, size (across, deep), animals. */
const PASTURES = 3, PASTURE_SIZE = [14, 10], PASTURE_ANIMALS = 5;
/** Harbour: the pier's half width and length beyond the rim, and the quay behind it (blocks). */
export const HARBOUR = {pierHalf: 2, pierOut: 30, quayBack: 10, quayHalf: 9, setIn: 8};
/** Gatehouse: how far inside the rim its front stands (blocks), and its pad radius. */
const GATE_SET_IN = 3, GATE_PAD = 9;
/** Animals of a farm pen by farm, and the kinds that live on a super island's pastures. */
const PEN_ANIMALS = ["sheep", "cow", "pig", "chicken", "goat", "sheep"];

/** Pure function. Angle (radians, 0..2pi) of a point. @example angleOf(0, 1) // 1.5707963267948966 */
const angleOf = (x, z) => (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2);

/**
 * Pure function. The avenue angles: the gate's, the harbour's (the gate's opposite, snapped to an axis so the pier is straight), and one in the middle of each arc between them.
 *
 * @param {number} gate - radians
 * @returns {{angles: number[], harbour: number}} four angles sorted ascending, and the harbour's
 * @example planAvenues(0).angles.length // 4
 * @example planAvenues(0.2).harbour // 3.141592653589793 (the axis nearest to the opposite of the gate)
 */
export function planAvenues(gate) {
  const turn = Math.PI * 2, quarter = Math.PI / 2, harbour = (Math.round((gate + Math.PI) / quarter) * quarter + turn) % turn, g = (gate + turn) % turn;
  const between = (a, b) => [((a + (b - a + turn) % turn / 2) + turn) % turn];
  const angles = [g, harbour, ...between(g, harbour), ...between(harbour, g)].sort((a, b) => a - b);
  return {angles, harbour};
}

/**
 * Query. Plans a super island.
 *
 * @param {object} site - super site (site.js) @param {object} shape - makeShape(site)
 * @returns {object} {pads, houses, farms, mills, pastures, avenues, gate, harbour, plaza, claim}: see the fields below; `claim` is the raster (shape.size squared, 0 free, 1 building, 2 road, 3 field)
 */
export function planIsland(site, shape) {
  const rand = rng(site.seed ^ 0x51ed270b), R = site.radius;
  const claim = new Uint8Array(shape.size * shape.size);
  const dummy = () => {};
  const freeCell = (x, z) => shape.rr(x, z) <= EDGE_OK && !claim[shape.cell(x, z)];
  const rectFree = (x0, z0, x1, z1) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!freeCell(x, z)) return false; return true; };
  const mark = (x0, z0, x1, z1, value) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (Math.abs(x) <= shape.reach && Math.abs(z) <= shape.reach) claim[shape.cell(x, z)] = value; };
  const markDisc = (cx, cz, r, value) => { for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) if (Math.hypot(x - cx, z - cz) <= r) claim[shape.cell(x, z)] = value; };
  /** The level a farm, pasture or mill pad is cut to: a gentler copy of the meadow there (a hill is flattened, not removed), so neighbouring pads never differ by more than a few blocks. */
  const base = (x, z) => Math.max(-PAD_LEVEL_LIMIT, Math.min(PAD_LEVEL_LIMIT, Math.round(shape.base(x, z) * PAD_LEVEL_SHARE)));
  const plan = {pads: [], houses: [], farms: [], mills: [], pastures: [], avenues: [], plaza: {radius: PLAZA_RADIUS, level: 0}, claim};

  // the square, and the level district round it
  markDisc(0, 0, PLAZA_RADIUS + 1, 1);
  plan.pads.push({shape: "circle", x: 0, z: 0, r: DISTRICT_RADIUS, level: 0, feather: DISTRICT_FEATHER});

  // avenues: the gate's, the harbour's and four more; corridors are kept clear
  const gate = (site.chains[0].angle + Math.PI * 2) % (Math.PI * 2), {angles, harbour} = planAvenues(gate);
  const rimDistance = angle => { let d = R * 0.5; while (shape.rr(Math.round(Math.cos(angle) * d), Math.round(Math.sin(angle) * d)) <= 1) d += 0.5; return d - 0.5; };
  for (const angle of angles) {
    const edge = rimDistance(angle), to = [Math.cos(angle) * (edge - 4), Math.sin(angle) * (edge - 4)];
    plan.avenues.push({angle, from: [Math.cos(angle) * PLAZA_RADIUS, Math.sin(angle) * PLAZA_RADIUS], to});
    const keep = Math.abs(angle - gate) < 1e-9 || Math.abs(angle - harbour) < 1e-9 ? edge - 4 : AVENUE_KEEP;
    for (let d = PLAZA_RADIUS; d <= keep; d += 1) markDisc(Math.round(Math.cos(angle) * d), Math.round(Math.sin(angle) * d), AVENUE_CLEAR / 2, 2);
  }

  // the gatehouse at the rim where the climbable chain arrives; its front looks out
  const gateEdge = rimDistance(gate), gx = Math.round(Math.cos(gate) * (gateEdge - GATE_SET_IN)), gz = Math.round(Math.sin(gate) * (gateEdge - GATE_SET_IN));
  plan.gate = {x: gx, z: gz, facing: facingTo(0, 0, Math.cos(gate), Math.sin(gate)), angle: gate, level: base(gx, gz)};
  plan.pads.push({shape: "circle", x: gx, z: gz, r: GATE_PAD, level: plan.gate.level, feather: 6});
  markDisc(gx, gz, GATE_PAD, 1);

  // the harbour: a quay at the rim and a pier out into the sky; its frame looks in, so v runs outward
  const hEdge = rimDistance(harbour), hx = Math.round(Math.cos(harbour) * (hEdge - HARBOUR.setIn)), hz = Math.round(Math.sin(harbour) * (hEdge - HARBOUR.setIn));
  plan.harbour = {x: hx, z: hz, facing: facingTo(hx, hz, 0, 0), angle: harbour, level: base(hx, hz)};
  {
    const fr = new Frame(dummy, hx, hz, plan.harbour.facing), [x0, z0, x1, z1] = fr.rect(-HARBOUR.quayHalf, -HARBOUR.quayBack, HARBOUR.quayHalf, 6);
    plan.pads.push({shape: "rect", x0, z0, x1, z1, level: plan.harbour.level, feather: 5});
    mark(x0, z0, x1, z1, 1);
  }

  // the twelve houses of the ring, spread over the arcs between the avenues
  const arcs = angles.map((a, i) => [a, i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2]);
  const slots = [];
  for (const [a, b] of arcs) { const n = Math.max(1, Math.floor((b - a) / 0.45)); for (let k = 0; k < n; k++) slots.push(a + (b - a) * (k + 0.5) / n); }
  const kinds = RING.slice(0, slots.length);
  slots.forEach((angle, i) => {
    const kind = kinds[i % kinds.length], big = kind === "inn", stable = kind === "stable";
    const w = big ? 11 : stable ? 13 : 7 + 2 * Math.floor(rand() * 2), d = big ? 9 : stable ? 7 : 7 + Math.floor(rand() * 2), hw = (w - 1) / 2;
    for (const jitter of RING_JITTER) for (let push = 0; push < RING_PUSH_TRIES; push++) {
      const rho = RING_START + push, x = Math.round(Math.cos(angle + jitter) * rho), z = Math.round(Math.sin(angle + jitter) * rho), facing = facingTo(x, z, 0, 0);
      const [x0, z0, x1, z1] = new Frame(dummy, x, z, facing).rect(-hw - 1, -3, hw + 1, d + 1);
      if (!rectFree(x0, z0, x1, z1)) continue;
      mark(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 1);
      plan.pads.push({shape: "rect", x0: x0 - 1, z0: z0 - 1, x1: x1 + 1, z1: z1 + 1, level: 0, feather: HOUSE_FEATHER});
      plan.houses.push({kind, x, z, facing, w, d, level: 0, wall: i % 3, roof: i % 4, floors: big ? 3 : 2});
      return;
    }
  });

  markDisc(0, 0, DISTRICT_RADIUS + PAD_GAP, 4); // the level district is not built over by a farm: two pads of different levels need room between them to slope

  // windmills on the rim, on hills
  for (let k = 0; k < MILLS; k++) {
    for (let t = 0; t < 40; t++) {
      const a = gate + Math.PI / 3 + k * Math.PI * 2 / MILLS + (rand() - 0.5) * 0.5, rho = R * MILL_RING * (0.9 + 0.2 * rand());
      const x = Math.round(Math.cos(a) * rho), z = Math.round(Math.sin(a) * rho);
      if (!rectFree(x - MILL_CLEAR, z - MILL_CLEAR, x + MILL_CLEAR, z + MILL_CLEAR)) continue;
      mark(x - MILL_CLEAR, z - MILL_CLEAR, x + MILL_CLEAR, z + MILL_CLEAR, 1);
      const level = base(x, z);
      plan.mills.push({x, z, level, facing: facingTo(x, z, 0, 0)});
      plan.pads.push({shape: "circle", x, z, r: MILL_CLEAR - 1, level, feather: 5});
      break;
    }
  }

  // farmsteads: the house and barn face the middle; behind them (outward) the pen, then a field or an orchard
  for (let t = 0, placed = 0; t < FARM_TRIES && placed < FARMS; t++) {
    const a = rand() * Math.PI * 2, rho = FARM_NEAREST + rand() * (R * FARM_FARTHEST - FARM_NEAREST), x = Math.round(Math.cos(a) * rho), z = Math.round(Math.sin(a) * rho), facing = facingTo(x, z, 0, 0);
    const fr = new Frame(dummy, x, z, facing);
    for (const length of FIELD_LENGTHS) {
      const [x0, z0, x1, z1] = fr.rect(-FARM.hw - 1, -3, FARM.hw + 1, FARM.yard + length + 1);
      if (!rectFree(x0 - FARM.margin, z0 - FARM.margin, x1 + FARM.margin, z1 + FARM.margin)) continue;
      mark(...fr.rect(-FARM.hw - 1, 0, FARM.hw + 1, FARM.yard + length + 1), 3);
      const level = base(x, z), kind = placed % 3 === 2 ? "orchard" : "field";
      plan.farms.push({x, z, facing, level, length, kind, seed: Math.floor(rand() * 1000), animals: PEN_ANIMALS[placed % PEN_ANIMALS.length]});
      plan.pads.push({shape: "rect", x0, z0, x1, z1, level, feather: FARM.feather});
      placed++;
      break;
    }
  }

  // pastures standing alone
  for (let k = 0; k < PASTURES; k++) for (let t = 0; t < 80; t++) {
    const a = rand() * Math.PI * 2, rho = R * (0.35 + 0.5 * rand()), x = Math.round(Math.cos(a) * rho), z = Math.round(Math.sin(a) * rho), facing = facingTo(x, z, 0, 0);
    const fr = new Frame(dummy, x, z, facing), [x0, z0, x1, z1] = fr.rect(0, 0, PASTURE_SIZE[0], PASTURE_SIZE[1]);
    if (!rectFree(x0 - FARM.margin, z0 - FARM.margin, x1 + FARM.margin, z1 + FARM.margin)) continue;
    mark(x0, z0, x1, z1, 3);
    const level = base(x, z);
    plan.pastures.push({x, z, facing, level, animals: PEN_ANIMALS[(k + 1) % PEN_ANIMALS.length], count: PASTURE_ANIMALS});
    plan.pads.push({shape: "rect", x0, z0, x1, z1, level, feather: 5});
    break;
  }
  return plan;
}

/**
 * Pure function. The ground row of every cell after the pads: the meadow's `base`, pulled toward each pad's level by its cover (1 inside the pad, falling to 0 over its feather). Where
 * pads overlap the level is the cover-weighted mean; the cells inside a pad itself are exactly its level, so floors lie flush.
 *
 * @param {object} shape - makeShape @param {object[]} pads - plan.pads
 * @returns {(x: number, z: number) => number} the top row of the island at a cell
 */
export function padHeights(shape, pads) {
  const size = shape.size, sum = new Float32Array(size * size), weighted = new Float32Array(size * size), core = new Int16Array(size * size).fill(-32768);
  for (const p of pads) {
    const x0 = (p.shape === "circle" ? p.x - p.r : p.x0) - p.feather, x1 = (p.shape === "circle" ? p.x + p.r : p.x1) + p.feather, z0 = (p.shape === "circle" ? p.z - p.r : p.z0) - p.feather, z1 = (p.shape === "circle" ? p.z + p.r : p.z1) + p.feather;
    for (let x = Math.max(-shape.reach, Math.floor(x0)); x <= Math.min(shape.reach, Math.ceil(x1)); x++) for (let z = Math.max(-shape.reach, Math.floor(z0)); z <= Math.min(shape.reach, Math.ceil(z1)); z++) {
      const out = p.shape === "circle" ? Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r) : Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1));
      const t = Math.min(1, out / p.feather), cover = out <= 0 ? 1 : 1 - t * t * (3 - 2 * t), i = shape.cell(x, z);
      if (cover <= 0) continue;
      sum[i] += cover; weighted[i] += cover * p.level;
      if (out <= 0) core[i] = p.level;
    }
  }
  return (x, z) => {
    const i = shape.cell(x, z), b = shape.base(x, z);
    if (core[i] !== -32768) return core[i];
    if (sum[i] === 0) return b;
    const cover = Math.min(1, sum[i]), mean = weighted[i] / sum[i];
    return Math.round(b + (mean - b) * cover);
  };
}
