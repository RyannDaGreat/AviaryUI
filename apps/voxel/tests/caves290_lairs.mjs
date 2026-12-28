// Checks of the nook lairs (deep/biomes/nooks.js `lair`, deep/biomes/lairs.js, bestiary/underground/lairs.js and depthkeepers.js): hoard chest, its loot, and the eight keepers (the three first ones, one each for four more nooks, and the deep boss).
//  - the keepers are registered, hostile, tough, alone (cap 1), and each is named by a nook that has lairs;
//  - the hoard table only holds items that exist, always has coins, and a blank Treasure Map about one time in three;
//  - a real nook of the seed has hoard chests in it, and a spawn spot beside one gets the keeper (and one far from any does not);
//  - in the contact arena each keeper hurts a player who stands in the dark, and never overlaps him.
// Run: node tests/caves290_lairs.mjs     Exit code 1 when a check fails.
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {isLair} from "../src/game/deep/biomes/nooks.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {lootFor} from "../src/game/loot.js";
import {HOARD_TABLES, HOARD_MAP_CHANCE} from "../src/game/deep/biomes/hoard_loot.js";
import {blockNear, lairKeeper, LAIR} from "../src/game/deep/biomes/lairs.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {angry, KEEPER} from "../src/game/bestiary/underground/lairs.js";
import {DEEP_KEEPER} from "../src/game/bestiary/underground/depthkeepers.js";
import {HEART_WARDEN} from "../src/game/bestiary/underground/heartwood.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const FIRST = ["bone_warden", "silk_matron", "slagheart"], MORE = ["heartwood_warden", "prism_golem", "drowned_archivist", "drowned_bishop", "frost_hulk", "cinder_colossus"], KEEPERS = [...FIRST, ...MORE];
const NUMBERS = {...KEEPER, ...DEEP_KEEPER, heartwood_warden: HEART_WARDEN};
check("nine keepers registered: hostile, with a note, alone (cap 1), danger 4, 80 health or more", KEEPERS.every(k => KINDS[k]?.hostile && KINDS[k].note && KINDS[k].cap === 1 && KINDS[k].danger === 4 && KINDS[k].health >= 80));
check("every drop is an item that exists", KEEPERS.every(k => KINDS[k].drops.every(([key]) => ITEM[key] !== undefined)), KEEPERS.flatMap(k => KINDS[k].drops.map(d => d[0]).filter(key => ITEM[key] === undefined)).join());
check("every keeper has its numbers, and every keeper kind is the boss (or the deep boss) of a nook", KEEPERS.every(k => NUMBERS[k] && BIOMES.some(b => b.boss === k || b.deepBoss?.kind === k)));
check("the cinder colossus is the toughest, biggest keeper, with a quake", KEEPERS.every(k => k === "cinder_colossus" || KINDS[k].health < KINDS.cinder_colossus.health && KINDS[k].size[1] < KINDS.cinder_colossus.size[1]) && DEEP_KEEPER.cinder_colossus.quake?.radius > DEEP_KEEPER.cinder_colossus.slamRadius);
check("every keeper's helpers are kinds that exist", KEEPERS.every(k => KINDS[NUMBERS[k].adds[0]]));
check("every nook's boss is a kind that exists", BIOMES.filter(b => b.boss).every(b => KINDS[b.boss]));
check("angry: at or under the share", angry(50, 100, 0.5) && !angry(51, 100, 0.5));
check("isLair: rare (about one floor cell in 2000)", isLair(0.0001) && !isLair(0.01));

/* hoard loot */
const rows = HOARD_TABLES.hoard.flatMap(roll => roll.rows);
check("the hoard table holds only items that exist", rows.every(([key]) => ITEM[key] !== undefined), rows.map(r => r[0]).filter(key => ITEM[key] === undefined).join());
const SAMPLES = 600, chests = Array.from({length: SAMPLES}, (_, i) => lootFor("penguin", i * 7, -300, i * 3, "hoard").filter(Boolean));
const has = (stacks, key) => stacks.some(s => s.id === ITEM[key]);
check("every hoard has coins and at least four stacks (coins and three trinkets)", chests.every(c => has(c, "gnome_coin") && c.length >= 4), `least ${Math.min(...chests.map(c => c.length))}`);
const maps = chests.filter(c => has(c, "treasure_map")).length / SAMPLES;
check("about one hoard in three holds a Treasure Map", Math.abs(maps - HOARD_MAP_CHANCE) < 0.08, `${(100 * maps).toFixed(1)}%`);

/* the chest is in the world, and the spawn spot beside it gets the keeper */
check("blockNear: finds a block within the radius and the rows, not outside", blockNear({getBlock: (x, y, z) => x === 3 && y === 1 && z === 0 ? 7 : 0}, 0, 0, 0, 5, [-1, 1], 7) && !blockNear({getBlock: (x, y, z) => x === 9 && y === 0 && z === 0 ? 7 : 0}, 0, 0, 0, 5, [-1, 1], 7));
/** How far (blocks) round a nook's Places spot, sideways and up and down, the census looks for its hoard chest: the dig site's pit lies within the gallery hall (fossil_site.js CHEST_REACH round the pit middle). */
const CENSUS_REACH = 70, CENSUS_DEPTH = [-30, 30];
/**
 * Query (generates blocks). The first hoard chest within CENSUS_REACH of a spot, or null.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number}} spot @returns {number[]|null} [x, y, z]
 */
function chestNear(world, spot) {
  for (let y = Math.floor(spot.y) + CENSUS_DEPTH[0]; y <= spot.y + CENSUS_DEPTH[1]; y++)
    for (let x = Math.floor(spot.x) - CENSUS_REACH; x <= spot.x + CENSUS_REACH; x++) for (let z = Math.floor(spot.z) - CENSUS_REACH; z <= spot.z + CENSUS_REACH; z++) if (world.getBlock(x, y, z) === ID.hoard_chest) return [x, y, z];
  return null;
}
const gen = createTerrain("penguin"), world = new GenWorld(gen), fossilSpot = findBiomeSpot(gen, 0, 0, BIOMES.find(b => b.id === "fossil_gallery")), CHEST = chestNear(world, fossilSpot);
check("the seed's Fossil Gallery has a hoard chest within reach of its Places spot", CHEST !== null, JSON.stringify(fossilSpot));
const [cx, cy, cz] = CHEST, ALWAYS = () => 0, NEVER = () => 0.99, FAR = 60;
check("a spawn spot beside the chest gets the keeper", lairKeeper(world, cx + 5, cy, cz + 3, ALWAYS) === "bone_warden");
check("... but only when the roll passes", lairKeeper(world, cx + 5, cy, cz + 3, NEVER) === null);
check("... and not where no chest is near", lairKeeper(world, cx + FAR, cy, cz, ALWAYS) === null && LAIR.seek < FAR);

/* the other nooks: a chest census spot (found with a scratch census over the seed) gets its nook's keeper; the deepest part of the Magma Chamber gets the colossus */
const SPOTS = [["rime_hollows", [-710, -60, 136], "frost_hulk"], ["crystal_geode_hall", [-779, -248, -428], "prism_golem"], ["root_caverns", [-140, -80, -275], "heartwood_warden"],
  ["sunken_library", [-148, -214, 375], "drowned_archivist"], ["flooded_cathedral", [177, -108, -20], "drowned_bishop"], ["magma_chamber", [-488, -706, -564], "slagheart"], ["magma_chamber (deep)", [-184, -766, 355], "cinder_colossus"]];
for (const [name, [x, y, z], keeper] of SPOTS) {
  check(`${name}: a hoard or story chest stands at ${x} ${y} ${z}`, [ID.hoard_chest, ID.reliquary_chest].includes(world.getBlock(x, y, z)));
  check(`${name}: a spawn spot over it gets ${keeper}`, lairKeeper(world, x, y + 1, z, ALWAYS) === keeper);
}

/* behaviour in the arena: a player stands 6 blocks off in the dark */
const dark = Arena.prototype.getLight;
Arena.prototype.getLight = () => ({sky: 0, block: 0});
const SECONDS = 40, FROM = () => [0.5, 6.5];
try {
  for (const kind of KEEPERS) {
    const states = new Set(), r = scenario(kind, {seconds: SECONDS, walker: false, from: FROM, onStep: (t, foes, player) => { player.onGround = true; foes.forEach(f => states.add(f.state)); }});
    check(`${kind}: hurts a player who stands in the dark`, r.hits.some(h => h.tag === kind), `${r.hits.length} hits, clearance ${r.clearance.toFixed(2)}`);
    check(`${kind}: never overlaps the player`, r.clearance >= -1e-6);
    if (NUMBERS[kind].quake) check(`${kind}: stomps a quake (states: ${[...states].join(" ")})`, states.has("qtell") && states.has("quake"));
  }
} finally { Arena.prototype.getLight = dark; }

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all lair checks passed");
