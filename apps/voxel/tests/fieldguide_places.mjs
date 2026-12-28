// The Field Guide's Places page (game/sundries/fieldguide.js): one entry for every underground biome, found when the player first stands in it, saved with the guide.
// Run: node tests/fieldguide_places.mjs     Exit code 1 when a check fails.
import {FieldGuide, placeEntries} from "../src/game/sundries/fieldguide.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {createTerrain} from "../src/game/terrain.js";
import {stubScout} from "./scout_stub.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const entries = placeEntries(BIOMES);
check("one entry for each biome, in registry order", entries.length === BIOMES.length && entries.every((e, i) => e.key === BIOMES[i].id && e.name === BIOMES[i].name));
check("every entry has a name, a layer and a blurb", entries.every(e => e.name && e.layer && e.blurb));
check("the Glowworm Cave has its entry", entries.some(e => e.key === "glowworm_cave"));

/* a guide in a fake game: standing in the cave records it once, and the save keeps it */
const gen = createTerrain("penguin"), cave = {x: -310.5, y: -163, z: -477.5};
const said = [], player = {body: {x: cave.x, y: cave.y, z: cave.z}, eyeHeight: 1.6, yaw: 0, pitch: 0};
const game = {vast: {dungeons: {site: null, delve: {delveLevel: () => 0}}}, inventory: {slots: []}, player, mobs: {list: []}, world: {terrain: gen, scout: stubScout(gen), getBlock: () => 0}, atlas: {regionOf: () => ({name: "Test Region"})}, sound() {}, say: m => said.push(m)};
const guide = new FieldGuide(game);
guide.update(1, 4);
check("standing in the cave records it", guide.places.has("glowworm_cave") && guide.places.get("glowworm_cave").day === 4, JSON.stringify([...guide.places]));
guide.update(1, 5);
const guideSaid = said.filter(m => m.startsWith("Field Guide:")); // the Passport also says its own line when a region is stamped (passport.mjs)
check("recorded once", guide.places.size === 1 && guideSaid.length === 1, said.join(" | "));
const again = new FieldGuide(game);
again.start(JSON.parse(JSON.stringify(guide.toJSON())));
check("the save keeps the place", again.places.has("glowworm_cave"));
const old = new FieldGuide(game);
old.start({creatures: [], plants: []});
check("a save from before the Places page loads with none", old.places.size === 0);

console.log(failed ? `${failed} checks FAILED` : "all Field Guide place checks passed");
process.exit(failed ? 1 : 0);
