// Occupations (src/game/occupations/): the schedule, the little economy, the workplace search, and a day in a small fake village with no browser.
// Usage: node apps/voxel/tests/occupations.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {OCCUPATIONS, GOODS, WORKER_IDS, occupationOfBlock, tagOf, lineOf} from "../src/game/occupations/table.js";
import {dutyAt, roundFor, advance, nextBed, GO_TIMEOUT} from "../src/game/occupations/schedule.js";
import {newStall, deliver, sell, totalStock, nearestStall, whatToBuy, stallOffers, stockLine, displayList, makesLine, DISPLAY_MAX, WANTS_BELOW} from "../src/game/occupations/economy.js";
import {newSearch, stepSearch, standSpot, clearWalk, occupationAt, SEARCH_RADIUS, COLUMNS_PER_STEP} from "../src/game/occupations/find.js";
import {bookOf} from "../src/game/occupations/books.js";
import {poseOf, contacts, contactsBetween, waterTilt, keys} from "../src/game/occupations/poses.js";
import {Jobs} from "../src/game/occupations/runtime.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the table ---------- */
{
  check("every trade names a good that exists", Object.values(OCCUPATIONS).every(o => !o.good || GOODS[o.good]));
  check("every worker trade has hours inside one day", WORKER_IDS.every(id => OCCUPATIONS[id].hours[0] >= 0 && OCCUPATIONS[id].hours[1] <= 1));
  check("a desk is a scribe's workplace, a stove a baker's, a planter box a gardener's, an anvil a tinker's, a fish tank a fisher's",
    ["desk_oak", "stove", "planter_box", "anvil", "fish_tank"].map(occupationOfBlock).join() === "scribe,baker,gardener,smith,fisher");
  check("a stone block is no workplace", occupationOfBlock("stone") === null);
  check("block ids resolve to trades (furniture facings too)", occupationAt(ID["desk_oak@2"]) === "scribe" && occupationAt(ID.stove_lit) === "baker" && occupationAt(ID.stone) === null);
  check("name tag reads 'Pell the scribe'", tagOf("Pell Thimblewick", "scribe") === "Pell the scribe");
  check("lines go round", lineOf({lines: ["a", "b"]}, 3) === "b");
}

/* ---------- schedule: duty, rounds, the step machine ---------- */
{
  const S = OCCUPATIONS.scribe;
  check("scribe works by day", dutyAt(S, 0.25, false, false) === "work");
  check("scribe is off at night", dutyAt(S, 0.75, false, true) === "off");
  check("rain sends an outdoor scribe home", dutyAt(S, 0.25, true, false) === "off");
  check("a desk under a roof works in the rain", dutyAt(S, 0.25, true, true) === "work");
  check("the baker starts before the others", dutyAt(OCCUPATIONS.baker, 0.03, false, false) === "work" && dutyAt(S, 0.03, false, false) === "off");
  const acts = (id, f) => roundFor(id, {beds: 0, cell: 0, ...f}).map(s => s.act ?? `go:${s.go}`).join();
  check("scribe with no goods writes", acts("scribe", {stock: 0, stall: true}) === "go:stand,write");
  check("scribe with a full batch walks them to the stall", acts("scribe", {stock: OCCUPATIONS.scribe.batch, stall: true}) === "go:stand,pick,go:stall,hand,go:stand");
  check("scribe with no stall keeps writing", acts("scribe", {stock: OCCUPATIONS.scribe.cap - 1, stall: false}) === "go:stand,write");
  check("scribe with a full display and no sale rests", acts("scribe", {stock: OCCUPATIONS.scribe.cap, stall: false}) === "go:stand,idle");
  check("gardener plants and waters", acts("gardener", {stock: 0, stall: false, beds: 3, cell: 1}) === "go:cell,plant,water");
  check("fisher walks to the shore, casts, comes back, puts the catch down", acts("fisher", {stock: 0, stall: false}) === "go:shore,cast,go:stand,put");
  check("shopkeeper tidies", acts("shopkeeper", {stock: 0, stall: false}) === "go:stand,tidy");
  check("villager who shopped today rests", acts("resident", {shopped: true, stall: true}) === "idle");
  check("villager shops, walks home, eats", acts("resident", {shopped: false, stall: true, good: "bread"}) === "go:stall,hand,go:home,eat");
  check("nextBed skips flowers and wraps", nextBed(["flower", "sprout", "air"], 2) === 2 && nextBed(["air", "flower", "flower"], 1) === 0 && nextBed(["flower", "blocked"], 0) === -1);

  // A scribe's whole delivery, by the clock: write, write, walk, hand over.
  const job = {occ: "scribe", step: null, queue: [], t0: 0, carry: null, n: 0};
  let now = 0, stock = 0;
  const events = [];
  const f = () => ({now, duty: "work", arrived: true, round: () => ({stock, stall: true, beds: 0, cell: 0})});
  for (; now < 400; now += 0.5) for (const ev of advance(job, f())) { events.push(ev.ev); if (ev.ev === "make") stock++; if (ev.ev === "take") stock -= ev.n; }
  check("a scribe's day makes books", events.filter(e => e === "make").length >= OCCUPATIONS.scribe.batch);
  check("a scribe's books are taken and given", events.includes("take") && events.includes("give"));
  check("what is taken is what is given", events.indexOf("take") < events.indexOf("give"));
  const off = advance(job, {...f(), duty: "off"});
  check("going off duty drops what is carried and clears the round", job.step === null && job.queue.length === 0 && job.carry === null && off.every(e => e.ev === "stop"));

  const walker = {occ: "baker", step: null, queue: [], t0: 0, carry: null, n: 0};
  const g = {now: 0, duty: "work", arrived: false, round: () => ({stock: 0, stall: false, beds: 0, cell: 0})};
  advance(walker, g);
  const stuck = advance(walker, {...g, now: GO_TIMEOUT + 1});
  check("a walk that takes too long reports stuck", stuck.some(e => e.ev === "stuck"));
}

/* ---------- economy ---------- */
{
  const s = newStall("shop:a");
  check("a new stall is empty", totalStock(s) === 0 && stockLine(s) === "nothing on the stall");
  deliver(s, "bread", 3); deliver(s, "book", 1);
  check("deliver raises the stock", totalStock(s) === 4 && stockLine(s) === "1 book, 3 loaves of bread");
  check("selling pays the till", sell(s, "bread") === 1 && s.till === GOODS.bread.price && s.sold === 1 && s.stock.bread === 2);
  check("a stall cannot sell what it lacks", sell(newStall("b"), "bread") === 0);
  let threw = false; try { deliver(s, "gold", 1); } catch { threw = true; }
  check("an unknown good is refused loudly", threw);
  check("villagers buy the most plentiful good", whatToBuy({stock: {book: 1, bread: 3}}) === "bread" && whatToBuy({stock: {}}) === null);
  const near = {stall: {stock: {}}, x: 2, z: 0}, far = {stall: {stock: {bread: 1}}, x: 10, z: 0};
  check("the nearest stall WITH stock is chosen", nearestStall([near, far], 0, 0, 48) === far && nearestStall([near, far], 0, 0, 5) === null);
  const breadOffers = stock => stallOffers({key: "k", stock}, () => true).filter(o => o.stall.good === "bread");
  const offers = breadOffers({bread: 2});
  check("a stall sells what it has, and buys what it lacks", offers.map(o => o.stall.dir).join() === "sell,buy" && offers[0].give[0] === "gnome_coin" && offers[0].left === 2);
  check("a stall that holds enough stops buying", breadOffers({bread: WANTS_BELOW}).every(o => o.stall.dir === "sell"));
  check("a stall without a good only buys it", breadOffers({}).map(o => o.stall.dir).join() === "buy");
  check("books are read, not sold", stallOffers({key: "k", stock: {book: 3}}, () => true).every(o => o.stall.good !== "book"));
  check("goods with no item in this build make no offer", stallOffers({key: "k", stock: {bread: 2}}, () => false).length === 0);
  check("the display shows each good in order, capped", displayList({bread: 2, book: 1}).join() === "book,bread,bread" && displayList({bread: 99}).length === DISPLAY_MAX);
  check("the card says what the trade makes", makesLine("baker") === "Makes: loaf of bread, 1 coin each" || /^Makes: .*coin/.test(makesLine("baker")));
  check("every good that has an item key points at a real item", Object.values(GOODS).every(g => !g.item || ITEM[g.item] !== undefined || g.item === "raw_fish"), "(raw_fish may be missing in a partial tree)");
}

/* ---------- books ---------- */
{
  const a = bookOf("Pell Thimblewick", 0), b = bookOf("Pell Thimblewick", 0), c = bookOf("Pell Thimblewick", 1), d = bookOf("Wren Oakley", 0);
  check("a book is the same every time", JSON.stringify(a) === JSON.stringify(b));
  check("a book has a title and three paragraphs", a.title.length > 0 && a.text.split("\n\n").length === 3);
  const titles = new Set(Array.from({length: 30}, (_, i) => bookOf("Pell Thimblewick", i).text));
  check("a scribe's books differ from each other", titles.size > 10 && (a.text !== c.text || a.title !== c.title) && a.text !== d.text, `${titles.size} different of 30`);
}

/* ---------- poses ---------- */
{
  const ACTS = ["write", "plant", "water", "bake", "hammer", "cast", "hand", "pick", "put", "tidy", "eat"];
  const finite = pose => ["body", "head", "armL", "armR", "legL", "legR"].every(l => pose[l].length === 3 && pose[l].every(Number.isFinite)) && Number.isFinite(pose.drop);
  check("a writing gnome has a pen out", poseOf("write", 1, 16).show.includes("pen"));
  check("every act has a finite pose at every moment of its day", ACTS.every(a => Array.from({length: 400}, (_, i) => poseOf(a, i * 0.05, 20)).every(finite)));
  check("a carried good stays in the pose's gear list", poseOf(null, 0, 0, {carry: "book"}).show.includes("book"));
  check("the hammer is down at the blow and up before it", poseOf("hammer", 0.648, 20).armR[0] < 1.8 && poseOf("hammer", 0.45, 20).armR[0] > 2.4);
  check("the gardener kneels to plant and stands again", poseOf("plant", 2, 5).drop > 0.15 && poseOf("plant", 5, 5).drop < 0.02 && poseOf("plant", 0, 5).drop === 0);
  check("the can tips only in the pour", waterTilt(0.2, 5) === 0 && waterTilt(2.5, 5) > 0.5 && waterTilt(4.9, 5) < 0.05);
  check("keyframes hold the ends and blend between", keys(-1, [[0, 2], [1, 4]]) === 2 && keys(0.5, [[0, 2], [1, 4]]) === 3 && keys(9, [[0, 2], [1, 4]]) === 4);
  const hits = contacts("hammer", 20);
  check("the hammer lands on a steady beat, with a rest after each round", hits.length >= 10 && hits[0].at === 0.648 && hits[6].at - hits[5].at > hits[5].at - hits[4].at, `${hits.length} blows`);
  check("a blow is counted once", contactsBetween("hammer", 20, 0.5, 0.7).join() === "spark" && contactsBetween("hammer", 20, 0.7, 0.8).length === 0);
  check("planting digs four times then sets the seedling", contacts("plant", 5).map(c => c.fx).join() === "soil,soil,soil,soil,leaf");
  check("the pen is dipped in the ink again and again", contacts("write", 16).filter(c => c.fx === "ink").length === 4);
  check("every contact is inside its act and in time order", ACTS.every(a => { const c = contacts(a, 20); return c.every((x, i) => x.at >= 0 && x.at <= 20 && (i === 0 || x.at >= c[i - 1].at)); }));
  check("an act with no contact has none", contacts("walk", 3).length === 0);
}

/* ---------- the workplace search ---------- */
{
  const DESK = ID["desk_oak@2"], world = new Map([[`12,64,20`, DESK], [`3,65,40`, ID.stove]]);
  const get = (x, y, z) => world.get(`${x},${y},${z}`) ?? 0;
  const s = newSearch(10, 64, 20);
  let steps = 0; while (!stepSearch(s, get)) steps++;
  check("the search finds the desk and not the stove 20 blocks too far", s.found.length === 1 && s.found[0].occ === "scribe" && s.found[0].x === 12);
  check("it is spread over several steps", steps >= (2 * SEARCH_RADIUS + 1) ** 2 / COLUMNS_PER_STEP - 1, `${steps} steps`);
  const floor = (x, y, z) => (y === 63 ? 1 : y === 64 && x === 5 && z === 5 ? DESK : 0);
  const spot = standSpot(floor, {x: 5, y: 64, z: 5});
  check("the stand spot is next to the block, on the floor", spot && Math.abs(spot.x - 5.5) <= 1 && Math.abs(spot.z - 5.5) <= 1 && spot.y === 64);
  check("a corner cell serves when the four sides are blocked", (() => { const sp = standSpot((x, y, z) => (y === 63 ? 1 : y === 64 && (x === 5 || z === 5) && !(x === 5 && z === 5) ? 1 : y === 64 && x === 5 && z === 5 ? DESK : 0), {x: 5, y: 64, z: 5}); return sp && sp.x !== 5.5 && sp.z !== 5.5; })());
  const wall = (x, y) => (x === 5 && y === 64 ? 1 : 0);
  check("a wall between a gnome and its desk makes the desk no use", !clearWalk(wall, 0.5, 0.5, 10.5, 0.5, 64) && clearWalk(wall, 0.5, 0.5, 4.5, 0.5, 64));
  check("a block with no free neighbour has no spot", standSpot((x, y, z) => (y === 63 ? 1 : y === 64 && !(x === 5 && z === 5) ? 1 : 0), {x: 5, y: 64, z: 5}) === null);
}

/* ---------- a day in a small village (no browser) ---------- */
const FLOOR_Y = -1, CLOCK_FPS = 20;
const blocksAt = new Map();
const key = (x, y, z) => `${x},${y},${z}`;
const put = (x, y, z, id) => blocksAt.set(key(x, y, z), id);
const world = {
  minY: -64, seed: "penguin", terrain: {}, column: () => null, raycast: () => null, topY: () => FLOOR_Y,
  getBlock: (x, y, z) => blocksAt.get(key(x, y, z)) ?? (y < 0 ? (z >= 4 && z <= 10 && y === FLOOR_Y ? ID.dirt : ID.stone) : 0),
  setBlock: (x, y, z, id) => blocksAt.set(key(x, y, z), id),
  getLight: (x) => ({sky: x >= 4 ? 0 : 15, block: 0}), // a roof over every cell east of x 4
};
const hooks = () => ({sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
const played = [];
const scene = new THREE.Scene();
const g = {mobs: new Mobs(scene, world, hooks()), renderer: {scene}, world, player: {body: {x: -40, y: 0, z: 0, h: 1.8}}, timeOfDay: 0.25, weather: {wet: false}, finds: {day: 3},
  shops: {settlementAt: () => null}, particles: {burst: () => {}}, sound: name => played.push(name), say: () => {}, emit: (name, data) => played.push(`${name}:${data?.title ?? ""}`)};
const jobs = new Jobs(g, () => ({top: 0, kind: 0}), 1);
g.mobs.hooks.job = (m, dt) => jobs.step(m, dt);
g.mobs.hooks.jobPose = (m, P, set) => jobs.pose(m, P, set);
const ctx = {player: {x: -40, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
const run = seconds => { for (let i = 0; i < seconds * CLOCK_FPS; i++) { ctx.timeOfDay = g.timeOfDay; g.mobs.update(1 / CLOCK_FPS, ctx); jobs.update(1 / CLOCK_FPS); } };
{
  put(6, 0, 0, ID["desk_oak@2"]);                       // the scribe's desk, under a roof (sky light 0 east of x 4)
  put(-6, 0, 0, ID.stove);                              // the baker's oven, in the open
  put(0, 0, 6, ID.planter_box);                         // the gardener's bed, on dirt
  put(0, 0, -5, ID.counter_white);                      // the counter of the stall
  const home = [3, 2];
  const scribe = g.mobs.spawn("gnome", 3, 0, 2, {home}), baker = g.mobs.spawn("gnome", -4, 0, 2, {home: [-4, 2]});
  const gardener = g.mobs.spawn("gnome", 1, 0, 4, {home: [1, 4]});
  const keeper = g.mobs.spawn("gnome", 0, 0, -4, {home: [0, -4], shop: "bakery"});
  const villager = g.mobs.spawn("gnome", 0, 0, 30, {home: [0, 30]});
  run(25); // one search at a time, a second apart
  const census = jobs.census();
  check("every gnome gets a trade or is a plain villager", census.scribe === 1 && census.baker === 1 && census.gardener === 1 && census.shopkeeper === 1 && census.resident === 1, JSON.stringify(census));
  check("the scribe has a tag", scribe.job?.tag?.endsWith(" the scribe"), scribe.job?.tag);
  check("a worker's clothes change with the trade", scribe.job && baker.job && scribe.variant.tunic !== baker.variant.tunic);

  run(240);
  const stall = jobs.stalls.get(keeper.job.place.key).stall;
  check("the scribe wrote books", scribe.job.made >= 2, `made ${scribe.job.made}`);
  check("the baker baked bread", baker.job.made >= 3, `made ${baker.job.made}`);
  check("the gardener grew flowers and brought them to the stall", gardener.job.made >= 1 && (stall.stock.flower ?? 0) > 0, `made ${gardener.job.made}`);
  check("goods reached the stall", (stall.stock.book ?? 0) + (stall.stock.bread ?? 0) + (stall.stock.flower ?? 0) > 0 || stall.sold > 0, stockLine(stall));
  check("the villager bought from the stall", stall.sold > 0 && villager.job.shoppedDay === 3, `sold ${stall.sold}, till ${stall.till}`);
  check("the card tells what the gnome does", jobs.cardFor(scribe).lines.some(l => l.startsWith("Works at:")) && jobs.cardFor(scribe).title === scribe.job.tag);
  check("the stall's offers match its stock", jobs.offersFor(keeper).every(o => o.stall.key === keeper.job.place.key));

  // The player trades: a loaf bought off the stall comes off the stock.
  deliver(stall, "bread", 2);
  const before = stall.stock.bread, offer = jobs.offersFor(keeper).find(o => o.stall.dir === "sell" && o.stall.good === "bread");
  if (offer) jobs.tradeDone(offer);
  check("buying from the stall lowers its stock", !!offer && stall.stock.bread === before - 1, offer ? "" : "no bread offer (no bread item in this build?)");
  stall.stock.bread = 1;
  const sellOffer = jobs.offersFor(keeper).find(o => o.stall.dir === "buy" && o.stall.good === "bread");
  if (sellOffer) jobs.tradeDone(sellOffer);
  check("selling to the stall raises its stock", !!sellOffer && stall.stock.bread === 2, "");

  // Reading a book at the desk.
  const desk = scribe.job.place;
  if (!desk.stock) desk.stock = 1, desk.author ??= scribe.gnomeName;
  const opened = jobs.use({x: desk.x, y: desk.y, z: desk.z});
  check("right-clicking a desk with books opens one", opened && played.some(p => p.startsWith("vg-note:")));

  // Night: every worker goes off duty and the goods are put back.
  g.timeOfDay = 0.8; run(3);
  check("at night the workers stop", [scribe, baker, gardener].every(m => !m.job.step), "");
  // Rain: the desk under a roof keeps working, the baker in the open stops.
  g.timeOfDay = 0.25; g.weather.wet = true; run(40);
  check("in rain the outdoor baker is off, the indoor scribe works", baker.job.step === null && scribe.job.step !== null);
  g.weather.wet = false;

  // Breaking the desk frees the scribe.
  blocksAt.set(key(6, 0, 0), 0); jobs.tick();
  check("a broken workplace frees its gnome to look again", scribe.job === undefined || scribe.job.occ === "resident");
  put(8, 0, 4, ID["desk_oak@2"]); run(130);
  check("a desk the player builds later gives a gnome the trade", jobs.census().scribe === 1, JSON.stringify(jobs.census()));
  jobs.dispose();
}

console.log(failed ? `${failed} check(s) FAILED` : "all occupations checks passed");
process.exit(failed ? 1 : 0);
