// The Field Guide's Landmarks page (game/sundries/fieldguide.js): one entry for every wild place, found when the player comes near one, saved with the guide.
// Run: node tests/fieldguide_landmarks.mjs     Exit code 1 when a check fails.
import {FieldGuide, landmarkEntries, landmarksNear} from "../src/game/sundries/fieldguide.js";
import {WILD} from "../src/game/wild/index.js";
import {planAt} from "../src/game/structures.js";
import {stubScout} from "./scout_stub.mjs";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const entries = landmarkEntries(WILD);
check("one entry for each wild place type, in registry order", entries.length === WILD.length && entries.every((e, i) => e.key === WILD[i].key && e.name === WILD[i].name));
check("every entry has a name and a blurb", entries.every(e => e.name && e.blurb));
check("landmarksNear sees a plan inside its margin only", landmarksNear([{type: "a", rect: [0, 0, 20, 20]}, null], 25, 10, 8).join() === "a" && landmarksNear([{type: "a", rect: [0, 0, 20, 20]}], 40, 10, 8).length === 0);

/* a guide in a fake game: standing at a natural wild place records its type once, and the save keeps it */
const gen = createTerrain("penguin"), FIRST_CELL = 6; // cells outside the home disc, where wild places stand in this seed
let plan = null;
for (let iz = FIRST_CELL; iz < FIRST_CELL + 12 && !plan; iz++) for (let ix = FIRST_CELL; ix < FIRST_CELL + 12 && !plan; ix++) plan = planAt(gen, "wild", ix, iz);
check("the scan found a wild place", !!plan);
const said = [], [x, z] = plan.centre, player = {body: {x, y: 80, z}, eyeHeight: 1.6, yaw: 0, pitch: 0};
const game = {vast: {dungeons: {site: null, delve: {delveLevel: () => 0}}}, inventory: {slots: []}, player, mobs: {list: []}, world: {terrain: gen, scout: stubScout(gen), getBlock: () => 0}, atlas: {regionOf: () => ({id: 1, name: "Test Region", biome: "flats", size: "mega"})}, sound() {}, say: m => said.push(m)};
const guide = new FieldGuide(game);
guide.update(1, 4);
check("standing at the place records its type", guide.landmarks.has(plan.type) && guide.landmarks.get(plan.type).day === 4, JSON.stringify([...guide.landmarks]));
const first = guide.landmarks.size;
guide.update(1, 5);
check("recorded once", guide.landmarks.size === first && guide.landmarks.get(plan.type).day === 4, said.join(" | "));
const again = new FieldGuide(game);
again.start(JSON.parse(JSON.stringify(guide.toJSON())));
check("the save keeps the landmark", again.landmarks.has(plan.type));
const old = new FieldGuide(game);
old.start({creatures: [], plants: []});
check("a save from before the Landmarks page loads with none", old.landmarks.size === 0);
process.exit(failed ? 1 : 0);
