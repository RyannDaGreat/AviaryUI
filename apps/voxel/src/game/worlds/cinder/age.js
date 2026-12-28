/**
 * The Cinderlands: a world under a stone sky, reached through a gate you build (owner msg 144: "Is there any version of the Nether, by the way? I asked for portals to
 * different dimensions"). Inspiration only: the name, blocks, creatures and look are our own. This file is plain data shared by the generator (world workers),
 * the block registry, the Ages catalog, the biome table, the runtime and the demos, so it holds no DOM or three.js code.
 *
 * Heights (world y; an Age column is 0..127, ages/kit.js): bedrock under y 3, a lava sea at SEA_Y, ground from a few blocks over the sea up to about MOUNT_TOP,
 * a roof of rock from about ROOF_Y up to the bedrock lid at the top of the column.
 *
 * Glossary: gate = the portal you build (frame.js); keep = the Cinder Keep, the ruined fortress with the loot (keep.js); world = this world;
 * region = a disc of one biome (fields.js, placed by deep/biomes/field.js, the machinery the Underworld biomes use).
 */

/** The lava sea's surface (y), the roof's middle (y), the flat arrival ground, and the highest the ground may rise (blocks). */
export const SEA_Y = 40, ROOF_Y = 116, ARRIVAL_Y = 46, MOUNT_TOP = 84;
/** The column's top: ages/kit.js LEGACY_H. The two top layers are bedrock (a lid nobody leaves through). */
export const TOP_Y = 127;
/** One block of home is this many blocks of the world along x and z (a walk of 8 blocks home arrives 1 block along in the world). */
export const SCALE = 8;

/**
 * Biome row ids of the world (biomes.js reads CINDER_BIOMES). Ids 150..156: free of the Ages 64.., the belt 96..139, the Yellow Rooms 232 and Low Tide 240..248 (biome ids are one byte).
 * The code of a region (deep/biomes/field.js `code`) is its id minus ASH.
 */
export const CN_BIOME = {ASH: 150, EMBER: 151, GORGE: 152, BONE: 153, SPIRES: 154, SHOALS: 155, KEEP: 156};

/** The biome rows: name, map colour, music theme (a theme of music/), the land biome whose look they borrow, fauna (the world spawns by its own rules: spawns.js). */
export const CINDER_BIOMES = [
  {id: CN_BIOME.ASH, key: "cn_ash", name: "Ash Plains", color: "#6a625c", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.EMBER, key: "cn_ember", name: "Emberwood", color: "#e0742a", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.GORGE, key: "cn_gorge", name: "Glasslight Gorge", color: "#ff5a3a", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.BONE, key: "cn_bone", name: "Bone Fields", color: "#e6dcc4", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.SPIRES, key: "cn_spires", name: "Slag Spires", color: "#3a2a2a", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.SHOALS, key: "cn_shoals", name: "Smoulder Sea", color: "#ff7a1a", music: "cinder", like: "mesa", fauna: [], water: []},
  {id: CN_BIOME.KEEP, key: "cn_keep", name: "The Cinder Keep", color: "#8a3a2a", music: "castle", like: "mesa", fauna: [], water: []},
];

/** Where you arrive when you did not come through a gate (the demo, a Places row): a flat apron with the return gate. The generator keeps ARRIVAL_CLEAR blocks round the origin flat. */
export const ARRIVAL = {x: 0, z: 0, clear: 28, fade: 24};
export const START = {spawn: [0.5, ARRIVAL_Y + 1, 6.5], yaw: 0};

/**
 * The Age row (the shape ages/catalog.js uses). `time` is fixed: no sun shows under the roof. `cinder` routes the terrain to this world's own generator (ages/terrainAge.js).
 * Its look is a low red haze: the lava sea does the lighting.
 */
export const CINDER_AGE = {
  id: "cinder", name: "The Cinderlands", cinder: true, cover: "#7a2a1a", trim: "#ffb04a", music: "underworld", fauna: [],
  look: {time: 0.5, rate: 0, ambient: [0.13, 0.06, 0.05], zenith: [0.22, 0.06, 0.04], horizon: [0.62, 0.2, 0.08], mix: 0.97, fog: 0.5, mist: 0.6, sunTilt: 0.5, light: [0.9, 0.55, 0.4]},
  blurb: "A world with a stone sky: seas of lava, ash plains, forests of glowing fungus and a fortress nobody finished.",
  pages: [
    "A roof of black rock a hundred blocks up, and under it a country the colour of a coal: ash that never settles, rivers of lava, trees that glow from the inside.",
    "Walk through the gate and the way back stands behind you. Stay close to it. The sky here is rock and does not move.",
  ],
  spawn: START.spawn, yaw: START.yaw, view: {pos: [10, ARRIVAL_Y + 8, 22], at: [0, ARRIVAL_Y + 3, 0], sway: 3}, notes: [], onward: "home",
};
