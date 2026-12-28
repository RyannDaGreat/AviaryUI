// Checks of the Magma Cave (deep/biomes/magma_field.js, rift_layout.js, vents.js FISSURES, bestiary/underground/crawler.js).
//  - the layout is a pure function: plain, rim, fissures, the Great Rift, three bridges, tunnels; sites on the rims of the fissures;
//  - the real generated world: lava in the Rift and in the fissures, the Lava Crust bridge decks, ember vents on the rims, solid ground under them, the same world twice;
//  - one eruption of a site against the real world: the rumble, the fountain, the burn of a player in the splash and none outside it; the crawler kind.
// Run: node tests/lava294_field.mjs     Exit code 1 when a check fails.
import {KIND, D, makeField, riftAt, crackValue, layoutAt, siteOf, sitesIn} from "../src/game/deep/biomes/rift_layout.js";
import {MAGMA_FIELD} from "../src/game/deep/biomes/magma_field.js";
import {Vents, FISSURES, FISSURE} from "../src/game/deep/biomes/vents.js";
import {phaseOf} from "../src/game/deep/biomes/vent_layout.js";
import {BIOMES, blobsOfBiome, worldBiomeAt} from "../src/game/deep/biomes/index.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {biomeNoise} from "../src/game/deep/biomes/kit.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- registration ---- */
check("the biome keeps its id and bed; the crawler is in its rows", MAGMA_FIELD.id === "magma_field" && BIOMES.includes(MAGMA_FIELD) && !!BEDS[MAGMA_FIELD.bed] && MAGMA_FIELD.spawns.some(r => r[0] === "crust_crawler"));
check("the crawler: hostile, fireproof, lit; fissure fire is a heat cause", KINDS.crust_crawler?.hostile && KINDS.crust_crawler.fireproof && KINDS.crust_crawler.lit && armorDamage({worn: {heat: 0.95, points: 0}}, 6, "lava_fissure") === 1);

/* ---- the layout, a pure function ---- */
const seed = 1, n = biomeNoise(seed, D.noise), field = makeField({x: 0, z: 0, r: 230, y: -750, h: 5});
const kinds = new Set();
for (let z = -250; z <= 250; z += 2) for (let x = -250; x <= 250; x += 2) { const c = layoutAt(field, n, x, z); if (c) kinds.add(c.kind); }
for (const k of ["plain", "rim", "crack", "rift", "bridge", "gate"]) check(`layout: has ${k} columns`, kinds.has(KIND[k]));
check("layout: the same field and cell give the same column", JSON.stringify(layoutAt(field, n, 37, -12)) === JSON.stringify(layoutAt(makeField({x: 0, z: 0, r: 230, y: -750, h: 5}), n, 37, -12)));
check("layout: outside the dome there is nothing (no tunnel there)", layoutAt(field, n, 300, 300) === null);
check("layout: the Rift's centre line is lava at the bottom of a canyon", (() => { const [x, z] = field.line[7], c = layoutAt(field, n, x, z); return (c.kind === KIND.rift || c.kind === KIND.bridge) && c.floor === D.riftFloor && c.top === D.riftTop && c.top < c.floor + 6; })());
check("layout: a fissure holds lava under the plain's top, the plain none", (() => { let crack = null, plain = null; for (let x = -100; x < 100 && !(crack && plain); x++) { const c = layoutAt(field, n, x, 60); if (c?.kind === KIND.crack) crack = c; if (c?.kind === KIND.plain) plain = c; } return crack && plain && crack.top === D.crackTop && crack.top < plain.floor && plain.top < -100; })());
check("layout: three bridge decks, each across the whole Rift", (() => { const along = new Set(); for (let i = 0; i <= 400; i++) { const a = field.line[0], t = i / 400, p = field.line[Math.min(30, Math.floor(t * 30))]; void a; void p; } for (const s of field.bridges) { let hit = 0; for (let i = 0; i < field.line.length - 1; i++) if (field.span[i] <= s && s <= field.span[i + 1]) { const t = (s - field.span[i]) / (field.span[i + 1] - field.span[i]), x = field.line[i][0] + t * (field.line[i + 1][0] - field.line[i][0]), z = field.line[i][1] + t * (field.line[i + 1][1] - field.line[i][1]); if (layoutAt(field, n, x, z).kind === KIND.bridge) hit++; } along.add(hit); } return field.bridges.length === D.bridges && [...along].every(h => h === 1); })());
check("sites: on the rim of a fissure, the same twice, each in its own cell", (() => { const rows = sitesIn(seed, n, -250, -250, 250, 250); return rows.length > 10 && rows.every(s => Math.abs(crackValue(n, s.x, s.z) - D.siteRim) <= D.siteTolerance) && JSON.stringify(rows) === JSON.stringify(sitesIn(seed, n, -250, -250, 250, 250)) && new Set(rows.map(s => `${Math.floor(s.x / D.siteCell)},${Math.floor(s.z / D.siteCell)}`)).size === rows.length; })());
check("sites: a site's cycle is periodic and ends in a blast", (() => { const s = sitesIn(seed, n, -250, -250, 250, 250)[0], v = {...FISSURE, ...s}; return phaseOf(s.period - FISSURE.blast / 2 - s.phase, v).phase === "blast" && phaseOf(-s.phase, v).phase === "quiet"; })());

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), code = BIOMES.indexOf(MAGMA_FIELD) + 1;
const spot = findBiomeSpot(gen, 0, 0, MAGMA_FIELD);
check("Places finds a standing spot at a Magma Cave", !!spot, JSON.stringify(spot));
const blob = blobsOfBiome(gen.seed, code, spot.x, spot.z, 1)[0], [lx, lz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), real = makeField({x: lx, z: lz, r: blob.r, y: blob.y, h: blob.h}), mid = real.mid, gn = biomeNoise(gen.seed, D.noise);
const mine = (x, y, z) => worldBiomeAt(gen, x, y, z)?.biome.id === "magma_field"; // another lens may hold part of the room: those cells are not this biome
const lavaAt = (x, y, z) => blocks[world.getBlock(x, y, z)].liquid === "lava";
const [mx, mz] = real.line[real.line.length >> 1];
check("the Rift: lava at its surface and air above it, rock walls under the plain", lavaAt(Math.round(mx), mid + D.riftTop, Math.round(mz)) && world.getBlock(Math.round(mx), mid + D.riftTop + 1, Math.round(mz)) === 0, "");
let crackLava = 0, crackCells = 0, decks = 0, deckCells = 0;
for (let z = -real.Rd; z <= real.Rd; z += 3) for (let x = -real.Rd; x <= real.Rd; x += 3) {
  const wx = Math.round(real.x + x), wz = Math.round(real.z + z), c = layoutAt(real, gn, wx, wz);
  if (c?.kind === KIND.crack && mine(wx, mid + D.crackTop, wz)) { crackCells++; if (lavaAt(wx, mid + D.crackTop, wz)) crackLava++; }
  if (c?.kind === KIND.bridge && mine(wx, mid - 1, wz)) { deckCells++; if (world.getBlock(wx, mid - 1, wz) === ID.lava_crust) decks++; }
}
check("the fissures hold lava at the layout's height", crackCells > 100 && crackLava / crackCells > 0.95, `${crackLava} of ${crackCells}`);
check("the bridges are Lava Crust one block under the plain's first air cell", deckCells > 0 && decks === deckCells, `${decks} of ${deckCells}`);
const placed = [];
for (const s of sitesIn(gen.seed, gn, real.x - real.Rd, real.z - real.Rd, real.x + real.Rd, real.z + real.Rd)) {
  const c = layoutAt(real, gn, s.x, s.z);
  if (c && (c.kind === KIND.plain || c.kind === KIND.rim) && mine(s.x, mid + c.floor - 1, s.z)) placed.push({...s, y: mid + c.floor - 1});
}
check("ember vents stand on the rims, on solid ground with air above", placed.length >= 5 && placed.every(s => world.getBlock(s.x, s.y, s.z) === ID.ember_vent && world.getBlock(s.x, s.y - 1, s.z) !== 0 && world.getBlock(s.x, s.y + 1, s.z) === 0), `${placed.length} sites`);
check("the world is the same when generated again", (() => { const w2 = new GenWorld(createTerrain("penguin")); return placed.slice(0, 8).every(s => w2.getBlock(s.x, s.y, s.z) === ID.ember_vent) && w2.getBlock(Math.round(mx), mid + D.riftTop, Math.round(mz)) === world.getBlock(Math.round(mx), mid + D.riftTop, Math.round(mz)); })());

/* ---- one eruption against the real world ---- */
const site = placed[0], at = dx => ({x: site.x + 0.5 + dx, y: site.y + 0.5, z: site.z + 0.5}), counts = {particles: 0, shakes: 0, sounds: []}, hurts = [], pushes = [];
let clock = 0;
const player = {body: at(0), dead: false, push: (...v) => pushes.push(v)};
const game = {world, player, particles: {add() { counts.particles++; }}, sound(name) { counts.sounds.push(name); }, shakeView() { counts.shakes++; }, hurtPlayer(a, fx, fz, k, tag) { hurts.push({a, k, tag}); return true; }};
const run = body => {
  player.body = body; hurts.length = 0; pushes.length = 0; counts.particles = 0; counts.shakes = 0; counts.sounds.length = 0;
  const vents = new Vents(game, () => clock, FISSURES), DT = 0.05;
  for (let t = 0; t < site.period + 2; t += DT) { clock = t - site.phase; vents.update(DT); }
  return vents;
};
const standing = run(at(0));
check("a player on the rim is read as inside the Magma Cave", standing.inside);
check("one eruption: the rumble of the tell and the burst, smoke and lava, the view shook", counts.sounds.includes("ug_fissure_rumble") && counts.sounds.includes("ug_fissure_burst") && counts.particles > 50 && counts.shakes > 10, JSON.stringify({...counts, sounds: counts.sounds.length}));
check("one eruption: a player in the splash is burned once (the fissure cause) and shoved", hurts.length === 1 && hurts[0].tag === "lava_fissure" && hurts[0].a === FISSURE.damage && hurts[0].k === FISSURE.knock && pushes.length === 1 && pushes[0][1] === FISSURE.launch, JSON.stringify({hurts, pushes}));
run(at(FISSURE.radius + 3));
check("one eruption: a player three blocks past the splash is not touched", hurts.length === 0 && pushes.length === 0);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Magma Cave checks passed");
