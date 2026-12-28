/**
 * Ember Spires (owner msg 301: "so many lame underground areas that don't really feel special"; it was a forest of basalt spires, the same as the others). Now it has a city in it: the fire-folk's
 * Spire City, built round a tower of black glass that stands from the sea bed to the middle of the cavern, with a crown of lamps you can see from across it.
 *
 *  - Landmark: the Great Spire (spire_geom.js), one at the middle of every lens, with obsidian walls and seams of glowing magma rock. A deck rings it 30 blocks over the lava, with three huts and
 *    a forge; six thin spires with round platforms stand round it, joined to the deck by rope bridges with lamps on posts. A long causeway runs out over the lava from the foot island.
 *  - Mechanic: the updrafts (updraft.js). Three vents stand on the foot island; stand over one and hot air carries you up to the deck, and you can glide off it. There is no stair.
 *  - Creature: the Cinder Bat (bestiary/underground/cinderbat.js). Two roost on satellite platforms and dive at a lamp. They drop slag and coal.
 *  - People: the spire smith of the Deck Forge (deep/folk) sells slag steel, iron and hang gliders; two guards stand on the deck.
 *  - Sound: the bed `spire_forge` (wind through the spires, an anvil struck now and then); the lift's rush is the updraft's own.
 * Cost class 2D for the sea and the spires (Underworld numbers per column); the city is written only into windows that hold part of it, and each cell of it is a pure function of the seed and the cell.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {SEA_Y} from "../underworld.js";
import {AIR} from "./kit.js";
import {RIB, UW_CITY_GROUP, uwPlace} from "./uwkit.js";
import {towardNumbers} from "./uwregions.js";
import {lensPlan, nearColumn, planOf} from "./lens_kit.js";
import {warpFor, warpedOrigin} from "./field.js";
import {CAMPS, siteId} from "../folk/camps.js";
import {GREAT, FOOT, DECK, CITY_REACH, cityOf, cityBlock, hutsOf, polarCell, updraftCells, spireKey} from "./spire_geom.js";

const ID_NAME = "ember_spires";
/** The numbers the Underworld takes on in the Ember Spires (underworld.js): open sea (higher is less land; the old region had none, so the city stood on an island of rock), few arches, and fewer spires than the old region had, so the city is not buried in them. */
const NUMBERS = {land: 0.95, arches: 0.2, spires: 0.4};
/**
 * The lens: radius range (blocks) and `first`. The city needs the ground round its middle (the Great Spire, the deck and the satellites lie within 45 blocks, the causeway runs 100); the old lens (radius 250 to 600,
 * last in priority) was almost all covered by the other regions. Now it wins where lenses meet (field.js `first`), as the Rib Halls do. It is small because the lens is all open sea (land 0.95): tests/underworld_lava.mjs
 * keeps every 1000-block window under 60% lava, and a lens of 150 to 240 blocks pushed one window of seed 4 over.
 */
const CITY_LENS = [110, 150], PLACE_FIRST = true;
/** The mask code of lava (deep/shape.js LAVA; a biome module must not import shape.js, tests/deep_ash_delta.mjs checks that the codes agree). */
const LAVA = 2;
/** The highest a cell of the city can be over the sea: the crown's lamp. The lowest is the sea bed (the Great Spire's foot ends on rock). */
const REL_TOP = GREAT.top + GREAT.crown.lamp + 2;
/** The satellites that have a Cinder Bat on their platform (indexes of cityOf().satellites), and how high over the platform the bat starts. */
const BAT_PLATFORMS = [0, 3], BAT_LIFT = 3;
/** Where the people stand: the smith outside the smithy's door (blocks from the hut's centre along its door's side), a guard beside him (blocks along the wall), and a guard at the landing of the first updraft (radius from the middle; the angle is the updraft's). */
const SMITH_DOOR = 3, GUARD_BESIDE = 2, GUARD_LANDING = 16;
/** Places probes: on the causeway's centre line, this far (blocks) from the middle of the city (the walk starts past the island's edge; the Great Spire must be 14 blocks free in view, arrival.js). */
const PROBE_ALONG = [30, 36, 44];

/** Pure function. The world cell (floor) at the middle of a lens's city. @example cityCell({x: 10.7, z: -3.2}) // {x: 10, z: -4} */
export const cityCell = lens => ({x: Math.floor(lens.x), z: Math.floor(lens.z)});

/**
 * Pure function. The spawn rows of a city, in its own frame (cell offsets from the middle, floor y over the sea): the smith outside the smithy's door (the hut is a 3 x 3 room with a forge in it; a camp spot needs open deck round the trader), a guard beside him, a guard at a landing, and the bats.
 *
 * @param {ReturnType<typeof cityOf>} city
 * @returns {{kind: string, dx: number, dz: number, y: number, role?: string}[]} role: "smith" or "guard" for the folk
 * @example cityPeople(cityOf(1)).map(p => p.kind) // ["gnome", "gnome", "gnome", "cinder_bat", "cinder_bat"]
 * @example cityPeople(cityOf(1))[0].role // "smith"
 */
export function cityPeople(city) {
  const floor = DECK.high + 1, smithy = hutsOf().find(h => h.smithy), landing = polarCell(0, GUARD_LANDING);
  const folk = [
    {kind: "gnome", dx: smithy.x + smithy.door[0] * SMITH_DOOR, dz: smithy.z + smithy.door[1] * SMITH_DOOR, y: floor, role: "smith"},
    {kind: "gnome", dx: smithy.x + smithy.door[0] * SMITH_DOOR + smithy.door[1] * GUARD_BESIDE, dz: smithy.z + smithy.door[1] * SMITH_DOOR + smithy.door[0] * GUARD_BESIDE, y: floor, role: "guard"},
    {kind: "gnome", dx: landing.x, dz: landing.z, y: floor, role: "guard"},
  ];
  const bats = BAT_PLATFORMS.map(k => { const s = city.satellites[k]; return {kind: "cinder_bat", dx: Math.round(s.x), dz: Math.round(s.z), y: s.top + BAT_LIFT}; });
  return [...folk, ...bats];
}

/**
 * Command. Writes the part of a city that lies in the window of a chunk column: every cell whose frame cell has a block, written into air and lava only (never over rock), and the city's people
 * when their cell lies in the window.
 */
function drawCity(env, lens) {
  const {w, wy0, wy1, x0, z0} = env, mid = cityCell(lens), city = cityOf(lens.h);
  if (!nearColumn(x0, z0, CS, mid.x, mid.z, CITY_REACH)) return;
  const top = Math.min(wy1 - 2, SEA_Y + REL_TOP);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const dx = x0 + x - mid.x, dz = z0 + z - mid.z;
    if (Math.hypot(dx, dz) > CITY_REACH) continue;
    for (let y = wy0 + 1; y <= top; y++) {
      const key = cityBlock(city, dx, dz, y - SEA_Y);
      if (key === null) continue;
      const c = env.code(x, y, z), i = colIndex(x, y - wy0, z);
      if (c === AIR && w[i] === 0 || c === LAVA) w[i] = ID[key];
    }
  }
  const camp = siteId(mid.x, SEA_Y + DECK.high + 1, mid.z);
  for (const p of cityPeople(city)) {
    const wx = mid.x + p.dx, wz = mid.z + p.dz, y = SEA_Y + p.y;
    if (wx < x0 || wx >= x0 + CS || wz < z0 || wz >= z0 + CS || y <= wy0 || y >= wy1 - 1) continue;
    const row = {kind: p.kind, x: wx + 0.5, y, z: wz + 0.5};
    if (p.kind === "gnome") Object.assign(row, {folk: {id: camp, nook: ID_NAME}}, p.role === "smith" ? {shop: `folk_${CAMPS[ID_NAME].role}`} : {guard: true});
    env.spawns.push(row);
  }
}

export const EMBER_SPIRES = {
  id: ID_NAME, name: "Ember Spires", layer: "underworld", danger: 3, place: {...uwPlace(CITY_LENS, UW_CITY_GROUP.id), first: PLACE_FIRST},
  /** Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w. */
  uw: (u, w) => towardNumbers(u, w, NUMBERS),
  /**
   * Pure function. The spires of the region are obsidian with a band of glowing magma rock every GREAT.seam blocks (paint.js): they were plain basalt.
   *
   * @example EMBER_SPIRES.wall({r: 0.5, y: 5}, RIB) === ID.obsidian // true
   * @example EMBER_SPIRES.wall({r: 0.5, y: 9}, RIB) === ID.magmarock // true
   * @example EMBER_SPIRES.wall({r: 0.5, y: 5}, 4) // 0 (islands keep the layer's own rock)
   */
  wall: (c, code) => code === RIB ? ID[spireKey(Math.floor(c.y))] : 0,
  innerAt: (code, y) => code === RIB ? spireKey(Math.floor(y)) : null,
  plan: lensPlan(ID_NAME),
  /** Command. The Spire City at the middle of each lens. */
  decorateColumn(env) {
    for (const lens of planOf(env, ID_NAME)?.lenses ?? []) drawCity(env, lens);
  },
  /** Query. The columns Places tries first: along the causeway (the lens is warped, so the middle is the warped origin of the blob). The Great Spire is too wide to see from the island, so a visitor starts out on the causeway and looks along it at the city. */
  probes: ({blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), mid = cityCell({x: cx, z: cz}), {causeCos, causeSin} = cityOf(blob.h);
    return PROBE_ALONG.map(r => [mid.x + Math.round(r * causeCos), mid.z + Math.round(r * causeSin)]);
  },
  /** Query (generates blocks). A spot is good when the lens has its city (a spire vent stands on the foot island and the spot is within the city's reach). */
  spot: (w, x, y, z, {blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), mid = cityCell({x: cx, z: cz});
    const vent = updraftCells()[0], hasBlock = (key, dx, dz, y) => w.getBlock(mid.x + Math.round(dx), SEA_Y + y, mid.z + Math.round(dz)) === ID[key];
    // a lens that another region wins over (the Rib Halls' lenses are `first` too) holds only part of a city: it needs its vent and every satellite platform
    return Math.hypot(x - mid.x, z - mid.z) <= CITY_REACH && hasBlock("spire_vent", vent.x, vent.z, FOOT.top) && cityOf(blob.h).satellites.every(s => hasBlock("basalt_brick", s.x, s.z, s.top));
  },
  /** Query. What a visitor looks at on arrival: the Great Spire. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  fog: [0.080, 0.022, 0.014],
  bed: "spire_forge",
  spawns: [["cinder_bat", 3]],
  blurb: "A city of fire-folk on a tower of black glass, standing in the lava sea. Spires with round platforms ring it, joined by rope bridges, and a forge burns on the deck. Hot updrafts from the foot island carry you up.",
  inspect: [
    "A spire of black glass, cracked with red seams that never go out.",
    "A rope bridge between two platforms. Lamps on posts, a rope rail, planks worn pale.",
    "The air over the vent is hot and moving. A scrap of ash climbs it and does not come back down.",
    "On top of the Great Spire a ring of lamps burns. It is the brightest thing in the cavern.",
  ],
};
