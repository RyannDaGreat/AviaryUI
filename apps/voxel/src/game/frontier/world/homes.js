/**
 * Homes of the Frontier demo world: what rooms and furniture a household's house has, from who lives in it. Pure: no blocks, no world; the painter (paint.js)
 * maps these cells to blocks. A house is drawn in its own cells: u runs along the front wall (0 .. W-1, left to right as one stands in the doorway looking in), v runs
 * inward from the front wall (0 = the wall with the door, D-1 = the back wall). The interior is u 1..W-2, v 1..D-2. The door is at u = W >> 1, v = 0.
 *
 * The rules, each with its reason (every number here is invented and not approved by owner):
 *  - A house has a HALL (the rows next to the door: hearth, kitchen counters, a table with a seat for each person, storage) and, behind a partition wall, BEDROOMS
 *    (the rows at the back). People need a fire to cook and warm, a table to eat at, a place to keep things, and a bed each (or one shared by a couple).
 *  - Sleeping places are real beds (frame, mattress, pillow, blanket: furniture/multi.js kinds): a double bed for a couple (the sim says they share), a crib for a baby,
 *    a bunk bed for two children, a single bed for each other child or adult. Never one room with all beds in a row: a couple, the children and other adults who
 *    board in the house (single people the sim puts in a house with someone else's family) each get their own room, walled off, because sleeping in a family's
 *    bed room is what lodgers do not do.
 *  - A bedroom is as wide as the beds in it need (a free column holds a chest and the doorway); the house is as wide as its rooms need. A bigger household gets a
 *    wider and deeper house: nobody sleeps in the hall unless the lot has no room for another bedroom (then a day bed stands in the hall).
 *  - The sim says who sleeps in which of the house's bed slots (HOUSE_BEDS in v7); the design answers each slot with the place to lie down (`lie`).
 */

/** Age (years) from which someone is an adult (v7 ADULT_AGE) and below which a child is a baby who sleeps in a crib. */
export const ADULT_AGE = 18, BABY_AGE = 3;
/** Interior width of the narrowest house (a hall needs room for a hearth, a table and the lane from the door), and the narrowest and deepest outer sizes. */
const MIN_HALL_WIDTH = 5, MIN_W = 7, MIN_D = 7;
/** Rows of the hall (door side) for a small and a large house, rows of a bedroom (a bed is two long; a third row is room to stand). */
const HALL_ROWS = 2, HALL_ROWS_BIG = 3, BEDROOM_ROWS = 2, BEDROOM_ROWS_BIG = 3;
/** A household of this many people or more, or a rich one, gets the big house depth. */
const BIG_HOUSEHOLD = 4, RICH_TIER = 2;
/** Cells (columns) each kind of bed takes across a bedroom. */
const BED_COLUMNS = {double: 2, single: 1, bunk: 1, crib: 1};
/** Most sleepers one bed takes (a double bed two, a bunk bed two). */
const BED_SLEEPERS = {double: 2, single: 1, bunk: 2, crib: 1};
/** Bed frame colours (multi.js: bed_<colour>, bed_big_<colour>) a household draws from by its id: families do not all sleep in blue. */
const SINGLE_COLOURS = ["blue", "red", "green", "yellow", "pink", "teal"], DOUBLE_COLOURS = ["blue", "red", "gray", "green"];
/** Height (blocks above the floor block) a bunk bed's upper sleeper lies at. */
export const BUNK_UPPER_LIFT = 0.9;
/** Blocks the two sleepers of a bunk bed lie apart from the bed's middle along its length (a bunk is two blocks long; the sim gives each their own place). */
const BUNK_SPREAD = 0.3;

/**
 * Pure function. The people of one house sorted into bedrooms. A couple (people whose `partner` is in the house) share a double bed in a room of their own, with the
 * babies; other children share a room (a bunk bed for each two, a single bed for an odd one); other adults (grown children, boarders) each have a single bed in a room.
 *
 * @param {Array<{id: number, age: number, slot: number, partner: number|null}>} people
 * @returns {Array<{kind: string, beds: Array<{type: string, sleepers: object[]}>}>} bedrooms in the order parents, children, adults; each bed lists who sleeps in it (a bunk bed: lower first)
 * @example bedroomsOf([{id: 1, age: 30, slot: 0, partner: 2}, {id: 2, age: 28, slot: 1, partner: 1}, {id: 3, age: 6, slot: 2, partner: null}, {id: 4, age: 2, slot: 3, partner: null}]).map(r => r.kind + ":" + r.beds.map(b => b.type)) // ["couple:double,crib", "children:single"]
 */
export function bedroomsOf(people) {
  const byId = new Map(people.map(p => [p.id, p])), used = new Set(), rooms = [];
  const babies = people.filter(p => p.age < BABY_AGE);
  for (const p of people) {
    const q = p.partner !== null && byId.get(p.partner);
    if (!q || used.has(p.id) || used.has(q.id)) continue;
    used.add(p.id); used.add(q.id);
    rooms.push({kind: "couple", beds: [{type: "double", sleepers: [p, q]}]});
  }
  for (const b of babies) used.add(b.id);
  const kids = people.filter(p => !used.has(p.id) && p.age < ADULT_AGE), adults = people.filter(p => !used.has(p.id) && p.age >= ADULT_AGE);
  // babies sleep by their parents: the first couple's room, else the first adult's
  const nursery = rooms[0] ?? (adults.length ? (rooms.push({kind: "adults", beds: [{type: "single", sleepers: [adults.shift()]}]}), rooms[0]) : null);
  if (nursery) for (const b of babies) nursery.beds.push({type: "crib", sleepers: [b]});
  else kids.push(...babies);
  if (kids.length) {
    const room = {kind: "children", beds: []};
    for (let i = 0; i < kids.length; i += 2) room.beds.push(kids.length - i >= 2 ? {type: "bunk", sleepers: [kids[i], kids[i + 1]]} : {type: "single", sleepers: [kids[i]]});
    rooms.push(room);
  }
  if (adults.length) rooms.push({kind: "adults", beds: adults.map(a => ({type: "single", sleepers: [a]}))});
  return rooms;
}

/**
 * Pure function. Columns a bedroom needs: its beds side by side, and one more for a chest and the way in when it is allowed (a room of one single bed is two wide).
 *
 * @param {{beds: Array<{type: string}>}} room @param {boolean} [spare] - leave a free column
 * @returns {number}
 * @example roomColumns({beds: [{type: "double"}, {type: "crib"}]}, true) // 4
 * @example roomColumns({beds: [{type: "single"}]}, false) // 1
 */
export const roomColumns = (room, spare = true) => room.beds.reduce((n, b) => n + BED_COLUMNS[b.type], 0) + (spare ? 1 : 0);

/**
 * Pure function. The widest outer width a set of bedrooms needs (walls of the house, one wall cell between rooms), at least MIN_W, always odd so the door is in the middle.
 *
 * @param {object[]} rooms @param {boolean} spare
 * @returns {number}
 * @example outerWidth([{beds: [{type: "double"}]}, {beds: [{type: "bunk"}, {type: "single"}]}], true) // 9
 */
export function outerWidth(rooms, spare) {
  const need = rooms.reduce((n, r) => n + roomColumns(r, spare), 0) + Math.max(0, rooms.length - 1) + 2;
  const w = Math.max(MIN_W, need);
  return w % 2 ? w : w + 1;
}

/**
 * Pure function. The house for a set of people inside an outer size limit: its size, bedrooms with walls and doorways, the hall's furniture and where each sim bed slot lies.
 * If the rooms do not fit the limit, spare columns go first, then children and adults share a room, then the beds that still do not fit stand in the hall as day beds.
 *
 * @param {Array<{id: number, age: number, slot: number, partner: number|null}>} people - who lives here (an empty house is drawn for one person)
 * @param {{maxW?: number, maxD?: number, tier?: number, seed?: number}} [opt] - maxW, maxD outer size limits (the lot), tier 0 poor 1 average 2 rich, seed picks colours
 * @returns {{W: number, D: number, hallRows: number, doorU: number, rooms: object[], walls: number[][], doorways: number[][], items: object[], slots: Array<{lie: number[], lift: number}|undefined>, seats: number}}
 *   cells (u, v) as in the file header; rooms: {u0, u1, v0, v1, kind}; walls: [u, v] partition cells (floor to wall height); doorways: [u, v] cells of the partition row left open;
 *   items: {t: "furn", key, u, v, lf} (one cell, facing lf: 0 toward the door, 1 toward +u, 2 toward the back wall, 3 toward -u) or {t: "mb", key, u0, v0, u1, v1, lf} (a multi-cell kind filling the box, the head toward lf's opposite);
 *   slots[bedSlot] = {lie: [u, v] continuous (cell c has its centre at c + 0.5), lift: blocks above the floor for an upper bunk}; seats = chairs at the table
 * @example designHome([{id: 1, age: 30, slot: 0, partner: 2}, {id: 2, age: 29, slot: 1, partner: 1}], {}).rooms.length // 1
 * @example designHome([], {}).W // 7
 */
export function designHome(people, {maxW = 9, maxD = 9, tier = 1, seed = 0} = {}) {
  const who = people.length ? people : [{id: 0, age: 30, slot: 0, partner: null}];
  let rooms = bedroomsOf(who), spare = true;
  if (outerWidth(rooms, spare) > maxW) spare = false;
  while (outerWidth(rooms, spare) > maxW && rooms.length > 1) { // the last two rooms become one
    const b = rooms.pop(), a = rooms.pop();
    rooms.push({kind: a.kind === b.kind ? a.kind : "shared", beds: [...a.beds, ...b.beds]});
  }
  const daybeds = [];
  while (outerWidth(rooms, spare) > maxW) { // one room, still too wide: the beds that do not fit go to the hall
    const r = rooms[0], bed = r.beds.pop();
    daybeds.push(bed);
    if (!r.beds.length) rooms.shift();
  }
  const W = outerWidth(rooms, spare), big = who.length >= BIG_HOUSEHOLD || tier >= RICH_TIER;
  const hallRows = big && maxD >= MIN_D + 2 ? HALL_ROWS_BIG : HALL_ROWS, bedRows = big && maxD >= MIN_D + 2 ? BEDROOM_ROWS_BIG : BEDROOM_ROWS;
  const D = hallRows + 1 + bedRows + 2, iw = W - 2, partV = hallRows + 1, backV = D - 2;
  const items = [], walls = [], doorways = [], slots = [], roomBoxes = [];
  const hh = people.reduce((a, p) => a * 31 + p.id + 7, seed) >>> 0, pick = (list, k) => list[(hh >>> (k * 3)) % list.length];

  // bedrooms left to right in the back zone; each is `columns` wide with a wall cell between
  let u = 1;
  rooms.forEach((room, ri) => {
    const cols = roomColumns(room, spare) , width = Math.min(cols, iw - (u - 1)), u0 = u, u1 = u + width - 1, v0 = partV + 1;
    roomBoxes.push({u0, u1, v0, v1: backV, kind: room.kind});
    let c = u0;
    const place = (type, key, sleepers) => {
      const cw = BED_COLUMNS[type];
      items.push({t: "mb", key, u0: c, v0: backV - 1, u1: c + cw - 1, v1: backV, lf: 0, head: "back"});
      sleepers.forEach((p, k) => { slots[p.slot] = {lie: [c + cw / 2 + (type === "double" ? (k ? 0.5 : -0.5) : 0), backV + (type === "bunk" ? (k ? -BUNK_SPREAD : BUNK_SPREAD) : 0)], lift: type === "bunk" && k ? BUNK_UPPER_LIFT : 0}; });
      c += cw;
    };
    room.beds.forEach(bed => {
      const k = ri * 2 + c;
      if (bed.type === "double") place("double", `bed_big_${pick(DOUBLE_COLOURS, k)}`, bed.sleepers);
      else if (bed.type === "single") place("single", `bed_${pick(SINGLE_COLOURS, k)}`, bed.sleepers);
      else if (bed.type === "bunk") place("bunk", "bed_bunk", bed.sleepers);
      else { items.push({t: "furn", key: "crib", u: c, v: backV, lf: 0}); slots[bed.sleepers[0].slot] = {lie: [c + 0.5, backV], lift: 0}; c++; }
    });
    // the free column (if any): a chest at the head, the standing room and doorway at the foot
    if (c <= u1) { items.push({t: "furn", key: room.kind === "children" ? "toy_chest" : "trunk", u: c, v: backV, lf: 0}); }
    // the doorway in the partition row: the free column's foot cell when there is one, else the first bed's foot
    doorways.push([c <= u1 ? c : u0, partV]);
    // partition between this room and the next
    if (ri < rooms.length - 1) { for (let v = partV; v <= backV; v++) walls.push([u1 + 1, v]); }
    u = u1 + 2;
  });
  if (roomBoxes.length) roomBoxes[roomBoxes.length - 1].u1 = iw; // the last room takes the rest of the back zone
  for (let x = 1; x <= iw; x++) if (!doorways.some(d => d[0] === x)) walls.push([x, partV]); // the partition row, with a doorway to each room

  // the hall: hearth on the left wall, counters along the partition, a table to the right of the lane from the door, stools, storage by the door
  const doorU = W >> 1, hallV1 = hallRows;
  const free = new Set(), key = (a, b) => `${a},${b}`, take = (a, b) => free.delete(key(a, b));
  for (let a = 1; a <= iw; a++) for (let b = 1; b <= hallV1; b++) free.add(key(a, b));
  for (const [a, b] of [[doorU, 1], [doorU, 2]]) take(a, b); // the lane from the door stays clear
  const furn = (k, a, b, lf) => { items.push({t: "furn", key: k, u: a, v: b, lf}); take(a, b); };
  const hearthV = Math.min(2, hallV1);
  furn("fireplace", 1, hearthV, 1);
  if (tier >= 1 && hallV1 >= 3) furn("chair_rocking", 2, hearthV, 3);
  // kitchen counters along the partition (the hall's last row), skipping the doorway columns and the lane
  const counters = [];
  for (let a = iw; a >= 3 && counters.length < (hallRows === HALL_ROWS_BIG ? 4 : 3); a--) if (!doorways.some(d => d[0] === a) && a !== doorU) counters.push(a);
  counters.forEach((a, i) => furn(i === 1 ? "sink_kitchen_oak" : tier >= 2 && i === 2 ? "counter_drawers_oak" : "counter_oak", a, hallV1, 0));
  // the table: one cell wide, along the hall's rows, with a seat at each side and an end seat
  const tableU = Math.min(iw - 1, doorU + 2);
  const seatsWanted = Math.max(2, who.length);
  const tableRows = [1, 2].filter(b => b < hallV1 || hallV1 === 2);
  const tableKey = tier >= 2 ? "table_dining_walnut" : "table_dining_oak";
  const tableCells = hallRows === HALL_ROWS_BIG ? [[tableU, 1], [tableU, 2]] : [[tableU, 1]];
  for (const [a, b] of tableCells) { items.push({t: "furn", key: tableKey, u: a, v: b, lf: 0}); take(a, b); }
  const seatCells = [];
  for (const [a, b] of tableCells) { seatCells.push([a - 1, b, 1], [a + 1, b, 3]); }
  if (hallRows === HALL_ROWS) seatCells.push([tableU, 2, 0]);
  else seatCells.push([tableU, 3, 0]);
  let seats = 0;
  for (const [a, b, lf] of seatCells) { if (seats >= seatsWanted || a < 1 || a > iw || b > hallV1 || !free.has(key(a, b)) || (a === doorU && b <= 2)) continue; furn(tier >= 2 ? "chair_cushion_red" : "stool_oak", a, b, lf); seats++; }
  // storage and homely things on the free cells along the walls
  if (free.has(key(2, 1))) furn("trunk", 2, 1, 0);
  if (free.has(key(doorU - 1, 1)) && doorU - 1 !== 2) furn("coat_rack", doorU - 1, 1, 0);
  if (hallRows === HALL_ROWS_BIG && free.has(key(1, 3))) furn("bookcase_oak", 1, 3, 1);
  if (tier >= 1 && free.has(key(iw, 1))) furn("plant_fern", iw, 1, 0);
  // beds that did not fit stand in the hall as day beds
  daybeds.forEach((bed, i) => bed.sleepers.forEach(p => { const a = 2 + i; slots[p.slot] = {lie: [a + 0.5, hallV1 + 0.5], lift: 0}; items.push({t: "mb", key: "bed_day", u0: a, v0: hallV1, u1: a + 1, v1: hallV1, lf: 0}); }));
  // every sim bed slot without a sleeper of ours (a free bed of the house) lies at the first bed
  const first = slots.find(s => s);
  for (let i = 0; i < slots.length; i++) slots[i] ??= first;
  return {W, D, hallRows, doorU, rooms: roomBoxes, walls, doorways, items, slots, seats, tier};
}
