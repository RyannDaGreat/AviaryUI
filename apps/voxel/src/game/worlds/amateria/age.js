/**
 * Amateria: a dusk island of red pagodas, a calm dark sea and a glass orb that rolls on wooden tracks. Inspired by the Myst Age of the same
 * name (owner msg 302): one tower in the middle, three machines round it that each have to be solved, and a very long ride at the end.
 * The layout, the machines and the ride are our own. This file is plain data shared by the generator (world workers), the block registry,
 * the Ages catalog, the biome table, the runtime and the demos, so it holds no DOM or three.js code.
 *
 * Coordinates: x east, y up, z south, world blocks. An Age column is 0..127 (ages/kit.js).
 *
 * Glossary: Spindle = the central pagoda tower; cupola = its glass top room (the switchboard and the cradle); orb = the glass ball that
 * rolls on the tracks; machine = one of the three puzzle islets (Weighbridge, Chime Run, Tumble Board); rail = a groove block the orb
 * rolls in; junction = a place on the big ride where the track forks three ways; the ride = the long trip in an orb from the cupola.
 */

/** The sea's top water block, and the sea floor's top block. */
export const SEA_Y = 36, FLOOR_Y = 12;
/** The top block of every walkway, pier and flat place (feet stand at DECK_Y + 1). One height keeps the boardwalks level with the islets. */
export const DECK_Y = 45;
/** Biome row id of the Age (biomes.js; ids 160..179 are the Front's, 232 the Yellow Rooms). */
export const AM_BIOME = 190;

/** The main island (Hexback): centre, rim radius, and the radius of the flat plateau round the tower. */
export const ISLAND = {x: 0, z: 0, r: 46, plateau: 15};
/**
 * The Spindle: centre, ground block y, outer radius of each of its five tiers (bottom first), blocks per tier, the cupola's floor y, radius
 * and ring wall, the inner and outer radius of the spiral stair and the height it climbs per turn, and the lightning rod's top.
 */
export const TOWER = {x: 0, z: 0, floor: DECK_Y, tiers: [9.5, 9, 8.5, 8, 7.5], tierH: 9, cupolaFloor: 90, cupolaR: 7, stair: {r0: 3, r1: 6.4, pitch: 12}, rodTop: 116};
/**
 * The three dials of the switchboard, as [dx, dz] cells from the tower's axis (north, east, west fork). They stand on the south half of the cupola floor:
 * the north half has the hole over the last stretch of the stair, and a dial there would hang in the air over the steps.
 */
export const DIAL_AT = [[-5, 3], [-3, 3], [-1, 3]];
/** The three machine islets: name, centre, radius and the top block y. */
export const ISLETS = {
  weighbridge: {x: 0, z: -105, r: 17, top: DECK_Y},
  chime: {x: 105, z: 0, r: 17, top: DECK_Y},
  tumble: {x: -105, z: 0, r: 17, top: DECK_Y},
};
/** The Far Light: the rock where the ride ends and its radius. The way to it by foot leaves the west rock by its north side (gen.js WALKS). */
export const FAR_LIGHT = {x: -150, z: -96, r: 9, top: DECK_Y};
/** The south pier: x, from the plaza's edge to the landing's far side (z), its half width and the landing's half size. */
export const PIER = {x: 0, z0: 15, z1: 89, half: 2, landing: 5};
/** Where a link puts you: the landing's middle, looking north at the tower; the lectern with the book home, and the first note. */
export const ARRIVAL = {spawn: [0.5, DECK_Y + 1, 80.5], yaw: 0, lectern: [3, DECK_Y + 1, 83], note: [-3, DECK_Y + 1, 83]};

/** The orb track: the rail top is this far above a rail block's bottom (a groove 6/16 deep floor), so a path's y is cellY + GROOVE_FLOOR. */
export const GROOVE_FLOOR = 0.375;

/**
 * The notes (journal stands, readable with the right button): where, a title and the text. Each position is the block the generator puts a stand on
 * (machines.js `layout(...).note`, tower.js, gen.js); tests/amateria.mjs checks that they agree.
 */
export const NOTES = [
  {at: ARRIVAL.note, title: "Landing note", text: "You came by book. The book on the lectern takes you home again. Walk up the pier to the red tower. Three rocks lie round it: north, east and west. Each one has a machine, and each machine gives a glyph when it is solved. The tower door has three seals, and each one goes dark when its machine is done."},
  {at: [3, DECK_Y + 1, 12], title: "Plaque by the door", text: "Three seals, one for each machine. When the last one goes dark, go in and climb. The stair is narrow, with a low rail on both sides. Take it slowly: the sea is a long way down."},
  {at: [1, DECK_Y + 1, -100], title: "Weighbridge", text: "The beam hangs from its middle post. On the left, the glass orb hangs at the first notch. It weighs as much as the four weights in front of you: one lead, one bronze and two wood. On the right, the pan can hang at notch 1, 2 or 3, and a heavier pan or a longer arm both pull it down. Wood weighs 1, bronze weighs 3, lead weighs 9. Put weights in the pan's three slots, choose the notch with the hook wheel, and the beam will tell you. Make it lie level."},
  {at: [99, DECK_Y + 1, 0], title: "Chime Run", text: "Touch the drum and it plays five notes. Each hoop on the track has a peg beside it, and a peg can be set low, middle or high. Pull the lever and the orb rolls through the hoops in order. A hoop only lets the orb through if its peg is set to the drum's note for that place. Tune all five."},
  {at: [-100, DECK_Y + 1, 3], title: "Tumble Board", text: "Three orbs fall one after another. Each flipper sends an orb the way it points and then turns round. The lit marks over the bins show where the first, second and third orb must land: the lowest lit mark is the first orb. Set the six flippers, then pull the lever to test them."},
  {at: [4, TOWER.cupolaFloor + 1, 2], title: "Switchboard", text: "Three dials, one for each place where the track splits in three: north, east and west. Turn each dial to the glyph its machine lit: left, straight or right. Then stand on the pad and touch the blue lamp. A wrong dial only leads the orb to a dead end and a splash, and the orb brings you back here."},
  {at: [FAR_LIGHT.x, DECK_Y + 1, FAR_LIGHT.z - 2], title: "Far Light", text: "Whoever rides to the end finds the lamp lit. The chest holds what the last rider left. The book on the lectern goes home."},
];

/**
 * The Age row (the shape ages/catalog.js uses). `time` is fixed at sunset: the storm never arrives until the ride is done. `amateria` routes
 * the terrain to this world's own generator (ages/terrainAge.js).
 */
export const AMATERIA_AGE = {
  id: "amateria", name: "Amateria", amateria: true, cover: "#4a2a6a", trim: "#f0b860", music: "age", fauna: [["gull", 3]], biome: AM_BIOME,
  look: {time: 0.49, rate: 0, zenith: [0.1, 0.07, 0.3], horizon: [0.55, 0.3, 0.52], mix: 0.93, fog: 0.62, mist: 0.45, sunTilt: 0.5, light: [0.9, 0.72, 0.92], water: [0.06, 0.1, 0.22]},
  blurb: "A Myst-style Age at dusk: red pagodas over a dark sea, three machines, and a glass orb you ride the whole island in. Linking book.",
  pages: [
    "A sea like black glass under a sky that is always a minute before dark. Red pagodas stand on rocks of stone hexagons, and wooden tracks wind between them, held up on stilts, from a tower that climbs out of the middle of it all.",
    "Three machines wait on three rocks, and each wants something worked out. Solve them, open the tower, sit in the cradle and let the island carry you.",
  ],
  spawn: ARRIVAL.spawn, yaw: ARRIVAL.yaw, view: {pos: [12, DECK_Y + 14, 96], at: [0, DECK_Y + 36, 0], sway: 3}, notes: NOTES, onward: "home",
};

/** The biome row of the Age (biomes.js): the sea and the island are one region; the look of a bay, its own name and colour. */
export const AMATERIA_BIOMES = [{id: AM_BIOME, key: "age_amateria", name: "Amateria", color: "#4a2a6a", music: "age", like: "bay", fauna: [["gull", 3]], water: []}];
