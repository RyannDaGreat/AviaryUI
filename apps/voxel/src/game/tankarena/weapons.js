/**
 * The Tank Arena's first arsenal: fifteen weapons brought into 3D from the Penguin Tanks arsenal (agents/plans/tanks-arsenal.md), one or
 * more from each group: shells, clusters, crawlers, terraform, seekers, fire, sky, arcs, utility. Pure data; the behaviours are in shots.js
 * (how each flies) and match.js (what each does where it lands).
 *
 * Fields: id, name, group, blurb (one plain line for the HUD); uses: shots per match in a limited arsenal (Infinity for the plain shell);
 * shot: flight kind (shell, split, roller, digger, homing, marker, blink, self); speed, gravity, wind: factors on the muzzle speed, the
 * gravity and the wind; count, spread: a fan of shells (radians across the fan); blast: {r: damage radius, dmg: damage at the middle,
 * crater: radius of the hole, direct: damage of a direct hit}; effect: what the landing does besides the blast (pit, mound, wall, magma,
 * arc); look: {color, size (blocks), trail: rgb of the trail}; sounds: fire, hit (and roll, dig, split for the crawlers and the cluster);
 * ai: the role the bots read (damage, area, crawl, dig, seek, sky, terrain, shield, move).
 */

/** Why the arsenal is limited by default: with every weapon unlimited the strongest one would be the only one fired; the Open arsenal rule lifts it. */
export const ARSENALS = {limited: "Limited (each weapon has its shots)", open: "Open (every weapon unlimited)"};

export const WEAPONS = [
  {id: "lancer", name: "Lancer", group: "Shells", blurb: "A fast, almost straight bolt that shrugs off the wind. A small hole and a big direct hit.", uses: Infinity, shot: "shell", speed: 1.5, gravity: 0.45, wind: 0.25,
    blast: {r: 2.4, dmg: 20, crater: 1.6, direct: 42}, look: {color: 0xe8fbff, size: 0.3, trail: [0.55, 0.9, 1]}, sounds: {fire: "ta_lancer_fire", hit: "ta_lancer_hit"}, ai: "damage"},
  {id: "orb", name: "Wrecking Orb", group: "Shells", blurb: "A huge slow lob. The biggest crater in the arsenal; it hurts you too if you stand close.", uses: 2, shot: "shell", speed: 0.9, gravity: 1, wind: 1,
    blast: {r: 8, dmg: 62, crater: 6}, look: {color: 0x2c2c33, size: 0.9, trail: [0.4, 0.38, 0.36]}, sounds: {fire: "ta_orb_fire", hit: "ta_orb_boom"}, ai: "area"},
  {id: "hornets", name: "Hornet Volley", group: "Clusters", blurb: "Five quick shells leave the barrel in a fan.", uses: 3, shot: "shell", count: 5, spread: 0.22, speed: 1.05, gravity: 1, wind: 1,
    blast: {r: 2.8, dmg: 15, crater: 1.8}, look: {color: 0xffc83a, size: 0.3, trail: [1, 0.75, 0.2]}, sounds: {fire: "ta_volley_fire", hit: "ta_small_boom"}, ai: "area"},
  {id: "cascade", name: "Cascade", group: "Clusters", blurb: "Splits in three at the top of its arc, and each of those in three again as it falls: nine blasts.", uses: 2, shot: "split", speed: 1, gravity: 1, wind: 1,
    blast: {r: 2.8, dmg: 13, crater: 2}, look: {color: 0xff7a3a, size: 0.4, trail: [1, 0.5, 0.25]}, sounds: {fire: "ta_cascade_fire", hit: "ta_small_boom", split: "ta_cascade_split"}, ai: "area"},
  {id: "plow", name: "Plow Ball", group: "Crawlers", blurb: "Lands and rolls on, faster downhill, cutting a furrow. It bursts against a tank or where it stops.", uses: 2, shot: "roller", speed: 1, gravity: 1, wind: 0.7,
    blast: {r: 3.4, dmg: 34, crater: 2.6}, look: {color: 0x5a5f66, size: 0.8, trail: [0.6, 0.52, 0.42]}, sounds: {fire: "ta_plow_fire", hit: "ta_mid_boom", roll: "ta_plow_roll"}, ai: "crawl"},
  {id: "gopher", name: "Gopher", group: "Crawlers", blurb: "Burrows where it lands and tunnels under the nearest enemy, then bursts up beneath it.", uses: 2, shot: "digger", speed: 1, gravity: 1, wind: 1,
    blast: {r: 3.4, dmg: 36, crater: 3}, look: {color: 0x8a5a32, size: 0.55, trail: [0.55, 0.4, 0.26]}, sounds: {fire: "ta_gopher_fire", hit: "ta_gopher_burst", dig: "ta_gopher_dig"}, ai: "dig"},
  {id: "sinkhole", name: "Sinkhole", group: "Terraform", blurb: "Bores a deep, narrow pit where it lands. A tank at its edge drops in and takes the fall.", uses: 2, shot: "shell", speed: 1, gravity: 1, wind: 1,
    effect: "pit", pit: {r: 3.5, depth: 12}, blast: {r: 3, dmg: 8, crater: 0}, look: {color: 0x3a2e26, size: 0.5, trail: [0.3, 0.25, 0.2]}, sounds: {fire: "ta_shell_fire", hit: "ta_sinkhole"}, ai: "terrain"},
  {id: "heap", name: "Heap Shell", group: "Terraform", blurb: "Throws up a hill of earth where it lands: cover for you, a wall in their way, or a burial.", uses: 3, shot: "shell", speed: 1, gravity: 1, wind: 1,
    effect: "mound", mound: {r: 6, h: 6}, blast: {r: 0, dmg: 0, crater: 0}, look: {color: 0x7a5432, size: 0.55, trail: [0.6, 0.45, 0.3]}, sounds: {fire: "ta_shell_fire", hit: "ta_heap"}, ai: "terrain"},
  {id: "rampart", name: "Rampart", group: "Terraform", blurb: "Raises a stone wall across the line of fire where it lands.", uses: 2, shot: "shell", speed: 1, gravity: 1, wind: 1,
    effect: "wall", wall: {w: 11, h: 7, thick: 2}, blast: {r: 0, dmg: 0, crater: 0}, look: {color: 0x9a9ca2, size: 0.55, trail: [0.7, 0.7, 0.72]}, sounds: {fire: "ta_shell_fire", hit: "ta_wall"}, ai: "terrain"},
  {id: "kestrel", name: "Kestrel", group: "Seekers", blurb: "Past the top of its arc it picks the nearest enemy and turns toward it, speeding up.", uses: 2, shot: "homing", speed: 0.95, gravity: 1, wind: 1, turn: 1.7, accel: 14, top: 55,
    blast: {r: 3.2, dmg: 30, crater: 2.4}, look: {color: 0xff4fa0, size: 0.4, trail: [1, 0.45, 0.7]}, sounds: {fire: "ta_kestrel_fire", hit: "ta_mid_boom", lock: "ta_kestrel_lock"}, ai: "seek"},
  {id: "magma", name: "Magma Bomb", group: "Fire", blurb: "Bursts into glowing rock that keeps burning: a tank that starts its turn in it burns, for three rounds.", uses: 2, shot: "shell", speed: 1, gravity: 1, wind: 1,
    effect: "magma", zone: {r: 5.5, burn: 10, rounds: 3}, blast: {r: 3.6, dmg: 20, crater: 2.8}, look: {color: 0xff6a1a, size: 0.55, trail: [1, 0.45, 0.1]}, sounds: {fire: "ta_magma_fire", hit: "ta_magma_hiss"}, ai: "area"},
  {id: "stonefall", name: "Stonefall", group: "Sky", blurb: "Marks the spot. A moment later seven burning stones fall out of the sky in a line across it.", uses: 2, shot: "marker", speed: 1, gravity: 1, wind: 1,
    stones: {n: 7, gap: 3, height: 55, speed: 34}, blast: {r: 2.8, dmg: 15, crater: 2}, look: {color: 0xffe066, size: 0.35, trail: [1, 0.9, 0.4]}, sounds: {fire: "ta_marker_fire", hit: "ta_mid_boom", mark: "ta_stone_whistle"}, ai: "sky"},
  {id: "spark", name: "Spark Chain", group: "Arcs", blurb: "Where it lands a spark jumps to the nearest tank, then on to the next, at half strength each jump.", uses: 2, shot: "shell", speed: 1.1, gravity: 1, wind: 0.8,
    effect: "arc", arc: {reach: 16, dmg: 30, jumps: 3}, blast: {r: 2, dmg: 8, crater: 1.2}, look: {color: 0x9fd8ff, size: 0.35, trail: [0.6, 0.85, 1]}, sounds: {fire: "ta_spark_fire", hit: "ta_spark_zap"}, ai: "area"},
  {id: "ward", name: "Ward Dome", group: "Utility", blurb: "No shot: a dome of light round your tank takes the next 60 points of damage. It lasts three of your turns.", uses: 1, shot: "self",
    ward: {hp: 60, turns: 3}, blast: {r: 0, dmg: 0, crater: 0}, look: {color: 0x7fe0ff, size: 0, trail: [0.5, 0.9, 1]}, sounds: {fire: "ta_ward_up", hit: "ta_ward_hit"}, ai: "shield"},
  {id: "blink", name: "Blink Shell", group: "Utility", blurb: "Your tank jumps to wherever this lands (if there is room for it).", uses: 2, shot: "blink", speed: 1, gravity: 1, wind: 1,
    blast: {r: 0, dmg: 0, crater: 0}, look: {color: 0xb07bff, size: 0.45, trail: [0.7, 0.5, 1]}, sounds: {fire: "ta_blink_fire", hit: "ta_blink"}, ai: "move"},
];

/** Weapon index by id. */
export const WEAPON_INDEX = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));

/**
 * Pure function. The shots each weapon starts a match with.
 *
 * @param {string} arsenal - "limited" or "open"
 * @returns {number[]} by weapon index
 * @example startAmmo("open").every(n => n === Infinity) // true
 * @example startAmmo("limited")[WEAPON_INDEX.ward] // 1
 */
export const startAmmo = arsenal => WEAPONS.map(w => arsenal === "open" ? Infinity : w.uses);

/** The rest of the Penguin Tanks arsenal, planned for 3D (report: agents/reports/voxel-tank-arena.md). */
export const PLANNED = ["Thunderclap", "Grenade Pot", "Rattler", "Honeycomb", "Halo Burst", "Scuttlers", "Tumbler", "Mine Trail", "Trampoline", "Igloo Bomb",
  "Fault Line", "Scoop", "Lodestar", "Swarm Pod", "Kite", "Pogo Bomb", "Limpet", "Skip Disc", "Sun Lance", "Static Field", "Ricochet Ray", "Pitch Bomb",
  "Blaze Wheel", "Etching Flask", "Geyser Charge", "Frost Shell", "Gum Drop", "Dust Devil", "Harpoon", "Gale Bomb", "Thunder Flag", "Gull Raid", "Boosters",
  "Pillbox", "Mirror Ward", "Lucky Dip", "Custard Pie", "Dune Maker"];
