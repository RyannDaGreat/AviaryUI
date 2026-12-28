// Checks of the music of the new places (music/places.js, rules.js, situations.js): the rules that pick each theme, the Front's three levels, the
// pure helpers that read the game, the music box guard, and the world profiles that let the themes play in the Front and the Cinderlands.
// Usage: node apps/voxel/tests/music_places.mjs   (exit code 1 when a check fails)
import {decide, RULES, REGION_THEME} from "../src/game/music/rules.js";
import {THEMES} from "../src/game/music/themes.js";
import {PLACE_THEMES, PLACE_THEME_IDS, FRONT_THEMES, NOOK_FAMILY, nookTheme} from "../src/game/music/places.js";
import {frontStance, frontLevel, atCarrier, airEnemyNear, mobSite} from "../src/game/music/situations.js";
import {allows, defaultMusic} from "../src/game/universe/profiles.js";
import {BIOMES} from "../src/game/biomes.js";
import {BIOMES as DEEP_BIOMES} from "../src/game/deep/biomes/index.js";
import {FRONT_BIOMES} from "../src/game/front/age.js";
import {CN_BIOME} from "../src/game/worlds/cinder/age.js";
import {SceneReader} from "../src/game/music/scene.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {stubScout} from "./scout_stub.mjs";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const quiet = {musicBox: null, boss: false, fireworks: false, rain: 0, outdoors: 1, age: null, y: 40, land: 39, above: 1, underground: false, deep: false, night: false, is: {}, region: "meadow", danger: 0,
  frontLevel: 0, airFight: false, piloting: false, atCarrier: false, meteorStorm: false, coaster: false, nook: null, site: null};
const scene = over => ({...quiet, ...over, is: {...quiet.is, ...(over.is ?? {})}});

// ---------- the rules ----------
const CASES = [
  ["the Front, calm", scene({region: "front"}), "front", "front"],
  ["the Front, enemies near", scene({region: "front", frontLevel: 1}), "frontAlert", "front"],
  ["the Front, fighting", scene({region: "front", frontLevel: 2}), "frontCombat", "front"],
  ["the Front inside its Age (the Age rule would win without the Front rule)", scene({region: "front", age: "front", frontLevel: 2}), "frontCombat", "front"],
  ["a boss on the Front is the boss theme", scene({region: "front", boss: true, frontLevel: 2}), "boss", "boss"],
  ["enemy aircraft beat the Front", scene({region: "front", airFight: true}), "dogfight", "dogfight"],
  ["the Cinderlands (an Age) have their own theme", scene({region: "cinder", age: "cinder"}), "cinder", "cinder"],
  ["the Cinder Keep stays the Age theme", scene({region: "castle", age: "cinder"}), "age", "age"],
  ["an air fight", scene({airFight: true, piloting: true}), "dogfight", "dogfight"],
  ["flying a plane without enemies", scene({piloting: true, above: 120}), "carrier", "carrier"],
  ["on the carrier deck", scene({atCarrier: true}), "carrier", "carrier"],
  ["a coaster ride", scene({coaster: true}), "coaster", "coaster"],
  ["a meteor storm outdoors", scene({meteorStorm: true}), "meteor", "meteor"],
  ["a meteor storm does not follow the player underground", scene({meteorStorm: true, underground: true}), "cave", "cave"],
  ["a nook beats the plain cave and the lava rule", scene({underground: true, deep: true, nook: "nookBone", is: {lava: true}}), "nookBone", "nook"],
  ["a fallen village beats the town rule", scene({site: "fallen", is: {town: true}}), "fallen", "fallen"],
  ["Dinosaur Valley beats mud and trees", scene({site: "dinoland", is: {mud: true, leaf: true}}), "dinoland", "dinoland"],
  ["a wild place on the plain surface", scene({site: "wild"}), "wild", "wild"],
  ["a wild place does not play underground", scene({site: "wild", underground: true}), "cave", "cave"],
  ["rain beats a wild place", scene({site: "wild", rain: 0.5}), "storm", "storm"],
  ["a funfair plays its own park tune", scene({fair: "ocean", is: {town: true}}), "ocean", "funfair"],
  ["a funfair does not play underground", scene({fair: "ocean", underground: true}), "cave", "cave"],
  ["a music box beats a dogfight", scene({musicBox: "snow", airFight: true}), "snow", "music-box"],
];
for (const [name, s, theme, rule] of CASES) { const d = decide(s); check(`rule: ${name}`, d.theme === theme && d.rule === rule, `-> ${d.rule}/${d.theme}`); }
check("every theme a rule can name exists", RULES.every(r => { const t = r.theme(scene({region: "front", nook: "nookWater", musicBox: "snow", fair: "castle"})); return !!THEMES[t]; }));
check("the region moods of the Front and the Cinderlands map to themes", REGION_THEME.front === "front" && REGION_THEME.cinder === "cinder");
check("rule ids are unique", new Set(RULES.map(r => r.id)).size === RULES.length);

// ---------- the themes ----------
check("every place theme is in THEMES, songs only, one pool, no music box", PLACE_THEME_IDS.every(id => THEMES[id] === PLACE_THEMES[id] && PLACE_THEMES[id].songsOnly && PLACE_THEMES[id].pick === "single" && PLACE_THEMES[id].box === false));
check("the three Front themes exist", FRONT_THEMES.length === 3 && FRONT_THEMES.every(id => THEMES[id]));
check("every nook family theme exists and every nook id is a deep biome", Object.entries(NOOK_FAMILY).every(([id, theme]) => THEMES[theme] && DEEP_BIOMES.some(b => b.id === id)), Object.keys(NOOK_FAMILY).filter(id => !DEEP_BIOMES.some(b => b.id === id)).join(","));
check("nookTheme answers null for a region that is not a nook", nookTheme("lava_delta") === null && nookTheme(undefined) === null);
check("the Front's biome rows play the Front, the Cinderlands' play theirs (the Keep keeps the castle)", FRONT_BIOMES.every(row => BIOMES[row.id].music === "front") && [CN_BIOME.ASH, CN_BIOME.EMBER, CN_BIOME.GORGE, CN_BIOME.BONE, CN_BIOME.SPIRES, CN_BIOME.SHOALS].every(id => BIOMES[id].music === "cinder") && BIOMES[CN_BIOME.KEEP].music === "castle");

// ---------- the Front's levels ----------
const soldier = (x, alertT) => ({kind: "fr_trooper", def: {}, body: {x, y: 42, z: 0}, bst: alertT === undefined ? undefined : {alertT}});
check("no soldiers: calm", frontLevel(frontStance([], 0, 0)) === 0);
check("a gnome is not a soldier", frontLevel(frontStance([{kind: "gnome", body: {x: 2, z: 0}}], 0, 0)) === 0);
check("a soldier on his post within 90 blocks: alert", frontLevel(frontStance([soldier(60, 0)], 0, 0)) === 1);
check("a soldier at 120 blocks: calm", frontLevel(frontStance([soldier(120)], 0, 0)) === 0);
check("a soldier who has seen the player, within 70 blocks: combat", frontLevel(frontStance([soldier(40, 8)], 0, 0)) === 2);
check("a fighting soldier farther than 70 blocks is only alert", frontLevel(frontStance([soldier(80, 8)], 0, 0)) === 1);
check("a drone or a tank counts too (the machines keep bst.alertT as the soldiers do)", frontLevel(frontStance([{kind: "fr_drone", body: {x: 10, z: 0}, bst: {alertT: 3}}], 0, 0)) === 2);

// ---------- the air and the carrier ----------
check("on the deck of the first carrier", atCarrier(1640, 42, 1320));
check("beside the carrier, on the berth water", atCarrier(1700, 33, 1330));
check("far from any carrier", !atCarrier(0, 42, 0));
check("under the water of the berth", !atCarrier(1640, 5, 1320));
check("a custom anchorage list is used", atCarrier(10, 42, 10, [{x: 0, z: 0}]) && !atCarrier(1640, 42, 1320, [{x: 0, z: 0}]));
const plane = (x, team) => ({pos: [x, 80, 0], controller: {team}});
check("an enemy plane within 450 blocks is an air fight", airEnemyNear([plane(300, "enemy")], {x: 0, y: 60, z: 0}));
check("a friendly plane is not", !airEnemyNear([plane(300, "ally")], {x: 0, y: 60, z: 0}));
check("an enemy plane 600 blocks away is not (yet)", !airEnemyNear([plane(600, "enemy")], {x: 0, y: 60, z: 0}));

// ---------- the places told by creatures ----------
const raptors = new Set(["raptor", "mammoth"]);
check("a citizen of a fallen village", mobSite([{kind: "zombie", body: {x: 5, z: 0}, was: {fallen: true}}], raptors, 0, 0) === "fallen");
check("a night zombie that was never a citizen is nothing", mobSite([{kind: "zombie", body: {x: 5, z: 0}, was: {kind: "gnome"}}], raptors, 0, 0) === null);
check("a fallen citizen 60 blocks away is too far", mobSite([{kind: "zombie", body: {x: 60, z: 0}, was: {fallen: true}}], raptors, 0, 0) === null);
check("a dinosaur near", mobSite([{kind: "mammoth", body: {x: 30, z: 0}}], raptors, 0, 0) === "dinoland");
check("a dinosaur far off", mobSite([{kind: "mammoth", body: {x: 80, z: 0}}], raptors, 0, 0) === null);

// ---------- the scene reader reads the new fields from the game (a stand-in game: every property the reader touches must exist) ----------
const TERRAIN = createTerrain(UNIVERSE_SEED);
const SCOUT = stubScout(TERRAIN); // the world's PlanScout, answering at once
const stubGame = over => ({
  seed: UNIVERSE_SEED, timeOfDay: 0.3, ages: {id: null}, player: {body: {x: 1640, y: 42, z: 1320}, inWater: false, underwater: false},
  world: {getBlock: () => 0, getLight: () => ({sky: 15}), terrain: TERRAIN, scout: SCOUT}, biome: () => ({music: "meadow"}),
  mobs: {list: [], boss: null}, soundscape: {rain: 0, env: {description: {sky: 1}}}, finds: null, fleet: null, rails: null, meteors: null, deepBiome: {hit: null}, ...over,
});
const readOf = over => new SceneReader(stubGame(over)).read();
check("scene: the deck of the carrier is atCarrier", readOf({}).atCarrier === true);
check("scene: nothing else is on at the carrier", (r => !r.airFight && !r.piloting && !r.meteorStorm && !r.coaster && r.nook === null && r.site === null && r.frontLevel === 0)(readOf({})));
check("scene: piloting a plane", readOf({fleet: {piloted: {}, planes: () => [], missions: {active: null}}}).piloting === true);
check("scene: an enemy plane is an air fight", readOf({fleet: {piloted: null, planes: () => [{pos: [1840, 80, 1320], controller: {team: "enemy"}}], missions: {active: null}}}).airFight === true);
check("scene: a harbour strike is an air fight", readOf({fleet: {piloted: null, planes: () => [], missions: {active: "harbour"}}}).airFight === true);
check("scene: a meteor storm", readOf({meteors: {skyActive: () => true}}).meteorStorm === true);
check("scene: a coaster ride, and a ride on a plain cart is not one", readOf({rails: {ride: {cart: {track: {flags: {coaster: true}}}}}}).coaster === true && readOf({rails: {ride: {cart: {track: {flags: {}}}}}}).coaster === false);
check("scene: a nook from the deep biome probe", readOf({deepBiome: {hit: {biome: {id: "clockwork_ruins"}}}}).nook === "nookWorks");
check("scene: the Front's level from the soldiers near", (r => r.region === "front" && r.frontLevel === 2)(readOf({biome: () => ({music: "front"}), player: {body: {x: 0, y: 42, z: 0}}, mobs: {list: [soldier(30, 5)], boss: null}})));
check("scene: the Front's calm", readOf({biome: () => ({music: "front"})}).frontLevel === 0);
check("scene: a fallen citizen near", readOf({mobs: {list: [{kind: "zombie", def: {}, body: {x: 1645, y: 42, z: 1320}, was: {fallen: true}}], boss: null}}).site === "fallen");
const wildPlan = (() => { for (let ix = -8; ix <= 8; ix++) for (let iz = -8; iz <= 8; iz++) { const p = planAt(TERRAIN, "wild", ix, iz); if (p) return p; } return null; })();
check("scene: a wild place plan exists in the sample world", wildPlan !== null);
check("scene: standing in a wild place is the wild site, and one far from it is not", (r => r.site === "wild")(readOf({player: {body: {x: wildPlan.centre[0], y: 50, z: wildPlan.centre[1]}}}))
  && readOf({player: {body: {x: wildPlan.centre[0] + 600, y: 50, z: wildPlan.centre[1]}}}).site !== "wild");
check("scene: no carrier in another world's seed or inside an Age", readOf({seed: 1}).atCarrier === false && readOf({ages: {id: "front"}}).atCarrier === false);

// ---------- the profiles ----------
check("the home world plays all the new themes", PLACE_THEME_IDS.every(id => allows("home", `music:${id}`)));
check("the Front plays its three themes and the boss theme", [...FRONT_THEMES, "boss", "castle"].every(id => allows("front", `music:${id}`)));
check("the Cinderlands play their theme", allows("cinder", "music:cinder"));
check("other Ages and the Moon do not get the Front's or the carrier's music", !allows("moon", "music:frontCombat") && !allows("kettle", "music:carrier") && !allows("front", "music:meadow"));
check("the world default theme of an Age is still the Age theme", defaultMusic("cinder") === "age" && defaultMusic("front") === "age");

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
