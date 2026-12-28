/**
 * Military blocks: sandbags in three region colours, ammo, supply and armoury crates, footlockers, a gun rack, an evidence locker, razor wire
 * and a helipad plate. Registered once from blocks.js (appended last, so no older block id moves); every block is `late`, so its item is made
 * after the older items. The locked armoury crate has an open twin that the Armoury Key swaps in (military/use.js).
 */

/** Armoury crate: breaking it by hand needs a pick of this tier (a key or a blast is the quick way). */
const ARMOURY_TIER = 2, ARMOURY_HARDNESS = 6;

/** Sandbag block keys by region palette (`palettes.js`). */
export const SANDBAG = {forest: "sandbag_olive", desert: "sandbag_tan", snow: "sandbag_snow"};

/**
 * Command. Registers the military blocks (appends to the registry).
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerMilitaryBlocks(def) {
  const bags = {hardness: 1.2, tool: "spade", sound: "dirt", cat: "build", late: true, desc: "A stack of sandbags. Stops people and creatures."};
  def("sandbag_olive", "Olive Sandbags", "sandbag_olive", {...bags, color: "#6a7048"});
  def("sandbag_tan", "Tan Sandbags", "sandbag_tan", {...bags, color: "#b8a070"});
  def("sandbag_snow", "Snow Sandbags", "sandbag_snow", {...bags, color: "#d4dce4"});
  const crate = {tool: "axe", sound: "wood", cat: "function", container: 27, late: true};
  def("ammo_crate", "Ammo Crate", {top: "ammo_crate_top", bottom: "ammo_crate_top", side: "ammo_crate_side"}, {...crate, hardness: 1.2, color: "#5a6440", loot: "ammo", desc: "An olive crate of rounds."});
  def("supply_crate", "Supply Crate", {top: "ammo_crate_top", bottom: "ammo_crate_top", side: "ammo_crate_side"}, {...crate, hardness: 1.2, color: "#7a6a44", loot: "depot", desc: "A depot crate of fuel, shells and metal."});
  def("footlocker", "Footlocker", {top: "footlocker_top", bottom: "footlocker_top", side: "footlocker_side"}, {...crate, hardness: 1, color: "#6a5a3a", loot: "footlocker", desc: "A soldier's trunk."});
  def("officer_locker", "Officer's Locker", {top: "footlocker_top", bottom: "footlocker_top", side: "footlocker_side"}, {...crate, hardness: 1, color: "#4a5a6a", loot: "keybox", desc: "An officer's locker. Keys and papers."});
  def("gun_rack", "Gun Rack", {top: "gun_rack_top", bottom: "gun_rack_top", side: "gun_rack_front"}, {...crate, hardness: 1.5, color: "#5a4a3a", loot: "gun_rack", desc: "A rack of guns."});
  def("evidence_locker", "Evidence Locker", {top: "evidence_top", bottom: "evidence_top", side: "evidence_side"}, {...crate, tool: "pick", hardness: 3, color: "#8a9098", loot: "police", desc: "A police locker of seized things."});
  const armoury = {...crate, tool: "pick", tier: ARMOURY_TIER, hardness: ARMOURY_HARDNESS, sound: "metal", color: "#4a4e56", loot: "armoury"};
  def("armoury_crate", "Armoury Crate", {top: "armoury_crate_top", bottom: "armoury_crate_top", side: "armoury_crate_side"}, {...armoury, locked: "armoury_key", desc: "Locked. Needs an Armoury Key or a blast."});
  def("armoury_crate_open", "Open Armoury Crate", {top: "armoury_crate_top", bottom: "armoury_crate_top", side: "armoury_crate_side"}, {...armoury, drop: "armoury_crate", noItem: true, desc: "An armoury crate that was opened with a key."});
  def("razor_wire", "Razor Wire", "razor_wire_tile", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.6, tool: "any", sound: "metal", color: "#9aa0aa", cat: "build", damage: 1, slow: 0.4, attached: "floor", boxes: [[1, 0, 1, 15, 8, 15]], late: true, desc: "Coiled wire. Cuts and slows what walks in."});
  def("helipad_pad", "Helipad Plate", {top: "helipad_pad", bottom: "helipad_side", side: "helipad_side"}, {hardness: 2, sound: "stone", color: "#6c7078", cat: "build", late: true, desc: "Painted concrete with an H."});
}

/** Hull block keys by region palette, for the tank and jeep paint (`vehicles/models.js`). */
export const HULL = {forest: "hull_olive", desert: "hull_tan", snow: "hull_snow"};

/**
 * Command. Registers the blocks that vehicles are built from (appends to the registry, all `late`).
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerVehicleBlocks(def) {
  const hull = {hardness: 3, tool: "pick", sound: "metal", cat: "build", late: true};
  def("hull_olive", "Olive Hull Plate", "hull_plate_olive", {...hull, color: "#5c6a44", desc: "Olive armour plate."});
  def("hull_tan", "Tan Hull Plate", "hull_plate_tan", {...hull, color: "#b09a6a", desc: "Desert tan armour plate."});
  def("hull_snow", "Snow Hull Plate", "hull_plate_snow", {...hull, color: "#d8e0e8", desc: "White winter armour plate."});
  def("police_white", "Police White Panel", "police_white_plate", {...hull, color: "#e6e8ec", desc: "White car panel."});
  def("police_blue", "Police Blue Panel", "police_blue_plate", {...hull, color: "#3a5a9a", desc: "Blue car panel."});
  def("tread", "Tank Track", "tread_tile", {...hull, color: "#3a3c42", desc: "Track links."});
  // the wheel walls face +x and -x: vehicles/models.js puts the wheels on the left and right of a hull that runs along z
  def("tire", "Tyre", {all: "tire_tread", "+x": "tire_tile", "-x": "tire_tile"}, {...hull, color: "#26262c", desc: "A black tyre."});
  def("vehicle_seat", "Vehicle Seat", "seat_tile", {shape: "box", boxes: [[0, 0, 0, 16, 8, 16]], opaque: false, hardness: 1, tool: "any", sound: "cloth", cat: "function", color: "#6a4a3a", late: true, seat: 8, desc: "A padded seat. Right click to sit."});
  def("siren_red", "Red Siren Lens", "siren_red_tile", {...hull, light: 10, color: "#e03a30", noItem: true, desc: "A red siren lens."});
  def("siren_blue", "Blue Siren Lens", "siren_blue_tile", {...hull, light: 10, color: "#3a60e0", noItem: true, desc: "A blue siren lens."});
  def("driver_console", "Driver Console", {top: "console_top", bottom: "console_side", side: "console_side"}, {shape: "box", boxes: [[2, 0, 4, 14, 10, 12], [3, 10, 6, 13, 14, 10]], opaque: false, hardness: 1.5, tool: "pick", sound: "metal", cat: "function", color: "#4a5058", helm: true, late: true, desc: "Right click to drive."});
}
