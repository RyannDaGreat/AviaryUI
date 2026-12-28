/**
 * The belt: plain data for every cube world and for the home world as seen from space. Imported by the generator (in the world
 * workers), the Ages catalog (books, linking), the biome table and the space runtime, so it holds no code that needs the DOM or three.js.
 *
 * Sizes. A world's face size N is a design value (how long a face takes to cross), under one engine bound and one layout rule:
 * - Bound: a chart lays the centre face, its neighbours and the opposite face (up to 2.5 N from the centre) inside World.columnKey's
 *   reach of +-2^19 blocks (constants.js Y_LIMIT), with room for the chart to drift a few faces before it is re-based. So N <= 2^17.
 * - Rule: N is a multiple of 16, so face edges fall on column edges, and a power of two, so the orbit view's face textures (FACE_TEXELS
 *   in space/bodies.js) sample whole blocks.
 * Walking speed is about 4.4 blocks per second (player.js), which gives the crossing times in the comments.
 *
 * Belt space: blocks, the home world's cube at the origin, axes as cube space (cube.js). The sun lies in direction SUN_DIR, far away.
 */

/** Pure function. Biome row id of a cube world's face (biomes.js reads SPACE_BIOMES). Ids 96..255 are free (biome ids are one byte). */
export const SPACE_BIOME_BASE = 96;

/** Seconds of a game day (game.js DAY_SECONDS): a cube world turns once per day of its own, DAY_SECONDS / its look's `rate`. */
const DAY_SECONDS = 720;
/**
 * Pure function. The spin of a cube world: once round per day of its own, about an axis tipped from +z, so the arrival face (+y) turns through day
 * and night. The day on the ground is this spin: the sun stands where the belt's sun really is (space/index.js), so each face has its own hour and
 * walking over an edge moves the sun a quarter of the sky.
 * @example spinOf(0.5, 0.2).period // 1440
 */
const spinOf = (rate, tip) => ({axis: [0, Math.sin(tip), Math.cos(tip)], period: DAY_SECONDS / rate, phase: 0});

/** Direction of the sun in belt space (unit vector): it lights the cubes in space and from orbit. */
export const SUN_DIR = [0.62, 0.55, 0.56];

/** The home world from space: an infinite world drawn as a cube whose top face is the land around the launch site. */
export const HOME_BODY = {
  id: "home", name: "The Lantern Lands (main world)", N: 32768, centre: [0, 0, 0], colour: "#6f9a54",
  /** Far beyond the 8880-high summit (landmarks/params.js): the sky stays blue over the real-size mountain. */
  atmosphere: {fade0: 9500, fade1: 12500}, entry: 13000,
};

/**
 * Pure function. A world's face rows from a list of six partial rows (by face index 0..5: +x, -x, +y, -y, +z, -z).
 * @example faces([{name: "a"}, {}, {}, {}, {}, {}])[0].name // "a"
 */
const faces = list => list.map(f => ({sea: "water_8", shore: "sand", cover: [], trees: null, craters: null, ...f}));

/**
 * The Moon's ground: octaves of its height noise (the plain's others use 5: the 6th and 7th add hummocks a few blocks wide, a block high, which a low sun turns into long shadows), and the chance per cell of a loose rock.
 */
const DUST_OCTAVES = 7, MOON_ROCKS = 0.022;
/** Broad patches of dark dust on the Moon's plains (terrain.js `patches`): their size (blocks) and the noise level above which the top block is dark (the lower, the more dark dust). */
const DARK_PATCHES = {block: "regolith_dark", scale: 70, level: 0.3};

export const CUBE_WORLDS = [
  {
    id: "moon", name: "The Moon", N: 2048, // a face is about 8 minutes on foot: small enough that a first visit sees an edge and a pillar
    gravity: 0.3, // jumps rise about three times as high and falls are slow (player.js, effects.js, mobs.js read terrain.gravityScale)
    atmosphere: null, entry: 1200, // no air: the sky is always black; above this height over the ground you leave for space
    centre: [24000, 9000, -18000], colour: "#b8b8b0", cover: "#5a5a66", trim: "#e8e8f0",
    orbit: {around: "home", radius: 31000, period: 3600, incline: 0.3, phase: 0.6}, // an hour round the home world: it rises and sets on its own as well as with the day
    spin: spinOf(0.2, 0.35),
    look: {time: 0.27, rate: 0.2, zenith: [0, 0, 0], horizon: [0.04, 0.04, 0.06], mix: 1, fog: 2.2, mist: 0, sunTilt: 0.5, light: [1.25, 1.22, 1.18]},
    blurb: "Grey dust, round craters and your own world hanging in a black sky.",
    pages: [
      "A grey cube under a black sky. The dust takes footprints and keeps them. Craters lie round and terraced, each with a ragged rim where the rock was thrown out, and dark dust pools in the floors.",
      "The first lantern is said to burn in the great crater by the landing pad. Moon glass grows in the crater floors, and nowhere else.",
    ],
    reason: "The first lantern burns in the great crater, and moon glass grows only here.",
    arrival: {face: 2, y: 46}, find: "moon_glass", // the landing pad: middle of this face (cube.js face index), floor height (fixed, so the arrival spot needs no terrain query)
    // the great crater north of the pad (offset from the pad in the face's canonical u, v; radius in blocks) with the First Lantern on a tower in its middle
    landmark: {du: 0, dv: -170, r: 72, tower: 22},
    // Shackleton Crater, at the south pole: the middle of face 4 (+z, the South Pole face: south of the landing face in the chart, where the spin axis comes out). A big deep round crater: `r` is the radius of its rim (blocks),
    // `depth` how far its floor lies under the plain, `rim` how far the rim stands over it, `floor` the share of r that is flat floor, `sun` the height of the sun over the pole's horizon
    // (it never climbs higher, so the rim is lit by a low grazing sun while the walls and the floor never see it: shackleton.js, terrain.js `shadowAt`). Ice lies in the dark floor.
    shackleton: {name: "Shackleton Crater", face: 4, r: 260, depth: 34, rim: 18, floor: 0.45, sun: 0.07},
    pillar: {style: "obelisk", half: 48, height: 520, wall: "star_marble", trim: "basalt_brick", glow: "moon_glass"},
    faces: faces([
      {name: "Near Plain", like: "peaks", top: "regolith", soil: "regolith", stone: "stone", sea: null, height: {base: 44, amp: 10, scale: 300, octaves: DUST_OCTAVES}, craters: {cell: 150, chance: 0.75, rMin: 8, rMax: 40, floor: "regolith_dark"}, patches: DARK_PATCHES, cover: [["rock_small", MOON_ROCKS]]},
      {name: "Far Plain", like: "peaks", top: "regolith", soil: "regolith", stone: "stone", sea: null, height: {base: 44, amp: 14, scale: 260, octaves: DUST_OCTAVES}, craters: {cell: 110, chance: 0.85, rMin: 6, rMax: 46, floor: "regolith_dark"}, patches: DARK_PATCHES, cover: [["rock_small", MOON_ROCKS]]},
      {name: "Sea of Glass", like: "peaks", top: "regolith", soil: "regolith", stone: "stone", sea: null, height: {base: 42, amp: 6, scale: 400, octaves: DUST_OCTAVES}, craters: {cell: 180, chance: 0.7, rMin: 10, rMax: 60, floor: "regolith_dark"}, patches: DARK_PATCHES, cover: [["rock_small", MOON_ROCKS]]},
      {name: "Dark Mare", like: "peaks", top: "regolith_dark", soil: "regolith_dark", stone: "basalt", sea: null, height: {base: 40, amp: 4, scale: 500, octaves: DUST_OCTAVES}, craters: {cell: 220, chance: 0.5, rMin: 8, rMax: 30}, cover: []},
      {name: "South Pole", like: "frost", top: "regolith", soil: "regolith", stone: "stone", sea: null, height: {base: 46, amp: 12, scale: 280, octaves: DUST_OCTAVES}, craters: {cell: 140, chance: 0.8, rMin: 8, rMax: 40, floor: "regolith_dark"}, patches: DARK_PATCHES, cover: [["rock_small", MOON_ROCKS]]},
      {name: "Highlands", like: "peaks", top: "regolith", soil: "regolith", stone: "stone", sea: null, height: {base: 52, amp: 30, scale: 220, octaves: DUST_OCTAVES}, craters: {cell: 130, chance: 0.6, rMin: 6, rMax: 34, floor: "regolith_dark"}, patches: DARK_PATCHES, cover: [["rock_small", MOON_ROCKS]]},
    ]),
  },
  {
    id: "garden", name: "Garden Cube", N: 16384, // the big one: a face is about an hour on foot, the belt round it four hours
    gravity: 1, atmosphere: {fade0: 1800, fade1: 3000}, entry: 3200, // the air reaches over the 1600-high pillars
    centre: [-150000, 30000, 210000], colour: "#5fae4a", cover: "#4f8a3a", trim: "#f0e090",
    spin: spinOf(1, 0.4),
    look: {time: 0.2, rate: 1, zenith: [0.2, 0.46, 0.9], horizon: [0.7, 0.86, 0.98], mix: 0.4, fog: 1.2, mist: 0.3, sunTilt: 0.5, light: [1.05, 1, 0.92]},
    blurb: "Six gardens on six faces: meadow, woods, blossom, plains, pines and a desert with springs.",
    pages: [
      "A green cube so big its edges are a day's walk apart. Each face is its own country: a meadow, a wood, a blossom valley, tawny plains, a pine forest, a desert of springs.",
      "Walk over an edge and the ground goes on flat; only the sky tells you. At the eight corners stand the stepped towers somebody built to hold the world together.",
    ],
    reason: "Six biomes on one world, the stepped towers at its corners, and starfruit trees that grow nowhere else.",
    arrival: {face: 2, y: 50}, find: "starfruit",
    pillar: {style: "ziggurat", half: 160, height: 1600, wall: "sandstone_brick", trim: "mossy_brick", glow: "lantern"},
    faces: faces([
      {name: "Meadow Face", like: "flats", top: "grass", soil: "dirt", stone: "stone", height: {base: 44, amp: 18, scale: 700}, cover: [["tallgrass", 0.12], ["flower_daisy", 0.02], ["flower_poppy", 0.015]], trees: {log: "oak_log", leaves: "oak_leaves", chance: 0.004, shape: "round"}},
      {name: "Wood Face", like: "woods", top: "turf_lush", soil: "dirt", stone: "stone", height: {base: 48, amp: 26, scale: 600}, cover: [["fern", 0.06], ["grass_lush", 0.08]], trees: {log: "oak_log", leaves: "oak_leaves_deep", chance: 0.03, shape: "round"}},
      {name: "Blossom Face", like: "dell", top: "grass", soil: "dirt", stone: "stone", height: {base: 46, amp: 22, scale: 650}, cover: [["petals_pink", 0.05], ["flower_tulip", 0.02], ["tallgrass", 0.06]], trees: {log: "cherry_log", leaves: "blossom_leaves", chance: 0.012, shape: "round", fruit: "starfruit"}},
      {name: "Plains Face", like: "savanna", top: "turf_dry", soil: "dirt", stone: "stone", height: {base: 42, amp: 12, scale: 900}, cover: [["grass_dry", 0.15], ["dry_brush", 0.01]], trees: {log: "acacia_log", leaves: "acacia_leaves", chance: 0.002, shape: "flat"}},
      {name: "Pine Face", like: "taiga", top: "turf_cool", soil: "dirt", stone: "stone", height: {base: 52, amp: 40, scale: 500}, cover: [["grass_cool", 0.06], ["pine_needles", 0.05]], trees: {log: "pine_log", leaves: "pine_leaves", chance: 0.035, shape: "cone"}},
      {name: "Spring Desert", like: "dunes", top: "sand", soil: "sand", stone: "sandstone", height: {base: 40, amp: 16, scale: 450}, cover: [["dry_brush", 0.008], ["cactus_flower", 0.002]], trees: {log: "palm_log", leaves: "palm_leaves", chance: 0.0015, shape: "palm"}},
    ]),
  },
  {
    id: "tide", name: "Tide Cube", N: 8192, // half an hour across a face, mostly by water
    gravity: 1, atmosphere: {fade0: 1400, fade1: 2400}, entry: 2600,
    centre: [110000, -20000, 115000], colour: "#3f86c8", cover: "#2f6aa0", trim: "#f0f4e0",
    spin: spinOf(1, 0.25),
    look: {time: 0.22, rate: 1, zenith: [0.14, 0.42, 0.86], horizon: [0.66, 0.84, 0.94], mix: 0.5, fog: 1.1, mist: 0.6, sunTilt: 0.5, light: [1, 1, 1]},
    blurb: "A sea with islands, reefs in the shallows, and four lighthouse pillars standing in the water.",
    pages: [
      "A blue cube. Islands lie scattered on the water like spilled beads, and the shallows between them are coloured with reef.",
      "Pearls grow on the reefs. At the corners the sea climbs the feet of white towers, each with a light that never goes out.",
    ],
    reason: "Islands and reefs to sail between, and pearl blocks on the reefs.",
    arrival: {face: 2, y: 38}, find: "pearl_block",
    pillar: {style: "lighthouse", half: 96, height: 1100, wall: "chalk_brick", trim: "red_brick", glow: "lumen"},
    faces: faces([
      {name: "Island Sea", like: "bay", top: "grass", soil: "dirt", stone: "stone", height: {base: 24, amp: 22, scale: 420, islands: true}, cover: [["tallgrass", 0.08]], trees: {log: "palm_log", leaves: "palm_leaves", chance: 0.006, shape: "palm"}, reef: true},
      {name: "Reef Shallows", like: "bay", top: "sand", soil: "sand", stone: "stone", height: {base: 26, amp: 12, scale: 300, islands: true}, cover: [["beach_shells", 0.01]], trees: {log: "palm_log", leaves: "palm_leaves", chance: 0.004, shape: "palm"}, reef: true},
      {name: "Harbour Face", like: "flats", top: "grass", soil: "dirt", stone: "stone", height: {base: 30, amp: 20, scale: 520, islands: true}, cover: [["tallgrass", 0.1], ["flower_bluebell", 0.01]], trees: {log: "oak_log", leaves: "oak_leaves", chance: 0.006, shape: "round"}},
      {name: "Deep Water", like: "bay", top: "sand", soil: "sand", stone: "stone", height: {base: 14, amp: 18, scale: 600, islands: true}, cover: [], reef: true},
      {name: "Cliff Isles", like: "peaks", top: "grass", soil: "dirt", stone: "chalk", height: {base: 28, amp: 34, scale: 380, islands: true}, cover: [["tallgrass", 0.06]], trees: null},
      {name: "Mangrove Face", like: "bog", top: "mud", soil: "mud", stone: "stone", shore: "mud", height: {base: 30, amp: 6, scale: 300, islands: true}, cover: [["reed", 0.05]], trees: {log: "willow_log", leaves: "willow_leaves", chance: 0.02, shape: "round"}},
    ]),
  },
  {
    id: "ember", name: "Ember Cube", N: 4096, // a quarter hour across a face, and you will not want to linger
    gravity: 1.15, atmosphere: {fade0: 900, fade1: 1800}, entry: 2000,
    centre: [-60000, -12000, -70000], colour: "#c8502a", cover: "#7a2a1a", trim: "#ffb040",
    spin: spinOf(0.3, 0.5),
    look: {time: 0.45, rate: 0.3, zenith: [0.32, 0.12, 0.1], horizon: [0.95, 0.5, 0.22], mix: 0.85, fog: 0.75, mist: 0.4, sunTilt: 0.5, light: [1.2, 0.85, 0.6]},
    blurb: "Black rock, lava rivers and glowing vents under an orange sky.",
    pages: [
      "A cube of black rock with rivers of lava in its valleys. The sky is the colour of a forge. Vents glow in the ground like coals.",
      "Ember ore glows in the lava fields. The corner spires are black basalt, and lava falls down their sides into the plains.",
    ],
    reason: "Ember ore in the lava fields and the black spires with lava falls.",
    arrival: {face: 2, y: 46}, find: "ember_ore",
    pillar: {style: "spire", half: 64, height: 900, wall: "basalt_brick", trim: "basalt", glow: "magmarock"},
    faces: faces([
      {name: "Ash Plain", like: "mesa", top: "basalt", soil: "basalt", stone: "basalt", sea: "lava_8", shore: "magmarock", height: {base: 38, amp: 18, scale: 360}, cover: []},
      {name: "Lava Rivers", like: "mesa", top: "basalt", soil: "basalt", stone: "basalt", sea: "lava_8", shore: "magmarock", height: {base: 36, amp: 26, scale: 300}, cover: []},
      {name: "Cinder Hills", like: "mesa", top: "slagrock", soil: "basalt", stone: "basalt", sea: "lava_8", shore: "magmarock", height: {base: 44, amp: 30, scale: 260}, cover: []},
      {name: "Red Badlands", like: "mesa", top: "redsand", soil: "rustrock", stone: "rustrock", sea: "lava_8", shore: "magmarock", height: {base: 46, amp: 34, scale: 240, terrace: 6}, cover: [["dry_brush", 0.004]]},
      {name: "Vent Field", like: "mesa", top: "basalt", soil: "basalt", stone: "basalt", sea: "lava_8", shore: "magmarock", height: {base: 40, amp: 10, scale: 400}, cover: [], vents: true},
      {name: "Glass Flats", like: "dunes", top: "sand", soil: "sand", stone: "basalt", sea: "lava_8", shore: "magmarock", height: {base: 40, amp: 8, scale: 500}, cover: []},
    ]),
  },
  {
    id: "frost", name: "Frost Cube", N: 4096, // a quarter hour across a face, slower on the ice
    gravity: 0.85, atmosphere: {fade0: 900, fade1: 1800}, entry: 2000,
    centre: [70000, 26000, -95000], colour: "#d8ecf8", cover: "#5a7ab0", trim: "#e8f4ff",
    spin: spinOf(0.5, 0.6),
    look: {time: 0.12, rate: 0.5, zenith: [0.16, 0.3, 0.6], horizon: [0.75, 0.85, 0.96], mix: 0.6, fog: 0.9, mist: 0.5, sunTilt: 0.5, light: [0.92, 0.98, 1.1]},
    blurb: "Snow fields, frozen lakes and crystal spires at the corners.",
    pages: [
      "A white cube with a low sun. Lakes freeze in the hollows and the snow lies deep on the ridges.",
      "Rime crystal grows in the ice caves under the snow. The corner spires are crystal, and they ring when the wind is right.",
    ],
    reason: "Rime crystal under the ice and the crystal spires at the corners.",
    arrival: {face: 2, y: 48}, find: "rime_crystal",
    pillar: {style: "crystal", half: 56, height: 760, wall: "packedsnow", trim: "ice", glow: "crystal_azure"},
    faces: faces([
      {name: "Snow Field", like: "frost", top: "snow", soil: "snowdirt", stone: "stone", sea: "ice", shore: "packedsnow", height: {base: 44, amp: 20, scale: 420}, cover: [["grass_frost", 0.02]], trees: {log: "pine_log", leaves: "pine_leaves_blue", chance: 0.004, shape: "cone"}},
      {name: "Frozen Lakes", like: "frost", top: "snow", soil: "snowdirt", stone: "stone", sea: "ice", shore: "packedsnow", height: {base: 36, amp: 14, scale: 360}, cover: []},
      {name: "Ice Ridges", like: "peaks", top: "packedsnow", soil: "packedsnow", stone: "frostrock", sea: "ice", shore: "packedsnow", height: {base: 50, amp: 46, scale: 300}, cover: []},
      {name: "Taiga Edge", like: "taiga", top: "snow", soil: "snowdirt", stone: "stone", sea: "ice", shore: "packedsnow", height: {base: 46, amp: 22, scale: 500}, cover: [["snow_bush", 0.01]], trees: {log: "pine_log", leaves: "pine_leaves_blue", chance: 0.03, shape: "cone"}},
      {name: "Glacier", like: "frost", top: "ice", soil: "packedsnow", stone: "frostrock", sea: "ice", shore: "ice", height: {base: 48, amp: 16, scale: 600}, cover: []},
      {name: "Crystal Hollows", like: "frost", top: "snow", soil: "snowdirt", stone: "frostrock", sea: "ice", shore: "packedsnow", height: {base: 42, amp: 26, scale: 340}, cover: [], crystals: true},
    ]),
  },
  {
    id: "dust", name: "Dust Cube", N: 8192, // half an hour across a face: dunes, canyons and salt, with an oasis to aim for
    gravity: 0.8, atmosphere: {fade0: 1200, fade1: 2200}, entry: 2400, // thin warm air: lighter steps than home
    centre: [200000, 12000, -30000], colour: "#d9a24a", cover: "#8a5a2a", trim: "#ffe8b0",
    spin: spinOf(0.8, 0.3),
    look: {time: 0.4, rate: 0.8, zenith: [0.55, 0.38, 0.3], horizon: [0.95, 0.72, 0.45], mix: 0.8, fog: 0.9, mist: 0.2, sunTilt: 0.5, light: [1.15, 0.98, 0.8]},
    blurb: "Dunes, red canyons and salt flats under a copper sky, with one green basin.",
    pages: [
      "A tawny cube under an amber sky. The wind has combed the dunes into long ridges, and the canyons are the colour of rust.",
      "Sunstone lies in the high mesas where the light first strikes. The gravity is light, so the long walks go quickly, and the corner steps are built of red brick and lanterns.",
    ],
    reason: "Sunstone on the high mesas, light gravity, and the one green basin with its oasis.",
    arrival: {face: 2, y: 46}, find: "sunstone_ore",
    pillar: {style: "ziggurat", half: 120, height: 1200, wall: "sandstone_brick", trim: "red_brick", glow: "lantern"},
    faces: faces([
      {name: "Dune Sea", like: "dunes", top: "sand", soil: "sand", stone: "sandstone", height: {base: 42, amp: 22, scale: 380}, cover: [["dry_brush", 0.01]], trees: null},
      {name: "Red Canyons", like: "mesa", top: "redsand", soil: "rustrock", stone: "rustrock", height: {base: 46, amp: 34, scale: 240}, cover: [["dry_brush", 0.006]], trees: null},
      {name: "Salt Flats", like: "dunes", top: "sand", soil: "sand", stone: "sandstone", height: {base: 40, amp: 4, scale: 900}, cover: [], trees: null},
      {name: "Sunstone Mesas", like: "mesa", top: "redsand", soil: "rustrock", stone: "rustrock", height: {base: 52, amp: 44, scale: 260, terrace: 5}, cover: [], trees: null}, // the opposite face of the landing face: its flat steps never meet the landing face's edges
      {name: "Acacia Steppe", like: "savanna", top: "turf_dry", soil: "dirt", stone: "sandstone", height: {base: 44, amp: 12, scale: 800}, cover: [["grass_dry", 0.14], ["dry_brush", 0.01]], trees: {log: "acacia_log", leaves: "acacia_leaves", chance: 0.003, shape: "flat"}},
      {name: "Oasis Basin", like: "oasis", top: "grass", soil: "dirt", stone: "sandstone", height: {base: 33, amp: 10, scale: 420}, cover: [["tallgrass", 0.08], ["flower_daisy", 0.01]], trees: {log: "palm_log", leaves: "palm_leaves", chance: 0.012, shape: "palm"}},
    ]),
  },
  {
    id: "glow", name: "Glow Cube", N: 4096, // a quarter hour across a face, in a violet twilight
    gravity: 0.6, atmosphere: {fade0: 900, fade1: 1800}, entry: 2000, // spore-thick air and a loose, floaty gravity
    centre: [-190000, -30000, -120000], colour: "#7a4fd0", cover: "#2a1a4a", trim: "#7ff5e0",
    spin: spinOf(0.4, 0.15),
    look: {time: 0.78, rate: 0.4, zenith: [0.1, 0.04, 0.22], horizon: [0.35, 0.2, 0.55], mix: 0.9, fog: 0.8, mist: 0.6, sunTilt: 0.5, light: [0.8, 0.85, 1.1]},
    blurb: "Spore meadows, glowing marsh and toadcap woods in a violet dusk.",
    pages: [
      "A purple cube in permanent twilight. The ground glows teal where the spores gather, and the trees are giant mushrooms with lamps for caps.",
      "The gravity is loose here, and a jump carries a long way. Glowcap grows thickest in the marsh and the hollows, where nothing else lights the dark.",
    ],
    reason: "Giant glowing mushroom trees, glow turf marshes and a loose, floaty gravity.",
    arrival: {face: 2, y: 46}, find: "cap_glow",
    pillar: {style: "spire", half: 56, height: 700, wall: "basalt_brick", trim: "mossy_brick", glow: "crystal_azure"},
    faces: faces([
      {name: "Spore Meadow", like: "hollow", top: "sporeturf", soil: "dirt", stone: "stone", height: {base: 44, amp: 14, scale: 420}, cover: [["fern", 0.05]], trees: {log: "cap_stem", leaves: "cap_glow", chance: 0.008, shape: "round"}},
      {name: "Glow Marsh", like: "bog", top: "glowturf", soil: "mud", stone: "stone", shore: "mud", height: {base: 33, amp: 6, scale: 300}, cover: [["reed", 0.04]], trees: null},
      {name: "Toadcap Wood", like: "hollow", top: "sporeturf", soil: "dirt", stone: "stone", height: {base: 46, amp: 18, scale: 380}, cover: [["fern", 0.04]], trees: {log: "cap_stem", leaves: "cap_red", chance: 0.03, shape: "round"}},
      {name: "Peat Mire", like: "bog", top: "peat", soil: "mud", stone: "stone", shore: "mud", height: {base: 32, amp: 5, scale: 320}, cover: [["reed", 0.03]], trees: null},
      {name: "Moss Crags", like: "peaks", top: "mossstone", soil: "mossstone", stone: "stone", height: {base: 50, amp: 36, scale: 260}, cover: [["fern", 0.02]], trees: null},
      {name: "Lantern Hollow", like: "hollow", top: "glowturf", soil: "dirt", stone: "stone", height: {base: 40, amp: 12, scale: 340}, cover: [["fern", 0.03]], trees: {log: "cap_stem", leaves: "cap_glow", chance: 0.02, shape: "round"}},
    ]),
  },
  {
    id: "titan", name: "Titan Cube", N: 8192, // half an hour across a face, and every step feels it
    gravity: 1.6, atmosphere: {fade0: 2000, fade1: 3400}, entry: 3600, // thick grey air and a heavy pull: jumps are short and falls hurt
    centre: [30000, 70000, 250000], colour: "#6a8a86", cover: "#3c5654", trim: "#d0e4e0",
    spin: spinOf(0.7, 0.45),
    look: {time: 0.3, rate: 0.7, zenith: [0.25, 0.38, 0.42], horizon: [0.62, 0.74, 0.72], mix: 0.7, fog: 1.8, mist: 0.8, sunTilt: 0.5, light: [0.9, 1, 1]},
    blurb: "A heavy world of grey pines, fens and basalt crags under thick cloud.",
    pages: [
      "A slate-green cube under heavy cloud. The air is thick and the pull is strong: a jump is short and a fall is far worse than at home.",
      "Dark pines crowd the slopes and the fens lie low between the crags. Frostgem hides in the high basalt where the cloud tears open.",
    ],
    reason: "Heavy gravity, thick cloud, and frostgem in the high basalt crags.",
    arrival: {face: 2, y: 46}, find: "frostgem_ore",
    pillar: {style: "obelisk", half: 80, height: 1000, wall: "chalk_brick", trim: "basalt_brick", glow: "lumen"},
    faces: faces([
      {name: "Needle Forest", like: "taiga", top: "turf_cool", soil: "dirt", stone: "stone", height: {base: 46, amp: 22, scale: 500}, cover: [["grass_cool", 0.06], ["pine_needles", 0.05]], trees: {log: "pine_log", leaves: "pine_leaves", chance: 0.05, shape: "cone"}},
      {name: "Slate Flats", like: "flats", top: "slate", soil: "gravel", stone: "stone", height: {base: 42, amp: 8, scale: 700}, cover: [], trees: null},
      {name: "Grey Fen", like: "bog", top: "mud", soil: "mud", stone: "stone", shore: "mud", height: {base: 32, amp: 8, scale: 360}, cover: [["reed", 0.05]], trees: {log: "willow_log", leaves: "willow_leaves", chance: 0.01, shape: "round"}},
      {name: "Basalt Crags", like: "peaks", top: "basalt", soil: "basalt", stone: "basalt", height: {base: 54, amp: 52, scale: 260}, cover: [], trees: null},
      {name: "Pine Slopes", like: "taiga", top: "turf_cool", soil: "dirt", stone: "stone", height: {base: 50, amp: 36, scale: 420}, cover: [["grass_cool", 0.04]], trees: {log: "pine_log", leaves: "pine_leaves", chance: 0.035, shape: "cone"}},
      {name: "Grey Lakes", like: "bay", top: "gravel", soil: "gravel", stone: "stone", height: {base: 28, amp: 14, scale: 520, islands: true}, cover: [], trees: null},
    ]),
  },
];

/**
 * The orbital station: it circles the home world every PERIOD seconds of the real clock, so it is always where its orbit says, whatever world you
 * left from. Fly within its docking range at low speed and the ship docks (space/index.js). `size` is the edge of its square ring (blocks).
 * The orbit clears the home cube's corners (half diagonal 16384 x sqrt 3, about 28400 blocks).
 */
export const STATION = {id: "station", name: "Orbital Station", size: 160, colour: "#8a94a6", orbit: {around: "home", radius: 36000, period: 900, incline: 0.35, phase: 1.2},
  /** Its world is flat and has no cube (N 0: belt.js maps a station place to the station's middle plus the place), no air, and a ship that climbs
   * `entry` blocks out of the docking bay is in space beside it. */
  N: 0, atmosphere: null, entry: 24, cover: "#3a4250", trim: "#ffe08a",
  /** Docking: within this many blocks of the station's middle, slower than DOCK_SPEED blocks per second relative to it. */
  dockRange: 220, dockSpeed: 400};

/** Pure function. A cube world by id, or undefined. @example cubeWorld("moon").N // 2048 */
export const cubeWorld = id => CUBE_WORLDS.find(w => w.id === id);
/** Pure function. Index of a cube world (-1 if none). @example cubeIndex("garden") // 1 */
export const cubeIndex = id => CUBE_WORLDS.findIndex(w => w.id === id);
/**
 * How many cube worlds the first release of the belt had (the Moon, Garden, Tide, Ember, Frost): their face biome ids (and the station's, after them) are saved in worlds, so
 * they never move. Worlds added later (CUBE_WORLDS after these) take their ids after the station's: SPACE_BIOME_BASE + 6 * ORIGINAL_WORLDS + 1 on.
 */
export const ORIGINAL_WORLDS = 5;
/** Pure function. Biome id of a face of a cube world. @example faceBiome(0, 2) // 98 @example faceBiome(5, 0) // 127 (the first face of the first world added after the station) */
export const faceBiome = (worldIndex, face) => worldIndex < ORIGINAL_WORLDS ? SPACE_BIOME_BASE + worldIndex * 6 + face : SPACE_BIOME_BASE + ORIGINAL_WORLDS * 6 + 1 + (worldIndex - ORIGINAL_WORLDS) * 6 + face;

/**
 * Pure function. The biome rows of every cube face: id, key, name, colour, the home biome it borrows creatures and music from.
 * @example SPACE_BIOMES[0].name // "The Moon: Near Plain"
 */
export const SPACE_BIOMES = CUBE_WORLDS.flatMap((w, i) => w.faces.map((f, face) => ({id: faceBiome(i, face), key: `cube_${w.id}_${face}`, name: `${w.name}: ${f.name}`, color: w.colour, like: f.like, airless: !w.atmosphere})));

/** The Orbital Station's biome row (after every face of every cube world). */
export const STATION_BIOME = SPACE_BIOME_BASE + ORIGINAL_WORLDS * 6;
SPACE_BIOMES.push({id: STATION_BIOME, key: "station", name: "Orbital Station", color: STATION.colour, like: CUBE_WORLDS[0].faces[0].like, airless: true});

/** The books of the belt on the Library of Ages shelf, in order. */
export const CUBE_BOOKS = CUBE_WORLDS.map(w => w.id);
