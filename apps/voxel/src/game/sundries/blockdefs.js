/**
 * Blocks of the sundries (see catalog.js for the list). blocks.js calls `registerSundryBlocks({def, registerTile}, ID)` once, at its end, so no
 * older block id moves. Every block is `late` and `noItem` for the two block-item loops of items.js (an item made there would shift the ids of
 * later items in old saves); the root block of each kind carries `sundry: true` and gets its item in `registerSundryItems` (items.js, last).
 * Box faces use the order +x -x +y -y +z -z (blocks.js); a box's 7th element is the tile layer of each of its faces.
 */
import {COPPER_STAGES, GLAZE_COLOURS, HEADS, STATIONS} from "./catalog.js";

/** A full cell, in 16ths. */
const C = 16;
const FACING_LETTERS = "nesw";
/** Light of the glowing blocks (torches are 14). */
const LIGHT = {rod: 14, skybeam: 15, tide: 12, lichen: 7, chime: 3};
/** Syrup slows you to this share of walking speed (physics.js `slow`); the jelly block throws you back up with this share of your landing speed. */
const SYRUP_SLOW = 0.35, JELLY_BOUNCE = 0.85;
/** Damage of a drip spike to anything standing in it (stalactites of blocks.js deal none; these are the sharp kind). */
const SPIKE_DAMAGE = 2;

/**
 * Pure function. A box turned a quarter-turn `turns` times about the cell's vertical axis (clockwise seen from above: -z to +x to +z to -x),
 * with its face tiles moved along. A box is [x0, y0, z0, x1, y1, z1] in 16ths, optionally with a 7th element: six face tiles.
 *
 * @param {Array} box
 * @param {number} turns - 0..3
 * @returns {Array}
 *
 * @example turnBox([0, 0, 0, 4, 16, 2], 1) // [14, 0, 0, 16, 16, 4]
 * @example turnBox([0, 0, 0, 4, 16, 2, ["px", "nx", "py", "ny", "pz", "nz"]], 1)[6] // ["nz", "pz", "py", "ny", "px", "nx"]
 */
export function turnBox(box, turns) {
  let b = box;
  for (let i = 0; i < turns; i++) {
    const [x0, y0, z0, x1, y1, z1, f] = b;
    const turned = [C - z1, y0, x0, C - z0, y1, x1];
    b = f ? [...turned, [f[5], f[4], f[2], f[3], f[0], f[1]]] : turned;
  }
  return b;
}

/**
 * Pure function. Six face tiles of a box: `side` everywhere, `top` up, `bottom` down, and `front` on the -z face (the face that turnBox
 * carries round to the facing).
 *
 * @example faces({side: "s", top: "t", front: "f"}) // ["s", "s", "t", "s", "s", "f"]
 */
export const faces = ({side, top = side, bottom = top, front = side}) => [side, side, top, bottom, side, front];

/**
 * Command. Registers the sundry blocks (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 * @param {Record<string, number>} ID - blocks.js key to id (read by the placement functions after registration)
 */
export function registerSundryBlocks({def, registerTile}, ID) {
  const own = {late: true, noItem: true};
  const root = {...own, sundry: true};
  /** Boxes with tile names turned into tile layers (each box's tiles take the block colour as their fallback colour). */
  const layered = (boxes, color) => boxes.map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, color))]);
  /** A box model in four facings (front to n, e, s, w); the root is the n one, a click places the one facing the player. */
  const faced = (key, name, tiles, boxes, o) => {
    for (let f = 0; f < 4; f++) {
      def(f ? `${key}_${FACING_LETTERS[f]}` : key, name, tiles, {...(f ? own : root), ...o, shape: "box", opaque: false, lightBlock: 0, facing: f, item: key,
        boxes: layered(boxes.map(b => turnBox(b, f)), o.color), placeVia: (hit, facing) => ID[(facing + 2) % 4 ? `${key}_${FACING_LETTERS[(facing + 2) % 4]}` : key]});
    }
  };
  /** A box model on two axes (x is the root; z is a quarter-turn); a click lines it up across the player's view. */
  const axial = (key, name, tiles, boxes, o) => {
    def(key, name, tiles, {...root, ...o, shape: "box", opaque: false, lightBlock: 0, item: key, boxes: layered(boxes, o.color), placeVia: (hit, facing) => ID[facing % 2 ? key : `${key}_z`]});
    def(`${key}_z`, name, tiles, {...own, ...o, shape: "box", opaque: false, lightBlock: 0, item: key, boxes: layered(boxes.map(b => turnBox(b, 1)), o.color)});
  };
  const stationBlock = (key, name, tiles, o) => def(key, name, tiles, {...root, cat: "function", station: Object.keys(STATIONS).find(s => STATIONS[s] === key), ...o});

  /* ---------- workstations ---------- */
  const iron = {hardness: 2.5, sound: "metal", tool: "pick"}, wood = {hardness: 1.2, sound: "wood", tool: "axe"};
  const pot = faces({side: "cauldron_side", top: "cauldron_rim", bottom: "cauldron_side"}), leg = faces({side: "cauldron_side"});
  stationBlock("cauldron", "Cauldron", {top: "cauldron_rim", side: "cauldron_side"}, {...iron, color: "#4a4d55", shape: "box", opaque: false, lightBlock: 0,
    boxes: layered([[1, 3, 1, 15, 5, 15, pot], [0, 3, 0, 16, 16, 2, pot], [0, 3, 14, 16, 16, 16, pot], [0, 3, 2, 2, 16, 14, pot], [14, 3, 2, 16, 16, 14, pot],
      [1, 0, 1, 4, 3, 4, leg], [12, 0, 1, 15, 3, 4, leg], [1, 0, 12, 4, 3, 15, leg], [12, 0, 12, 15, 3, 15, leg]], "#4a4d55"),
    desc: "Iron pot. Cook stews, boil syrup and dye cloth in bulk here."});
  const wheel = ["whet_face", "whet_face", "whet_edge", "whet_edge", "whet_edge", "whet_edge"], post = faces({side: "whet_frame"});
  axial("whetwheel", "Whetstone Wheel", {top: "whet_edge", side: "whet_face"}, [[6, 3, 2, 10, 15, 14, wheel], [2, 0, 6, 4, 11, 10, post], [12, 0, 6, 14, 11, 10, post], [4, 8, 7, 12, 10, 9, post]],
    {...wood, color: "#8d8a84", cat: "function", station: "grind", desc: "A turning stone. Grinds rock to gravel and sand, crystal to dust."});
  const sawBase = faces({side: "saw_side", top: "saw_top", bottom: "saw_side"}), blade = faces({side: "saw_blade"});
  axial("stone_saw", "Stone Saw", {top: "saw_top", side: "saw_side"}, [[0, 0, 0, 16, 9, 16, sawBase], [1, 9, 7, 15, 13, 9, blade]],
    {...iron, color: "#7a756e", cat: "function", station: "saw", desc: "Cuts stone into slabs, stairs and bricks with no waste."});
  stationBlock("loom", "Loom", {top: "loom_top", bottom: "oak_planks", side: "loom_side"}, {...wood, color: "#a07a4e", desc: "Weaves fibre and wool into rope, carpets and banners, cheaply."});
  stationBlock("tinker_table", "Tinker Table", {top: "tinker_top", bottom: "oak_planks", side: "tinker_side"}, {...wood, color: "#6c5a4a", desc: "Upgrades a tool or armour piece to the next metal."});
  stationBlock("fletch_bench", "Fletching Bench", {top: "fletch_top", bottom: "oak_planks", side: "fletch_side"}, {...wood, color: "#b89a6a", desc: "Makes bolts and heavy bolts in big batches, with feathers."});
  stationBlock("map_table", "Map Table", {top: "maptable_top", bottom: "oak_planks", side: "maptable_side"}, {...wood, color: "#a88a5e", desc: "Draws maps and copies them."});
  stationBlock("compost_bin", "Compost Bin", {top: "compost_top", bottom: "oak_planks", side: "compost_side"}, {...wood, color: "#6a5a3a", desc: "Rots plants into fresh dirt and peat."});
  const anvilTiles = faces({side: "anvil_side", top: "anvil_top", bottom: "anvil_side"});
  axial("anvil", "Anvil", {top: "anvil_top", side: "anvil_side"}, [[2, 0, 3, 14, 4, 13, anvilTiles], [5, 4, 5, 11, 10, 11, anvilTiles], [0, 10, 4, 16, 16, 12, anvilTiles]],
    {hardness: 4, sound: "metal", tool: "pick", color: "#3e4148", cat: "function", fall: true, anvil: true, desc: "Use it holding a worn tool to mend it with one ingot."});

  /* ---------- town: bell and trodden path ---------- */
  const brass = faces({side: "bell_brass", top: "bell_brass"}), beam = faces({side: "bell_beam"});
  axial("bell", "Bell", {top: "bell_beam", side: "bell_brass"}, [[5, 3, 5, 11, 11, 11, brass], [6, 11, 6, 10, 12, 10, brass], [7, 12, 7, 9, 14, 9, beam],
    [0, 0, 6, 2, 16, 10, beam], [14, 0, 6, 16, 16, 10, beam], [2, 14, 7, 14, 16, 9, beam]],
  {hardness: 2, sound: "metal", tool: "pick", color: "#c9a24a", cat: "function", bell: true, desc: "Ring it to stun nearby foes and mark all foes in earshot."});
  def("path", "Trodden Path", {top: "path_top", bottom: "dirt", side: "path_side"}, {...root, shape: "box", boxes: [[0, 0, 0, C, 15, C]], opaque: false, lightBlock: 0,
    hardness: 0.5, tool: "spade", sound: "gravel", color: "#9a7a52", cat: "nature", drop: "dirt", desc: "Packed earth. Use a shovel on grass or dirt to make it."});

  /* ---------- caves ---------- */
  def("drip_rock", "Drip Rock", "drip_rock", {...root, hardness: 1.5, sound: "stone", color: "#9c8a74", cat: "stone", desc: "Streaked cave rock. The stonecutter cuts it into spikes."});
  const spike = {...own, shape: "taper_down", opaque: false, hardness: 0.8, sound: "stone", color: "#9c8a74", cat: "stone", item: "drip_spike", damage: SPIKE_DAMAGE,
    boxes: [[3, 0, 3, 13, 16, 13]], collide: [[4, 0, 4, 12, 16, 12]], taper: [11, 1]};
  /** Pure function (of the click). A spike hangs from the face clicked underneath, stands on a top face, and goes nowhere on a side. */
  const spikePlace = (hit) => hit.ny === 1 ? ID.drip_spike_up : hit.ny === -1 ? ID.drip_spike : null;
  // the item's block is the hanging one: icons.js draws a downward point (taper_down) for it
  def("drip_spike", "Drip Spike", "drip_spike", {...spike, ...root, item: "drip_spike", attached: "ceiling", placeVia: spikePlace, desc: "Sharp spike of drip rock. Hurts whatever stands on it."});
  def("drip_spike_up", "Drip Spike", "drip_spike", {...spike, shape: "taper_up", attached: "floor"});
  def("hush_moss", "Hush Moss", {top: "hush_top", bottom: "dirt", side: "hush_side"}, {...root, hardness: 0.6, tool: "spade", sound: "cloth", acoustic: "hush", color: "#25433f", cat: "nature",
    desc: "Deep cave moss that swallows sound. Line a room to hush it."});
  const lichen = {...own, shape: "ladder", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "leaves", color: "#7fd0b0", light: LIGHT.lichen, climb: true,
    cat: "plants", attached: "wall", item: "glimmer_lichen", replaceable: true, boxes: [[0, 0, 0, C, C, 1]]};
  const lichenPlace = (hit) => hit.ny !== 0 ? null : ID[[`glimmer_lichen`, "glimmer_lichen_e", "glimmer_lichen_s", "glimmer_lichen_w"][[[0, -1], [1, 0], [0, 1], [-1, 0]].findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz)]];
  for (let f = 0; f < 4; f++) def(f ? `glimmer_lichen_${FACING_LETTERS[f]}` : "glimmer_lichen", "Glimmer Lichen", "glimmer_lichen", {...lichen, ...(f ? {} : root), facing: f, placeVia: lichenPlace,
    desc: "Glowing lichen for walls. Gives soft light and can be climbed."});
  def("chimestone", "Chimestone", "chimestone", {...root, hardness: 1.4, sound: "crystal", color: "#8a6ac8", light: LIGHT.chime, cat: "build", desc: "Packed violet crystal that rings when struck. Faint glow."});
  def("tinted_glass", "Tinted Glass", "tinted_glass", {...root, hardness: 0.4, sound: "glass", color: "#4a3a5c", opaque: false, alpha: "blend", lightBlock: 15, cat: "build",
    desc: "Dark glass you can see through but light cannot pass."});

  /* ---------- copper: four ages, each with an oiled twin ---------- */
  COPPER_STAGES.forEach(([stage, name], i) => {
    const look = {hardness: 3, sound: "metal", color: ["#c97a4e", "#a8764e", "#6f8e6a", "#5fa08e"][i], cat: "build", copper: i};
    def(`copper_${stage}`, name, `copper_${stage}`, {...root, ...look, desc: i < COPPER_STAGES.length - 1 ? "Copper that weathers green over time. Oil it to keep it." : "Fully weathered copper. Scrape it with an axe."});
    def(`copper_${stage}_oiled`, `Oiled ${name}`, `copper_${stage}`, {...root, ...look, oiled: true, desc: "Oiled copper. It stays this colour."});
  });

  /* ---------- wonders ---------- */
  def("skybeam", "Skybeam", {top: "skybeam_top", bottom: "copper_fresh", side: "skybeam_side"}, {...root, hardness: 3, sound: "glass", color: "#9fe0ff", light: LIGHT.skybeam, cat: "function", skybeam: true,
    desc: "On a copper floor under open sky it heals you nearby."});
  const heart = faces({side: "tide_shell", top: "tide_shell"}), core = faces({side: "tide_core"});
  def("tide_heart", "Tide Heart", "tide_shell", {...root, shape: "box", opaque: false, lightBlock: 0, hardness: 2, sound: "crystal", color: "#4ab0c8", light: LIGHT.tide, cat: "function", tide: true,
    boxes: layered([[5, 5, 5, 11, 11, 11, core], [4, 4, 4, 12, 6, 12, heart], [4, 10, 4, 12, 12, 12, heart]], "#4ab0c8"), desc: "Set it in water: near it you never run out of breath."});
  const rod = faces({side: "light_rod", top: "light_rod_end"}), rodBase = faces({side: "light_rod_base"});
  const rodBoxes = [[7, 1, 7, 9, C, 9, rod], [6, 0, 6, 10, 1, 10, rodBase]];
  const rodSpec = {shape: "box", opaque: false, lightBlock: 0, hardness: 0.3, tool: "any", sound: "glass", color: "#f4f0e6", light: LIGHT.rod, cat: "light", item: "light_rod",
    collide: [[6, 0, 6, 10, C, 10]], desc: "Thin glowing rod. Stands on any face."};
  /** Pure function. A box laid along x (z) from the upright one: the y range becomes the x (z) range. */
  const lay = (b, axis) => axis === "x" ? [b[1], b[0], b[2], b[4], b[3], b[5], [b[6][2], b[6][3], b[6][0], b[6][1], b[6][4], b[6][5]]] : [b[0], b[2], b[1], b[3], b[5], b[4], [b[6][0], b[6][1], b[6][4], b[6][5], b[6][2], b[6][3]]];
  def("light_rod", "Light Rod", "light_rod", {...root, ...rodSpec, place: "axis", boxes: layered(rodBoxes, rodSpec.color)});
  for (const axis of ["x", "z"]) def(`light_rod_${axis}`, "Light Rod", "light_rod", {...own, ...rodSpec, boxes: layered(rodBoxes.map(b => lay(b, axis)), rodSpec.color), collide: [lay([6, 0, 6, 10, C, 10, faces({side: "x"})], axis).slice(0, 6)]});

  /* ---------- trophies ---------- */
  for (const h of HEADS) {
    const t = n => `head_${h.id}_${n}`;
    faced(`head_${h.id}`, h.name, {top: t("top"), side: t("side")}, [[4, 0, 4, 12, 8, 12, faces({side: t("side"), top: t("top"), front: t("face")})]],
      {hardness: 1, tool: "any", sound: h.kind === "geodeheart" ? "crystal" : "bone", color: h.skin, cat: "build", head: h.id, desc: `${h.trophy} Place it facing you.`});
  }

  /* ---------- glazed tiles ---------- */
  for (const [c] of GLAZE_COLOURS) def(`glazed_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Glazed Tile`, `glazed_${c}`, {...root, hardness: 1.4, sound: "stone", color: "#b0a898", cat: "color",
    desc: "Fired plaster with a glossy pattern. Building block."});

  /* ---------- bounce ---------- */
  def("jelly_block", "Jelly Block", "jelly_block", {...root, hardness: 0.3, tool: "any", sound: "mud", color: "#7ad08a", opaque: false, alpha: "blend", lightBlock: 1, bounce: JELLY_BOUNCE, cushion: true,
    cat: "function", desc: "Wobbly jelly. You bounce off it and never hurt from a fall."});
  def("syrup_block", "Syrup Block", "syrup_block", {...root, hardness: 0.3, tool: "any", sound: "mud", color: "#d89a3a", opaque: false, alpha: "blend", lightBlock: 1, slow: SYRUP_SLOW, cushion: true,
    cat: "function", desc: "Sticky berry syrup. Slows you down and breaks any fall."});
}

/**
 * Command. Registers the blocks of the sundries that were added after the first ones (appends to the registry). blocks.js calls this after
 * EVERY other registration (not with registerSundryBlocks, which sits in the middle of blocks.js): a block registered there shifts every later id.
 * Its item comes from `registerLateSundryItems` (items.js side, last).
 *
 * @param {{def: Function}} api - blocks.js helpers
 */
export function registerLateSundryBlocks({def}) {
  def("path_sand", "Trodden Sand", {top: "path_sand", bottom: "sand", side: "path_sand"}, {late: true, noItem: true, shape: "box", boxes: [[0, 0, 0, C, 15, C]], opaque: false, lightBlock: 0,
    hardness: 0.5, tool: "spade", sound: "sand", color: "#c9b784", cat: "nature", drop: "sand", desc: "Sand packed by feet. Use a shovel on sand to make it."});
}
