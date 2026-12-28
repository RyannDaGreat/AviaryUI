/**
 * Fixtures: blocks that were a textured cube but stand for a small or thin thing (pipes, lamps, hand wheels, levers, dials, grates, bells, flat lights).
 * `registerFixtures` runs once at the end of the block registry (blocks.js) and changes the definitions in place: every id, key, name, light and
 * `ageUse` stays, so saved worlds and the generators and puzzles that place and swap these blocks by key keep working. What changes is the shape:
 *   - joined blocks (shapes/joined.js: pipes, cacti, lamps, wheels, levers, flat lights) join their neighbours in all six directions and are meshed with the fence machinery (shapes/mesh.js);
 *   - plain box models (the same box lists the furniture catalogue uses: [x0, y0, z0, x1, y1, z1, tile layers] in 16ths) for the pieces that do not join.
 * No tile layer is added: every part is drawn with a tile that already exists, and `tileLayer` throws for a name that does not.
 */
import {joinedBoxes} from "./joined.js";
import {turnY} from "./boxes.js";
import {turnModel} from "./faced.js";
import * as M from "./models.js";
import * as P from "./props.js";
import * as D from "./devices.js";
import * as K from "./machines.js";
import * as R from "./doors.js";
import * as L from "./plants.js";

export {turnY};

/** A dial on a pedestal: a brass post with a bezel plate one voxel proud of it on each of its four sides, the dial tile on the plate and a needle cap one voxel further out. */
const dialBoxes = k => [[2, 0, 2, 14, 16, 14, "age_brass"], ...[0, 1, 2, 3].flatMap(n => [
  turnY([3, 3, 1, 13, 13, 2, {all: "age_brass", "-z": `age_dial_${k}`}], n), turnY([7, 7, 0, 9, 9, 1, "age_iron"], n), turnY([7, 9, 0, 9, 12, 1, "plaster_red"], n),
])];
/** A kiln grate: four bars over a bed of coals (the block's own tile is the coal). */
const grateBoxes = coal => [[0, 8, 0, 16, 11, 16, coal], ...[0, 4, 8, 12].map(z => [0, 11, z, 16, 15, z + 2, "age_iron"]), [0, 11, 0, 2, 15, 16, "age_iron"], [14, 11, 0, 16, 15, 16, "age_iron"]];
/** A bell hung from a hanger: a crown, a waist, a flared lip and a clapper (the body shows the block's own tile). */
const bellBoxes = body => [[7, 13, 7, 9, 16, 9, "age_iron"], [5, 11, 5, 11, 13, 11, "age_brass"], [4, 6, 4, 12, 11, 12, body], [3, 3, 3, 13, 6, 13, body], [3, 2, 3, 13, 3, 13, "age_brass"], [7, 0, 7, 9, 3, 9, "age_iron"]];
/** A listening horn: a stepped funnel opening upward. */
const hornBoxes = side => [[5, 0, 5, 11, 3, 11, "age_iron"], [4, 3, 4, 12, 7, 12, side], [3, 7, 3, 13, 11, 13, side], [2, 11, 2, 14, 14, 14, side], [3, 14, 3, 13, 15, 13, "age_iron"]];

/**
 * Joined blocks: key, group and groups it joins, style (shapes/joined.js JOIN_STYLES) and setting, and the tile of each part. `p` is the pipe, wheel rim or
 * cactus body (default: the block's own tiles), `f` the fittings ("own": the block's own tiles too), `g` the glass (default: the block's own tiles), `m` the pointer or knob.
 */
const JOINED = [
  {key: "spikepost", group: "cactus", links: ["cactus"], style: "cactus"},
  ...[["sap_dim", "sap"], ["sap_lit", "sap"], ["brine_dim", "brine"], ["brine_lit", "brine"], ["brass_pipe", "steam"], ["brass_pipe_hot", "steam"], ["lvl_pipe_rust", "rust"]]
    .map(([key, group]) => ({key, group, links: [group, "lamp"], style: "pipe", f: group === "rust" ? "age_hull" : "age_brass"})),
  {key: "sap_wheel_a", group: "sap", links: ["sap", "lamp"], style: "wheel", state: 0, p: "oak_planks", f: "age_brass", m: "age_gold"},
  {key: "sap_wheel_b", group: "sap", links: ["sap", "lamp"], style: "wheel", state: 1, p: "oak_planks", f: "age_brass", m: "age_gold"},
  {key: "release_wheel", group: "steam", links: ["steam", "lamp"], style: "wheel", state: 0, p: "plaster_red", f: "age_brass", m: "age_iron"},
  {key: "salt_valve_shut", group: "brine", links: ["brine", "lamp"], style: "wheel", state: 0, p: "plaster_red", f: "age_hull", m: "age_iron"},
  {key: "salt_valve_open", group: "brine", links: ["brine", "lamp"], style: "wheel", state: 1, p: "plaster_green", f: "age_hull", m: "age_iron"},
  {key: "lever_off", group: "lever", links: [], style: "lever", state: 0, p: "age_brass", f: "age_iron", m: "plaster_red"},
  {key: "lever_on", group: "lever", links: [], style: "lever", state: 1, p: "age_brass", f: "age_iron", m: "plaster_green"},
  /* lamps join the pipes of the circuit they end; a lamp with no links stands alone */
  ...["steam_lamp_off", "steam_lamp_on"].map(key => ({key, group: "lamp", links: ["sap", "steam", "brine"], style: "lamp", f: "age_brass"})),
  ...["gloam_lamp_off", "gloam_lamp_on", "tallow_lamp_off", "tallow_lamp_on", "shrine_dark", "shrine_lit", "moonlamp", "emberlamp", "salt_lamp", "lvl_steam_lamp", "lvl_sodium", "lim_red_lamp", "amt_ride_lamp", "um_lamp_dark", "um_lamp_lit", "cn_ember_lamp", "moon_lamp"]
    .map(key => ({key, group: "glow", links: ["glow"], style: "glow", f: "age_iron"})),
  /* columns: a line of them is one shaft, the base and capital only where it stops (shapes/columns.js); state is the kind in COLUMN_KINDS, the part tiles are the block's own */
  ...["pillar", "dg_vine_pillar", "dg_sand_pillar", "dg_crypt_pillar", "dg_anvil_pillar", "dg_wind_pillar", "dg_frost_pillar", "dg_mine_pillar", "dg_fort_pillar", "dg_sewer_pillar", "fluted_column"]
    .map(key => ({key, group: "col_y", links: ["col_y", "col_cap"], style: "column", state: 0, f: "own"})),
  {key: "pillar_x", group: "col_x", links: ["col_x"], style: "column", state: 1, f: "own"},
  {key: "pillar_z", group: "col_z", links: ["col_z"], style: "column", state: 2, f: "own"},
  {key: "papyrus_capital", group: "col_cap", links: ["col_y"], style: "column", state: 3, f: "own"},
  {key: "smokestack", group: "stack", links: ["stack"], style: "column", state: 4, f: "own"},
  /* flat ceiling lights */
  ...["lim_fluoro", "lim_fluoro_dim", "lim_fluoro_dead", "lab_light"].map(key => ({key, group: "panel", links: [], style: "panel", f: "plaster_white"})),
];

/** Box models that do not join anything: key to its boxes (tile specs resolved at registration). `own` is the block's own side tile. */
const MODELS = {
  ...Object.fromEntries([0, 1, 2, 3].map(k => [`steam_dial_${k}`, () => dialBoxes(k)])),
  kiln_grate_cold: own => grateBoxes(own), kiln_grate_hot: own => grateBoxes(own),
  hush_bell: own => bellBoxes(own), hush_bell_lit: own => bellBoxes(own),
  hush_horn: own => hornBoxes(own),
};

/**
 * Storage and workshop blocks that were cubes. key: a function from the block's own tiles to its model (shapes/models.js), and `faced` when the model has a front
 * (shapes/faced.js). `light` is how much light the shape stops (a bookshelf is a wall; a chest is not).
 * `own` is {side, top, bottom} read from the block definition; the tile of a part that is not the block's own is named in models.js.
 */
/** Quarter turns that bring the front of a faced model (drawn on -z) to +z, the face an isometric icon shows (icons.js isoBoxes). */
const ICON_TURNS = 2;
const chest = (band, latch) => own => M.chestBoxes({body: own.side, top: own.top, band, latch});
const trunk = (band, latch) => own => M.trunkBoxes({body: own.side, top: own.top, band, latch});
const cache = (band, latch) => own => M.cacheBoxes({body: own.side, top: own.top, band, latch});
const table = kind => own => [...M.tableBoxes(own.top, own.bottom), ...M.toolBoxes(kind)];
const turned = (model, turns) => ({model, turns});
/** The four walls a wall device can stand in, as the suffix of its ids and the quarter turns of the model drawn on -z (same as the wall vents). */
const WALL_SUFFIX = [["n", 0], ["w", 1], ["s", 2], ["e", 3]];
/** A family of wall devices with one id per side: key prefix, the model (from the block's own tiles) and whether it keeps the wall dark (light stops there). */
const wallFamily = (prefix, model) => Object.fromEntries(WALL_SUFFIX.map(([c, turns]) => [`${prefix}_${c}`, {...turned(model, turns), lightBlock: 15}]));
const DUNGEON_KINDS = ["vine", "sand", "crypt", "anvil", "wind", "frost", "mine", "fort", "sewer"];
const MODELS_OF_OWN = {
  /* wave 3 (devices.js): wall devices, signs, hidden levers, the mirror, the notice board */
  ...wallFamily("lim_outlet", () => D.outletBoxes({wall: "lim_wallpaper", plate: "lim_outlet"})),
  ...wallFamily("lim_call", () => D.callBoxes({wall: "lim_wallpaper", plate: "lim_call"})),
  ...wallFamily("lim_breaker", () => D.breakerBoxes({metal: "lim_dark_metal", panel: "lim_breaker"})),
  ...wallFamily("lim_vending_lo", () => D.vendingBoxes({side: "lim_vending_side", front: "lim_vending_lo", upper: false})),
  ...wallFamily("lim_vending_hi", () => D.vendingBoxes({side: "lim_vending_side", front: "lim_vending_hi", upper: true})),
  ...wallFamily("mall_directory", () => D.directoryBoxes({steel: "mall_steel", map: "mall_directory"})),
  ...Object.fromEntries(["teal", "coral", "gold"].map(c => [`mall_band_${c}`, {model: own => D.bandBoxes(own.side), faced: true, wall: true, lightBlock: 15}])),
  ...Object.fromEntries([...Array(24).keys()].map(i => [`lab_num_${i + 1}`, {model: own => D.signBoxes({faces: own.faces, frame: "fm_steel"}), lightBlock: 15}])),
  ...Object.fromEntries([1, 2, 3].map(i => [`lab_players_${i}`, {model: own => D.signBoxes({faces: own.faces, frame: "fm_steel"}), lightBlock: 15}])),
  ...Object.fromEntries([..."01234567", "sky", "shut", "flame", "up"].map(w => [/^\d$/.test(w) ? `um_num_${w}` : `um_word_${w}`, {model: own => D.signBoxes({faces: own.faces, frame: "age_iron"}), lightBlock: 15}])),
  ...Object.fromEntries(DUNGEON_KINDS.flatMap(k => [
    [`dg_${k}_lever`, {model: own => D.leverStoneBoxes(own.side, false), faced: true, wall: true, lightBlock: 15}],
    [`dg_${k}_lever_in`, {model: own => D.leverStoneBoxes(own.side, true), faced: true, wall: true, lightBlock: 15}],
  ])),
  lt_porthole: {model: own => D.portholeBoxes(own.side), faced: true, wall: true},
  mere_mirror_a: {model: own => D.mirrorBoxes({frame: own.side, glass: own.top})}, mere_mirror_b: {model: own => D.mirrorBoxes({frame: own.side, glass: own.top})},
  /* wave 3 (machines.js): machines and their parts */
  hull_console: {model: own => K.hullConsoleBoxes(own.side), faced: true}, core_glow: {model: own => K.coreBoxes(own.side)},
  tread: {model: own => K.trackBoxes(own.side), lightBlock: 15}, tire: {model: own => K.tireBoxes({hub: own.side, tread: own.top})},
  lab_node: {model: own => K.emitterBoxes(own)},
  um_well_dark: {model: own => K.wellBoxes(own)}, um_well_lit: {model: own => K.wellBoxes(own)}, um_winch: {model: own => K.winchBoxes({wheel: own.side})},
  um_weight: {model: own => K.weightBoxes(own.side)}, um_weight_plate: {model: own => P.gratingBoxes(own.side)},
  ship_beam_pad: {model: own => K.beamPadBoxes(own), lightBlock: 15}, ship_thruster: {model: own => K.thrusterBoxes({side: own.side, back: "space_thruster"})},
  um_heart_cold: {model: own => K.heartBoxes(own.side)}, um_heart_lit: {model: own => K.heartBoxes(own.side)},
  lt_rust_ribs: {model: own => K.ribBoxes(own.side), lightBlock: 15}, radiator_panel: {model: own => K.radiatorBoxes(own.side), lightBlock: 15},
  lvl_insulator: {model: own => K.insulatorBoxes(own.side)}, lvl_coil: {model: own => K.coilBoxes(own.side)},
  ...Object.fromEntries([0, 1, 2, 3].map(i => [`lvl_car_${i}`, {model: own => K.carBoxes(own.side)}])),
  cn_frame: {model: own => K.frameBeamBoxes(own.side)}, pl_barricade: {model: own => K.barricadeBoxes(own.side)}, scaffold: {model: own => K.scaffoldBoxes(own)},
  /* the dungeon traps: floor plates (up and pressed), spike floors, blade pivots and the hub; the collision is the shape, the trap logic reads the block id */
  ...Object.fromEntries(DUNGEON_KINDS.flatMap(k => [
    [`dg_${k}_plate`, {model: own => K.plateBoxes({floor: own.side, plate: own.top, down: false}), lightBlock: 15}],
    [`dg_${k}_plate_down`, {model: own => K.plateBoxes({floor: own.side, plate: own.top, down: true}), lightBlock: 15}],
    [`dg_${k}_spikes`, {model: own => K.spikeFloorBoxes({floor: own.side, spikes: own.top}), lightBlock: 15}],
    [`dg_${k}_blade_x`, {model: own => K.bladePivotBoxes({wall: own.side, hub: own.bottom, axis: "x"}), lightBlock: 15}],
    [`dg_${k}_blade_z`, {model: own => K.bladePivotBoxes({wall: own.side, hub: own.bottom, axis: "z"}), lightBlock: 15}],
  ])),
  dg_blade_hub: {model: own => K.bladeHubBoxes(own.side)},
  /* wave 3 (doors.js): doors and gates. A closed door is a block that is replaced by air when it opens: `solidCell` keeps its collision the whole cell, the boxes are relief */
  ...Object.fromEntries([...DUNGEON_KINDS.map(k => `dg_${k}_keydoor`), "lock_brass", "lock_regent", "dial_door", "um_stacks_door", "seal_keep", "seal_spore", "seal_geode", "seal_spent", "seal_vault"]
    .map(key => [key, {model: own => R.slabDoorBoxes({faces: own.faces, frame: "age_iron"}), solidCell: true, lightBlock: 15}])),
  ...Object.fromEntries(["iron_gate", "lab_gate", "crypt_gate"].map(key => [key, {model: own => R.cageGateBoxes(own.side), solidCell: true}])),
  lab_hatch: {model: own => R.ceilingHatchBoxes({wall: own.side, hatch: own.top}), solidCell: true, lightBlock: 15}, um_hatch: {model: own => R.ceilingHatchBoxes({wall: own.side, hatch: own.side}), solidCell: true, lightBlock: 15},
  sample_hatch: {model: own => R.roofHatchBoxes({side: own.side, top: own.top}), lightBlock: 15},
  ...wallFamily("lim_elevator", () => R.liftDoorBoxes({wall: "lim_wallpaper", door: "lim_elevator"})),
  ...Object.fromEntries([0, 1, 2, 3].map(i => [`hush_shutter_${i}`, {model: own => R.shutterBoxes(own.side, i + 1), faced: true, wall: true, lightBlock: 15}])),
  /* wave 3 (plants.js): plants and fungi */
  gloam_bud: {model: own => L.budBoxes(own.side)}, gloam_bud_swell: {model: own => L.budBoxes(own.side)}, gloam_bud_scorch: {model: own => L.budBoxes(own.side)}, gloam_cap_dark: {model: own => L.capBoxes(own.side)},
  heather: {model: own => L.heatherBoxes({side: own.side, top: own.top, peat: own.bottom})}, lt_kelp_frond: {model: own => L.kelpBoxes(own.side)}, lt_bone_coral: {model: own => L.coralBoxes(own.side)},
  bean_stem: {model: own => L.stalkBoxes(own)}, bean_leaf: {model: own => L.leafBoxes(own.side)}, lab_weeds: {model: own => L.weedBoxes(own)},
  rumour_board: {model: () => D.boardBoxes({wood: "oak_planks", face: "townboard_face", paper: "age_paper"}), faced: true},
  /* wave 2 (props.js): jukeboxes, vents and gratings, crystals, altars */
  ...Object.fromEntries(["jukebox", "jukebox_brook", "jukebox_lantern", "jukebox_dune", "jukebox_frost", "jukebox_deep", "jukebox_market", "jukebox_moon", "jukebox_harbour"]
    .map(key => [key, {model: own => P.jukeboxBoxes({side: own.side, top: own.top}), faced: true}])),
  dg_vent: {model: own => P.ventGrilleBoxes(own.side), lightBlock: 15},
  ...Object.fromEntries(["lt_vent_mouth", "geyser_vent", "spire_vent"].map(key => [key, {model: own => P.moundBoxes({side: own.side, top: own.top}), lightBlock: 15}])),
  boiler_vent: {model: own => P.boilerVentBoxes({side: own.side, top: own.top})},
  iron_grating: {model: own => P.gratingBoxes(own.side)}, lab_grate: {model: own => P.gratingBoxes(own.side)},
  /* the four air vents stand in a wall: the id says which way the front looks (n -z, e +x, s +z, w -x), the model is drawn on -z and turned */
  ...Object.fromEntries([["n", 0], ["w", 1], ["s", 2], ["e", 3]].map(([c, turns]) => [`lim_vent_${c}`, {...turned(own => P.ventLouvreBoxes({wall: own.top, vent: "lim_vent"}), turns), lightBlock: 15}])),
  rime_crystal: {model: own => P.crystalBoxes(own.side)}, cn_ember_crystal: {model: own => P.crystalBoxes(own.side)}, halite_crystal: {model: own => P.spindleBoxes(own.side)},
  cult_altar: {model: own => P.altarBoxes({side: own.side, top: own.top})},
  bone_throne: {model: own => P.throneBoxes({side: own.side, top: own.top}), faced: true},
  ...Object.fromEntries(["glyph_sun", "glyph_eye", "glyph_snake", "glyph_feather"].map(key => [key, {model: own => P.plinthBoxes(own.side)}])),
  fo_mount: {model: own => P.skeletonMountBoxes({side: own.side})},
  /* wave 1 (models.js): containers, shelves, stations */
  crate: {model: chest("age_iron", "age_brass"), faced: true},
  vault_chest: {model: chest("dg_iron_plate", "age_gold"), faced: true},
  keep_chest: {model: chest("age_gold", "age_brass"), faced: true},
  hoard_chest: {model: chest("age_brass", "age_gold"), faced: true},
  footlocker: {model: trunk("age_iron", "age_brass"), faced: true},
  moon_cache: {model: cache("fm_steel", "age_iron"), faced: true},
  bandit_strongbox: {model: cache("age_iron", "age_brass"), faced: true},
  smuggler_cache: {model: cache("dg_iron_plate", "dg_iron_plate"), faced: true},
  spore_cache: {model: cache("age_hull", "age_hull"), faced: true},
  barrel: {model: own => M.barrelBoxes({side: own.side, top: own.top})},
  old_urn: {model: () => M.potBoxes({side: "ochre_clay", rim: "red_clay", mouth: "big_pot_top", foot: "red_clay"}, true, 7)},
  big_pot: {model: own => M.potBoxes({side: own.side, rim: own.bottom, mouth: own.top, foot: own.bottom}, false, 6)},
  mall_planter: {model: own => M.planterBoxes({side: own.side})},
  picnic_hamper: {model: own => M.hamperBoxes({side: own.side, top: own.top})},
  compost_bin: {model: own => M.compostBoxes({side: own.side, top: own.top})},
  glider_rack: {model: () => M.gliderRackBoxes()},
  gun_rack: {model: own => M.gunRackBoxes("oak_planks"), faced: true},
  bookshelf: {model: own => M.bookshelfBoxes(own.side, own.top), faced: true, lightBlock: 15},
  tome_shelf: {model: own => M.bookshelfBoxes(own.side, own.top), faced: true, lightBlock: 15},
  story_shelf: {model: own => M.bookshelfBoxes(own.side, own.top), faced: true, lightBlock: 15},
  workbench: {model: table("bench")}, tinker_table: {model: table("tinker")}, fletch_bench: {model: table("fletch")}, map_table: {model: table("maps")}, gunsmith_bench: {model: table("gunsmith")},
  loom: {model: own => M.loomBoxes(own.bottom), faced: true},
  forge: {model: own => M.forgeBoxes({side: own.side, top: own.top}), faced: true},
};

/**
 * Command. Gives a block definition the joined shape (fields read by shapes/runtime.js and shapes/mesh.js).
 *
 * @param {object} d - the definition, changed in place
 * @param {object} spec - one JOINED row
 * @param {{tileLayer: Function, faceTileNames: Function}} api
 */
function toJoined(d, spec, {tileLayer, faceTileNames}) {
  const own = d.tileNames.map(tileLayer), layers = tile => faceTileNames(tile).map(tileLayer);
  const tiles = name => name === "own" ? own : layers(name);
  const parts = {p: spec.p ? layers(spec.p) : own, f: tiles(spec.f ?? "age_iron"), g: own, m: tiles(spec.m ?? spec.f ?? "age_iron")};
  const joined = {group: spec.group, links: spec.links, style: spec.style, state: spec.state ?? 0, parts, cache: new Map()};
  const boxes = joinedBoxes(spec.style, [false, false, false, false, false, false], {state: joined.state}).map(([x0, y0, z0, x1, y1, z1, part]) => [x0, y0, z0, x1, y1, z1, parts[part]]);
  Object.assign(d, {shape: "fence", shaped: true, dyn: "joined", joined, boxes, opaque: false, lightBlock: 0});
}

/**
 * Command. Gives a block definition a fixed box model.
 *
 * @param {object} d - the definition, changed in place
 * @param {Array} raw - boxes [x0, y0, z0, x1, y1, z1, tile spec]
 * @param {{tileLayer: Function, faceTileNames: Function}} api
 */
function toBoxes(d, raw, {tileLayer, faceTileNames}) {
  const boxes = raw.map(([x0, y0, z0, x1, y1, z1, spec]) => [x0, y0, z0, x1, y1, z1, faceTileNames(spec).map(tileLayer)]);
  Object.assign(d, {shape: "box", boxes, collide: null, opaque: false, lightBlock: 0});
}

/**
 * Command. Gives a block definition a model of the storage and workshop kind: a box model, with a front when `faced`.
 *
 * @param {object} d - the definition, changed in place
 * @param {{model: Function, faced?: boolean, wall?: boolean, solidCell?: boolean, lightBlock?: number}} spec - a MODELS_OF_OWN row
 * @param {{tileLayer: Function, faceTileNames: Function}} api
 */
function toModel(d, spec, {tileLayer, faceTileNames}) {
  const [px, nx, top, bottom, pz, nz] = d.tileNames, own = {side: px, top, bottom, faces: {"+x": px, "-x": nx, top, bottom, "+z": pz, "-z": nz}};
  const resolved = spec.model(own).map(([x0, y0, z0, x1, y1, z1, tiles]) => [x0, y0, z0, x1, y1, z1, faceTileNames(tiles).map(tileLayer)]);
  const boxes = spec.turns ? turnModel(resolved, spec.turns) : resolved; // a fixed turn: the model of a block that stands in a wall and has one id per side
  Object.assign(d, {shape: "box", shaped: true, boxes, collide: spec.solidCell ? [[0, 0, 0, 16, 16, 16]] : null, opaque: false, lightBlock: spec.lightBlock ?? 0});
  if (spec.faced) Object.assign(d, {dyn: "faced", faced: {boxes, cache: new Map(), wall: !!spec.wall}, boxes: turnModel(boxes, ICON_TURNS)}); // d.boxes is what the inventory icon and a dropped item show: the front on +z, the side the isometric icon looks at
}

/**
 * Command. Turns the fixture blocks into their shapes. Call once, after every block is registered and before the derived typed arrays are built.
 *
 * @param {{tileLayer: Function, faceTileNames: Function}} api - blocks.js
 * @param {Array<object>} blocks - the registry
 * @param {Record<string, number>} ID - key to id
 */
export function registerFixtures(api, blocks, ID) {
  const at = key => { if (ID[key] === undefined) throw new Error(`fixtures: no block ${key}`); return blocks[ID[key]]; };
  for (const spec of JOINED) toJoined(at(spec.key), spec, api);
  for (const [key, spec] of Object.entries(MODELS_OF_OWN)) toModel(at(key), spec, api);
  for (const [key, model] of Object.entries(MODELS)) { const d = at(key); toBoxes(d, model(d.tileNames[2]), api); }
}

/**
 * Command. Gives the four story chests (loot/chests.js) their box model. They are registered after Amateria's second pass so no older block id moves, which is later than `registerFixtures`, so they have their own call.
 *
 * @param {object} api - {tileLayer, faceTileNames}
 * @param {object[]} blocks - the block registry array
 * @param {object} ID - block key to id
 */
export function registerStoryChestShapes(api, blocks, ID) {
  const specs = {
    brass_chest: {model: chest("age_brass", "age_gold"), faced: true}, // look like the chest they replace
    reliquary_chest: {model: chest("dg_iron_plate", "age_gold"), faced: true},
    salt_chest: {model: chest("age_brass", "age_gold"), faced: true},
    bone_chest: {model: chest("age_brass", "age_gold"), faced: true},
  };
  for (const [key, spec] of Object.entries(specs)) {
    if (ID[key] === undefined) throw new Error(`fixtures: no block ${key}`);
    toModel(blocks[ID[key]], spec, api);
  }
}

/** Keys of the four story chests (registerStoryChestShapes). */
const STORY_CHEST_KEYS = ["brass_chest", "reliquary_chest", "salt_chest", "bone_chest"];

/**
 * Pure function. Keys of every block the shape waves turned from a cube into a joined block or a box model.
 *
 * @returns {string[]}
 * @example convertedKeys().includes("lantern_wall") // false: only blocks of the tables above
 * @example convertedKeys().includes("hush_bell") // true
 */
export const convertedKeys = () => [...JOINED.map(r => r.key), ...Object.keys(MODELS), ...Object.keys(MODELS_OF_OWN), ...STORY_CHEST_KEYS];
