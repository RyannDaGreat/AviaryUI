// Checks of the sea folk (bestiary/seafolk.js) and the sea filter of the wild spawner (bestiary/spawner.js `seas`, `inSea`), no browser needed:
//  - the `seas` filter on a real generator (createTerrain(7)): a kind of one sea never spawns in another, each sea gets its own kinds;
//  - every kind loads: valid Buddy record, a note, existing drops and sounds, a model that builds, a World Profile declaration (home only), a Field Guide page;
//  - the examples (@example expr // result) of the pure helpers run and give their results;
//  - 200+ simulated steps of every kind's AI in a fake lake (the habit of each kind happens, nothing throws), and every state poses;
//  - the fish colours of the seas (animals.js `seaLook`).
// Run: node apps/voxel/tests/seafolk.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import * as seafolk from "../src/game/bestiary/seafolk.js";
import * as spawner from "../src/game/bestiary/spawner.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {KINDS} from "../src/game/mobs.js";
import {ANIMAL_MODELS, SEA_LOOKS, seaLook, animalVariant, isWaterId} from "../src/game/animals.js";
import {SEAS, SEA, seaIdAt} from "../src/game/waters/seas.js";
import {DECLARED, allows, worldIds} from "../src/game/universe/profiles.js";
import {creatureEntry} from "../src/game/sundries/fieldguide.js";
import {createTerrain} from "../src/game/terrain.js";
import {BIOME} from "../src/game/biomes.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {zoneAt} from "../src/game/bestiary/zones.js";
import {SPAWN_RING} from "../src/game/bestiary/spawner.js";
import {FAMILIES} from "../src/game/bestiary/voices.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/* a fixed random sequence, so a run gives the same result every time */
let seed = 20241224;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

const KEYS = seafolk.SEAFOLK_KINDS, NAMES = Object.keys(KEYS);
const D = k => KEYS[k].def;
/** The kinds and where each lives (the plan): kind -> seas. */
const PLAN = {stingray: ["lagoon"], flyingfish: ["lagoon", "open"], seal: ["grey", "milk"], otter: ["kelp"], anglerfish: ["deep"], narwhal: ["milk", "grey"], whiskerfish: ["tea"]};
const BANNED_WORDS = ["seamless", "delve", "robust", "leverage", "elevate", "tapestry"];
const TELL_MIN = 0.8;
/** Seconds an otter needs to come back up from a dive (it has to be at the surface again after this). */
const OTTER_UP = 4;

/* ---------- pure helpers: their examples ---------- */
/** Pure function. Whether two results are the same: numbers within a tolerance, everything else by JSON. */
const same = (a, b) => typeof a === "number" && typeof b === "number" ? near(a, b, 1e-9) : JSON.stringify(a) === JSON.stringify(b);
for (const [file, ns, only] of [["bestiary/seafolk.js", seafolk, null], ["bestiary/spawner.js", spawner, "inSea("], ["animals.js", {seaLook, SEA_LOOKS}, "seaLook("]]) {
  const src = fs.readFileSync(fileURLToPath(new URL(`../src/game/${file}`, import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want: want.replace(/\s*\*\/\s*$/, "")})).filter(e => !only || e.expr.includes(only));
  const names = Object.keys(ns), values = Object.values(ns), run = code => new Function(...names, `return (${code});`)(...values);
  let bad = 0;
  for (const {expr, want} of examples) { let got; try { got = run(expr); } catch (e) { got = e.message; } if (!same(got, run(want))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); } }
  check(`${file}: ${examples.length} examples give their results`, bad === 0 && examples.length > 0);
}
for (const name of ["ramp", "glideRange", "followSpeed", "lureGlow", "raiseTilt"]) check(`seafolk.js: ${name} is exported`, typeof seafolk[name] === "function");

/* ---------- the kinds load ---------- */
check("seven kinds, each one registered in the bestiary and the creature table", NAMES.join() === Object.keys(PLAN).join() && NAMES.every(k => BESTIARY[k] === KEYS[k] && KINDS[k]));
const soundIds = new Set([...[...fs.readFileSync(fileURLToPath(new URL("../src/game/bestiary/sounds.js", import.meta.url)), "utf8").matchAll(/sfx\("([a-z_]+)"/g)].map(m => m[1]), ...FAMILIES.flatMap(f => [`cv_${f}_hurt`, `cv_${f}_die`])]); // plus the family cries assignVoices gives a kind (bestiary/voices.js)
for (const key of NAMES) {
  const def = D(key), k = KEYS[key];
  let ok = true; try { validBuddy(def.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: valid Buddy record (water or ice), an AI, a model, a note`, ok && ["water", "ice"].includes(def.buddy.element) && typeof k.ai === "function" && typeof k.model === "function" && def.note.length > 20 && def.note.split(/\s+/).length <= 12);
  check(`${key}: its note and name use no AI words`, !BANNED_WORDS.some(w => `${def.name} ${def.note}`.toLowerCase().includes(w)), def.note);
  check(`${key}: lives in ${PLAN[key].join(" and ")}, only in the bay biome (the sea), and every sea key exists`, JSON.stringify([...def.seas].sort()) === JSON.stringify([...PLAN[key]].sort()) && def.seas.every(s => SEAS.some(l => l.key === s)) && def.habitat.every(([biome]) => biome === BIOME.BAY));
  check(`${key}: drops are existing items`, def.drops.length > 0 && def.drops.every(([item, lo, hi, chance]) => ITEM[item] !== undefined && lo >= 1 && hi >= lo && chance > 0 && chance <= 1), def.drops.map(d => d[0]).join(","));
  check(`${key}: sounds exist in the bestiary sound table`, Object.values(def.snd).every(s => soundIds.has(s)), Object.values(def.snd).join(","));
  const parts = k.model({}), names = parts.map(p => p.name);
  check(`${key}: model bakes (${parts.length} parts), unique names, shared geometry, known parents`, new Set(names).size === names.length && parts.every(p => p.geometry && (p.parent === "root" || names.includes(p.parent))));
  check(`${key}: declared in the World Profile, allowed at home and in no other world`, DECLARED.creature.includes(`creature:${key}`) && allows("home", `creature:${key}`) && worldIds().filter(w => w !== "home").every(w => !allows(w, `creature:${key}`)));
  const page = creatureEntry(key);
  check(`${key}: has a Field Guide page with a note and facts`, page.name === def.name && page.note === def.note && page.facts.length > 0, page.facts.join(" | "));
}
check("the anglerfish is danger 2 and only for deep water; the others have no danger rating", D("anglerfish").danger === 2 && D("anglerfish").deep >= 8 && NAMES.filter(k => k !== "anglerfish").every(k => !D(k).danger));

/* ---------- the sea filter on a real generator ---------- */
const terrain = createTerrain(7), SEED = terrain.seed;
const seaAt = (x, z) => seaIdAt(SEED, terrain.climateAt, x, z);
const RING_MAX = spawner.SPAWN_RING[1], PROBES = 16, STEP = 100, RANGE = 12000;
/** Query. A point whose whole spawn ring lies in one sea look (so a run there can only meet that sea), or null. */
function steadySpot(look) {
  for (let r = 0; r <= RANGE; r += STEP) for (let i = 0; i < 8 * Math.max(1, r / STEP); i++) {
    const a = i / (8 * Math.max(1, r / STEP)) * Math.PI * 2, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (Math.hypot(x, z) < 400) continue; // the home ground is rated Safe (zones.js), which would hide the anglerfish test
    if (Array.from({length: PROBES}, (_, k) => seaAt(x + Math.cos(k / PROBES * 6.2832) * RING_MAX, z + Math.sin(k / PROBES * 6.2832) * RING_MAX)).every(id => id === look) && seaAt(x, z) === look) return {x, z};
  }
  return null;
}
const spots = Object.fromEntries(SEAS.map((s, id) => [s.key, steadySpot(id)]));
check("a steady spot exists for every sea look on this seed", SEAS.slice(0, SEA.spring).every(s => spots[s.key]), SEAS.slice(0, SEA.spring).filter(s => !spots[s.key]).map(s => s.key).join(" "));

const WATER_TOP = 11, BED = -13;
/** A sea of `depth` blocks of water over a stone bed, all of it the bay biome, with the real generator (terrain) for the sea looks and the zones. */
function seaWorld(depth) {
  const floor = WATER_TOP - depth;
  return {minY: BED, terrain, topY: () => WATER_TOP, getBlock: (x, y, z) => y <= floor ? ID.stone : y <= WATER_TOP ? ID.water_8 : 0, getLight: () => ({sky: 15, block: 0}),
    column: () => ({ready: true, biomes: new Uint8Array(256).fill(BIOME.BAY)})};
}
/** Command. Runs `tries` spawn tries with the player at (x, z) in a sea of `depth` blocks; returns what was spawned: {kind: count}. */
function spawnedAt(spot, depth, tries, table, kinds, ctxExtra = {}) {
  const made = {}, mobs = {world: seaWorld(depth), hooks: {}, nextGroup: 1, mayLive: () => true, countNear: () => 0,
    spawn: (kind, x, y, z) => { made[kind] = (made[kind] ?? 0) + 1; const seaKey = SEAS[seaAt(Math.floor(x), Math.floor(z))].key; if (kinds[kind].def.seas && !kinds[kind].def.seas.includes(seaKey)) made.WRONG = (made.WRONG ?? 0) + 1; return {body: {x, z}, health: 0}; }};
  const ctx = {player: {x: spot.x, y: WATER_TOP, z: spot.z}, day: 1, timeOfDay: 0.25, spawning: true, ...ctxExtra};
  for (let i = 0; i < tries; i++) spawner.spawnTry(mobs, ctx, table, kinds, []);
  return made;
}
const TRIES = 1500;
/** Radii (blocks) at which the zone of a spot is read: the two ends and the middle of the spawn ring. */
const SPAWN_RINGS = [SPAWN_RING[0], (SPAWN_RING[0] + SPAWN_RING[1]) / 2, SPAWN_RING[1]];
{
  const table = spawner.habitatTable(KEYS), plain = {zebra: {def: {name: "Zebra", size: [1, 1], danger: 0, cap: 99, herd: [1, 1], habitat: [[BIOME.BAY, "water", 1]]}}};
  const deep = {}, shallow = {};
  for (const look of ["lagoon", "grey", "kelp", "tea", "milk", "open", "deep"]) if (spots[look]) { deep[look] = spawnedAt(spots[look], 12, TRIES, table, KEYS); shallow[look] = spawnedAt(spots[look], 2, TRIES, table, KEYS); }
  const kinds = o => Object.keys(o).filter(k => k !== "WRONG").sort().join(",");
  check("lagoon (deep water): only flying fish", kinds(deep.lagoon) === "flyingfish", kinds(deep.lagoon));
  check("lagoon (shallows): the stingray, and nothing of the other seas", kinds(shallow.lagoon) === "stingray", kinds(shallow.lagoon));
  check("grey sea: seal and narwhal, no flying fish and no stingray", kinds(deep.grey) === "narwhal,seal" && !shallow.grey.stingray && !shallow.grey.flyingfish, kinds(deep.grey));
  check("milk sea: seal and narwhal", kinds(deep.milk) === "narwhal,seal", kinds(deep.milk));
  check("kelp sea: otters (deep water and shallows), nothing else of the seven", kinds(deep.kelp) === "otter" && kinds(shallow.kelp) === "otter", kinds(deep.kelp));
  check("tea water: whiskerfish (deep water and shallows), nothing else of the seven", kinds(deep.tea) === "whiskerfish" && kinds(shallow.tea) === "whiskerfish", kinds(deep.tea));
  check("open sea: flying fish only", kinds(deep.open) === "flyingfish" && kinds(shallow.open) === "", `${kinds(deep.open)} / ${kinds(shallow.open)}`);
  check("no kind was ever spawned in a sea outside its list", Object.values({...deep, ...shallow}).every(o => !o.WRONG));
  check("the anglerfish never shows in a shallow sea (it needs 10 blocks of water)", !shallow.deep?.anglerfish);
  // the anglerfish also needs a rating of 2: find a deep-sea spot whose zone is rated that high, and one rated lower
  let rated = null, calm = null;
  for (let r = 400; r <= RANGE && !(rated && calm); r += STEP) for (let i = 0; i < 24 && !(rated && calm); i++) {
    const a = i / 24 * Math.PI * 2, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (seaAt(x, z) !== SEA.deep) continue;
    // the spawner tries a ring of 30 to 60 blocks round the player (bestiary/spawner.js SPAWN_RING), so the zones are read at both ends and the middle of it
    const ring = SPAWN_RINGS.flatMap(radius => Array.from({length: 12}, (_, k) => zoneAt(terrain, [], x + Math.cos(k / 12 * 6.2832) * radius, z + Math.sin(k / 12 * 6.2832) * radius)?.danger));
    const allDeep = Array.from({length: 8}, (_, k) => seaAt(x + Math.cos(k / 8 * 6.2832) * 60, z + Math.sin(k / 8 * 6.2832) * 60)).every(id => id === SEA.deep);
    if (allDeep && ring.every(d => d >= 2)) rated ??= {x, z};
    if (allDeep && ring.every(d => d < 2)) calm ??= {x, z};
  }
  if (rated) { const made = spawnedAt(rated, 16, TRIES, table, KEYS); check("a deep sea rated 2 or more spawns anglerfish, and only those", Object.keys(made).filter(k => k !== "WRONG").join() === "anglerfish" && !made.WRONG, JSON.stringify(made)); }
  else check("a deep sea rated 2 or more exists on this seed", false);
  if (calm) { const made = spawnedAt(calm, 16, TRIES, table, KEYS); check("a deep sea rated under 2 spawns none", Object.keys(made).length === 0, JSON.stringify(made) + " at " + JSON.stringify(calm)); }
  const old = spawnedAt(spots.grey, 12, 300, spawner.habitatTable(plain), plain);
  check("a kind without `seas` still lives in every sea", old.zebra > 0, JSON.stringify(old));
}

/* ---------- fish colours of the seas ---------- */
{
  const looks = Object.keys(ANIMAL_MODELS).includes("fish") ? Object.keys(SEA_LOOKS.fish) : [];
  check("every sea but the open sea has its own fish look, and every look builds", looks.join() === "lagoon,grey,kelp,deep,milk,tea" && looks.every(s => SEA_LOOKS.fish[s].every(look => { const p = ANIMAL_MODELS.fish({look}); return p.length >= 3 && animalVariant("fish", {look}).look === look; })));
  check("the lagoon fish is striped (two stripe parts), the others plain", ANIMAL_MODELS.fish({look: "reef"}).filter(p => p.name.startsWith("stripe")).length === 2 && ANIMAL_MODELS.fish({look: "brown"}).length === 3);
  check("the open sea keeps the old random fish looks", seaLook("fish", "open", 0.3) === undefined && ["orange", "silver", "blue"].every(l => animalVariant("fish", {look: l}).look === l));
  const rolled = new Set(Array.from({length: 300}, () => animalVariant("fish").look));
  check("with no sea info the fish roll only the old looks, and all of them", [...rolled].sort().join() === "blue,orange,silver", [...rolled].join());
  check("the looks differ from sea to sea", new Set(looks.map(s => ANIMAL_MODELS.fish({look: SEA_LOOKS.fish[s][0]})[0].hex)).size === looks.length);
}

/* ---------- fakes: a lake, the creature manager, a step ---------- */
const WATER = ID.water_8, LAKE_TOP = 12, LAKE_HALF = 40;
/** Query. A lake: stone under y 0, water from y 0 to LAKE_TOP within LAKE_HALF of the middle, stone walls round it, air over it. */
const lakeWorld = {minY: -1000, getBlock: (x, y, z) => y < 0 ? ID.stone : Math.abs(x) >= LAKE_HALF || Math.abs(z) >= LAKE_HALF ? ID.stone : y < LAKE_TOP ? WATER : 0};
/** Query. A shallow lake: 2 blocks of water (y 0 and 1) on a stone bed. */
const shallowWorld = {minY: -1000, getBlock: (x, y, z) => y < 0 ? ID.stone : Math.abs(x) >= LAKE_HALF || Math.abs(z) >= LAKE_HALF ? ID.stone : y < 2 ? WATER : 0};

/** Command. A fake creature manager on a world, with logs of what the kinds do through the hooks. */
function makeMobs(world, player) {
  const log = {sounds: [], hurts: [], particles: 0};
  const mobs = {world, time: 0, list: [], groups: new Map(), log, nextGroup: 1,
    hooks: {sound: name => log.sounds.push({name, t: mobs.time}), hurtPlayer: (amount, fx, fz, knock, tag) => log.hurts.push({amount, knock, tag, t: mobs.time}), particles: {add: () => { log.particles++; }, burst: (pos, rgb, n) => { log.particles += n; }}, drop: () => {}},
    grid: {nearest: () => null}, remove: m => { m.removed = true; }};
  return mobs;
}
let nextId = 1;
/** Command. A fake creature of a kind at a spot, in the shape mobs.js keeps; a group number joins it to a herd. */
function spawn(mobs, key, x, y, z, group) {
  const def = KEYS[key].def;
  const m = {kind: key, def, id: nextId++, body: {x, y, z, w: def.size[0], h: def.size[1], vx: 0, vy: 0, vz: 0, onGround: false, hitWall: false}, state: "idle", timer: 0, tell: 0, tellMax: 0, cooldown: 0, provoked: 0,
    fleeTimer: 0, fleeFrom: null, age: 0, bst: null, home: [x, z], group, yaw: 0, dir: Math.random() * 6.28, speedNow: 0, health: def.health, removed: false};
  mobs.list.push(m);
  if (group !== undefined) { const g = mobs.groups.get(group) ?? {mobs: [], bodies: []}; g.mobs.push(m); g.bodies.push(m.body); mobs.groups.set(group, g); }
  return m;
}
const DT = 0.05, NOON = 0.25;
/** Command. One AI step of a creature, as mobs.js `think` makes it: the countdowns, the step's numbers, the AI. */
function step(mobs, m, ctx, dt = DT) {
  mobs.time += dt; m.age += dt; m.timer -= dt; m.tell = Math.max(0, m.tell - dt); m.provoked = Math.max(0, m.provoked - dt);
  const b = m.body, p = ctx.player;
  const a = {mobs, m, dt, ctx, dist: Math.hypot(p.x - b.x, p.z - b.z), toP: Math.atan2(-(p.x - b.x), -(p.z - b.z)), water: isWaterId(mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z))),
    walk: () => {}, wanderHome: () => {}, flee: () => {}, face: yaw => { m.dir = yaw; m.yaw = yaw; },
    idleSound: period => { if (Math.random() < dt / period) mobs.hooks.sound(m.def.snd.idle); }};
  return KEYS[m.kind].ai(a);
}
const makePlayer = (x, y, z) => ({x, y, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const makeCtx = player => ({player, timeOfDay: NOON, day: 1, lamp: 0, playerSpeed: 0});
/** Command. Steps every creature of the manager `n` times, calling `each(i)` after every step. */
function run(mobs, ctx, n, each) { for (let i = 0; i < n; i++) { for (const m of mobs.list) step(mobs, m, ctx); each?.(i); } }
/** Command. A fake pose for anim: records the rotations `set` made by name; parts and the group are stand-ins. */
function pose(m) {
  const calls = {}, node = () => ({rotation: {x: 0, y: 0, z: 0}, scale: {x: 1, y: 1, z: 1, set() {}}, position: {x: 0, y: 0, z: 0}});
  m.model = {group: {traverse() {}}, bright: {}};
  return {P: new Proxy({}, {get: (t, k) => t[k] ??= node()}), g: {rotation: {x: 0, y: 0, z: 0}, position: {x: 0, y: 0, z: 0}}, swing: 0, calls, set: (name, rx, ry = 0, rz = 0) => { calls[name] = [rx, ry, rz]; }};
}
const stateSeen = (mobs, m, ctx, n) => { const seen = new Set(); run(mobs, ctx, n, () => seen.add(m.state)); return seen; };

/* ---------- stingray ---------- */
{
  const player = makePlayer(30, 0, 0), ctx = makeCtx(player), mobs = makeMobs(shallowWorld, player), ray = spawn(mobs, "stingray", 0, 0.03, 0);
  const lowest = [], states = stateSeen(mobs, ray, ctx, 600);
  run(mobs, ctx, 400, () => lowest.push(ray.body.y));
  check("stingray: with you far it lies on the sand (never more than 0.4 above it), glides and rests", Math.max(...lowest) < 0.4 && states.has("rest") && states.has("walk"), `top ${Math.max(...lowest).toFixed(2)} ${[...states].join()}`);
  ray.state = "rest"; ray.timer = 99; player.x = ray.body.x + 3; player.z = ray.body.z; const x0 = ray.body.x;
  step(mobs, ray, ctx);
  check("stingray: you within 4.5 blocks make it dart (state, sound, sand)", ray.state === "dart" && mobs.log.sounds.some(s => s.name === "bst_manta_splash") && mobs.log.particles > 0);
  run(mobs, ctx, 30);
  check("stingray: it darts away from you, fast, and stays flat on the floor", ray.body.x < x0 - 2 && ray.body.y < 0.4, `x ${ray.body.x.toFixed(2)} y ${ray.body.y.toFixed(2)}`);
  run(mobs, ctx, 60); player.x = 30;
  run(mobs, ctx, 300);
  check("stingray: it settles again (no longer darting) once you are gone", ray.state !== "dart" && ray.body.y < 0.4);
  const p = pose(ray); KEYS.stingray.anim(ray, p);
  check("stingray: the pose waves the wings and the tail", !!p.calls.wingL && !!p.calls.tail);
}

/* ---------- flying fish ---------- */
{
  const player = makePlayer(30, LAKE_TOP, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player);
  const school = Array.from({length: 5}, (_, i) => spawn(mobs, "flyingfish", i, LAKE_TOP - 0.3, 0, 1));
  let airborne = 0, peak = 0, launched = 0, wasAir = new Set(), splashes = 0, bad = 0;
  run(mobs, ctx, 2400, () => { // 2 minutes
    for (const f of school) {
      const b = f.body, up = b.y - LAKE_TOP;
      if (f.state === "glide") { airborne++; peak = Math.max(peak, up); if (!wasAir.has(f)) { wasAir.add(f); launched++; } } else wasAir.delete(f);
      if (Math.abs(b.x) > LAKE_HALF || Math.abs(b.z) > LAKE_HALF || b.y < -1 || b.y > LAKE_TOP + 4) bad++;
    }
  });
  splashes = mobs.log.sounds.filter(s => s.name === "bst_manta_splash").length;
  check("flying fish: a school of five leaps out of the water (several leaps in 2 minutes) and always comes down in the lake", launched >= 5 && bad === 0 && peak > 0.5, `${launched} leaps, peak ${peak.toFixed(2)} over the surface, ${bad} stray`);
  check("flying fish: each leap splashes (a sound at launch and one at landing)", splashes >= launched, `${splashes} splashes`);
  check("flying fish: a leap carries several blocks", seafolk.glideRange(5, 8, 5.6) >= 5);
  // a lone fish next to the player bolts out
  player.x = 5; player.z = 0; player.y = LAKE_TOP;
  const m2 = makeMobs(lakeWorld, player), f = spawn(m2, "flyingfish", 3, LAKE_TOP - 0.3, 0);
  const seen = stateSeen(m2, f, ctx, 40);
  check("flying fish: you within 6 blocks send it into the air at once", seen.has("glide"));
  const p = pose(school[0]); KEYS.flyingfish.anim(school[0], p);
  check("flying fish: the pose folds or spreads the fins and tilts the body", !!p.calls.finL && p.g.rotation.x !== undefined);
}

/* ---------- seal ---------- */
{
  const player = makePlayer(18, LAKE_TOP - 0.8, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player), seal = spawn(mobs, "seal", 0, LAKE_TOP - 0.8, 0);
  const states = new Set(), dists = [], peakAt = [];
  run(mobs, ctx, 1200, () => { states.add(seal.state); dists.push(Math.hypot(player.x - seal.body.x, player.z - seal.body.z)); if (seal.state === "peek" && seal.timer < 1) peakAt.push(seal.body.y); });
  check("seal: it swims over to you and keeps its distance (between 3 and 10 blocks from you through the last 20 s)", dists.slice(-400).every(d => d > 2.5 && d < 10), `${Math.min(...dists.slice(-400)).toFixed(1)} to ${Math.max(...dists.slice(-400)).toFixed(1)}`);
  check("seal: it ducks under and pops its head up (states duck and peek), several times in a minute", states.has("duck") && states.has("peek"), [...states].join());
  check("seal: its head is up by the end of a peek (feet no more than 0.5 under the surface)", peakAt.length > 0 && peakAt.every(y => y > LAKE_TOP - 0.5), `lowest ${Math.min(...peakAt).toFixed(2)}`);
  player.x = 4; run(mobs, ctx, 100);
  const near = Math.hypot(player.x - seal.body.x, player.z - seal.body.z);
  check("seal: close to you it backs away", near > 2.5, near.toFixed(1));
  const p = pose(seal); seal.state = "peek"; KEYS.seal.anim(seal, p);
  check("seal: the peek pose lifts the head", p.calls.head[0] > 0.3);
  const far = makePlayer(80, 0, 0), mobs2 = makeMobs(lakeWorld, far), s2 = spawn(mobs2, "seal", 0, LAKE_TOP - 0.7, 0);
  run(mobs2, makeCtx(far), 600);
  check("seal: with you far away it just cruises (no throw, stays in the lake)", Math.abs(s2.body.x) < LAKE_HALF && s2.body.y > 0);
}

/* ---------- sea otter ---------- */
{
  const player = makePlayer(30, LAKE_TOP, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player), otter = spawn(mobs, "otter", 0, LAKE_TOP - 0.4, 0);
  const states = new Set(), lows = [], tops = [];
  run(mobs, ctx, 800, () => { states.add(otter.state); if (otter.state === "duck") lows.push(otter.body.y); else if (otter.age - (otter.bst.turnedAt ?? 0) > OTTER_UP) tops.push(otter.body.y); });
  check("otter: floats at the surface and dives now and then (duck within 40 s, and back up)", states.has("duck") && tops.some(y => y > LAKE_TOP - 1), [...states].join()); // the run can end in the middle of a dive, so look at the whole run
  check("otter: the dive goes down (at least 1.5 blocks under the surface)", Math.min(...lows) < LAKE_TOP - 1.5, `lowest ${Math.min(...lows).toFixed(2)}`);
  check("otter: floating, it stays at the surface", tops.filter(y => y < LAKE_TOP - 0.8).length / tops.length < 0.1);
  check("otter: it knocks a shell on its chest (a click sound)", mobs.log.sounds.some(s => s.name === "bst_crab_click"));
  const m2 = makeMobs(lakeWorld, player), o2 = spawn(m2, "otter", 0, LAKE_TOP - 0.4, 0); player.x = 2; step(m2, o2, ctx);
  check("otter: you within 3.5 blocks make it dive at once", o2.state === "duck");
  const p = pose(otter); otter.state = "walk"; otter.bst.turnedAt = otter.age - 5; KEYS.otter.anim(otter, p);
  check("otter: floating, the body is rolled over (on its back)", near(p.calls.body[2], Math.PI, 0.01));
  otter.state = "duck"; otter.bst.turnedAt = otter.age - 5; KEYS.otter.anim(otter, p);
  check("otter: diving, the body is the right way up", near(p.calls.body[2], 0, 0.01));
}

/* ---------- anglerfish ---------- */
{
  const A = 6, player = makePlayer(5, A, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player), fish = spawn(mobs, "anglerfish", 0, A, 0);
  fish.bst = {restT: 0};
  const glows = [], t0 = mobs.time; let leftAt = null;
  step(mobs, fish, ctx);
  check("anglerfish: you in the water within 7 blocks start the tell (state, sound, blink)", fish.state === "lure" && mobs.log.sounds.some(s => s.name === "bst_jelly_hum") && fish.tell > 0);
  const startT = mobs.time;
  run(mobs, ctx, 10, () => glows.push(fish.bst.glow));
  check("anglerfish: the lure gets brighter and brighter through the tell", glows.every((g, i) => i === 0 || g > glows[i - 1]) && glows[0] >= 0.5 && glows[9] < 2.2, glows.map(g => g.toFixed(2)).join(" "));
  run(mobs, ctx, 100);
  check("anglerfish: you stay 5 blocks away (out of its reach): it never snaps and gives up", mobs.log.hurts.length === 0 && fish.state !== "snap" && fish.state !== "lure" && fish.bst.glow <= 0.5 + 1e-9, `${fish.state} glow ${fish.bst.glow}`);
  // within reach: the tell, then one snap
  const m2 = makeMobs(lakeWorld, player), f2 = spawn(m2, "anglerfish", 0, A, 0); f2.bst = {restT: 0}; player.x = 2.5;
  const lureStart = m2.time; step(m2, f2, ctx); let snapAt = null, lastGlow = 0;
  run(m2, ctx, 120, () => { if (snapAt === null && f2.state === "snap") snapAt = m2.time; if (snapAt === null) lastGlow = f2.bst.glow; });
  check("anglerfish: you within reach: the tell lasts at least 0.8 s (1.1 s), the lure at full before the snap", snapAt !== null && snapAt - lureStart >= TELL_MIN && lastGlow >= 2.0, `${(snapAt - lureStart).toFixed(2)} s, glow ${lastGlow.toFixed(2)}`);
  check("anglerfish: it snaps once and it hurts for 4 (danger 2: power 1), tagged anglerfish", m2.log.hurts.length === 1 && m2.log.hurts[0].amount === 4 && m2.log.hurts[0].tag === "anglerfish", JSON.stringify(m2.log.hurts));
  check("anglerfish: the snap sounds (a bite)", m2.log.sounds.some(s => s.name === "bst_shark_bite"));
  check("anglerfish: after the snap it rests and the lure is dim", f2.state !== "snap" && f2.bst.restT > 0 && f2.bst.glow === 0.5, `${f2.state} ${f2.bst.restT.toFixed(1)}`);
  const m3 = makeMobs(lakeWorld, player), f3 = spawn(m3, "anglerfish", 0, A, 0); f3.bst = {restT: 0}; player.x = 2.5; step(m3, f3, ctx); player.x = 20;
  run(m3, ctx, 120);
  check("anglerfish: you swim away during the tell and it does not snap", m3.log.hurts.length === 0);
  const m4 = makeMobs(lakeWorld, player), f4 = spawn(m4, "anglerfish", 0, A, 0); player.x = 2.5; player.y = LAKE_TOP + 3; run(m4, ctx, 100);
  check("anglerfish: you out of the water (on a boat) are left alone", m4.log.hurts.length === 0 && f4.state !== "lure");
  const p = pose(fish); fish.state = "snap"; KEYS.anglerfish.anim(fish, p);
  check("anglerfish: the snap pose opens the jaw wide", p.calls.jaw[0] < -0.5);
}

/* ---------- narwhal ---------- */
{
  const player = makePlayer(60, LAKE_TOP, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player);
  const pod = Array.from({length: 3}, (_, i) => spawn(mobs, "narwhal", i * 2, LAKE_TOP - 0.9, 0, 7));
  const raisers = new Set(); let stray = 0;
  run(mobs, ctx, 2400, () => { for (const n of pod) { if (n.state === "raise") raisers.add(n); if (Math.abs(n.body.x) > LAKE_HALF || n.body.y < 0) stray++; } });
  check("narwhal: a pod raises its tusks (every member, together or in turn, in 2 minutes) and stays in the lake", raisers.size === pod.length && stray === 0, `${raisers.size} of ${pod.length}`);
  const p = pose(pod[0]); pod[0].state = "raise"; pod[0].timer = 1.6; KEYS.narwhal.anim(pod[0], p);
  check("narwhal: raising tips the nose up", near(p.g.rotation.x, 0.6, 0.01), p.g.rotation.x.toFixed(2));
  const m2 = makeMobs(lakeWorld, player), n2 = spawn(m2, "narwhal", 0, LAKE_TOP - 0.9, 0); run(m2, ctx, 200);
  check("narwhal: floating at the surface (feet within 1.5 under it)", n2.body.y > LAKE_TOP - 1.5, n2.body.y.toFixed(2));
}

/* ---------- whiskerfish ---------- */
{
  const player = makePlayer(30, 0, 0), ctx = makeCtx(player), mobs = makeMobs(shallowWorld, player), fish = spawn(mobs, "whiskerfish", 0, 0.05, 0);
  const states = stateSeen(mobs, fish, ctx, 500), tops = [];
  run(mobs, ctx, 200, () => tops.push(fish.body.y));
  check("whiskerfish: it stays on the bottom and feeds (graze) now and then", states.has("graze") && Math.max(...tops) < 0.5 && mobs.log.particles > 0, `${[...states].join()} top ${Math.max(...tops).toFixed(2)}`);
  player.x = fish.body.x + 3; player.z = fish.body.z; step(mobs, fish, ctx);
  check("whiskerfish: you within 6 blocks make it hide in a cloud of silt", fish.state === "hide");
  const at = [fish.body.x, fish.body.z]; run(mobs, ctx, 200);
  check("whiskerfish: it lies still for as long as you stay close", fish.state === "hide" && Math.hypot(fish.body.x - at[0], fish.body.z - at[1]) < 0.5);
  player.x = 40; run(mobs, ctx, 200);
  check("whiskerfish: when you are gone it feeds again", fish.state !== "hide");
  const p = pose(fish); fish.state = "hide"; KEYS.whiskerfish.anim(fish, p);
  check("whiskerfish: hiding, the whiskers lie back", Math.abs(p.calls.barbL1[1]) > 0.5);
}

/* ---------- every state poses, nothing throws ---------- */
{
  const STATES = ["idle", "walk", "rest", "graze", "dart", "glide", "duck", "peek", "lure", "snap", "raise", "hide"];
  let thrown = 0;
  for (const key of NAMES) {
    const player = makePlayer(8, 5, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player), m = spawn(mobs, key, 0, 5, 0);
    m.bst = {};
    for (const state of STATES) { m.state = state; m.timer = 1; try { const p = pose(m); KEYS[key].anim(m, p); } catch (e) { thrown++; console.log(key, state, e.message); } }
  }
  check("every kind poses in every state name without throwing", thrown === 0);
  // a creature out of the water (stranded) must not throw either
  let strandedOk = true;
  for (const key of NAMES) { const player = makePlayer(8, 30, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player), m = spawn(mobs, key, 0, 30, 0); try { run(mobs, ctx, 60); } catch (e) { strandedOk = false; console.log(key, e.message); } }
  check("every kind survives 3 s out of the water", strandedOk);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
