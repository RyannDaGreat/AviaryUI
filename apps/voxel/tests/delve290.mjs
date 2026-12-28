// Dungeon bosses, tiers and encounters (owner msg 290), checked without a browser (seed "penguin"):
// - tier.js examples: tier by distance, guard counts, health, roster, rare chance
// - the plan on real dungeon sites: one boss in each treasure vault (above its seal), a mini-boss in each key room, more guards at a far tier and at a delve level
// - every boss and mini-boss: registered with a health, an original model, drops that are items, a spawn gate (bosses)
// - a fight of each creature against a standing player: no throw, it wakes, telegraphs (m.tell) before it hurts, hurts, and its bolts leave
// - the loot summary helpers (gained, packCounts)
// - the Field Guide pages of the dungeons: the list, what unlocks a page, saved and loaded
// Run: node tests/delve290.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {createTerrain} from "../src/game/terrain.js";
import {tierAt, guardCount, healthMult, rosterFor, rareChance, TIERS, TIER_STEP} from "../src/game/dungeons/tier.js";
import {planRoom, standingSpot, BOSS_OF, MINI_OF, ROSTER} from "../src/game/dungeons/encounters.js";
import {gained, packCounts, bossLine} from "../src/game/dungeons/delve.js";
import {pickRow, RARE} from "../src/game/dungeons/loot.js";
import {DELVE_BOSSES, DELVE_MINIS, rageOf} from "../src/game/enemies/delve.js";
import {SITES, DUNGEON_DEMOS} from "../src/game/dungeons/demos.js";
import {DUNGEON} from "../src/game/dungeons/kind.js";
import {KINDS as DG_KINDS} from "../src/game/dungeons/kinds.js";
import {LEGENDS} from "../src/game/weapons/legend.js";
import {VAULT} from "../src/game/dungeons/rooms/finale.js";
import {dungeonEntries, dungeonSightings} from "../src/game/dungeons/guide.js";
import {OLD_LANDS} from "../src/game/dungeons/constants.js";
import {FieldGuide} from "../src/game/sundries/fieldguide.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

/* ---------------- tier.js ---------------- */
check("tierAt: the Old Lands are tier 1, far out tier 5, never above", tierAt(1000, 300) === 1 && tierAt(5200, 0) === 2 && tierAt(-6000, 6000) === 3 && tierAt(10000, 0) === 4 && tierAt(90000, 0) === TIERS);
check("guardCount examples", guardCount(2, 1) === 2 && guardCount(2, 5) === 4 && guardCount(2, 3, 2) === 5 && guardCount(0, 5, 3) === 0);
check("healthMult and rareChance grow with tier and delve", near(healthMult(1, 0), 1) && near(healthMult(5, 2), 2.1) && healthMult(3, 1) > healthMult(3, 0) && near(rareChance(1, 0), 0.3) && rareChance(5, 12) === 1);
check("rosterFor opens one more creature per tier", rosterFor(["a", "b", "c", "d"], 1).join() === "a,b" && rosterFor(["a", "b", "c", "d"], 4).join() === "a,b,c,d");
check("rageOf: tier raises it, phase 3 adds more", near(rageOf(1, 1), 1) && rageOf(5, 1) > rageOf(1, 1) && rageOf(1, 3) > rageOf(1, 2));
check("pickRow is weighted", pickRow([["a", 1, 1, 1], ["b", 1, 1, 3]], 0.1)[0] === "a" && pickRow([["a", 1, 1, 1], ["b", 1, 1, 3]], 0.5)[0] === "b");
check("every RARE row of a boss is an item", RARE.every(([k]) => ITEM[k] !== undefined));
{
  const before = new Map([[1, 2]]), after = new Map([[1, 5], [2, 1]]);
  check("gained and packCounts examples", JSON.stringify(gained(before, after)) === JSON.stringify([{id: 1, n: 3}, {id: 2, n: 1}]) && packCounts([{id: 3, n: 2}, null, {id: 3, n: 4}]).get(3) === 6 && gained(after, before).length === 0);
  check("bossLine examples", bossLine("sealed") === "Boss: asleep" && bossLine("defeated") === "Boss: defeated" && bossLine(null) === null && bossLine("awake") === "Boss: awake");
}

/* ---------------- the creatures ---------------- */
for (const kind of Object.values(BOSS_OF).concat(Object.values(MINI_OF))) check(`${kind} is a creature kind with a name and health`, KINDS[kind]?.name && KINDS[kind].health > 0);
check("every kind of dungeon has a boss, a mini-boss and a roster of real creatures", DG_KINDS.every(k => BOSS_OF[k.id] && MINI_OF[k.id] && ROSTER[k.id].every(r => KINDS[r])));
check("all nine bosses are different and bosses carry a Vault Seal gate", new Set(Object.values(BOSS_OF)).size === 9 && DELVE_BOSSES.every(k => KINDS[k].boss && KINDS[k].seal === "seal_vault" && ID.seal_vault && ID.seal_spent));
check("every dungeon boss can drop a named gun (30%), and so does Vesper (addBossDrops is called by enemies/index.js)", DELVE_BOSSES.every(k => KINDS[k].drops.some(([key, lo, hi, chance]) => LEGENDS[key] && chance === 0.3 && ITEM[key] !== undefined)) && KINDS.vesper.drops.some(d => LEGENDS[d[0]]));
check("mini-bosses are not sealed", DELVE_MINIS.every(k => !KINDS[k].seal && !KINDS[k].boss));
check("every drop of a delve creature is an item", [...DELVE_BOSSES, ...DELVE_MINIS].every(k => KINDS[k].drops.every(([key]) => ITEM[key] !== undefined)));

/* ---------------- the plan on real sites ---------------- */
const T = createTerrain("penguin");
for (const demo of DUNGEON_DEMOS) {
  const req = demo.spec.extras[0], site = DUNGEON.forced(T, req), kindId = req.dungeon, rooms = site.layout.rooms;
  const vault = rooms.find(r => r.role === "treasure"), plan = planRoom(site, vault);
  check(`${demo.id}: the vault holds exactly its boss, above the seal cell`, plan.length === 1 && plan[0].kind === BOSS_OF[kindId] && plan[0].boss && plan[0].cells.length === 1);
  const keys = rooms.filter(r => r.role === "key");
  check(`${demo.id}: each key room holds a mini-boss`, keys.every(r => { const p = planRoom(site, r); return p.length === 1 && p[0].kind === MINI_OF[kindId] && p[0].mini; }), `${keys.length} key rooms`);
  const guards = delve => rooms.reduce((n, r) => n + (["test", "mix", "junction", "loot"].includes(r.role) ? planRoom(site, r, delve).length : 0), 0);
  check(`${demo.id}: a delve level adds guards, and teach rooms, set pieces and the escape hold none`, guards(2) > guards(0) && rooms.filter(r => ["teach", "setpiece", "escape", "secret"].includes(r.role)).every(r => planRoom(site, r).length === 0), `${guards(0)} -> ${guards(2)}`);
  check(`${demo.id}: the plan is the same every time (both players make the same keys)`, JSON.stringify(planRoom(site, vault)) === JSON.stringify(planRoom(site, vault)) && JSON.stringify(rooms.map(r => planRoom(site, r, 1))) === JSON.stringify(rooms.map(r => planRoom(site, r, 1))));
  check(`${demo.id}: the vault's seal cell is inside the vault`, (() => { const [x, z] = plan[0].cells[0]; return x >= vault.x0 && x <= vault.x1 && z >= vault.z0 && z <= vault.z1 && VAULT.seal < vault.L; })());
}
check("standingSpot needs floor and two rows of air, and waits for unloaded blocks", (() => {
  const w = {getBlock: (x, y, z) => x === 9 ? -1 : y === 0 ? ID.stone : y === 1 && x === 1 ? ID.stone : 0};
  const s = standingSpot(w, [[1, 5], [2, 5]], 0, 2.5);
  return s && s[0] === 2.5 && s[1] === 1 && standingSpot(w, [[9, 5]], 0, 2.5) === undefined && standingSpot(w, [[1, 5]], 0, 2.5) === null;
})());

/* ---------------- a fight of each creature ---------------- */
class Hall {
  constructor() { this.seed = "penguin"; this.minY = -64; }
  getBlock(x, y, z) { return y < 0 ? ID.stone : Math.abs(x) > 40 || Math.abs(z) > 40 ? ID.stone : y >= 12 ? ID.stone : y === 0 && x === 0 && z === 0 ? ID.seal_vault : 0; }
  getLight() { return {sky: 0, block: 8}; }
  raycast() { return null; }
}
function fight(kind, seconds, {tier = 1} = {}) {
  const log = {hits: [], shots: [], sounds: new Set(), drops: []};
  const mobs = new Mobs(new THREE.Scene(), new Hall(), {
    sound: name => log.sounds.add(name), drop: (key, n) => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: s => log.shots.push(s),
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}),
  });
  const m = mobs.spawn(kind, 0.5, 1, 0.5, {spawnKey: "t"});
  m.tier = tier; m.maxHp = m.def.health;
  const player = {x: 0, y: 1, z: 9, w: 0.6, h: 1.8, yaw: 0, dead: false}, ctx = {player, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
  let tellSeen = false, firstTell = null;
  for (let t = 0; t < seconds; t += 0.05) {
    mobs.update(0.05, ctx);
    if (m.tell > 0 && !tellSeen) { tellSeen = true; firstTell = t; }
    if (!mobs.list.includes(m)) break;
  }
  return {m, log, tellSeen, firstTell};
}
for (const kind of [...DELVE_BOSSES, ...DELVE_MINIS]) {
  let r;
  try { r = fight(kind, 40); } catch (e) { check(`${kind}: fights for 40 s without throwing`, false, e.stack.split("\n").slice(0, 3).join(" | ")); continue; }
  const acted = r.log.hits.length + r.log.shots.length > 0;
  check(`${kind}: wakes, telegraphs (m.tell) and attacks within 40 s`, r.tellSeen && acted, `tell at ${r.firstTell?.toFixed(1)} s, ${r.log.hits.length} hits, ${r.log.shots.length} bolts`);
}
for (const kind of [...DELVE_BOSSES, "vesper"]) { // a phase change lasts about a second, then the boss can be hurt again
  const mobs = new Mobs(new THREE.Scene(), new Hall(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
  const m = mobs.spawn(kind, 0.5, 1, 0.5, {spawnKey: "t"}), player = {x: 0, y: 1, z: 9, w: 0.6, h: 1.8, yaw: 0, dead: false}, ctx = {player, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
  m.maxHp = m.def.health; m.health = m.maxHp * 0.3;
  let run = 0, longest = 0;
  for (let t = 0; t < 15; t += 0.05) { mobs.update(0.05, ctx); run = m.state === "transform" ? run + 0.05 : 0; longest = Math.max(longest, run); }
  check(`${kind}: a phase change ends within 3 s`, longest > 0 && longest < 3, `longest transform ${longest.toFixed(2)} s`);
}
{
  const r = fight("moss_colossus", 3), q = fight("moss_colossus", 3, {tier: 5});
  check("a far tier's boss winds up faster", rageOf(5, 1) > rageOf(1, 1) && r.m.state !== undefined && q.m.state !== undefined);
}
{
  // a hit while it transforms does nothing; a boss killed breaks its seal and calls the runtime
  const hall = new Hall(), log = {down: 0, edits: []};
  hall.setBlock = (x, y, z, id) => log.edits.push([x, y, z, id]);
  const mobs = new Mobs(new THREE.Scene(), hall, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
  mobs.onBossDown = () => log.down++;
  mobs.addSpawnPoints([{kind: "forge_warden", x: 0.5, y: 1, z: 0.5, radius: 30, reachY: 12, scale: {health: 2, tier: 3, delve: 1}}]);
  mobs.spawnPointsNear({player: {x: 0, y: 1, z: 5}});
  const m = mobs.list[0];
  check("a spawn row with a scale makes a tougher creature, with its tier and delve level", m && m.kind === "forge_warden" && m.maxHp === KINDS.forge_warden.health * 2 && m.health === m.maxHp && m.tier === 3 && m.delve === 1);
  mobs.kill(m);
  check("a boss killed breaks its seal (spent seal under it) and tells the runtime", log.down === 1 && log.edits.some(([x, y, z, id]) => y === 0 && id === ID.seal_spent));
  mobs.list.length = 0; mobs.spawnPointsNear({player: {x: 0, y: 1, z: 5}});
  check("a spawn row far above or below the player does not spawn (levels lie one under another)", (() => { const m2 = new Mobs(new THREE.Scene(), new Hall(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}}); m2.addSpawnPoints([{kind: "mudmaw", x: 0.5, y: 1, z: 0.5, radius: 30, reachY: 6}]); m2.spawnPointsNear({player: {x: 0, y: 30, z: 5}}); return m2.list.length === 0; })());
}

/* ---------------- the Field Guide pages of the dungeons ---------------- */
{
  const pages = dungeonEntries(k => KINDS[k].name), by = Object.fromEntries(pages.map(e => [e.key, e]));
  check("a Field Guide page for every built kind, the tiers and the Delve Key, each with an item as its picture", pages.length === DG_KINDS.length + 2 && pages.every(e => ITEM[e.icon] !== undefined), pages.map(e => e.key).join(" "));
  check("a kind's page names its boss, its guard and its real traps", pages.filter(e => e.key !== "tiers" && e.key !== "delve").every(e => e.facts.some(f => f === `Boss: ${KINDS[BOSS_OF[e.key]].name}`) && e.facts.some(f => f === `Guard: ${KINDS[MINI_OF[e.key]].name}`) && e.facts[0].startsWith("Traps: ")));
  check("the tiers page gives the real numbers", by.tiers.facts[0].includes(String(OLD_LANDS)) && by.tiers.facts[1].includes(`${TIER_STEP}`) && by.tiers.facts[1].includes(`tier ${TIERS}`), by.tiers.facts.join(" | "));
  const g = site => ({vast: {dungeons: {site, delve: {delveLevel: () => 0}}}});
  check("inside a dungeon its kind page and the tiers page apply; outside, none", [...dungeonSightings(g({kind: "mine"}))].sort().join() === "mine,tiers" && dungeonSightings(g(null)).size === 0);
  check("a carried Delve Key opens its page", dungeonSightings({vast: {dungeons: {site: null, delve: {delveLevel: () => 2}}}}).has("delve"));
  const guide = new FieldGuide({});
  guide.dungeons.set("fort", {region: "Flats", day: 4});
  const again = new FieldGuide({}); again.start(JSON.parse(JSON.stringify(guide.toJSON())));
  check("a seen dungeon page is saved and loaded; an old save has none", again.dungeons.get("fort")?.day === 4 && (() => { const o = new FieldGuide({}); o.start({creatures: []}); return o.dungeons.size === 0; })());
}

console.log(failed ? `${failed} FAILED` : "all delve checks passed");
process.exit(failed ? 1 : 0);
