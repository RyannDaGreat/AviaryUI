// Summoning and spawn eggs without a browser (summon/): every creature, vehicle, aircraft, ship and boat has an egg and can be summoned by /summon (headless: a real creature manager, real
// vehicle, plane and ship builders, a box world), the egg ids sit at the end of the item list, the icons paint, formations, search, the spawn queue's time budget, teams.
// Usage: node apps/voxel/tests/spawn295.mjs [--update]   (exit code 1 when a check fails)
//   --update: appends the egg keys that are not yet in src/game/summon/egg_order.js to it (never reorders it); run it after a creature, vehicle, aircraft or ship kind is added.
import * as THREE from "three";
import fs from "fs";
import {fileURLToPath} from "url";
import "../src/game/summon/register.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {items, ITEM} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";
import {ID} from "../src/game/blocks.js";
import {VEHICLES} from "../src/game/vehicles/models.js";
import {buildVehicle} from "../src/game/vehicles/drive.js";
import {PLANES} from "../src/game/fleet/plane.js";
import {SHIPS} from "../src/game/fleet/ship.js";
import {Fleet} from "../src/game/fleet/runtime.js";
import {Boats} from "../src/game/boats/index.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {ENTRIES, ENTRY_BY_ID, buildEntries} from "../src/game/summon/entries.js";
import {EGG_ORDER} from "../src/game/summon/egg_order.js";
import {formationOffsets, rotate, FORMATIONS} from "../src/game/summon/formations.js";
import {findEntries, norm, editDistance} from "../src/game/summon/search.js";
import {SpawnQueue} from "../src/game/summon/queue.js";
import {Summoner} from "../src/game/summon/runtime.js";
import {registerSummonCommands, parseExtras, findEntry} from "../src/game/summon/commands.js";
import {CommandRegistry, CommandError} from "../src/game/commands.js";
import {glyphOf, sideView} from "../src/game/summon/icons.js";
import {TEAMS} from "../src/game/summon/teams.js";
import {standIn} from "../src/game/buddies/ai.js";
import {BUILDS} from "../src/game/light/workshop.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the list is the registries, and every entry has an egg ---------- */
const expected = Object.keys(KINDS).length + Object.keys(VEHICLES).filter(k => !VEHICLES[k].noEgg).length + Object.keys(PLANES).length + Object.keys(SHIPS).length + 1;
check("the summon list holds every creature, vehicle, aircraft, ship and the rowboat", ENTRIES.length === expected, `${ENTRIES.length} of ${expected}`);
check("all 340+ creature kinds are in it", Object.keys(KINDS).every(k => ENTRIES.some(e => e.category === "creature" && e.kind === k)) && Object.keys(KINDS).length >= 340, `${Object.keys(KINDS).length} creatures`);
for (const [category, registry] of [["vehicle", VEHICLES], ["aircraft", PLANES], ["ship", SHIPS]]) check(`every ${category} kind is in it`, Object.keys(registry).filter(k => !registry[k].noEgg).every(k => ENTRIES.some(e => e.category === category && e.kind === k)), Object.keys(registry).join(" "));
check("entry ids and egg keys are unique", new Set(ENTRIES.map(e => e.id)).size === ENTRIES.length && new Set(ENTRIES.map(e => e.key)).size === ENTRIES.length);
check("every entry has an egg item that names it", ENTRIES.every(e => items[ITEM[e.key]]?.spawnEgg === e.id), ENTRIES.filter(e => items[ITEM[e.key]]?.spawnEgg !== e.id).map(e => e.id).join(" "));
const eggIds = ENTRIES.map(e => ITEM[e.key]);
check("the eggs are in list order (late groups follow the other items: late_eggs.js), so each id is above the one before", eggIds.every((id, i) => i === 0 || id > eggIds[i - 1]), `first ${eggIds[0]}, items ${items.length}`);
check("every egg has a tooltip line and an icon hint", ENTRIES.every(e => items[ITEM[e.key]].desc.length > 20 && items[ITEM[e.key]].icon.kind === "spawn_egg"));
check("an id shared by two categories keeps the first and prefixes the second", buildEntries({creatures: {tank: {name: "A"}}, vehicles: {tank: {name: "B"}}, planes: {}, ships: {}}).map(e => e.id).join() === "tank,vehicle_tank,rowboat");

/* ---------- the order of the eggs never changes ---------- */
const ORDER_FILE = fileURLToPath(new URL("../src/game/summon/egg_order.js", import.meta.url)), keys = ENTRIES.map(e => e.key);
check("the recorded egg order is the start of the list, unchanged", EGG_ORDER.every((k, i) => keys[i] === k), EGG_ORDER.filter((k, i) => keys[i] !== k).slice(0, 5).join(" "));
check("every recorded egg key is still a kind of the registries (a removed kind would leave a hole)", EGG_ORDER.every(k => ENTRIES.some(e => e.key === k)));
if (process.argv.includes("--update")) {
  const lines = []; for (let i = 0; i < keys.length; i += 6) lines.push("  " + keys.slice(i, i + 6).map(k => JSON.stringify(k)).join(", ") + ",");
  fs.writeFileSync(ORDER_FILE, `/**\n * The order of the spawn eggs, as first recorded (summon/entries.js: saved item ids must never move). Appended to by \`node tests/spawn295.mjs --update\`; never reorder it by hand.\n */\nexport const EGG_ORDER = [\n${lines.join("\n")}\n];\n`);
  console.log(`egg_order.js now records ${keys.length} eggs (${keys.length - EGG_ORDER.length} added)`);
} else if (keys.length > EGG_ORDER.length) console.log(`note  ${keys.length - EGG_ORDER.length} eggs are not in egg_order.js yet: run node tests/spawn295.mjs --update, then node tests/registry_ids.mjs --update`);

/* ---------- icons ---------- */
{
  let bad = [];
  for (const e of ENTRIES) {
    const px = iconPixels(items[ITEM[e.key]], 32);
    let opaque = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 0) opaque++;
    if (opaque < 200) bad.push(e.id);
  }
  check("every egg icon paints (more than a speck of pixels)", bad.length === 0, bad.slice(0, 10).join(" "));
  const sig = id => Buffer.from(iconPixels(items[ITEM[id]], 16)).toString("base64");
  check("icons differ between kinds", new Set(["egg_zombie", "egg_cow", "egg_tank", "egg_fighter", "egg_gunboat", "egg_rowboat"].map(sig)).size === 6);
  check("an icon is the same every time (no random look)", sig("egg_zombie") === sig("egg_zombie") && sig("egg_sheep") === sig("egg_sheep"));
  check("glyph per kind", glyphOf("vehicle", "tank") === "tracked" && glyphOf("vehicle", "jeep") === "wheeled" && glyphOf("vehicle", "mech2") === "walker" && glyphOf("aircraft", "helicopter") === "heli" && glyphOf("aircraft", "glider") === "glider" && glyphOf("ship", "submarine") === "sub");
  check("sideView faces right and puts the head end on the right", sideView([{name: "b", parent: "root", size: [1, 1, 4], pivot: [0, 0, 0], offset: [0, 0.5, 0], hex: "#ff0000"}, {name: "h", parent: "root", size: [1, 1, 1], pivot: [0, 0, -2.5], offset: [0, 0.5, 0], hex: "#00ff00"}], 6)[3].at(-1)?.[1] === 255);
}

/* ---------- formations, search, queue, command words ---------- */
for (const name of FORMATIONS) for (const n of [1, 2, 7, 100]) {
  const o = formationOffsets(name, n, 10);
  let closest = Infinity;
  for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) closest = Math.min(closest, Math.hypot(o[i][0] - o[j][0], o[i][1] - o[j][1]));
  const floor = name === "scatter" ? 4 : 9.99; // a scatter is loose: spots at least 4 apart for a gap of 10
  check(`${name} of ${n}: ${n} spots, none closer than ${floor}`, o.length === n && closest >= floor, `closest ${closest === Infinity ? "n/a" : closest.toFixed(2)}`);
}
check("a wedge has its point first", formationOffsets("wedge", 5, 4)[0].join() === "0,0" && formationOffsets("wedge", 5, 4).slice(1).every(([, a]) => a < 0));
check("rotate: ahead is -z at yaw 0, and turning left by a quarter turn makes ahead -x", rotate([[0, 1]], 0)[0][1] === -1 && Math.abs(rotate([[0, 1]], Math.PI / 2)[0][0] + 1) < 1e-9);
check("a formation of 100 does not throw an unknown name", (() => { try { formationOffsets("blob", 3, 4); return false; } catch (e) { return /no formation "blob"/.test(e.message); } })());
for (const [query, ok] of [["tank", e => e[0].id === "tank"], ["tnak", e => e.some(x => x.id === "tank")], ["zmb", e => e[0].id === "zombie"], ["police", e => e[0].id === "police_car"]]) check(`search "${query}"`, ok(findEntries(ENTRIES, query)), findEntries(ENTRIES, query).slice(0, 4).map(e => e.id).join(" "));
check("search: empty query lists everything, nonsense lists nothing", findEntries(ENTRIES, "").length === ENTRIES.length && findEntries(ENTRIES, "qqqqzzzz").length === 0);
check("norm and editDistance", norm(" Police Car ") === "police_car" && editDistance("tnak", "tank", 2) === 1 && editDistance("abc", "abc", 2) === 0);
check("parseExtras reads count, formation and team in any order", JSON.stringify(parseExtras(["friendly", "20", "ring"])) === JSON.stringify({count: 20, formation: "ring", team: "friendly"}));
check("parseExtras rejects an unknown word and a second count", [["wat"], ["3", "4"]].every(w => { try { parseExtras(w); return false; } catch (e) { return e instanceof CommandError; } }));
check("findEntry: exact, by display name, by unique start", findEntry("tank").id === "tank" && findEntry("Police Car").id === "police_car" && findEntry("rowb").id === "rowboat");
{
  let t = 0; const ran = [];
  const q = new SpawnQueue(() => t);
  q.push(Array.from({length: 10}, (_, i) => () => { ran.push(i); t += 3; })); // each job costs 3 ms
  const first = q.step(4);
  check("the queue runs jobs until the budget is used (4 ms = 2 jobs of 3 ms)", first === 2 && ran.join() === "0,1" && q.length === 8);
  q.step(1e9);
  check("the rest runs in order later, and the queue is empty", ran.length === 10 && q.length === 0);
  const slow = new SpawnQueue(() => t); slow.push([() => { t += 50; }, () => {}]);
  check("a job slower than the budget still runs (one job per step at least)", slow.step(4) === 1 && slow.length === 1);
}

/* ---------- a box world and a game stub: summon every kind, headless ---------- */
class FlatWorld {
  constructor(water) { this.water = water; this.minY = -64; this.seed = "penguin"; }
  getBlock(x, y, z) {
    if (y < -8) return ID.stone;
    if (y < 0) return this.water ? ID.water_8 : ID.stone;
    return 0;
  }
  getLight() { return {sky: 15, block: 0}; }
  raycast(o, d) { return {x: Math.floor(o[0] + d[0] * AIM_T), y: -1, z: Math.floor(o[2] + d[2] * AIM_T), id: ID.stone, nx: 0, ny: 1, nz: 0, t: AIM_T}; } // the ground ten blocks along the ray
}
const AIM_T = 10;
function makeGame(water) {
  const world = new FlatWorld(water), log = {hits: []};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: (...a) => log.hits.push(a)});
  const assemblies = {list: [], add: a => { assemblies.list.push(a); return a; }};
  const game = {world, mobs, assemblies, renderer: {opaqueMaterial: new THREE.MeshBasicMaterial()}, particles: {add: () => {}, burst: () => {}}, said: [], say: t => game.said.push(t), sound: () => {}, playTime: 0,
    player: {body: {x: 0, y: 0, z: 0}, yaw: 0, eye: [0, 1.6, 0], dir: [0, 0, -1], mode: "creative"}, inventory: {selected: 0, takeOne: () => {}}};
  game.military = {vehicles: {spawn: (kind, centre, yaw, palette, key, state) => assemblies.add(buildVehicle(game, {kind, centre, yaw, palette, state}))}};
  game.fleet = {g: game, spawnFlyer: o => Fleet.prototype.spawnFlyer.call(game.fleet, o)};
  game.boats = {list: [], root: new THREE.Group(), spawn: spec => Boats.prototype.spawn.call(game.boats, spec)};
  game.summon = new Summoner(game);
  return game;
}
const land = makeGame(false), sea = makeGame(true);
const LAND_POINT = {x: 0, y: 0, z: 0, water: false}, SEA_POINT = {x: 0, y: -0.1, z: 0, water: true};
const countOf = (game, e) => e.category === "creature" ? game.mobs.list.filter(m => m.kind === e.kind).length
  : e.category === "boat" ? game.boats.list.length
  : game.assemblies.list.filter(a => (e.category === "vehicle" ? a.kind === e.kind : e.category === "aircraft" ? a.kind === "plane" && a.controller.type === e.kind : a.kind === "warship" && a.controller.type === e.kind)).length;
for (const e of ENTRIES) {
  const water = e.category === "ship" || e.category === "boat", game = water ? sea : land, before = countOf(game, e);
  let ok = true, detail = "";
  try {
    game.summon.summon(e, {count: 3, formation: "grid", team: "enemy", point: water ? SEA_POINT : LAND_POINT});
    game.summon.queue.step(1e9);
  } catch (err) { ok = false; detail = err.stack.split("\n").slice(0, 3).join(" | "); }
  const made = countOf(game, e) - before;
  if (!ok || made !== 3) { check(`summon ${e.id}`, false, `${ok ? `made ${made} of 3` : detail}`); }
}
check("every summoned kind was made three times (no kind failed above)", failed === 0, `${ENTRIES.length} kinds`);
check("a batch says so when it is done", land.said.length > 300 && /3 made/.test(land.said.at(-1)), land.said.at(-1));
{
  const tank = land.assemblies.list.filter(a => a.kind === "tank");
  const enemy = tank.at(-1), crewed = tank.some(a => a.controller.crew);
  check("enemy tanks have a crew at the controls", crewed);
  land.summon.summon(ENTRY_BY_ID.get("tank"), {count: 4, formation: "line", team: "friendly", point: LAND_POINT});
  land.summon.queue.step(1e9);
  const mine = land.assemblies.list.filter(a => a.kind === "tank").slice(-4);
  check("friendly tanks are empty", mine.length === 4 && mine.every(a => !a.controller.crew));
  check("an enemy plane flies as a raider; a friendly one is parked", land.assemblies.list.some(a => a.kind === "plane" && a.controller.team === "enemy" && a.controller.brain && !a.controller.landed));
  land.summon.summon(ENTRY_BY_ID.get("fighter"), {count: 1, point: LAND_POINT, team: "friendly"}); land.summon.queue.step(1e9);
  check("a friendly plane is parked, empty and landed", land.assemblies.list.filter(a => a.kind === "plane" && a.controller.team === "player").every(a => a.controller.landed && !a.controller.brain));
  sea.summon.summon(ENTRY_BY_ID.get("gunboat"), {count: 2, team: "friendly", point: SEA_POINT}); sea.summon.queue.step(1e9);
  check("friendly ships guard, enemy ones patrol", sea.assemblies.list.some(a => a.controller.team === "ally" && a.controller.brain.role === "guard") && sea.assemblies.list.some(a => a.controller.team === "enemy" && a.controller.brain.role === "patrol"));
}
{
  const g = makeGame(false), tankEntry = ENTRY_BY_ID.get("tank");
  let thrown = null;
  try { g.summon.summon(ENTRY_BY_ID.get("gunboat"), {point: LAND_POINT}); } catch (e) { thrown = e; }
  check("a ship on dry land says it needs water", thrown instanceof CommandError && /water/.test(thrown.message), thrown?.message);
  thrown = null; try { g.summon.summon(tankEntry, {count: 0, point: LAND_POINT}); } catch (e) { thrown = e; }
  check("a count of 0 is refused plainly", thrown instanceof CommandError && /whole number/.test(thrown.message));
  g.summon.summon(tankEntry, {count: 100, formation: "grid", team: "friendly", point: LAND_POINT});
  check("100 tanks are queued, none made yet, and the queue spends its budget per frame", g.assemblies.list.length === 0 && g.summon.queue.length === 100);
  let frames = 0; const t0 = performance.now(); let worst = 0;
  while (g.summon.queue.length) { const s = performance.now(); g.summon.update(1 / 60); worst = Math.max(worst, performance.now() - s); frames++; }
  const total = performance.now() - t0;
  console.log(`info  100 tanks: ${frames} frames, ${(total / 100).toFixed(2)} ms of CPU per tank (hull build, no render), worst frame ${worst.toFixed(1)} ms, total ${total.toFixed(0)} ms`);
  check("100 tanks all appear", g.assemblies.list.filter(a => a.kind === "tank").length === 100, `${frames} frames`);
  check("the tanks are apart (no two closer than their length)", (() => { const t = g.assemblies.list; let d = Infinity; for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) d = Math.min(d, Math.hypot(t[i].pos[0] - t[j].pos[0], t[i].pos[2] - t[j].pos[2])); return d >= 9; })());
}

/* ---------- the chat command ---------- */
{
  const g = makeGame(false), registry = new CommandRegistry();
  registerSummonCommands(registry);
  const out = registry.run("/summon zombie 5 ring", g);
  g.summon.queue.step(1e9);
  check("/summon zombie 5 ring makes 5 zombies", g.mobs.list.filter(m => m.kind === "zombie").length === 5, out.join(" "));
  check("/summon search lists matches", registry.run("/summon search tank", g)[1].startsWith("tank ("));
  check("/summon tab completes kinds, formations and teams", registry.complete("/summon zomb", g).options.includes("zombie") && registry.complete("/summon tank 3 ", g).options.includes("ring") && registry.complete("/summon tank ne", g).options.join() === "neutral");
  let thrown = null; try { registry.run("/summon tnak", g); } catch (e) { thrown = e; }
  check("a typo suggests the right kind", thrown instanceof CommandError && /tank/.test(thrown.message), thrown?.message);
  g.summon.summon(ENTRY_BY_ID.get("zombie"), {team: "friendly", point: LAND_POINT}); g.summon.queue.step(1e9);
  check("a friendly creature is marked", g.mobs.list.some(m => m.team === "friendly") && g.mobs.list.filter(m => m.team).length === 1);
}

/* ---------- teams ---------- */
{
  const g = makeGame(false), mobs = g.mobs, stand = m => mobs.hooks.stand(m);
  mobs.ctx = {player: {x: 50, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}};
  const friend = mobs.spawn("zombie", 0.5, 0, 0.5, {}), foe = mobs.spawn("zombie", 10.5, 0, 0.5, {});
  friend.team = "friendly";
  mobs.grid.rebuild(mobs.list); g.summon.teams.noteFriendly();
  check("a friendly zombie takes the nearest enemy zombie as its target", stand(friend)?.mob === foe);
  check("an enemy zombie goes for a friendly one nearer than the player", stand(foe)?.mob === friend);
  mobs.ctx = {player: {x: 2, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}};
  check("...but not when the player is nearer", stand(foe) === null);
  mobs.remove(foe); mobs.grid.rebuild(mobs.list);
  const idle = stand(friend);
  check("a friendly zombie with no enemy stands down (a dead, far target)", idle?.dead === true && Math.abs(idle.x - 0.5) > 1000);
  const calm = mobs.spawn("zombie", 3.5, 0, 0.5, {}); calm.team = "neutral";
  check("a neutral zombie stands down until it is hurt", stand(calm)?.dead === true);
  calm.health -= 1;
  check("...and then fights as usual", stand(calm) === null);
  const cow = mobs.spawn("cow", 5.5, 0, 0.5, {}); cow.team = "friendly";
  check("an animal is not changed by a team", stand(cow) === null);
  check("teams are enemy, friendly, neutral", TEAMS.join() === "enemy,friendly,neutral");
}
check("the Spawn Army demo build is registered", typeof BUILDS.spawn_army === "function");

console.log(failed ? `${failed} failed` : "spawn295: ok");
process.exit(failed ? 1 : 0);
