/**
 * Organic town layout: streets and the parcels along them. A town grows the way real ones do (every value invented, not approved by owner,
 * each with its reason):
 *  - The core is the market square at the town's centre, where the sim put the town (its reason: water, crossing, mine mouth).
 *  - A street leaves the square towards every road to another town (people walk there), so the street pattern of a town is the pattern of
 *    its roads: two towns with different neighbours look different. A road through a town goes on across it (the opposite street), and a
 *    back lane crosses the main street, so a town with one road is still a crossroads.
 *  - A street is not ruler-straight: it swings sideways as it goes (a lane follows the ground and what was built first), a gentle sine whose
 *    phase comes from the road's bearing.
 *  - Parcels are laid along both sides of a street from the square outward, in the sim's build order, the next one always on the street whose
 *    built end is nearest the square: the oldest buildings are at the core, and the town grows along its streets.
 *  - Land is dear near the market, so parcels there are narrow and deep (burgage plots); at the edge land is cheap and parcels are wide and
 *    shallow. The house stands on the street at the core and is set back at the edge (a yard in front).
 *  - A building faces its street. A parcel that would sit on water or steep ground (site.blocked) or on another parcel is skipped: the street
 *    goes on past it.
 * Pure code on integers and floats; the same input gives the same plan.
 */

/** Distance (blocks along a street) at which parcels begin: just past the market square. */
export const STREET_START = 13;
/** Blocks along a street a free slot (and the first water on its lane) is looked for: past this the street is taken to run on without a gap (an old limit of the layout, not approved by owner). */
const STREET_SEARCH = 400;
/**
 * Half the width of the lane between the two rows of parcels (lane cells = 2 * LANE_HALF - 1 = 5). Each building clears one block of margin, so 3 cells stay free: a cart street
 * (the main streets, which carry the roads' traffic) is 2 wide, a footpath 1 wide.
 */
export const LANE_HALF = 3;
/** Blocks of margin round a building lot that paintLot grades with it (paint.js: x0 - 1 .. x1 + 1): a parcel is judged steep over its rectangle plus this. */
const PAD_MARGIN = 1;
/**
 * How far a street swings from its straight line (blocks) and over what distance it completes one swing. A STAND-IN: on flat ground the swing has no reason, it only
 * keeps streets from being ruler-straight. When the terrain query (layoutParcels `blocked`, a slope) is wired, a street must bend because of the ground and these go.
 */
export const BEND_AMPLITUDE = 4, BEND_WAVELENGTH = 38;
/** The building a band's frontage and depth were made for (blocks square): a parcel for a building of another size gets the band's spare room (frontage - BASE_LOT, depth - BASE_LOT) added to that size. */
export const BASE_LOT = 9;
/** Distance bands from the centre (blocks): parcel [frontage, depth, setback of the building from the street] for a BASE_LOT building, narrow and deep near the market. */
export const BANDS = [
  {until: 30, frontage: 11, depth: 14, setback: 1},
  {until: 52, frontage: 12, depth: 12, setback: 2},
  {until: Infinity, frontage: 13, depth: 11, setback: 2},
];
/** Smallest gap between two buildings of different parcels is 2 (each clears a one-block margin); parcels are non-overlapping with this extra space between their rectangles. */
export const PARCEL_GAP = 0;
/** Smallest gap (blocks) between parcels of different rows or streets: two buildings facing across a bend of a lane must still leave the 2 blocks their margins need. */
export const ROW_GAP = 2;
/** Two roads whose bearings are closer than this (cosine of the angle) share one street. */
export const SAME_STREET_COS = Math.cos(Math.PI / 5);

/**
 * Pure function. The streets of a town: one per distinct road bearing, then the opposite of the first (a road goes on through the town), then a back lane across it.
 *
 * @param {Array<{x: number, z: number}>} towards - block-space direction vectors (or positions relative to the centre) of the roads leaving the town
 * @returns {Array<{dir: number[], axis: number, sign: number, slope: number, phase: number}>} dir unit vector [dx, dz]; axis 0 = the street runs along x, 1 = along z; sign +1/-1 along that axis; slope = lateral drift per block along the axis; phase of the swing
 * @example streetsOf([{x: 100, z: 0}]).map(s => s.dir.map(Math.round).join()) // ["1,0", "-1,0", "0,1"]
 * @example streetsOf([]).length // 3
 */
export function streetsOf(towards) {
  const dirs = [];
  const add = (dx, dz) => { const len = Math.hypot(dx, dz); if (len && !dirs.some(d => d[0] * dx / len + d[1] * dz / len > SAME_STREET_COS)) dirs.push([dx / len, dz / len]); };
  for (const t of towards) add(t.x, t.z);
  if (!dirs.length) add(1, 0);
  const first = dirs[0];
  if (dirs.length < 3) add(-first[0], -first[1]);
  if (dirs.length < 3) add(-first[1], first[0]);
  return dirs.map(([dx, dz]) => {
    const axis = Math.abs(dx) >= Math.abs(dz) ? 0 : 1, major = axis === 0 ? dx : dz, minor = axis === 0 ? dz : dx;
    return {dir: [dx, dz], axis, sign: Math.sign(major), slope: minor / Math.abs(major), phase: Math.atan2(dz, dx)};
  });
}

/** Pure function. Lateral offset (blocks) of a street at distance u along its axis: its drift plus its swing. @example lateralAt({slope: 0, phase: 0}, 0) // 0 */
export const lateralAt = (street, u) => street.slope * u + BEND_AMPLITUDE * Math.sin(u / BEND_WAVELENGTH * 2 * Math.PI + street.phase) * Math.min(1, u / BEND_WAVELENGTH);

/**
 * Spare frontage (blocks) a parcel may have on top of its band's, and spare setback (blocks of yard between the lane and the building), each picked from a list by a hash of the parcel's number:
 * buildings stand at unequal distances from their neighbours (3 to 11 blocks, never fewer than the 2 their margins need) and the front line of a street is not a ruler line. Most parcels get little
 * or nothing, a few get a lot, as plots are in a town that grew by sale and inheritance (invented, not approved by owner).
 */
export const EXTRA_FRONTAGE = [0, 0, 0, 1, 2, 3, 5, 7], EXTRA_SETBACK = [0, 0, 0, 1, 1, 2];

/**
 * Pure function. A 32-bit hash of a parcel number and a salt (integer mixing, no randomness: the same parcel always gets the same value, and a parcel's number never changes: lotledger.js).
 * @param {number} i - parcel number @param {number} salt
 * @returns {number} 0 .. 2^32 - 1
 * @example mix(3, 1) === mix(3, 1) // true
 * @example mix(3, 1) !== mix(3, 2) // true
 */
export function mix(i, salt) {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}

/**
 * Pure function. The spare frontage and spare setback of parcel number i.
 * @param {number} i @returns {{extra: number, lead: number}}
 * @example spareOf(0) // {extra: 0, lead: 1}
 */
export const spareOf = i => ({extra: EXTRA_FRONTAGE[mix(i, 1) % EXTRA_FRONTAGE.length], lead: EXTRA_SETBACK[mix(i, 2) % EXTRA_SETBACK.length]});

/** Pure function. The band of the parcel at a distance from the centre. @example bandOf(10).frontage // 11 */
export const bandOf = d => BANDS.find(b => d < b.until);

const overlaps = (a, b, gap) => a[0] < b[2] + 1 + gap && b[0] < a[2] + 1 + gap && a[1] < b[3] + 1 + gap && b[1] < a[3] + 1 + gap;

/** Distance (blocks) along a street between the cross lanes that branch off it. A cross lane is how a town fills the land between its main streets. */
export const BRANCH_EVERY = 34;
/** A main street's footpath starts this far before its first parcel (blocks), so it meets the market square. */
export const LANE_FROM = 3;

/**
 * Pure function. The rectangle of the parcel on one side of a street with its near edge at distance u along the street, and the street's lateral line there.
 *
 * @param {object} st - a street (streetsOf, or a branch made by layoutParcels): dir/axis/sign/slope/phase plus origin [ox, oz] and start (distance where parcels begin)
 * @param {number} side - +1 or -1: the side of the street (larger or smaller lateral coordinate) @param {number} u - distance along the street from its origin
 * @returns {{rect: number[], groundRect: number[], band: object, lat: number, along: number}} groundRect: the rect without the reserve ground behind the building (the ground that is judged steep: a spoil heap may lie on a slope)
 * @example parcelAt({axis: 0, sign: 1, slope: 0, phase: 0, origin: [0, 0], start: 13}, 1, 13).rect // [13, 2, 23, 15]
 */
export function parcelAt(st, side, u, size = {w: BASE_LOT, d: BASE_LOT}) {
  const [ox, oz] = st.origin, along = (st.axis === 0 ? ox : oz) + st.sign * u, lat0 = st.axis === 0 ? oz : ox;
  const mid = st.axis === 0 ? [along, lat0] : [lat0, along], band = bandOf(Math.hypot(...mid));
  const lead = size.lead ?? 0, frontage = Math.max(size.w, size.reserve?.w ?? 0) + band.frontage - BASE_LOT + (size.extra ?? 0), depth = size.d + (size.reserve?.d ?? 0) + band.depth - BASE_LOT + lead; // reserve: ground kept free behind the building (layout.js PIT_HEAP) // the building's size plus the band's spare room, plus this parcel's own (spareOf)
  let hi = -Infinity, lo = Infinity; // the lane drifts under the parcel: the parcel keeps clear of the lane at its worst point
  for (let k = 0; k < frontage; k++) { const l = laneLat(st, u + k); hi = Math.max(hi, l); lo = Math.min(lo, l); }
  const lat = lat0 + laneLat(st, u);
  const a0 = st.sign > 0 ? along : along - frontage + 1, a1 = a0 + frontage - 1;
  const l0 = side > 0 ? lat0 + hi + LANE_HALF : lat0 + lo - LANE_HALF - depth + 1, l1 = l0 + depth - 1;
  const behind = size.reserve?.d ?? 0, f0 = side > 0 ? l0 : l0 + behind, f1 = side > 0 ? l1 - behind : l1; // the lateral span of the parcel without the reserve ground behind the building (the street is at l0 on the positive side, at l1 on the negative)
  const across = (m0, m1) => (st.axis === 0 ? [a0, m0, a1, m1] : [m0, a0, m1, a1]);
  return {rect: across(l0, l1), groundRect: across(f0, f1), band, lat, along, frontage, depth, lead};
}

/** Pure function. Lane centre (blocks off the street's origin line, rounded) at distance u along the street; straight until the parcels begin. @example laneLat({slope: 0, phase: 0, start: 13}, 5) // 0 */
export const laneLat = (st, u) => {
  const memo = st.latMemo; // layoutParcels gives each of its streets an array: the same distances are asked again and again while it searches slots
  if (memo === undefined) return Math.round(lateralAt(st, Math.max(0, u - st.start)));
  return memo[u] ??= Math.round(lateralAt(st, Math.max(0, u - st.start)));
};

/**
 * Pure function. The cells of a street's lane (one block wide, no gaps; two wide where `wide`, a cart street), from distance `from` to `to` along it: where the town's footpath runs.
 * @param {object} st - a street (origin, axis, sign, slope, phase, start) @param {number} from @param {number} to
 * @returns {number[][]} [x, z] cells in order along the lane
 * @example laneCells({axis: 0, sign: 1, slope: 0, phase: 0, start: 13, origin: [0, 0]}, 0, 2) // [[0, 0], [1, 0], [2, 0]]
 */
export function laneCells(st, from, to) {
  const [ox, oz] = st.origin, out = [];
  let prev = null;
  for (let u = from; u <= to; u++) {
    const along = (st.axis === 0 ? ox : oz) + st.sign * u, lat = (st.axis === 0 ? oz : ox) + laneLat(st, u);
    if (prev !== null) for (let l = prev; l !== lat; l += Math.sign(lat - l)) out.push(st.axis === 0 ? [along, l] : [l, along]);
    out.push(st.axis === 0 ? [along, lat] : [lat, along]); prev = lat;
    if (st.wide) out.push(st.axis === 0 ? [along, lat + 1] : [lat + 1, along]); // a cart street is two wide
  }
  return out;
}

/**
 * Pure function (deterministic). Lays `count` parcels along the streets in build order. Each step takes the free slot nearest the market square among the
 * open ends of all streets, so the town grows outward in rings of roughly equal age. When a street has run BRANCH_EVERY blocks past its last cross lane it
 * leaves a lane-wide gap and a cross lane starts there (one per side), which then gets parcels of its own: the main streets fill in with side streets.
 *
 * @param {number} count - parcels wanted, oldest first (a parcel is for a building: see `sizes`)
 * @param {Array} streets - streetsOf result @param {number[]} square - [x0, z0, x1, z1] of the market square relative to the centre (cleared 2 blocks around it)
 * @param {(x: number, z: number) => boolean} [blocked] - relative cells a parcel may not cover (water, a cliff); default none
 * @param {(x: number, z: number) => boolean} [wet] - relative cells under water: a street ends before its lane would run into one (default none)
 * @param {(rect: number[]) => boolean} [steep] - whether the ground over a relative rectangle [x0, z0, x1, z1] rises and falls too much for a building (a cliff or hillside): a parcel there is passed over (default never)
 * @param {Array<{k: number, side: number, at: number, slot: object}|undefined>} [fixed] - the `spot` (a result parcel's) of each parcel laid before, oldest first: it is put where it stood, whatever the ground and the other towns say now. A parcel never moves (layout.js townPlan)
 * @param {Array<{w: number, d: number}>} [sizes] - the building of each parcel in build order (w along the frontage, d inward): the parcel is that size plus its band's spare room; missing entries are BASE_LOT square
 * @returns {{parcels: Array<{rect: number[], face: string, street: number, side: number, band: object}>, lanes: object[]}} parcels (lanes: the streets, for laneCells); a parcel has rect [x0, z0, x1, z1] relative to the centre; face = the side of the parcel the street lies on, where the door looks
 * @example layoutParcels(2, streetsOf([{x: 1, z: 0}]), [-9, -9, 6, 6]).parcels.length // 2
 */
export function layoutParcels(count, streets, square, blocked = () => false, sizes = [], wet = () => false, steep = () => false, fixed = []) {
  const padded = [square[0] - 2, square[1] - 2, square[2] + 2, square[3] + 2], placed = [], out = [];
  const all = streets.map(s => ({...s, origin: [0, 0], start: STREET_START, branchAt: STREET_START + BRANCH_EVERY, latMemo: []}));
  const ends = []; // open ends: {street index, side, u, slot}
  let skippedSteep = false; // set when a slot was passed over only for its hillside: a street whose every slot is that steep ends there (like a street at water), it is not an error
  const grown = rect => rect.map((v, i) => v + (i < 2 ? -LANE_HALF : LANE_HALF)); // the lane the door opens on and the room to walk round are judged with the parcel
  const onBlocked = rect => { const yes = cellsBlocked(rect, blocked); skippedSteep ||= yes; return yes; }; // a slot on blocked ground (water, a cliff) passed over: a street whose every slot is blocked ends there, it is not an error (the ground is judged at every distance from the town)
  const tooSteep = rect => { const yes = steep(rect.map((v, i) => v + (i < 2 ? -PAD_MARGIN : PAD_MARGIN))); // the ground round the building is cut and filled out to its margin (paint.js paintLot)
    skippedSteep ||= yes; return yes; };
  const CELL_SPAN = 65536, CELL_OFFSET = 32768; // a cell's key is one number: cells are whole blocks well inside +-32768, so (x, z) and the key map one to one (a string key per cell made the plan slow)
  /** Pure function. One number for a cell. @example cellKey(0, 0) === cellKey(0, 0) && cellKey(1, 0) !== cellKey(0, 1) // true */
  const cellKey = (x, z) => (x + CELL_OFFSET) * CELL_SPAN + (z + CELL_OFFSET);
  const laneAt = new Map(); // cellKey -> index of the street whose lane covers the cell, for every lane laid so far (up to its `to`)
  const laneFirst = st => (st.start === STREET_START ? st.start - LANE_FROM : 0), laneOf = (st, from, to) => laneCells({...st, wide: st.start === STREET_START}, from, to);
  const laneBox = new Map(); // street index -> [x0, z0, x1, z1] box round every lane cell laid so far (a lane is a thin line, so most slots miss every other street's box)
  /** Query. Whether the box of any other street's lane touches the rect: only then can a lane cell of another street be inside it. */
  const laneNear = (rect, k) => { for (const [j, b] of laneBox) if (j !== k && b[0] <= rect[2] && rect[0] <= b[2] && b[1] <= rect[3] && rect[1] <= b[3]) return true; return false; };
  const laidTo = new Map(); // street index -> distance up to which its lane cells are in laneAt
  const taken = new Set(); // cellKey of every cell of every parcel placed so far (a lane stretch is checked cell by cell: a scan of all parcels per cell made a plan take seconds)
  const scans = new Map(); // street index -> {parcels, first, scanned, hit}: how far the lane from `first` was walked and the first distance where it meets a placed parcel (Infinity: none yet)
  /**
   * Query (memoises in `scans`). Whether the lane of street st (index k) from distance `first` to `uEnd` crosses a placed parcel. The lane is walked one step at a time and only as far as asked, so the
   * search along a street (every u up to STREET_SEARCH, uEnd growing by one each) costs one walk, not one per u.
   */
  const chunks = new Map(); // street index -> Map(to * 2 + (from === to ? 1 : 0) -> cellKeys of its lane from `from` to `to`): a street's lane never changes, the scan below walks it again after every parcel
  const laneKeys = (st, k, from, to) => {
    if (!chunks.has(k)) chunks.set(k, new Map());
    const mine = chunks.get(k), id = to * 2 + (from === to ? 1 : 0);
    if (!mine.has(id)) mine.set(id, laneOf(st, from, to).map(([x, z]) => cellKey(x, z))); // from is to - 1 or to (laneHits), so (to, from === to) names the chunk
    return mine.get(id);
  };
  const laneHits = (st, k, first, uEnd) => {
    let m = scans.get(k);
    if (!m || m.parcels !== placed.length || m.first !== first) { m = {parcels: placed.length, first, scanned: first - 1, hit: Infinity}; scans.set(k, m); }
    while (m.hit === Infinity && m.scanned < uEnd) {
      const u = m.scanned + 1;
      if (laneKeys(st, k, Math.max(first, u - 1), u).some(key => taken.has(key))) m.hit = u;
      m.scanned = u;
    }
    return m.hit <= uEnd;
  };
  /**
   * Query. Whether a parcel slot of street k leaves every lane clear of buildings: no other street's lane runs through the slot, and the stretch of lane that k grows to reach the slot crosses no parcel already placed
   * (a building on a lane stood in the way of everyone who walks it; the lane was a line that nothing but its own street's parcels respected). Sets skippedSteep when it says no, so a street the lanes close in simply ends.
   */
  let pastLane = false; // set by laneClear: the stretch of lane it checked meets a placed parcel at or before the slot's own distance (every slot further along fails the same way)
  let relaxed = false; // set while a parcel is placed that no street offers a lane-clear slot for (below): laneClear then says yes
  const laneClear = (slot, k, u) => {
    if (relaxed) return true;
    const st = all[k], first = st.to ?? laneFirst(st);
    let clear = !laneHits(st, k, first, Math.max(first, u + slot.frontage));
    pastLane = !clear && scans.get(k).hit <= u;
    if (clear && laneNear(slot.rect, k)) for (let z = slot.rect[1]; clear && z <= slot.rect[3]; z++) for (let x = slot.rect[0]; x <= slot.rect[2]; x++) { const o = laneAt.get(cellKey(x, z)); if (o !== undefined && o !== k) { clear = false; break; } }
    skippedSteep ||= !clear;
    return clear;
  };
  const free = (slot, k, side, u, size) => !overlaps(slot.rect, padded, 0) && !placed.some(r => overlaps(slot.rect, r.rect, r.k === k && r.side === side ? PARCEL_GAP : ROW_GAP)) && !onBlocked(grown(slot.rect)) && (size.slope || !tooSteep(slot.groundRect)) && laneClear(slot, k, u); // the lane the door opens on is in the check: a lane cell under water pulled a lot 26 blocks into the ground (paint.js levelLots)
  const sizeAt = i => ({...(sizes[i] ?? {w: BASE_LOT, d: BASE_LOT}), ...spareOf(i)}); // the building the i-th parcel is for, with the spare room of that parcel
  /** Query. The distance along a street where its lane first runs into blocked ground (water): the street ends before it, so no lane is under water. Infinity when the lane stays clear. */
  let crossing = false; // set when every street has ended at water with parcels still to place: the streets then run on over it (a town hemmed in by water still gives every building a parcel)
  const limitOf = st => {
    if (crossing) return Infinity;
    if (st.limit === undefined) {
      const first = st.start === STREET_START ? st.start - LANE_FROM : 0;
      st.limit = Infinity;
      for (let u = first; u < st.start + STREET_SEARCH; u++) if (laneCells({...st, wide: st.start === STREET_START}, Math.max(first, u - 1), u).some(([x, z]) => wet(x, z))) { st.limit = u; break; }
    }
    return st.limit;
  };
  const search = (e, size) => { skippedSteep = false; // the free slot for a building of this size at or past the end's position (the end itself moves only when a parcel is placed on it); none when the street ends at water
    const st = all[e.k], limit = limitOf(st);
    for (let u = e.u; u < e.u + STREET_SEARCH && u + size.w + size.extra < limit; u++) { const slot = parcelAt(st, e.side, u, size); pastLane = false; if (free(slot, e.k, e.side, u, size)) { e.at = u; e.slot = slot; return; } if (pastLane) break; } // pastLane: the lane from the end already meets a parcel at or before u, so no slot further along has a clear lane either
    if (limit < Infinity || skippedSteep) { e.slot = null; return; }
    throw new Error("layoutParcels: no room found along a street");
  };
  const open = k => { for (const side of [-1, 1]) { const e = {k, side, u: all[k].start}; search(e, sizeAt(out.length)); ends.push(e); } };
  all.forEach((_, k) => open(k));
  for (let i = 0; i < count; i++) {
    const dist = e => Math.hypot((e.slot.rect[0] + e.slot.rect[2]) / 2, (e.slot.rect[1] + e.slot.rect[3]) / 2);
    const offers = () => { for (const x of ends) search(x, sizeAt(i)); return ends.filter(x => x.slot); }; // every open end offers its slot for this parcel's size
    let e;
    if (fixed[i]) { e = ends.find(x => x.k === fixed[i].k && x.side === fixed[i].side); e.at = fixed[i].at; e.slot = fixed[i].slot; } // a parcel laid already stays where it stood: its end and slot are taken as they were, nothing is searched
    else {
      relaxed = false;
      let live = offers();
      if (!live.length) { relaxed = true; live = offers(); } // a town the lanes close in: a parcel on a lane's stretch rather than a street over water
      if (!live.length) { crossing = true; live = offers(); }
      if (!live.length) throw new Error(`layoutParcels: no street has room for parcel ${i} of ${count} (water and hillsides end every street)`);
      e = live.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    }
    const st = all[e.k], {slot} = e;
    placed.push({rect: slot.rect, k: e.k, side: e.side});
    for (let z = slot.rect[1]; z <= slot.rect[3]; z++) for (let x = slot.rect[0]; x <= slot.rect[2]; x++) taken.add(cellKey(x, z));
    out.push({rect: slot.rect, face: st.axis === 0 ? (e.side > 0 ? "n" : "s") : (e.side > 0 ? "w" : "e"), street: e.k, side: e.side, band: slot.band, frontage: slot.frontage, depth: slot.depth, lead: slot.lead, spot: {k: e.k, side: e.side, at: e.at, slot}});
    e.u = e.at + slot.frontage + PARCEL_GAP; st.to = Math.max(st.to ?? 0, e.u);
    for (const [x, z] of laneOf(st, Math.max(laneFirst(st), laidTo.get(e.k) ?? 0), st.to)) { laneAt.set(cellKey(x, z), e.k); const b = laneBox.get(e.k) ?? (laneBox.set(e.k, [x, z, x, z]), laneBox.get(e.k)); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } // only the stretch laid since the last parcel of this street (the lane joins it from the cell before)
    laidTo.set(e.k, st.to - 1);
    if (e.u >= st.branchAt && st.start >= 0) { // a cross lane leaves this side of the street here
      const gap = 2 * LANE_HALF - 1, center = slot.along + st.sign * (slot.frontage + (gap >> 1)), branch = {axis: 1 - st.axis, sign: e.side, slope: 0, phase: st.phase + e.u,
        origin: st.axis === 0 ? [center, slot.lat] : [slot.lat, center], start: LANE_HALF + slot.depth, dir: [0, 0], latMemo: []};
      branch.branchAt = branch.start + BRANCH_EVERY;
      st.branchAt = e.u + BRANCH_EVERY; e.u += gap;
      all.push(branch); open(all.length - 1);
    }
  }
  const lanes = all.filter(st => st.to !== undefined).map(st => ({axis: st.axis, sign: st.sign, slope: st.slope, phase: st.phase, origin: st.origin, start: st.start, wide: st.start === STREET_START, from: st.start === STREET_START ? st.start - LANE_FROM : 0, to: st.to}));
  return {parcels: out, lanes};
}
const cellsBlocked = (rect, blocked) => { for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) if (blocked(x, z)) return true; return false; };

/**
 * Pure function. Rectangle of a building `w` blocks along the frontage and `d` deep (square by default) inside its parcel: centred along the frontage, `setback` from the street edge.
 *
 * @param {{rect: number[], face: string, band: {setback: number}}} parcel @param {number} w @param {number} [d]
 * @returns {number[]} [x0, z0, x1, z1]
 * @example buildingIn({rect: [0, 0, 10, 13], face: "n", band: {setback: 0}}, 9) // [1, 0, 9, 8]
 * @example buildingIn({rect: [0, 0, 12, 13], face: "n", band: {setback: 0}}, 11, 7) // [1, 0, 11, 6] (wide and shallow)
 */
export function buildingIn({rect: [x0, z0, x1, z1], face, band, lead = 0}, w, d = w) {
  const alongX = face === "n" || face === "s", span = alongX ? x1 - x0 + 1 : z1 - z0 + 1, off = (span - w) >> 1, set = band.setback + lead; // w along the frontage, d inward from the street
  if (alongX) { const z = face === "n" ? z0 + set : z1 - set - d + 1; return [x0 + off, z, x0 + off + w - 1, z + d - 1]; }
  const x = face === "w" ? x0 + set : x1 - set - d + 1; return [x, z0 + off, x + d - 1, z0 + off + w - 1];
}
