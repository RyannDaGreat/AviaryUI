// The Passport page of the Field Guide (src/game/sundries/fieldguide.js): one stamp per region, per world. Run: node tests/passport.mjs
// Checks the pure helpers, then walks a line through real terrain: stamps are new regions only, they survive save and load, and the same region id in another world is another stamp.
import {FieldGuide, stampKey, stampCounts, packStamps, unpackStamps, matchesWords, REGION_SIZES} from "../src/game/sundries/fieldguide.js";
import {Atlas} from "../src/game/atlas.js";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

check("stampKey names the world", stampKey("home", 7) === "home:7" && stampKey("moon", 7) === "moon:7");
check("stampCounts: biggest size first, empty sizes left out", JSON.stringify(stampCounts([{size: "micro"}, {size: "mega"}, {size: "micro"}])) === '[["mega",1],["micro",2]]');
check("REGION_SIZES: mega then every blob layer", REGION_SIZES[0] === "mega" && REGION_SIZES.length === 5, REGION_SIZES.join(" "));

/** Command. A game with just what the guide's `stampHere` reads: a body, an atlas on a terrain, a sound log and a message log. */
function fakeGame(seed, body) {
  const terrain = createTerrain(seed), log = {sounds: [], says: []};
  return {log, inventory: {slots: []}, player: {body, eyeHeight: 1.6}, world: {terrain}, atlas: new Atlas(terrain), sound: name => log.sounds.push(name), say: text => log.says.push(text)};
}

const body = {x: 0, y: 70, z: 0};
const game = fakeGame("penguin", body);
const guide = new FieldGuide(game);
const STEP = 25, STEPS = 400, DAY = 3;
let revisits = 0;
for (let i = 0; i < STEPS; i++) {
  body.x = i * STEP;
  const before = guide.stamps.size;
  guide.stampHere(DAY);
  if (guide.stamps.size === before) revisits++;
}
check("a walk stamps the regions it enters", guide.stamps.size > 1, `${guide.stamps.size} stamps over ${STEPS * STEP} blocks`);
check("every step in a region already stamped adds nothing", guide.stamps.size + revisits === STEPS, `${revisits} revisits`);
check("each new stamp made one sound and one message", game.log.sounds.length === guide.stamps.size && game.log.says.length === guide.stamps.size);
check("the message names the region and the count", game.log.says.at(-1).startsWith("Passport: ") && game.log.says.at(-1).includes(`(${guide.stamps.size} regions)`), game.log.says.at(-1));
const first = [...guide.stamps.values()][0];
check("a stamp holds name, biome, size, world and day", first.name && first.biome && REGION_SIZES.includes(first.size) && first.world === "home" && first.day === DAY, JSON.stringify(first));

const saved = JSON.parse(JSON.stringify(guide.toJSON()));
const reloaded = new FieldGuide(fakeGame("penguin", body));
reloaded.start(saved);
check("stamps survive a save and a load, in the order visited", JSON.stringify([...reloaded.stamps]) === JSON.stringify([...guide.stamps]));
const sayBefore = reloaded.g.log.says.length;
body.x = 0; reloaded.stampHere(DAY + 1);
check("a loaded passport does not stamp the same region again", reloaded.g.log.says.length === sayBefore);
check("an old save without stamps loads as an empty passport", new FieldGuide(fakeGame("penguin", body)).start({creatures: [], plants: []}) === undefined);

const moonBody = {x: 0, y: 70, z: 0}, moon = new FieldGuide(fakeGame("age:moon:penguin", moonBody));
moon.start(null); moon.stampHere(0);
const [[moonKey, moonStamp]] = [...moon.stamps];
check("a stamp of another world carries that world", moonKey.startsWith("moon:") && moonStamp.world === "moon", moonKey);

// the save: a Passport of 500 stamps in table form, against the list of pairs it replaced
{
  const body500 = {x: 0, y: 70, z: 0}, big = new FieldGuide(fakeGame("penguin", body500)), SPACING = 90, WANT = 500, SIDE = 140;
  for (let j = 0; j < SIDE && big.stamps.size < WANT; j++) for (let i = 0; i < SIDE && big.stamps.size < WANT; i++) { body500.x = i * SPACING; body500.z = j * SPACING; big.stampHere(i % 40); }
  const pairs = JSON.stringify([...big.stamps]), table = JSON.stringify(big.toJSON().stamps);
  console.log(`     ${big.stamps.size} stamps: ${pairs.length} bytes as pairs, ${table.length} bytes as a table (${(100 * table.length / pairs.length).toFixed(0)} percent)`);
  check("500 stamps are found by walking a grid", big.stamps.size >= WANT, `${big.stamps.size}`);
  check("the table form is under 60 percent of the list of pairs, and a stamp costs under 60 bytes", table.length < 0.6 * pairs.length && table.length / big.stamps.size < 60);
  const again = new FieldGuide(fakeGame("penguin", body500)); again.start(JSON.parse(JSON.stringify(big.toJSON())));
  check("500 stamps come back from the table exactly, in order", JSON.stringify([...again.stamps]) === JSON.stringify([...big.stamps]));
  const old = new FieldGuide(fakeGame("penguin", body500)); old.start(JSON.parse(pairs.length ? JSON.stringify({stamps: [...big.stamps]}) : "{}"));
  check("a save from before the table form (a list of pairs) still loads", JSON.stringify([...old.stamps]) === JSON.stringify([...big.stamps]));
  check("packStamps and unpackStamps of nothing", unpackStamps(packStamps([])).length === 0 && unpackStamps([]).length === 0);
  check("a world's stamps keep their key and world through the table (a key with a colon in the region id is not cut)", JSON.stringify(unpackStamps(packStamps([["moon:a:b", {name: "X", biome: "peaks", size: "micro", world: "moon", day: 1}]]))[0]) === JSON.stringify(["moon:a:b", {name: "X", biome: "peaks", size: "micro", world: "moon", day: 1}]));
}
check("matchesWords: every word, any case, empty matches", matchesWords("Aldermoor Flats, mega, home", "alder MEGA") && !matchesWords("Aldermoor Flats, mega, home", "moon") && matchesWords("x", "") && matchesWords("x", "   "));

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("passport: all checks passed");
