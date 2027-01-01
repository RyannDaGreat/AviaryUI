// Keeping birds (src/game/farm/{numbers,needs,flock}.js): the pure rules, hens and roosters that differ, hunger and starving, laying by season, fertile eggs only with a
// rooster near, a hen sitting on eggs until they hatch, a chick growing up, raw and roast chicken. Small simulations on a flat block world. No browser.
// Run: node apps/voxel/tests/husbandry.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js"; // the items of keeping birds are registered last, here
import {ITEM, items, recipes} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";
import {newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {CHICKEN, rulesKeyOf, WORLD_RULES} from "../src/game/farm/numbers.js";
import {stepBird, fedBy, layStep, fertileEgg, birdWord, hungerWord, sexFromRoll, sexedDef} from "../src/game/farm/needs.js";
import {liveBird, feedBird, realRules, isBird} from "../src/game/farm/flock.js";
import {cardOf, canDo} from "../src/game/farm/uses.js";
import {FARM_KINDS} from "../src/game/bestiary/farm.js";

/** The names of the parts a chicken look is authored with (decorations are folded into their host in the built model, so the raw list is what shows them). */
const partsOf = v => new Set(FARM_KINDS.chicken.raw(v).flat().map(p => p.name));

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

/** A flat world: grass at y = -1 (or stone when `grass` is false), air above. */
class FlatWorld {
  constructor(grass, age) { Object.assign(this, {minY: -64, seed: "penguin", grass, terrain: {age: {id: age}}}); }
  getBlock(x, y, z) { return y < -1 ? ID.stone : y === -1 ? (this.grass ? ID.grass : ID.stone) : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  topY() { return -1; }
}

/** A game with only what the bird rules read, and the farm's `own`. */
function barn({grass = false, age = "frontier"} = {}) {
  const log = {sounds: [], drops: [], says: [], eaten: 0};
  const world = new FlatWorld(grass, age), drops = new DropList();
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: n => log.sounds.push(n), drop: (key, n, x, y, z) => { log.drops.push([key, n]); drops.spawn(newStack(ITEM[key], n), [x, y, z]); }, particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    say: t => log.says.push(t), shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => { log.eaten++; }, drops,
  });
  const g = {world, mobs, drops, log, drop: (key, n, x, y, z) => { drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]); }, sound: n => log.sounds.push(n), say: t => log.says.push(t),
    particles: {burst: () => {}}, ages: {run: {clock: 0}}, seasons: {phase: 0.3}, sundries: {days: 0}, timeOfDay: 0};
  const farm = {g, own: m => { m.owned = true; }};
  return {g, farm, mobs, drops, log};
}
const bird = (mobs, sex, x = 0, z = 0, young = false) => mobs.spawn("chicken", x, 0, z, {variant: {hue: young ? "wy" : "w", sex}});
const eggsOf = (drops, key) => drops.list.filter(d => d.stack.id === ITEM[key]).reduce((s, d) => s + d.stack.n, 0);
/** Lives `days` game days in steps of `step` days; `each(day)` runs after each step. Season is a function of the day. */
function live(farm, birds, days, season, step = 0.05, each = () => {}) {
  const g = farm.g, start = g.ages.run.clock;
  for (let d = step; d <= days + 1e-9; d += step) {
    g.ages.run.clock = start + d;
    for (const m of birds) if (!m.removed) liveBird(farm, m, g.ages.run.clock, typeof season === "function" ? season(g.ages.run.clock) : season);
    each(g.ages.run.clock);
  }
}

test("the rules: the Frontier is real, the rest classic", () => {
  assert.equal(rulesKeyOf("frontier"), "real"); assert.equal(rulesKeyOf("home"), "classic"); assert.equal(rulesKeyOf("moon"), "classic");
  assert.deepEqual(WORLD_RULES, {frontier: "real"});
  assert.ok(realRules({world: new FlatWorld(true, "frontier")})); assert.ok(!realRules({world: new FlatWorld(true, undefined)}));
});

test("pure rules: hunger, starving, feed, laying, fertility, words", () => {
  assert.deepEqual(stepBird({hunger: 1, health: 4}, 2, {forage: false, maxHealth: 4}), {hunger: 0.75, health: 4, starved: false});
  near(stepBird({hunger: 0.5, health: 4}, 2, {forage: true, maxHealth: 4}).hunger, 0.35);
  assert.equal(stepBird({hunger: 0.1, health: 4}, 4, {forage: false, maxHealth: 4}).hunger, 0);
  assert.equal(stepBird({hunger: 0, health: 4}, 4, {forage: false, maxHealth: 4}).starved, true);
  assert.equal(stepBird({hunger: 0, health: 4}, 3, {forage: false, maxHealth: 4}).starved, false);
  assert.equal(fedBy(0.5, "wheat"), 0.75); assert.equal(fedBy(0.95, "wheat"), 1); assert.equal(fedBy(0.5, "stone"), null); near(fedBy(0.5, "wheat_seeds"), 0.6);
  const lay = layStep(0.5, 1, "summer", 1); near(lay.progress, 0.2); assert.equal(lay.eggs, 1);
  assert.equal(layStep(0.5, 1, "winter", 1).eggs, 0); assert.equal(layStep(0.5, 1, "summer", 0.1).eggs, 0);
  assert.equal(fertileEgg([12, 3]), true); assert.equal(fertileEgg([12, 20]), false); assert.equal(fertileEgg([]), false);
  assert.equal(birdWord({sex: "hen", young: false}), "Hen"); assert.equal(birdWord({sex: "rooster", young: false}), "Rooster"); assert.equal(birdWord({sex: "rooster", young: true}), "Chick");
  assert.equal(hungerWord(1), "Well fed"); assert.equal(hungerWord(0.3), "Hungry"); assert.equal(hungerWord(0), "Starving");
  assert.equal(sexFromRoll(0.1), "hen"); assert.equal(sexFromRoll(0.9), "rooster");
});

test("hen and rooster differ: name, size, voice, meat, parts", () => {
  const {mobs} = barn(), hen = bird(mobs, "hen"), rooster = bird(mobs, "rooster");
  assert.equal(hen.def.name, "Hen"); assert.equal(rooster.def.name, "Rooster");
  assert.equal(KINDS.chicken.name, "Chicken");
  assert.notEqual(hen.def.snd.idle, rooster.def.snd.idle); assert.equal(rooster.def.snd.idle, "bst_rooster_crow");
  assert.ok(rooster.body.h > hen.body.h && rooster.body.w > hen.body.w);
  const meat = m => m.def.drops.find(d => d[0] === "raw_chicken");
  assert.equal(meat(hen)[1], CHICKEN.meat.hen); assert.equal(meat(rooster)[1], CHICKEN.meat.rooster);
  const cock = partsOf({hue: "w", sex: "rooster"}), hn = partsOf({hue: "w", sex: "hen"}), ch = partsOf({hue: "wy", young: true, sex: "hen"});
  assert.ok(cock.has("plumeA") && cock.has("hackle") && cock.has("wattle"), "a rooster has plumes, a hackle and a wattle");
  assert.ok(!hn.has("plumeA") && !hn.has("hackle") && !hn.has("wattle") && hn.has("comb"), "a hen has only a small comb");
  const chick = bird(mobs, "hen", 0, 0, true);
  assert.ok(!ch.has("comb"), "a chick has no comb"); assert.equal(chick.variant.young, true);
  assert.equal(sexedDef(KINDS.chicken, "rooster"), sexedDef(KINDS.chicken, "rooster"), "memoised");
  assert.throws(() => sexedDef(KINDS.chicken, "drone"), /no sex/);
  const sexes = new Set(Array.from({length: 60}, () => mobs.spawn("chicken", 0, 0, 0).variant.sex)); assert.deepEqual([...sexes].sort(), ["hen", "rooster"]);
});

test("the card says what it is, and what it needs", () => {
  const {mobs} = barn(), hen = bird(mobs, "hen");
  const real = cardOf("chicken", {...hen.def, name: "Hen"}, null, "", true), classic = cardOf("chicken", KINDS.chicken, null, "", false);
  assert.equal(real.title, "Hen");
  assert.ok(real.uses.some(l => l.startsWith("Feed:")) && !real.uses.some(l => l.startsWith("Breed:")));
  assert.ok(classic.uses.some(l => l.startsWith("Breed:")) && !classic.uses.some(l => l.startsWith("Feed:")));
  assert.ok(canDo("chicken", {}, true).some(l => l.includes("rooster")));
});

test("items: fertile egg, raw chicken, roast chicken, and the kiln recipe", () => {
  for (const k of ["fertile_egg", "raw_chicken", "roast_chicken"]) assert.ok(ITEM[k] !== undefined, k);
  assert.equal(items[ITEM.roast_chicken].kind, "food"); assert.equal(items[ITEM.raw_chicken].kind, "material");
  for (const k of ["fertile_egg", "raw_chicken", "roast_chicken"]) assert.doesNotThrow(() => iconPixels(items[ITEM[k]], 32), `${k} draws an icon`); // a missing painter stops the whole game loading
  assert.ok(recipes.some(r => r.out === "roast_chicken" && r.station === "kiln" && r.in.some(([k]) => k === "raw_chicken")));
});

test("a fed hen with no rooster lays plain eggs: about 0.7 a day in summer, none in winter", () => {
  const {farm, mobs, drops} = barn(), hen = bird(mobs, "hen");
  hen.needs = {hunger: 1, layProgress: 0, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  const fedEveryDay = () => { hen.needs.hunger = 1; };
  live(farm, [hen], 10, "summer", 0.05, fedEveryDay);
  const plain = eggsOf(drops, "egg"); assert.ok(plain >= 6 && plain <= 8, `${plain} eggs in 10 summer days`);
  assert.equal(eggsOf(drops, "fertile_egg"), 0, "no rooster, no fertile egg");
  const before = plain; live(farm, [hen], 10, "winter", 0.05, fedEveryDay);
  assert.equal(eggsOf(drops, "egg"), before, "none in winter");
});

test("an unfed hen stops laying and starves in about 12 days on bare ground; she leaves nothing", () => {
  const {farm, mobs, drops, log} = barn(), hen = bird(mobs, "hen");
  hen.needs = {hunger: 1, layProgress: 0, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  let layingStopped = null, died = null;
  live(farm, [hen], 14, "summer", 0.05, day => {
    if (layingStopped === null && hen.needs.hunger < CHICKEN.layMinHunger) layingStopped = day;
    if (died === null && hen.removed) died = day;
  });
  assert.ok(layingStopped > 3 && layingStopped < 6, `stopped laying at day ${layingStopped}`);
  assert.ok(died > 10 && died < 13, `died at day ${died}`);
  assert.ok(log.says.some(t => /starved/.test(t)));
  assert.ok(!log.drops.some(([k]) => k === "raw_chicken" || k === "feather"), "a starved bird leaves no meat");
});

test("grass gives a little back: a hen on grass lasts about 17 days instead of 12, still not for ever", () => {
  const {farm, mobs} = barn({grass: true}), hen = bird(mobs, "hen");
  hen.needs = {hunger: 1, layProgress: 0, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  let died = null;
  live(farm, [hen], 40, "summer", 0.1, day => { if (died === null && hen.removed) died = day; });
  assert.ok(died > 15 && died < 19, `died at ${died}`);
});

test("winter: grass gives nothing", () => {
  const {farm, mobs} = barn({grass: true}), hen = bird(mobs, "hen");
  hen.needs = {hunger: 1, layProgress: 0, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  live(farm, [hen], 2, "winter", 0.1);
  near(hen.needs.hunger, 1 - 2 * CHICKEN.drainPerDay, 1e-6);
});

test("feed on the ground is pecked; feed in the hand fills the bar; a full bird refuses", () => {
  const {farm, g, mobs, drops, log} = barn(), hen = bird(mobs, "hen", 0, 0);
  hen.needs = {hunger: 0.3, layProgress: 0, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  g.drop("wheat", 3, 0.5, 0.3, 0);
  live(farm, [hen], 0.3, "summer", 0.01);
  assert.ok(hen.needs.hunger > 0.9 - 1e-6 && hen.needs.hunger <= 1, `bar ${hen.needs.hunger}`);
  assert.equal(drops.list.length === 0 ? 0 : drops.list[0].stack.n, 3 - Math.round((hen.needs.hunger - 0.3 + 0.3 * CHICKEN.drainPerDay) / CHICKEN.feed.wheat), "each peck takes one grain off the heap");
  hen.needs.hunger = 0.5;
  assert.equal(feedBird(farm, hen, {key: "wheat"}), true); assert.equal(log.eaten, 1); near(hen.needs.hunger, 0.75); assert.ok(hen.owned, "a fed bird is kept (saved)");
  hen.needs.hunger = 1;
  assert.equal(feedBird(farm, hen, {key: "wheat"}), true); assert.equal(log.eaten, 1, "a full bird eats nothing"); assert.ok(log.says.some(t => /is full/.test(t)));
  assert.equal(feedBird(farm, hen, {key: "stone"}), false);
});

test("a rooster near makes fertile eggs; a hen sits on them; they hatch both sexes after 0.7 day; chicks grow up in 4.6 days", () => {
  const {farm, mobs, drops, log} = barn(), hen = bird(mobs, "hen", 0, 0), rooster = bird(mobs, "rooster", 3, 0);
  for (const m of [hen, rooster]) m.needs = {hunger: 1, layProgress: 0.99, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  const keepFed = () => { for (const m of mobs.list) if (m.needs) m.needs.hunger = 1; };
  const firstEggs = []; let hatchedAt = null, hens = 0, roosters = 0;
  let sittingFrom = null;
  live(farm, [hen, rooster], 0.2, "summer", 0.05, day => { keepFed(); if (sittingFrom === null && hen.needs.sitting) sittingFrom = day; });
  assert.ok(eggsOf(drops, "fertile_egg") >= 1, "a fertile egg"); assert.equal(eggsOf(drops, "egg"), 0);
  assert.equal(hen.needs.sitting, true, "she sits on her eggs");
  const eggsAtStart = eggsOf(drops, "fertile_egg");
  hen.needs.layProgress = 0; // no more eggs: count the hatch
  live(farm, [hen, rooster], 1.2, "summer", 0.05, day => { keepFed(); hen.needs.layProgress = 0; if (hatchedAt === null && mobs.list.filter(m => m.variant.young).length) hatchedAt = day; });
  assert.ok(hatchedAt !== null, "chicks hatched");
  assert.ok(hatchedAt - sittingFrom >= 0.6 && hatchedAt - sittingFrom < 1.0, `hatched ${(hatchedAt - sittingFrom).toFixed(2)} days after she sat`);
  const chicks = mobs.list.filter(m => m.variant.young);
  assert.equal(chicks.length, eggsAtStart, "one chick per egg"); assert.equal(eggsOf(drops, "fertile_egg"), 0, "the eggs are gone");
  assert.ok(log.says.some(t => /hatch/.test(t)));
  for (const c of chicks) { assert.ok(c.owned, "kept"); assert.ok(c.body.h < KINDS.chicken.size[1] * 0.6, "chick body is small"); assert.ok(!partsOf(c.variant).has("comb")); }
  // grow up
  const c0 = chicks[0]; c0.needs.hunger = 1;
  live(farm, [c0], CHICKEN.adultDays + 0.2, "summer", 0.1, () => { c0.needs.hunger = 1; });
  assert.equal(c0.variant.young, false, "grown up"); assert.ok(partsOf(c0.variant).has("comb"), "its look has a comb now");
  assert.ok(c0.body.h >= (c0.variant.sex === "rooster" ? 0.69 : 0.6) - 1e-9, "full size");
  assert.equal(c0.def.name, c0.variant.sex === "hen" ? "Hen" : "Rooster");
});

test("a rooster out of range makes infertile eggs", () => {
  const {farm, mobs, drops} = barn(), hen = bird(mobs, "hen", 0, 0), rooster = bird(mobs, "rooster", 30, 0);
  for (const m of [hen, rooster]) m.needs = {hunger: 1, layProgress: 0.99, ageDays: 9, broodDays: 0, sitting: false, lastDay: 0};
  live(farm, [hen, rooster], 0.2, "summer", 0.05, () => { for (const m of mobs.list) m.needs.hunger = 1; });
  assert.ok(eggsOf(drops, "egg") >= 1); assert.equal(eggsOf(drops, "fertile_egg"), 0);
});

test("a chick that starves does not grow; a young bird is not meat", () => {
  const {farm, mobs, log} = barn(), chick = bird(mobs, "hen", 0, 0, true);
  chick.needs = {hunger: 0, layProgress: 0, ageDays: 1, broodDays: 0, sitting: false, lastDay: 0};
  live(farm, [chick], 2, "summer", 0.1);
  assert.equal(chick.needs.ageDays, 1, "no growth while the bar is empty");
  const other = bird(mobs, "rooster", 5, 5, true); mobs.kill(other);
  assert.ok(log.drops.every(([k]) => k !== "raw_chicken"), "a chick drops only a feather");
  const hen = bird(mobs, "hen", 9, 9); mobs.kill(hen);
  assert.ok(log.drops.some(([k]) => k === "raw_chicken") && log.drops.some(([k]) => k === "feather"), "a grown hen drops meat and a feather");
});

console.log(`husbandry: ${passed} tests passed`);
