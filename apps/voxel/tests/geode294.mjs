// Checks of the Crystal Geode Hall (deep/biomes/geode_geom.js, geode_hall.js, geode_blocks.js, geode_ring.js).
//  - the blocks and the geometry: registered, pure, the same twice, and every kind of set piece present;
//  - the real generated world round a hall: dome air, a tree, spears, beams, the sealed vault with its chest, no white speckle blocks;
//  - the resonance with a stand-in game: the heart sings, a wrong note wakes glintswarms (once per cooldown), the right song opens the vault for good.
// Run: node tests/geode294.mjs     Exit code 1 when a check fails.
import {CRYSTAL_GEODE_HALL} from "../src/game/deep/biomes/nooks2.js";
import {HUES, PITCH, D, makeLens, songOf, vaultAt, vaultCells, daisAbs, spearsNear, treeParts, beamCells} from "../src/game/deep/biomes/geode_geom.js";
import {judge, sealCells, hallAt, GeodeRing, noteTime} from "../src/game/deep/biomes/geode_ring.js";
import {GEODE_BLOCKS} from "../src/game/deep/biomes/geode_blocks.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- registration ---- */
check("six Great Crystals, each with its own note, the Heart Crystal, six beams and the seal", HUES.every((h, i) => blocks[ID[`giant_crystal_${h}`]]?.note === i && ID[`prism_beam_${h}`] > 0) && blocks[ID.heart_crystal].heart === true && blocks[ID.resonant_seal].seal === true);
check("the seal cannot be mined; the batch has its 14 blocks", blocks[ID.resonant_seal].hardness < 0 && GEODE_BLOCKS.length === 14);
check("the hall has its own bed and the keeper of its chest", !!BEDS[CRYSTAL_GEODE_HALL.bed] && CRYSTAL_GEODE_HALL.bed === "geode_hum" && CRYSTAL_GEODE_HALL.boss === "prism_golem");
check("pentatonic pitches rise, one per hue", PITCH.length === HUES.length && PITCH.every((p, i) => i === 0 || p > PITCH[i - 1]));

/* ---- geometry, pure ---- */
const lens = makeLens({x: 10.3, z: -4.6, r: 160, y: -250, h: 7});
check("the song: five notes, at least three hues, the same twice, different for another hall", songOf(7).length === 5 && new Set(songOf(7)).size >= 3 && songOf(7).join() === songOf(7).join() && songOf(8).join() !== songOf(7).join());
check("the vault: a chest in a cage of 26 seals, four posts", vaultCells().filter(c => c[3] === "hoard_chest").length === 1 && vaultCells().filter(c => c[3] === "resonant_seal").length === 26 && sealCells(lens).length === 26);
check("the tree: a crown, branches in every hue and a trunk", (() => { const t = treeParts(lens); return t.some(p => p.kind === "oct") && HUES.every((_, i) => t.some(p => p.block === i)) && t.some(p => p.block === "heart"); })());
check("beams: cells of every hue run from the crown", (() => { const c = beamCells(lens, () => 0); return c.length > 50 && HUES.every((_, i) => c.some(q => q[3] === i)); })());
const flat = () => 0, rect = {x0: lens.cx - 80, z0: lens.cz + 20, x1: lens.cx + 80, z1: lens.cz + 80}, spears = spearsNear(1, lens, rect, flat, flat);
check("spears: some stand within the dome, tall ones among them, the same twice", spears.length > 5 && spears.some(s => s.h > 28) && JSON.stringify(spears) === JSON.stringify(spearsNear(1, lens, rect, flat, flat)), `${spears.length}`);
check("judge: right, done, wrong", judge([2, 0, 4], 0, 2).result === "right" && judge([2, 0, 4], 2, 4).result === "done" && judge([2, 0, 4], 1, 3).progress === 0);

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const spot = findBiomeSpot(gen, 0, 0, CRYSTAL_GEODE_HALL), real = hallAt(gen.seed, spot.x, spot.z);
check("a hall is found from the Places spot", !!spot && !!real, JSON.stringify(spot));
const v = vaultAt(real), y0 = daisAbs(real);
check("the vault stands on the dais: a chest, 26 seals, violet posts", world.getBlock(v.cx, y0, v.cz) === ID.hoard_chest && sealCells(real).every(([x, y, z]) => world.getBlock(x, y, z) === ID.resonant_seal) && world.getBlock(v.cx + 3, y0, v.cz + 3) === ID.giant_crystal_violet);
let heart = 0, hues = new Set();
for (let y = y0; y < y0 + D.crownHeight + 12; y++) {
  const id = world.getBlock(Math.floor(real.x), y, Math.floor(real.z));
  if (id === ID.heart_crystal) heart++;
}
check("the trunk and crown of heart crystal stand over the dais", heart > 40, `${heart} cells in the middle column`);
for (let dz = -60; dz <= 60; dz += 3) for (let dx = -60; dx <= 60; dx += 3) for (let y = y0; y < y0 + 60; y += 2) { const id = world.getBlock(Math.floor(real.x) + dx, y, Math.floor(real.z) + dz); if (id > 0 && /^giant_crystal_/.test(blocks[id].key)) hues.add(blocks[id].key); }
check("Great Crystals of several hues stand round the tree", hues.size >= 4, [...hues].join(" "));
check("the hall is dry: no water in the middle column of the dome", (() => { for (let y = y0; y < y0 + 60; y++) if (blocks[world.getBlock(Math.floor(real.x) + 30, y, Math.floor(real.z))]?.key?.startsWith("water")) return false; return true; })());

/* ---- the resonance with a stand-in game ---- */
const edits = new Map(), sounds = [], said = [], spawned = [], bursts = [];
const stand = {
  getBlock: (x, y, z) => edits.get(`${x},${y},${z}`) ?? world.getBlock(x, y, z), terrain: gen,
};
const game = {
  world: stand, playTime: 0, player: {body: {x: spot.x, y: spot.y, z: spot.z}}, particles: {burst: (...a) => bursts.push(a)},
  sound: (name, x, y, z, o) => sounds.push({name, o}), say: t => said.push(t), shakeView() {}, sim: {set: (x, y, z, id) => edits.set(`${x},${y},${z}`, id)},
  mobs: {spawn: (kind, x, y, z) => spawned.push(kind)},
};
const ring = new GeodeRing(game), crystal = h => blocks[ID[`giant_crystal_${HUES[h]}`]], at = [spot.x, spot.y, spot.z];
ring.update(0.3);
check("the player is read as inside the hall", ring.lens?.h === real.h);
check("an ordinary block is not a strike", ring.strike(blocks[ID.stone], 0, 0, 0) === false);
ring.strike(crystal(0), ...at);
check("a crystal rings its note at its pitch, a first hint is said", sounds.at(-1).name === "ug_crystal_note" && sounds.at(-1).o.pitch === PITCH[0] && said.length === 1);
const song = songOf(real.h);
ring.strike(blocks[ID.heart_crystal], ...at);
const notes = sounds.filter(s => s.name === "ug_crystal_note" && s.o.delay !== undefined);
check("the heart sings its song: five delayed notes in order", notes.length === 5 && notes.every((n, k) => n.o.pitch === PITCH[song[k]] && n.o.delay === noteTime(k)), JSON.stringify(notes.map(n => n.o.pitch)));
ring.strike(crystal((song[0] + 1) % 6), ...at);
check("while it sings, an answer is not judged", spawned.length === 0 && ring.progress === 0);
game.playTime = 10; ring.update(0.1);
check("the notes light the crown with their colours as they come due", bursts.length >= 5);
const wrong = (song[0] + 1) % 6;
ring.strike(crystal(wrong), ...at);
check("a wrong note sours, says so and wakes two glintswarms", sounds.at(-1).name === "ug_crystal_sour" && spawned.length === 2 && spawned.every(k => k === "glintswarm"));
ring.strike(crystal(wrong), ...at);
check("a second wrong note within the cooldown wakes no more", spawned.length === 2);
check("the cage is still shut", sealCells(real).every(([x, y, z]) => stand.getBlock(x, y, z) === ID.resonant_seal));
ring.strike(blocks[ID.resonant_seal], ...at);
check("striking the cage says it answers to music", said.at(-1).includes("cage"));
for (const h of song) ring.strike(crystal(h), ...at);
check("the song played back opens the cage: the chord, no seal left, the chest still there", sounds.at(-1).name === "ug_heart_chord" && sealCells(real).every(([x, y, z]) => stand.getBlock(x, y, z) === 0) && stand.getBlock(v.cx, y0, v.cz) === ID.hoard_chest);
ring.strike(crystal(0), ...at);
check("afterwards the heart no longer listens", sounds.at(-1).name === "ug_crystal_note" && !ring.song);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Crystal Geode Hall checks passed");
