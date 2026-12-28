/**
 * Vehicle designs: the blocks of each hull (pure lists of local cells) and the numbers that make it drive. Local frame: the bow points to -z, x is
 * sideways, y is up with the floor layer at y = 0. Every footprint is odd in x and z, so the middle of the vehicle is the middle of cell (0, y, 0)
 * (local point [0.5, y, 0.5]); the controller turns the hull about that point.
 */
import {ID} from "../blocks.js";
import {HULL} from "../military/blockdefs.js";
import {MECH_ROWS, mechSpec, mechKind, mechBlocks} from "./mechs.js";

/** Local point (x, z) of the middle of every footprint: the centre of cell (0, 0). */
export const CENTRE = [0.5, 0.5];

/**
 * Vehicle specs. Fields: name; halfLen, halfWid (blocks from the middle to the hull edge); height (blocks above the floor underside: the clearance the hull needs, the cab roof of a tank stands higher and brushes through leaves); step (tallest
 * ledge it climbs, blocks); top and back speed (blocks per second); accel (blocks per second squared); turn (radians per second at full steer);
 * tracked (turns on the spot); fuel (units burnt per second at full throttle; 0 = no fuel); stand (cell the driver stands in); console (the cell
 * that takes the driver); mass (people it weighs: ramming harm, drive.js rammingHarm); health, armor (a bullet's harm is divided by it), blastArmor (a blast's), glassHits (hits a pane takes), cover (share of a blast's harm that reaches the driver); hop (take-off speed of a jump, blocks per second; only vehicles with it can hop, and in low gravity it carries far).
 */
export const VEHICLES = {
  tank: {name: "Tank", halfLen: 4.5, halfWid: 2.5, height: 3, step: 1.05, top: 5, back: 2.5, accel: 3, turn: 0.75, tracked: true, fuel: 0, stand: [0, 2, 2], console: [0, 2, 1], sound: "tank_tick", tick: 0.5,
    mass: 60, health: 400, armor: 25, blastArmor: 1, glassHits: 60, cover: 0.2},
  jeep: {name: "Jeep", halfLen: 2.5, halfWid: 1.5, height: 3, step: 1.05, top: 15, back: 5, accel: 9, turn: 1.7, tracked: false, fuel: 0.8, stand: [0, 1, 1], console: [0, 1, 0], sound: "engine_tick", tick: 0.2,
    mass: 8, health: 70, armor: 2, blastArmor: 1, glassHits: 2, cover: 1},
  police_car: {name: "Police Car", halfLen: 3.5, halfWid: 1.5, height: 3, step: 1.05, top: 18, back: 5, accel: 10, turn: 1.6, tracked: false, fuel: 0.9, stand: [0, 1, 0], console: [0, 1, -1], sound: "engine_tick", tick: 0.18,
    mass: 10, health: 110, armor: 4, blastArmor: 1, glassHits: 12, cover: 0.6},
  // car halfWid 1.4 not 1.5: the probes sit on the body edge and a street lane car sits against lamp posts a block off its edge, so 1.5 jammed a taken car in place
  car: {name: "Car", halfLen: 2.5, halfWid: 1.4, height: 4, step: 1.05, top: 16, back: 5, accel: 8, turn: 1.6, tracked: false, fuel: 0.8, stand: [-1, 1, 0], console: [0, 1, 0], sound: "engine_tick", tick: 0.2, helmAnywhere: true, noEgg: true,
    mass: 7, health: 60, armor: 1, blastArmor: 1, glassHits: 3, cover: 0.8}, // a street car you took from its driver (carjack.js): any block of it takes the driver (a street car has no console block), a van is four layers tall
  rover: {name: "Moon Buggy", halfLen: 3.5, halfWid: 2.5, height: 3, step: 1.05, top: 11, back: 4, accel: 5, turn: 1.2, tracked: false, fuel: 0, stand: [0, 1, 0], console: [0, 1, -1], hop: 5, sound: "engine_tick", tick: 0.3,
    mass: 6, health: 60, armor: 2, blastArmor: 1, glassHits: 2, cover: 1},
  ...Object.fromEntries(MECH_ROWS.map((r, i) => [mechKind(i + 1), mechSpec(i + 1)])), // the walkers: mech1, mech2, mech3 (mechs.js)
};
/** The tank's turret: pivot (turret frame origin in the hull's local frame), half sizes of the body, where the barrel starts (turret frame), barrel length and half thickness, the player's shell (harm, blast radius), a crew's shell, seconds to reload, whether shells come from the pack, the machine gun's offset from the barrel, the open hatch (its middle [x, z] in the turret frame, half sizes, rim height: the gunner stands in it, drive.js addTurret, seatdata.js). */
VEHICLES.tank.turret = {pivot: [0.5, 2, -1.5], body: [1.35, 0.95, 1.5], barrelFrom: [0, 0.55, -1.3], barrelLen: 4.4, barrelHalf: 0.2, shell: {damage: 30, blast: 2.4}, enemy: {damage: 10, blast: 2.6}, reload: 2.2, rounds: true, mgSide: 0.45, hatch: {at: [0, 0.5], half: [0.5, 0.45], lip: 0.3}};

/** Pure function. A block list builder with `put(x, y, z, id)` and `fill(x0, y0, z0, x1, y1, z1, id)` (inclusive). */
function cells() {
  const map = new Map();
  const put = (x, y, z, id) => map.set(`${x},${y},${z}`, [x, y, z, id]);
  const fill = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  return {put, fill, list: () => [...map.values()]};
}

/**
 * Pure function. Blocks of the tank: two tracks, a solid two-layer hull and a closed cab at the back: armour to the chest, a band of glass at eye level all round (the driver sees out
 * on every side; a bullet has to break the glass first, `armor.js`), a roof. The console is in the cab's front cell, the driver stands behind it. The turret and the gun are parts, not blocks (`drive.js`).
 *
 * @param {string} [palette] - "forest", "desert" or "snow" (hull colour)
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example tankBlocks("forest").some(b => b[3] === ID.driver_console) // true
 * @example tankBlocks("forest").filter(b => b[3] === ID.glass).length // 8
 */
export function tankBlocks(palette = "forest") {
  const {put, fill, list} = cells(), hull = ID[HULL[palette]];
  fill(-1, 0, -4, 1, 1, 4, hull);
  for (const x of [-2, 2]) fill(x, 0, -4, x, 1, 4, ID.tread);
  fill(-2, 2, -4, 2, 2, -4, hull); // front fender
  for (const x of [-1, 1]) fill(x, 2, 1, x, 2, 3, hull); // the cab's armour to the chest
  put(0, 2, 3, hull);
  for (const x of [-1, 1]) fill(x, 3, 1, x, 3, 3, ID.glass); // the glass band at eye level
  put(0, 3, 3, ID.glass); put(0, 3, 1, ID.glass);
  fill(-1, 4, 1, 1, 4, 3, hull); // the roof
  put(0, 2, 1, ID.driver_console);
  return list();
}

/**
 * Pure function. Blocks of the jeep: an open body on four tyres, a bonnet, two seats, a console, a low windscreen and a roll bar.
 *
 * @param {string} [palette]
 * @returns {number[][]}
 *
 * @example jeepBlocks("desert").some(b => b[3] === ID.tire) // true
 */
export function jeepBlocks(palette = "forest") {
  const {put, fill, list} = cells(), hull = ID[HULL[palette]];
  fill(-1, 0, -2, 1, 0, 2, hull);
  for (const [x, z] of [[-1, -2], [1, -2], [-1, 2], [1, 2]]) put(x, 0, z, ID.tire);
  fill(-1, 1, -2, 1, 1, -1, hull); // bonnet
  put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit); // headlamps
  put(0, 1, 0, ID.driver_console);
  for (const x of [-1, 1]) { put(x, 1, 0, ID.vehicle_seat); put(x, 1, 1, ID.vehicle_seat); }
  fill(-1, 2, -1, 1, 2, -1, ID.glass); // windscreen
  put(0, 1, 2, ID.tire); // spare wheel
  for (const x of [-1, 1]) { put(x, 1, 2, hull); put(x, 2, 2, ID.cage_bars); put(x, 3, 2, ID.cage_bars); }
  fill(-1, 3, 2, 1, 3, 2, ID.cage_bars);
  return list();
}

/**
 * Pure function. Blocks of the police car: a white shell with a blue stripe, glass all round, a roof, a console. The siren lenses are parts.
 *
 * @returns {number[][]}
 *
 * @example policeBlocks().some(b => b[3] === ID.police_blue) // true
 */
export function policeBlocks() {
  const {put, fill, list} = cells(), white = ID.police_white, blue = ID.police_blue;
  fill(-1, 0, -3, 1, 0, 3, white);
  for (const [x, z] of [[-1, -2], [1, -2], [-1, 2], [1, 2]]) put(x, 0, z, ID.tire);
  for (const x of [-1, 1]) for (let z = -1; z <= 1; z++) put(x, 0, z, blue);
  fill(-1, 1, -3, 1, 1, -2, ID.plaster_white_slab); // low bonnet
  put(-1, 1, -3, ID.window_lit); put(1, 1, -3, ID.window_lit); put(0, 1, -3, ID.plaster_black); // headlamps and grille
  fill(-1, 0, -3, 1, 0, -3, ID.plaster_black); fill(-1, 0, 3, 1, 0, 3, ID.plaster_black); put(0, 0, -3, ID.plaster_white); put(0, 0, 3, ID.plaster_white); // bumpers with plates
  fill(-1, 1, 3, 1, 1, 3, white); put(-1, 1, 3, ID.glass_red); put(1, 1, 3, ID.glass_red); // boot and tail lamps
  for (const x of [-1, 1]) for (const z of [-1, 0, 1, 2]) put(x, 1, z, blue); // doors
  put(0, 1, -1, ID.driver_console);
  for (const x of [-1, 1]) { put(x, 2, -1, ID.glass); for (const z of [0, 1, 2]) put(x, 2, z, ID.glass); }
  fill(-1, 2, -1, 1, 2, -1, ID.glass); // windscreen
  fill(-1, 2, 3, 1, 2, 3, ID.glass); // rear window
  fill(-1, 3, -1, 1, 3, 3, white); // roof
  fill(-1, 3, 1, 1, 3, 1, ID.plaster_black); // the base of the light bar (the flashing lenses sit on it, drive.js addSiren)
  put(0, 1, 1, ID.vehicle_seat);
  return list();
}

/**
 * Pure function. Blocks of the moon buggy: a flat chassis on six tyres, a foil battery box at the back, a console and two seats, headlamps, and a mast
 * with a small dish. It has no fuel (the battery is the foil box).
 *
 * @returns {number[][]}
 *
 * @example roverBlocks().filter(b => b[3] === ID.tire).length // 6
 */
export function roverBlocks() {
  const {put, fill, list} = cells();
  fill(-1, 0, -3, 1, 0, 3, ID.lander_panel);
  for (const x of [-2, 2]) for (const z of [-3, 0, 3]) put(x, 0, z, ID.tire);
  fill(-1, 1, -3, 1, 1, -2, ID.gold_foil); // the nose
  put(-1, 1, -3, ID.window_lit); put(1, 1, -3, ID.window_lit); // headlamps
  fill(-1, 1, 3, 1, 1, 3, ID.gold_foil); // the battery box
  put(0, 1, -1, ID.driver_console);
  for (const x of [-1, 1]) put(x, 1, 0, ID.vehicle_seat);
  fill(0, 1, 2, 0, 4, 2, ID.cage_bars); // the mast and its dish
  for (const [x, z] of [[0, 2], [-1, 2], [1, 2], [0, 1], [0, 3]]) put(x, 5, z, ID.lander_panel);
  put(0, 6, 2, ID.cage_bars);
  return list();
}

/** Body colours of street cars: keys of the plaster colours (blocks.js COLORS). A taxi is always yellow. */
export const CAR_COLOURS = ["red", "blue", "white", "gray", "green", "black", "teal", "orange", "purple", "pink"];
export const TAXI_COLOUR = "yellow";
/** Body shapes of street cars. Every shape fits the lanes: 3 wide, 5 long, at most 4 tall (lanes.js CAR_HALF_LEN). */
export const CAR_STYLES = ["sedan", "hatch", "sports", "van", "truck", "minibus"];

/**
 * Pure function. Blocks of a street car (traffic.js) in one of the CAR_STYLES, built on a 3 wide, 5 long footprint with the bow at -z: four tyres under wheel arches, black bumpers with
 * a plate, a grille between lit headlamps, a half-height bonnet (slabs), a glass windscreen, side windows with a black door seam, a roof, and red tail lamps. A taxi adds a black
 * stripe along each side and a lit roof sign. Local frame as the other vehicles: the middle of the footprint is cell (0, y, 0).
 *
 * @param {string} colour - a plaster colour key (CAR_COLOURS or TAXI_COLOUR)
 * @param {boolean} [taxi]
 * @param {string} [style] - one of CAR_STYLES
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example carBlocks("red").filter(b => b[3] === ID.tire).length // 4
 * @example carBlocks("yellow", true).some(b => b[3] === ID.lumen) // true (the roof sign)
 * @example carBlocks("white", false, "van").some(b => b[1] === 3) // true (a van is four layers tall)
 */
export function carBlocks(colour, taxi = false, style = "sedan") {
  const {put, fill, list} = cells(), body = ID[`plaster_${colour}`], slab = ID[`plaster_${colour}_slab`], black = ID.plaster_black, plate = ID.plaster_white;
  if (!CAR_STYLES.includes(style)) throw new Error(`unknown car style "${style}"`);
  // chassis: body floor, black bumpers with a plate, four tyres, black sills between the wheels
  fill(-1, 0, -2, 1, 0, 2, body);
  fill(-1, 0, -2, 1, 0, -2, black); fill(-1, 0, 2, 1, 0, 2, black);
  put(0, 0, -2, plate); put(0, 0, 2, plate);
  for (const x of [-1, 1]) { put(x, 0, 0, black); for (const z of [-1, 1]) put(x, 0, z, ID.tire); }
  // nose: lit headlamps either side of a black grille; a boxy van has a flat face, the rest a low bonnet of slabs
  put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit); put(0, 1, -2, black);
  // tail: red lamps, boot or tailgate
  put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
  if (style === "sedan") {
    fill(-1, 1, -1, 1, 1, -1, slab); fill(0, 1, -2, 0, 1, -2, black); // bonnet (low)
    fill(-1, 1, 0, 1, 1, 0, ID.glass); // windscreen
    for (const x of [-1, 1]) { put(x, 1, 1, ID.glass); } put(0, 1, 1, body); // rear side windows
    put(0, 1, 2, slab); // boot lid
    fill(-1, 2, 0, 1, 2, 1, body); // roof
  } else if (style === "hatch") {
    fill(-1, 1, -1, 1, 1, -1, slab);
    fill(-1, 1, 0, 1, 1, 0, ID.glass);
    for (const x of [-1, 1]) { put(x, 1, 1, ID.glass); put(x, 1, 2, ID.glass); } put(0, 1, 1, body); put(0, 1, 2, ID.glass); // the tailgate window
    fill(-1, 2, 0, 1, 2, 2, body); // the roof runs to the tail
    put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
  } else if (style === "sports") {
    fill(-1, 1, -2, 1, 1, -1, slab); put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit); put(0, 1, -2, black);
    fill(-1, 1, 0, 1, 1, 0, ID.glass); // low raked windscreen
    for (const x of [-1, 1]) put(x, 1, 1, slab);
    put(0, 1, 1, ID.glass); // the cockpit roof is glass
    fill(-1, 1, 2, 1, 1, 2, slab); put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
    fill(-1, 2, 2, 1, 2, 2, black); // spoiler
    for (const x of [-1, 1]) put(x, 1, -1, ID.plaster_white_slab); // racing stripes down the bonnet sides
  } else if (style === "van") {
    fill(-1, 1, -1, 1, 1, 2, body); fill(-1, 1, -2, 1, 1, -2, slab); put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit); put(0, 1, -2, black);
    put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
    fill(-1, 2, -1, 1, 2, -1, ID.glass); // tall windscreen
    for (const x of [-1, 1]) put(x, 1, -1, ID.glass); // cab side windows
    fill(-1, 2, 0, 1, 2, 2, body); fill(-1, 3, -1, 1, 3, 2, body);
    for (const x of [-1, 1]) put(x, 1, 1, black); // sliding door seam
  } else if (style === "truck") {
    fill(-1, 1, -1, 1, 1, -1, body); fill(-1, 1, -2, 1, 1, -2, slab); put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit); put(0, 1, -2, black);
    fill(-1, 2, -1, 1, 2, -1, ID.glass); for (const x of [-1, 1]) put(x, 1, -1, ID.glass);
    fill(-1, 3, -1, 1, 3, -1, body); // cab roof
    fill(-1, 1, 0, 1, 3, 2, ID.plaster_white); // the cargo box, taller than the cab
    fill(-1, 1, 0, 1, 1, 2, ID.plaster_gray); put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
    for (const x of [-1, 1]) fill(x, 2, 1, x, 2, 1, body); // a stripe in the colour of the cab
  } else { // minibus: windows all round
    fill(-1, 1, -1, 1, 1, 2, body); fill(-1, 1, -2, 1, 1, -2, slab); put(0, 1, -2, black); put(-1, 1, -2, ID.window_lit); put(1, 1, -2, ID.window_lit);
    put(-1, 1, 2, ID.glass_red); put(1, 1, 2, ID.glass_red);
    fill(-1, 2, -1, 1, 2, -1, ID.glass); for (const z of [0, 1, 2]) for (const x of [-1, 1]) put(x, 2, z, ID.glass); put(0, 2, 2, ID.glass);
    fill(-1, 3, -1, 1, 3, 2, body); fill(-1, 3, 1, 1, 3, 1, black); // roof with a vent strip
  }
  if (taxi) { if (style !== "sedan" && style !== "hatch") throw new Error("a taxi is a sedan or a hatchback"); for (const x of [-1, 1]) put(x, 1, 1, ID.plaster_black); put(0, 3, 0, ID.lumen); } // black door panels and the lit roof sign
  return list();
}
/**
 * Pure function. The block list of a vehicle kind.
 *
 * @example vehicleBlocks("tank", "snow").length > 50 // true
 */
export function vehicleBlocks(kind, palette = "forest") {
  if (kind === "tank") return tankBlocks(palette);
  if (kind === "jeep") return jeepBlocks(palette);
  if (kind === "police_car") return policeBlocks();
  if (kind === "rover") return roverBlocks();
  if (kind === "car") { const {style, colour, taxi} = parseCarPalette(palette); return carBlocks(colour, taxi, style); }
  if (VEHICLES[kind]?.walker) return mechBlocks(Number(kind.slice(4)), palette);
  throw new Error(`unknown vehicle kind "${kind}"`);
}

/**
 * Pure function. The palette string of a street car you can drive (a vehicle's `palette` is saved with it): "style/colour", with "/taxi" after a taxi.
 * @example carPalette("sedan", "red", false) // "sedan/red"
 * @example carPalette("hatch", "yellow", true) // "hatch/yellow/taxi"
 */
export const carPalette = (style, colour, taxi) => `${style}/${colour}${taxi ? "/taxi" : ""}`;

/**
 * Pure function. The look a car palette names; anything else (a vehicle's default palette "forest") is a red sedan.
 * @example parseCarPalette("van/blue") // {style: "van", colour: "blue", taxi: false}
 * @example parseCarPalette("hatch/yellow/taxi").taxi // true
 * @example parseCarPalette("forest") // {style: "sedan", colour: "red", taxi: false}
 */
export function parseCarPalette(palette) {
  const [style, colour, taxi] = String(palette).split("/");
  return CAR_STYLES.includes(style) && ID[`plaster_${colour}`] !== undefined ? {style, colour, taxi: taxi === "taxi"} : {style: "sedan", colour: "red", taxi: false};
}

/** The kinds of street car traffic.js puts on the roads (`trafficBlocks`). */
export const TRAFFIC_KINDS = [...CAR_STYLES, "taxi"];

/**
 * Pure function. The block list of a street car kind.
 *
 * @param {string} kind - one of TRAFFIC_KINDS
 * @param {string} [colour] - a plaster colour key (a taxi is always TAXI_COLOUR)
 * @example trafficBlocks("taxi").some(b => b[3] === ID.lumen) // true
 */
export function trafficBlocks(kind, colour = "red") {
  if (kind === "taxi") return carBlocks(TAXI_COLOUR, true);
  if (CAR_STYLES.includes(kind)) return carBlocks(colour, false, kind);
  throw new Error(`unknown traffic kind "${kind}"`);
}
