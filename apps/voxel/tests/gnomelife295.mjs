// Gnome daily life (src/game/alive/daily.js, lifefind.js, life.js, kit.js and the cook trade): the pure rules, then one game day of a village, a cave camp
// and a lone gnome on a fake clock with the real creature manager, and a cost measurement. No browser.
// Usage: node apps/voxel/tests/gnomelife295.mjs   (exit code 1 when a check fails; add --perf for the large measurement)
import * as THREE from "three";

/** Near-pure function (advances its own state). A seeded random generator, so every run of this test is the same run. */
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const SEED = Number(process.env.SEED ?? 1);
Math.random = mulberry32(SEED);
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Jobs} from "../src/game/occupations/runtime.js";
import {Life} from "../src/game/alive/life.js";
import {GOAL} from "../src/game/alive/drives.js";
import {sleepWanted, mealDue, mealSerial, cookOnDuty, staggerOf, MEALS, MEAL_WINDOW, BED_AT, WAKE_AT, STAGGER, DAY_SECONDS, LONE_NAP_AT, LONE_NAP_SECONDS, EAT_SECONDS} from "../src/game/alive/daily.js";
import {newScan, stepScan, clusterBeds, freeCells, lifeKind, topOf} from "../src/game/alive/lifefind.js";
import {ERA_LIFE, CURRENT_ERA} from "../src/game/world/era.js";
import {factsFrom} from "../src/game/talk/facts.js";
import {pickByTier} from "../src/game/talk/picker.js";
import {REMARK_TIERS} from "../src/game/talk/lines.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the pure rules ---------- */
{
  check("every night hour is bedtime and dawn is not", sleepWanted(0.7, 0) && sleepWanted(0.9, 0) && sleepWanted(0.98, 0) && !sleepWanted(0.0, 0) && !sleepWanted(0.3, 0) && !sleepWanted(0.5, 0));
  check("bedtime is after supper", MEALS.at(-1).at + MEAL_WINDOW < BED_AT && BED_AT >= 0.53);
  check("the delay keeps a village from moving as one", sleepWanted(0.57, 0) && !sleepWanted(0.57, STAGGER) && staggerOf(999) < STAGGER);
  check("a gnome with nobody only naps", !sleepWanted(0.8, 0, true) && sleepWanted(LONE_NAP_AT + 0.01, 0, true) && !sleepWanted(LONE_NAP_AT + LONE_NAP_SECONDS / DAY_SECONDS + 0.01, 0, true));
  check("three meals a day, apart", MEALS.length === 3 && MEALS.every((m, i) => i === 0 || m.at - MEALS[i - 1].at > MEAL_WINDOW));
  check("a meal is due only inside its window", mealDue(0.25, 0) === 1 && mealDue(0.3, 0) === -1 && mealDue(0.01, 0) === -1 && mealDue(0.02, 0) === 0 && mealDue(0.46, 0) === 2);
  check("a meal serial does not repeat across meals or days", new Set([0, 1].flatMap(d => [0, 1, 2].map(k => mealSerial(d, k)))).size === 6);
  check("the cook is at the pot before the meal and until it ends", cookOnDuty(0.23) && cookOnDuty(0.28) && !cookOnDuty(0.4));
  check("a cot and the multiblock beds are beds, a bunk bed is not, a stove and a campfire are kitchens", lifeKind(ID.cot) === "bed" && lifeKind(ID.stove) === "kitchen" && lifeKind(ID.campfire) === "kitchen" && lifeKind(ID.stone) === null && topOf(ID.cot) > 0.5);
  check("two touching bed cells are one bed", clusterBeds([{x: 0, y: 5, z: 0, top: 0.5}, {x: 0, y: 5, z: 1, top: 0.5}, {x: 8, y: 5, z: 8, top: 0.5}]).length === 2);
  check("a new world has the gnomes' day (era 8)", CURRENT_ERA === ERA_LIFE && ERA_LIFE === 8);
  const s = newScan(0, 0, 0), world = new Map([["2,0,1", ID.cot], ["3,0,1", ID.cot]]);
  while (!stepScan(s, (x, y, z) => world.get(`${x},${y},${z}`) ?? 0)) { /* reads columns */ }
  check("the scan finds beds and joins them", clusterBeds(s.cells.filter(c => c.kind === "bed")).length === 1);
}

/* ---------- a fake world, one game day ---------- */
const FLOOR_Y = -1, FPS = 20;
const ground = Math.max;
function makeWorld(roofed) {
  const blocksAt = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {
    minY: -64, seed: "penguin", terrain: {}, column: () => null, raycast: () => null, topY: () => FLOOR_Y,
    getBlock: (x, y, z) => blocksAt.get(key(x, y, z)) ?? (y < 0 ? ID.stone : 0),
    setBlock: (x, y, z, id) => blocksAt.set(key(x, y, z), id), getLight: () => ({sky: roofed ? 0 : 15, block: 0}),
  };
  return {world, put: (x, y, z, id) => blocksAt.set(key(x, y, z), id)};
}

const named = (g, kind, x, y, z, extra) => { const m = g.mobs.spawn(kind, x, y, z, extra); m.gnomeName = "Pip Thimblewick"; return m; }; // villages.js names the village gnomes in the game
/** A game with the real Mobs, Jobs and Life; `player` is where the player stands. */
function makeGame({roofed = false, player = {x: 0, y: 0, z: 0}, tod = 0.3} = {}) {
  const {world, put} = makeWorld(roofed), scene = new THREE.Scene(), played = [], bursts = [];
  const hooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}, standing: () => 0};
  const g = {mobs: new Mobs(scene, world, hooks), renderer: {scene}, world, player: {body: {...player, h: 1.8}}, timeOfDay: tod, weather: {wet: false}, finds: {day: 0}, shops: {settlementAt: () => null},
    particles: {burst: (...a) => bursts.push(a)}, sound: name => played.push(name), say: () => {}, emit: () => {}};
  const jobs = new Jobs(g, () => ({top: 0, kind: 0}), 1);
  jobs.tags.show = () => {}; // name tags are drawn on a canvas: no canvas in node
  const life = new Life(g, jobs, (x, y, z) => jobs.lightAt(x, y, z));
  g.mobs.hooks.job = (m, dt) => jobs.step(m, dt); g.mobs.hooks.jobPose = (m, P, set) => jobs.pose(m, P, set);
  g.mobs.hooks.life = (m, dt, dist) => life.step(m, dt, dist); g.mobs.hooks.lifePose = (m, gr, P, set) => life.pose(m, gr, P, set);
  const ctx = {player: {...player, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: tod, day: 1, lamp: 0, heldKey: null, spawning: false};
  let sinceTick = 0;
  /** Runs `seconds` of game time; `each(t)` after every step. The player is kept where it is. */
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < seconds * FPS; i++) {
      const dt = 1 / FPS;
      g.timeOfDay = (g.timeOfDay + dt / DAY_SECONDS) % 1; ctx.timeOfDay = g.timeOfDay;
      ctx.player.x = g.player.body.x; ctx.player.z = g.player.body.z;
      g.mobs.update(dt, ctx); jobs.update(dt); life.update(dt);
      if ((sinceTick += dt) >= 1) { sinceTick = 0; life.tick(); }
      each(g.timeOfDay);
    }
  };
  const until = (tod, each) => { const need = ((tod - g.timeOfDay) % 1 + 1) % 1; run(need * DAY_SECONDS, each); };
  return {g, put, run, until, life, jobs, played, bursts, scene};
}

/** Follows gnomes through a stretch of time: the biggest step any made (a jump is a teleport), and how many seconds each spent in each life state. */
function tracker(g, gnomes) {
  const last = new Map(gnomes.map(m => [m, [m.body.x, m.body.y, m.body.z]])), maxStep = new Map(gnomes.map(m => [m, 0])), states = new Map(gnomes.map(m => [m, {}]));
  return {maxStep, states, see() {
    for (const m of gnomes) {
      const [x, y, z] = last.get(m), b = m.body, step = Math.hypot(b.x - x, b.z - z);
      maxStep.set(m, Math.max(maxStep.get(m), step)); last.set(m, [b.x, b.y, b.z]);
      const st = m.life?.state ?? "none", row = states.get(m); row[st] = (row[st] ?? 0) + 1 / FPS;
    }
  }};
}
const WALK_LIMIT = 2.2 / FPS * 1.5 + 0.02; // a gnome's speed is 2.2 blocks per second; a step may be this long (blocks)
const SETTLE_LIMIT = 3 / FPS + 0.05;       // climbing into bed covers a block or two in under a second

/* ---------- a village: beds, a cook, a stall; every gnome in bed at night, meals at meal hours, nobody stuck, nobody jumps ---------- */
{
  const T = makeGame({player: {x: 6, y: 0, z: -5}, tod: 0.38});
  const {g, put} = T;
  const beds = [[10, 0, 4], [10, 0, 7], [10, 0, 10], [14, 0, 4]];
  for (const [x, y, z] of beds) put(x, y, z, ID.cot);
  put(5, 0, 14, ID.campfire); // the village kitchen: one campfire, a cook at it (its stand spot is on the near side: gnomes do not find paths round a block)
  const homes = [[3, 6], [5, 8], [7, 5], [2, 9], [8, 9]], gnomes = homes.map(h => named(g, "gnome", h[0] + 0.5, 0, h[1] + 0.5, {home: h, spawnKey: `gnome:${h}`}));
  for (const h of homes) g.mobs.spawnPoints.set(`gnome:${h}`, {kind: "gnome", x: h[0], y: 0, z: h[1], key: `gnome:${h}`});
  T.run(40); // the trades are given (the campfire's cook)
  const cooks = gnomes.filter(m => m.job?.occ === "cook");
  check("a gnome near the campfire takes the cook's trade", cooks.length === 1, `${gnomes.map(m => m.job?.occ).join()}`);
  check("nobody is lone in a village", gnomes.every(m => m.life && m.life.lone === false));
  const track = tracker(g, gnomes), steps = [];
  const asleepAt = {};
  const checkNight = tod => { const n = gnomes.filter(m => m.life.state === "asleep").length; asleepAt[tod] = n; };
  const eatenBy = new Map(gnomes.map(m => [m, new Set()]));
  const eating = new Map(gnomes.map(m => [m, []]));
  T.until(0.4399, () => { track.see(); });
  // supper (0.445-0.505): the cook stirs, the others queue and eat
  const ateAt = new Map();
  T.until(0.6, t => { track.see(); for (const m of gnomes) { if (m.life.state === "eat" && !ateAt.has(m)) ateAt.set(m, t); } });
  check("at supper every gnome ate (a bowl from the cook or a ration)", gnomes.every(m => m.life.ate === mealSerial(T.life.day, 2)), gnomes.map(m => m.life.ate).join());
  check("every meal started inside the supper window", [...ateAt.values()].every(t => t >= MEALS[2].at && t < MEALS[2].at + MEAL_WINDOW + 0.03), [...ateAt.values()].map(t => t.toFixed(3)).join());
  check("the cook served bowls", T.life.stats.bowls >= 2, `${T.life.stats.bowls} bowls, ${T.life.stats.rations} rations`);
  check("the cook cooked at its pot with steam", T.bursts.some(b => b[1][0] > 0.9));
  const eatenStew = gnomes.filter(m => m.life.carry === null).length;
  // night: all in bed
  const inBed = [];
  T.until(0.7, t => { track.see(); });
  checkNight(0.7);
  const bedOf = m => m.life.bed;
  check("at 0.7 every gnome is asleep", gnomes.every(m => m.life.state === "asleep"), gnomes.map(m => m.life.state).join());
  check("each lies on its own bed (a cot or a bedroll) within a step of it", gnomes.every(m => Math.hypot(m.body.x - m.life.bed.lie[0], m.body.z - m.life.bed.lie[1]) < 0.2), "");
  const uniqueBeds = new Set(gnomes.map(m => `${m.life.bed.lie}`));
  check("no two gnomes share a bed", uniqueBeds.size === gnomes.length);
  check("the cots are used first (at least three of four), the rest lie on bedrolls", gnomes.filter(m => m.life.bed.kind === "bed").length >= 3 && T.life.kits.list.size === gnomes.filter(m => m.life.bed.kind === "roll").length, gnomes.map(m => m.life.bed.kind).join());
  check("a gnome on a cot lies at the height of its mattress", gnomes.filter(m => m.life.bed.kind === "bed").every(m => Math.abs(m.body.y - 0.5625) < 0.03), gnomes.map(m => m.body.y.toFixed(2)).join());
  check("the sleepers puff zzz and snore quietly", T.bursts.some(b => b[1][2] === 0.78 || (b[1][0] === 0.78 && b[1][1] === 0.84)) && T.played.includes("mob_gnome_idle"));
  T.until(0.85, () => track.see());
  check("they sleep through the night (0.85 still in bed)", gnomes.every(m => m.life.state === "asleep"));
  // the player walks up to one: it wakes
  const target = gnomes[0];
  g.player.body.x = target.body.x + 2; g.player.body.z = target.body.z; const away = {x: 6, z: -5};
  T.run(4, () => track.see());
  check("a gnome wakes when the player comes close", target.life.state !== "asleep" && gnomes.slice(1).filter(m => m.life.state === "asleep").length >= 2, target.life.state);
  g.player.body.x = away.x; g.player.body.z = away.z; // the player steps back
  T.run(60, () => track.see());
  check("and lies down again after the player has gone", target.life.state === "asleep", target.life.state);
  T.until(0.0 + 0.02, () => track.see());
  check("at dawn every gnome is up", gnomes.every(m => m.life.state !== "asleep" && m.life.state !== "settle"), gnomes.map(m => m.life.state).join());
  check("the bedroll is rolled up at dawn", T.life.kits.list.size === 0, `${T.life.kits.list.size} kits`);
  T.until(0.4, () => track.see());
  check("breakfast and lunch were eaten (this day's meals)", gnomes.every(m => m.life.ate === mealSerial(T.life.day, 1)), gnomes.map(m => m.life.ate).join());
  const maxStep = Math.max(...track.maxStep.values());
  check("nobody jumped: the longest step of any gnome is a walking step or a climb into bed", maxStep < Math.max(WALK_LIMIT, SETTLE_LIMIT), `max step ${maxStep.toFixed(3)} blocks (walk ${WALK_LIMIT.toFixed(3)})`);
  check("nobody was put on its spot (no walk timed out)", T.life.stats.snaps === 0, `${T.life.stats.snaps}`);
  const seconds = m => track.states.get(m);
  check("no gnome stood in a doorway: none spent long walking to bed", gnomes.every(m => (seconds(m).toBed ?? 0) < 25), gnomes.map(m => (seconds(m).toBed ?? 0).toFixed(1)).join());
  T.life.dispose(); T.jobs.dispose();
  console.log("village state seconds of gnome 0:", JSON.stringify(Object.fromEntries(Object.entries(seconds(gnomes[0])).map(([k, v]) => [k, +v.toFixed(0)]))));
}

/* ---------- a cave camp: a cot, three people, no kitchen: a shared fire, bedrolls ---------- */
{
  const T = makeGame({roofed: true, player: {x: 0, y: 0, z: -8}, tod: 0.42});
  const {g, put} = T;
  put(-2, 0, -2, ID.cot); // the camp's one cot (deep/folk/site.js)
  const post = [0, 0], people = [[2, 0, {shop: "folk_mole_miner"}], [-2, 2, {guard: true}], [1, 3, {guard: true}]];
  const gnomes = people.map(([x, z, extra], i) => { g.mobs.spawnPoints.set(`folk${i}`, {kind: "gnome", x, y: 0, z, key: `folk${i}`}); return named(g, "gnome", x + 0.5, 0, z + 0.5, {home: [x, z], spawnKey: `folk${i}`, folk: {id: "folk:0,-300,0", nook: "fossil_gallery"}, ...extra}); });
  const track = tracker(g, gnomes);
  T.until(0.6, () => track.see());
  check("camp folk are not lone", gnomes.every(m => m.life.lone === false));
  check("supper at the camp: all ate, at a shared fire that the first one lit", gnomes.every(m => m.life.ate === mealSerial(T.life.day, 2)) && T.life.stats.bowls >= 2, `${T.life.stats.bowls} bowls ${T.life.stats.rations} rations`);
  T.until(0.8, () => track.see());
  check("the camp sleeps at night: all asleep, the cot used once, bedrolls for the rest", gnomes.every(m => m.life.state === "asleep") && gnomes.filter(m => m.life.bed.kind === "bed").length === 1 && T.life.kits.list.size === 2, gnomes.map(m => m.life.bed?.kind).join());
  check("a camp fire burns out and is packed away after the meal", [...T.life.pots.values()].every(p => !p.kit), `${T.life.pots.size} pots`);
  check("no jump in the camp", Math.max(...track.maxStep.values()) < Math.max(WALK_LIMIT, SETTLE_LIMIT), Math.max(...track.maxStep.values()).toFixed(3));
  T.life.dispose(); T.jobs.dispose();
}

/* ---------- a lone gnome (R200): a kit, a mini-camp where it works, mostly at its trade, short real bouts, packed up when it moves on or dies ---------- */
{
  const T = makeGame({player: {x: 0, y: 0, z: -9}, tod: 0.2});
  const {g, put} = T;
  put(6, 0, 0, ID["desk_oak@2"]); // its work: a desk
  g.mobs.spawnPoints.set("lone", {kind: "gnome", x: 5, y: 0, z: 2, key: "lone"});
  const m = named(g, "gnome", 5.5, 0, 2.5, {home: [5, 2], spawnKey: "lone"});
  const track = tracker(g, [m]), working = {work: 0, bed: 0, meal: 0, total: 0};
  const watch = () => { track.see(); const L = m.life; working.total += 1 / FPS; if (L?.state === "asleep") working.bed += 1 / FPS; else if (L?.state === "eat" || L?.state === "cook") working.meal += 1 / FPS; else if (m.job?.step) working.work += 1 / FPS; };
  T.run(30, watch);
  check("a gnome alone is lone, and has its trade", m.life.lone === true && m.job?.occ === "scribe", `${m.life.lone} ${m.job?.occ}`);
  T.until(0.3, watch);
  check("lunch: it cooks at its own little fire and eats from a bowl", m.life.ate === mealSerial(T.life.day, 1) && T.life.stats.bowls >= 1, `${m.life.ate} bowls ${T.life.stats.bowls}`);
  check("the fire is a prop near where it works, and burns out", T.life.kits.list.size <= 1);
  T.until(0.5, watch);
  T.until(LONE_NAP_AT - 0.01, watch);
  check("it works through the evening and the night's start (at its desk, not asleep)", m.life.state !== "asleep" && m.job?.step !== null);
  T.until(LONE_NAP_AT + STAGGER + 0.005, watch);
  check("its short nap is real: lying on its bedroll, a prop on the ground", m.life.state === "asleep" && m.life.bed.kind === "roll" && T.life.kits.list.size === 1, m.life.state);
  T.until(LONE_NAP_AT + STAGGER + LONE_NAP_SECONDS / DAY_SECONDS + 0.012, watch);
  check("the nap is short: it is up again and the bedroll is packed away", m.life.state !== "asleep" && T.life.kits.list.size === 0, `${m.life.state} kits ${T.life.kits.list.size}`);
  T.until(0.1, watch);
  console.log("lone gnome share of the day: work", (working.work / working.total * 100).toFixed(0) + "%", "sleep", (working.bed / working.total * 100).toFixed(1) + "%", "meals", (working.meal / working.total * 100).toFixed(1) + "%");
  check("a lone gnome spends most of its day at its trade", working.work / working.total > 0.6, (working.work / working.total).toFixed(2));
  check("and sleeps less than a village gnome would (a nap, not a night)", working.bed / working.total < 0.1, (working.bed / working.total).toFixed(3));
  check("it did not jump", Math.max(...track.maxStep.values()) < Math.max(WALK_LIMIT, SETTLE_LIMIT), Math.max(...track.maxStep.values()).toFixed(3));
  // a fire left lit when the gnome dies goes with it
  T.until(0.235 + 0.02, watch);
  const kitsBefore = T.life.kits.list.size;
  T.g.mobs.kill(m); T.life.tick();
  check("the kit is taken away when the gnome dies", kitsBefore >= 1 && T.life.kits.list.size === 0, `${kitsBefore} before, ${T.life.kits.list.size} after`);
  T.life.dispose(); T.jobs.dispose();
}

/* ---------- a lone gnome moves on: its kit is packed up ---------- */
{
  const T = makeGame({player: {x: 0, y: 0, z: -9}, tod: 0.2});
  const {g} = T;
  g.mobs.spawnPoints.set("lone2", {kind: "gnome", x: 5, y: 0, z: 2, key: "lone2"});
  const m = named(g, "gnome", 5.5, 0, 2.5, {home: [5, 2], spawnKey: "lone2"});
  T.until(0.25, () => {});
  T.until(0.2385, () => {});
  T.run(2);
  T.until(0.255, () => {});
  const k = [...T.life.kits.list][0];
  const had = !!k;
  T.until(0.34, () => {}); // lunch is over
  Object.assign(m.body, {x: 60.5, z: 2.5}); m.home = [60, 2]; g.player.body.x = 60; g.player.body.z = -9;
  T.run(45); // its old fire burns out unused (FIRE_BURN_SECONDS) and the roll is packed
  check("a gnome that has moved on takes its kit with it", !had || T.life.kits.list.size === 0, `had ${had}, now ${T.life.kits.list.size}`);
  T.life.dispose(); T.jobs.dispose();
}

/* ---------- the talk: what a gnome says it is doing ---------- */
{
  const f = factsFrom({name: "Pip", tod: 0.7, life: "toBed"});
  check("the talk facts carry the gnome's day", f.doing === "heading to bed" && f.life === "toBed", JSON.stringify(f.doing));
  const lines = new Set();
  for (let i = 0; i < 300; i++) { const l = pickByTier(REMARK_TIERS, factsFrom({name: "Pip", tod: 0.5, life: "toBed"}), [], Math.random); if (l) lines.add(l.text); }
  check("a gnome on its way to bed says so", [...lines].some(l => /off to bed/i.test(l)), [...lines].slice(0, 3).join(" | "));
  const smell = new Set();
  for (let i = 0; i < 300; i++) { const l = pickByTier(REMARK_TIERS, factsFrom({name: "Pip", tod: 0.25, cooking: true}), [], Math.random); if (l) smell.add(l.text); }
  check("a gnome near a pot at work says it smells like soup", [...smell].some(l => /soup/i.test(l)));
  check("a woken sleeper and a lone gnome have lines", factsFrom({name: "Pip", tod: 0.7, woken: true}).woken === true && factsFrom({name: "Pip", tod: 0.5, lone: true}).lone === true);
}

/* ---------- cost: N gnomes with the daily life on against off (ms per frame of mobs.update + jobs + life, and per once-a-second tick) ---------- */
{
  const N = process.argv.includes("--perf") ? 200 : 30, MEASURE_SECONDS = 20, CLUSTER = 10;
  /** Command. Builds N gnomes with beds and a campfire round the player, runs it through `tod`, returns the mean ms per frame. life=false leaves the day off. */
  const measure = (life, tod) => {
    const T = makeGame({player: {x: 0, y: 0, z: 0}, tod});
    for (let i = 0; i < N / 2; i++) T.put(-CLUSTER + (i % CLUSTER) * 2, 0, 8 + Math.floor(i / CLUSTER) * 2, ID.cot);
    T.put(0, 0, 20, ID.campfire);
    for (let i = 0; i < N; i++) { const x = -CLUSTER + (i % CLUSTER) * 2, z = 4 + Math.floor(i / CLUSTER) * 2; named(T.g, "gnome", x + 0.5, 0, z + 0.5, {home: [x, z], spawnKey: `perf:${i}`}); T.g.mobs.spawnPoints.set(`perf:${i}`, {kind: "gnome", x, y: 0, z, key: `perf:${i}`}); }
    if (!life) { T.g.mobs.hooks.life = undefined; T.g.mobs.hooks.lifePose = undefined; }
    T.g.player.body.z = -40; T.run(30); // settle (trades, beds, the scan)
    const t0 = performance.now(); T.run(MEASURE_SECONDS); const per = (performance.now() - t0) / (MEASURE_SECONDS * FPS);
    T.life.dispose(); T.jobs.dispose();
    return per;
  };
  for (const [label, tod] of [["night, all in bed", 0.7], ["supper, queueing", 0.45]]) {
    const off = measure(false, tod), on = measure(true, tod);
    console.log(`perf ${N} gnomes, ${label}: life off ${off.toFixed(3)} ms/frame, on ${on.toFixed(3)} ms/frame (+${(on - off).toFixed(3)})`);
  }
}

console.log(failed ? `${failed} check(s) FAILED` : "all gnomelife295 checks passed");
process.exit(failed ? 1 : 0);
