// The spawn audit (enemies/audit.js) and the creatures it asked for (enemies/surface.js, enemies/signatures.js), owner R120: "why don't we have any spider enemies? And also why don't I see many enemy mobs that are unique yet?"
//  - FLOOR: every hostile kind that is not a boss can be met somewhere: a spawn row reaches it, or ELSEWHERE names the file that places it (and the file names the kind);
//  - MEASURE: on 20 seeds, a 2000 x 2000 block area round spawn: which hostile kinds the surface night, the plain caves and the deep biomes give, and how often (AUDIT_PRINT=1 prints the table);
//  - P-RARE: new kinds take their weight from the old ones: each surface biome's hostile night weight is what it was before (the old totals are listed below);
//  - the new creatures: spiders hit and leap, the spitting spider spits and slows, the balloon never hurts, nothing hurts a player who is not a target (creative: `dead`), the signature kinds run on the surface.
// Run: node tests/enemies295_audit.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {KINDS, CAVE_FALLBACK, DEEP_Y} from "../src/game/mobs.js";
import {BIOMES} from "../src/game/biomes.js";
import {BIOMES as DEEP_BIOMES} from "../src/game/deep/biomes/index.js";
import {worldBiomeAt} from "../src/game/deep/biomes/index.js";
import {CAVE_POOLS, ENEMY_KINDS} from "../src/game/enemies/index.js";
import {NEST} from "../src/game/enemies/caves.js";
import {CREWS} from "../src/game/deep/biomes/crews.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {ZOMBIE_MIX} from "../src/game/plague/rules.js";
import {createTerrain} from "../src/game/terrain.js";
import {channelsOf, shares, rarityWord, foundLines, expectedShares, elsewhereOf, ELSEWHERE} from "../src/game/enemies/audit.js";
import {blend, SIGNATURES, CAVE_SIGNATURES, BALLOON_BIOMES} from "../src/game/enemies/signatures.js";
import {BIOME_DANGER, HOME_RADIUS} from "../src/game/bestiary/zones.js";
import {WALKERS, BALLOON} from "../src/game/enemies/surface.js";
import {foundOf} from "../src/game/enemies/found.js";
import {scenario} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const SRC = new URL("../src/game/", import.meta.url).pathname;

/* ---------- unit checks of the pure helpers ---------- */
check("blend keeps the total of the rows it scales", near(blend([["zombie", 6], ["firefly", 2]], [["jumping_spider", 0.25]], k => k === "zombie").filter(([k]) => k !== "firefly").reduce((s, [, w]) => s + w, 0), 6));
check("blend: a kind already in the row gets the share added", JSON.stringify(blend([["a", 3], ["b", 1]], [["a", 0.25]])) === JSON.stringify([["a", 3 * 0.75 + 1], ["b", 0.75]]));
check("blend refuses shares that add to 1 or more", (() => { try { blend([["a", 1]], [["b", 1]]); return false; } catch { return true; } })());
check("shares add to 1", near(shares([["a", 1], ["b", 3], ["a", 2]]).reduce((s, [, p]) => s + p, 0), 1));
check("rarityWord bands", rarityWord(0.5) === "Common" && rarityWord(0.1) === "Uncommon" && rarityWord(0.0099) === "Rare");
check("foundLines names the best place first", foundLines([{channel: "night", where: "A", share: 0.05}, {channel: "night", where: "B", share: 0.4}])[0] === "Found at night in: B, A (Common)");

/* ---------- the tables, as the game has them ---------- */
const tables = {biomes: BIOMES, cavePools: CAVE_POOLS, fallback: CAVE_FALLBACK, deepBiomes: DEEP_BIOMES, nests: NEST.kinds, nestShare: NEST.share, crews: CREWS, habitats: Object.fromEntries(Object.entries(BESTIARY).map(([k, e]) => [k, e.def])), plague: ZOMBIE_MIX};
const channels = channelsOf(tables);
const hostile = Object.entries(KINDS).filter(([, d]) => d.hostile && !d.boss).map(([k]) => k);
const reached = hostile.filter(k => channels.has(k)), placed = hostile.filter(k => !channels.has(k) && elsewhereOf(k)), lost = hostile.filter(k => !channels.has(k) && !elsewhereOf(k));
console.log(`hostile non-boss kinds ${hostile.length}: ${reached.length} reached by a spawn row, ${placed.length} placed by hand (ELSEWHERE), ${lost.length} unreachable`);
check("FLOOR: every non-boss hostile kind is reachable somewhere", lost.length === 0, lost.join(" "));
const badFiles = Object.entries(ELSEWHERE).filter(([key, row]) => !fs.existsSync(SRC + row.file) || (!row.dynamic && !fs.readFileSync(SRC + row.file, "utf8").includes(key.replace("*", ""))));
check("every ELSEWHERE file exists and names its kind", badFiles.length === 0, badFiles.map(([k]) => k).join(" "));
const staleElsewhere = Object.keys(ELSEWHERE).filter(key => !key.endsWith("*") && channels.has(key));
check("no ELSEWHERE row for a kind a spawn row already reaches", staleElsewhere.length === 0, staleElsewhere.join(" "));
check("every spawn row names a kind that exists", [...channels.keys()].every(k => KINDS[k]), [...channels.keys()].filter(k => !KINDS[k]).join(" "));

/* ---------- P-RARE: the new kinds take weight, the total stays ---------- */
const OLD_HOSTILE_NIGHT = {bay: 3, flats: 6, woods: 6, needle: 6, frost: 6, mesa: 7, dunes: 6, bog: 6, hollow: 6, peaks: 7, savanna: 6, taiga: 6, bloom: 6, weald: 6, dell: 6, oasis: 3, sinkhole: 6, crater: 6, glade: 6, moonspore: 6}; // zombie and nightkite weights of biomes.js before enemies295
const hostileNight = b => b.night.filter(([k]) => ENEMY_KINDS[k]?.hostile).reduce((s, [, w]) => s + w, 0);
const drifted = BIOMES.filter(b => b && OLD_HOSTILE_NIGHT[b.key] !== undefined && !near(hostileNight(b), OLD_HOSTILE_NIGHT[b.key]));
check("P-RARE: every surface biome's hostile night weight is what it was", drifted.length === 0, drifted.map(b => `${b.key} ${hostileNight(b)}`).join(" "));
const OLD_POOL_TOTAL = {plain: 4, mine: 9, ice: 5, flooded: 5, mushroom: 9};
check("P-RARE: the cave pools keep their totals", Object.entries(OLD_POOL_TOTAL).every(([c, t]) => near(CAVE_POOLS[c].reduce((s, [, w]) => s + w, 0), t)), JSON.stringify(Object.fromEntries(Object.keys(OLD_POOL_TOTAL).map(c => [c, CAVE_POOLS[c].reduce((s, [, w]) => s + w, 0)]))));
check("every biome has a hostile kind besides the zombie (the signature), except the Ages and the sea-less shells", BIOMES.filter(b => b && SIGNATURES[b.key]).every(b => b.night.some(([k]) => k !== "zombie" && ENEMY_KINDS[k]?.hostile)));
const safeKeys = BIOMES.filter((b, id) => b && BIOME_DANGER[id] === 0).map(b => b.key); // Safe biomes (rating 0) get no hostile spawns at all (zones.js)
const without = Object.keys(OLD_HOSTILE_NIGHT).filter(k => !SIGNATURES[k] && !["mesa", "peaks", "moonspore"].includes(k) && !safeKeys.includes(k));
check("every biome that can have hostile spawns has a signature or already had one", without.length === 0, without.join(" "));
check("the Safe biomes are exactly bloom, dell, glade and crater (they get no signature)", safeKeys.sort().join() === "bloom,crater,dell,glade", safeKeys.join());
check("the balloon is in the fauna rows of the mushroom biomes", Object.keys(BALLOON_BIOMES).every(k => BIOMES.find(b => b?.key === k).fauna.some(([kind]) => kind === "spore_balloon")));

/* ---------- the measurement: 20 seeds, 2000 x 2000 blocks round spawn ---------- */
const SEEDS = 20, HALF = 1000, STEP = 40, BANDS = [20, -80, -200, -400], NEW_CAVE_SHARE = 0.65; // mobs.js: underground spawns below y 40; enemies/index.js NEW_CAVE_SHARE
const WIDE_HALF = 6000, WIDE_STEP = 200; // the whole region of a world: the cold biomes (frost shelf, taiga) lie beyond 1000 blocks of spawn
const surfaceCounts = new Map(), wideCounts = new Map(), caveCounts = new Map();
let samples = 0;
for (let seed = 1; seed <= SEEDS; seed++) { // the ground within HOME_RADIUS of spawn is Safe: no samples there

  const terrain = createTerrain(seed * 7919);
  for (let x = -HALF; x < HALF; x += STEP) for (let z = -HALF; z < HALF; z += STEP) {
    if (Math.hypot(x, z) < HOME_RADIUS) continue;
    const name = BIOMES[terrain.biomeAt(x, z)]?.name;
    if (name) surfaceCounts.set(name, (surfaceCounts.get(name) ?? 0) + 1);
    samples++;
  }
  for (let x = -WIDE_HALF; x < WIDE_HALF; x += WIDE_STEP) for (let z = -WIDE_HALF; z < WIDE_HALF; z += WIDE_STEP) {
    if (Math.hypot(x, z) < HOME_RADIUS) continue;
    const name = BIOMES[terrain.biomeAt(x, z)]?.name;
    if (name) wideCounts.set(name, (wideCounts.get(name) ?? 0) + 1);
  }
  for (const y of BANDS) for (let x = -HALF; x < HALF; x += STEP * 2) for (let z = -HALF; z < HALF; z += STEP * 2) {
    const w = worldBiomeAt(terrain, x, y, z), key = w ? w.biome.name : "(no biome)";
    caveCounts.set(key, (caveCounts.get(key) ?? 0) + 1);
  }
}
/** The danger zone gate (zones.js dangerAllows) at the biome's base rating: a hostile kind spawns where the rating is at least its `danger` (default 1). Rough regions and sites are not modelled. */
const gate = (where, kind) => (BIOME_DANGER[BIOMES.findIndex(b => b?.name === where)] ?? 0) >= (KINDS[kind].danger ?? 1);
const night = expectedShares(surfaceCounts, channels, "night", gate);
const stuck = BIOMES.filter(b => b && SIGNATURES[b.key]).flatMap(b => SIGNATURES[b.key].filter(([k]) => !gate(b.name, k)).map(([k]) => `${k} in ${b.key}`));
check("ZONES: every signature kind may spawn at the rating of its biome (no dead rows)", stuck.length === 0, stuck.join(", "));
const nightWide = expectedShares(wideCounts, channels, "night", gate);
const wideHostile = new Map([...nightWide].filter(([k]) => KINDS[k]?.hostile)), wideTotal = [...wideHostile.values()].reduce((s, p) => s + p, 0);
console.log(`surface night over ${WIDE_HALF * 2} x ${WIDE_HALF * 2} blocks: ${wideHostile.size} hostile kinds`);
check("MEASURE: over the whole region every signature kind of the surface shows (the cold ones only far from spawn)", Object.values(SIGNATURES).flat().every(([k]) => nightWide.get(k) > 0), Object.values(SIGNATURES).flat().filter(([k]) => !(nightWide.get(k) > 0)).join(" "));
const nightHostile = new Map([...night].filter(([k]) => KINDS[k]?.hostile));
const nightTotal = [...nightHostile.values()].reduce((s, p) => s + p, 0);
const zombieKin = new Set(ZOMBIE_MIX.map(([k]) => k));
const zombieShare = [...nightHostile].filter(([k]) => zombieKin.has(k)).reduce((s, [, p]) => s + p, 0) / nightTotal;
console.log(`surface night: ${nightHostile.size} hostile kinds over ${samples} samples on ${SEEDS} seeds; the zombie family is ${(zombieShare * 100).toFixed(0)}% of the hostile picks (it was about 95%)`);
check("MEASURE: the surface night shows at least 15 hostile kinds (it showed 9)", nightHostile.size >= 15, `${nightHostile.size}`);
check("MEASURE: the zombie family is at most 70% of the surface night hostiles", zombieShare <= 0.7, `${(zombieShare * 100).toFixed(0)}%`);
const NEW_SURFACE = ["jumping_spider", "spitting_spider", "wolf_spider", "hornet"];
check("MEASURE: every new surface kind is in the night table of a biome that exists on the seeds", NEW_SURFACE.every(k => night.get(k) > 0), NEW_SURFACE.map(k => `${k} ${((night.get(k) ?? 0) / nightTotal * 100).toFixed(1)}%`).join(" "));

/** Cave picks per attempt: a deep biome's own rows where there is one, else the plain pool (65%) or the old rows (35%), averaged over the bands. */
const caveShare = new Map();
const addCave = (kind, p) => caveShare.set(kind, (caveShare.get(kind) ?? 0) + p);
const caveTotal = [...caveCounts.values()].reduce((s, n) => s + n, 0);
for (const [name, n] of caveCounts) {
  const p = n / caveTotal, biome = DEEP_BIOMES.find(b => b.name === name);
  const own = biome && (biome.spawns ?? []).filter(r => !r[2]?.water && !r[2]?.lava).map(r => [r[0], r[1]]);
  if (own?.length) { for (const [k, s] of shares(own)) addCave(k, p * s); continue; }
  for (const [k, s] of shares(CAVE_POOLS.plain)) addCave(k, p * NEW_CAVE_SHARE * s);
  for (const [k, s] of shares(CAVE_FALLBACK.shallow)) addCave(k, p * (1 - NEW_CAVE_SHARE) * s);
}
const caveHostile = new Map([...caveShare].filter(([k]) => KINDS[k]?.hostile));
console.log(`caves: ${caveHostile.size} hostile kinds from deep biome rows and the plain pool (depth bands ${BANDS.join(", ")})`);
check("MEASURE: the cave spiders show in the plain caves", ["cave_spider", "spitting_spider", "giant_spider"].every(k => caveShare.get(k) > 0));
check("MEASURE: giant spiders stay rarer than cave spiders in the plain caves", CAVE_POOLS.plain.find(r => r[0] === "giant_spider")[1] < CAVE_POOLS.plain.find(r => r[0] === "cave_spider")[1]);

if (process.env.AUDIT_PRINT) {
  const pct = p => `${(p * 100).toFixed(2)}%`;
  console.log("\n## surface night (share of one hostile pick over the area)");
  for (const [k, p] of [...nightHostile].sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${pct(p / nightTotal)} |`);
  console.log("\n## surface night over the whole region (12000 x 12000, spawn ground excluded)");
  for (const [k, p] of [...wideHostile].sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${pct(p / wideTotal)} |`);
  console.log("\n## biome samples (2000 x 2000 / whole region)");
  for (const [name] of [...wideCounts].sort((a, b) => b[1] - a[1])) console.log(`| ${name} | ${surfaceCounts.get(name) ?? 0} | ${wideCounts.get(name)} |`);
  console.log("\n## caves (share of one cave pick over the area, all kinds)");
  for (const [k, p] of [...caveHostile].sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${pct(p)} |`);
  console.log("\n## kinds by channel");
  for (const k of hostile) console.log(`${k}: ${channels.has(k) ? [...new Set(channels.get(k).map(r => r.channel))].join("+") : "ELSEWHERE " + elsewhereOf(k)?.where}`);
}

/* ---------- the field guide shows it ---------- */
check("the guide says where a spider is found", foundOf("jumping_spider")[0]?.startsWith("Found at night in:") && foundOf("cave_spider")[0]?.startsWith("Found in:"), JSON.stringify(foundOf("jumping_spider")));
check("the guide says where a hand-placed kind is", foundOf("thread_spider")[0] === "Found only in: the Silk Warren", foundOf("thread_spider")[0]);
check("the guide says nothing for a sheep", foundOf("sheep").length === 0);

/* ---------- the creatures, in the contact arena (a night, a flat floor, the player at the origin) ---------- */
const SECONDS = 20, FROM = i => [0.6 + i * 0.5, -6];
const hitsBy = (r, kind) => r.hits.filter(h => h.tag === kind);
for (const kind of ["jumping_spider", "wolf_spider", "cave_spider"]) {
  const r = scenario(kind, {seconds: SECONDS, walker: false, from: FROM, count: KINDS[kind].herd ? 3 : 1});
  check(`${kind}: hurts a player who stands there`, hitsBy(r, kind).length > 0, `${r.hits.length} hits`);
  check(`${kind}: never overlaps the player`, r.clearance >= -1e-6, r.clearance.toFixed(2));
}
const spit = scenario("spitting_spider", {seconds: SECONDS, walker: false, from: FROM});
check("spitting spider: shoots silk balls (web_spit) from range", spit.shots.some(s => s.by === "spitting_spider" && s.kind === "web_spit"), `${spit.shots.length} shots`);
check("spitting spider: keeps off (no bite in 20 s while it can spit)", spit.minCentre > WALKERS.spitting_spider.spit.keep[0] - 2, spit.minCentre.toFixed(2));
check("the silk ball does little: damage 1 (slow does the rest)", WALKERS.spitting_spider.spit.damage <= 1);
check("jumping spider: pounces (a leap exists and the first hit is a leap or a bite)", WALKERS.jumping_spider.leap && hitsBy(scenario("jumping_spider", {seconds: SECONDS, walker: false, from: FROM}), "jumping_spider").length > 0);
const hornets = scenario("hornet", {seconds: SECONDS, walker: false, from: FROM, count: 4});
check("hornets sting a player who stands there", hitsBy(hornets, "hornet").length > 0, `${hornets.hits.length} hits`);
const balloon = scenario("spore_balloon", {seconds: SECONDS, walker: false, from: FROM});
check("spore balloon: pops into a point-blank spore ball that does no damage", balloon.shots.some(s => s.by === "spore_balloon" && s.kind === "spore") && balloon.hits.length === 0, `${balloon.shots.length} shots, ${balloon.hits.length} hits`);
check("spore balloon: not hostile, never lethal", !KINDS.spore_balloon.hostile && BALLOON.shot > 0);
for (const kind of ["jumping_spider", "wolf_spider", "cave_spider", "spitting_spider", "hornet", "spore_balloon"]) {
  const r = scenario(kind, {seconds: 5, walker: false, from: FROM, onStep: (t, foes, player) => { player.dead = true; }}); // a creative or spectator player: `dead` means not a target
  check(`${kind}: nothing hits a player who is not a target`, r.hits.length === 0 && r.shots.length === 0, `${r.hits.length} hits, ${r.shots.length} shots`);
}
/* every reused kind of the signature table runs on the surface for 10 s of a night without a thrown error */
const reused = [...new Set(Object.values(SIGNATURES).flat().map(([k]) => k))].filter(k => !NEW_SURFACE.includes(k));
for (const kind of reused) {
  let ok = true, err = "";
  try { scenario(kind, {seconds: 10, walker: true, from: FROM}); } catch (e) { ok = false; err = e.message; }
  check(`signature kind ${kind} runs on a flat floor`, ok, err);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all spawn audit checks passed");
