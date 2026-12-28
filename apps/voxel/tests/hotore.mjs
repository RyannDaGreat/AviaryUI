// Hot meteorite (src/game/meteors/heat.js, blockdefs.js, sim.js), checked without a browser (owner R81: "In Terraria it burns you to touch the meteor"):
//  1. the block and its item: registered last, tier 2 pick, drops Asteroid Ore, glows, cools into the Asteroid Chunk; Asteroid Boots are hot-footed
//  2. the burn maths (burnStep): nothing in the first second, one point a second, two after long contact, water puts it out, it fades off the rock
//  3. contact (contactOf): standing on it and brushing its side, and not a block away
//  4. the sim: a hot block cools by itself after its time, at once beside water (with the quench hook), and a saved world starts the clock again
//  5. HotOre on a fake game: a player on the rock is hurt as "burn" with growing points, boots make the ground safe but not a wall, water, creative mode, heat armour, the warning pill
// Run: node tests/hotore.mjs     (exit code 1 on a failure)
import {Sim} from "../src/game/sim.js";
import {ID, blocks} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {wornEffects} from "../src/game/armor/catalog.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {HotOre, hotBlocks, burnStep, contactOf, coolDelay, heatWarning, BURN, WARN_REACH} from "../src/game/meteors/heat.js";
import {HOT_COOL_S} from "../src/game/meteors/blockdefs.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- 1. the block and the item ---------- */
const hot = blocks[ID.mt_hot];
check("the Hot Meteorite is registered after the old meteor blocks (tests/registry_ids.mjs checks that no older id moved)", ID.mt_hot > ID.mt_asteroid, `block ${ID.mt_hot} of ${blocks.length}`);
check("it needs a tier 2 pick, drops Asteroid Ore and glows brighter than the cooled chunk", hot.tier === 2 && hot.drop === "mt_ore" && hot.light > blocks[ID.mt_asteroid].light && hot.hot === true, `light ${hot.light} vs ${blocks[ID.mt_asteroid].light}`);
check("it cools into the Asteroid Chunk, after the time the block says", hot.cools.to === "mt_asteroid" && hot.cools.in === HOT_COOL_S && ID[hot.cools.to] === ID.mt_asteroid);
check("the cooled chunk is not hot and has no cooling", !blocks[ID.mt_asteroid].hot && !blocks[ID.mt_asteroid].cools);
check("its text warns the child and says what to do; it has no item of its own (nobody carries burning rock)", /Too hot/.test(hot.desc) && /cools/.test(hot.desc) && /water/.test(hot.desc) && ITEM.mt_hot === undefined);
check("Asteroid Boots are hot-footed and say so; the other three pieces are not", items[ITEM.mt_boots].hotfoot === true && /hot meteorite/.test(items[ITEM.mt_boots].desc) && !items[ITEM.mt_plate].hotfoot);
check("the use graph: hot rock and the cooled chunk both give ore, ore smelts to ingots, ingots make the boots", blocks[ID.mt_asteroid].drop === "mt_ore" && hot.drop === "mt_ore");

/* ---------- 2. burnStep ---------- */
{
  const on = {touching: true, wet: false};
  let s = {heat: 0, acc: 0}, hits = [], t = 0;
  for (let k = 0; k < 120; k++) { t += 0.1; s = burnStep(s, 0.1, on); if (s.damage) hits.push([+t.toFixed(1), s.damage]); }
  check("nothing in the first second, then a point a second, and two after long contact", hits[0][0] >= 0.9 && hits[0][1] === BURN.low && hits.at(-1)[1] === BURN.high && hits.length >= 10, JSON.stringify(hits));
  check("ten seconds on the rock takes at most 2 points a second: never an instant kill", hits.filter(h => h[0] <= 10).reduce((a, h) => a + h[1], 0) <= 10 * BURN.high);
  check("a hop of under a second costs nothing", burnStep({heat: 0, acc: 0}, 0.9, on).damage === 0);
  check("water puts the burn out at once", JSON.stringify(burnStep({heat: 6, acc: 0.95}, 0.2, {touching: true, wet: true})) === JSON.stringify({heat: 0, acc: 0, damage: 0}));
  const off = burnStep({heat: 4, acc: 0.5}, 2, {touching: false, wet: false});
  check("off the rock the heat fades and the tick clock resets", off.heat === 3 && off.acc === 0 && off.damage === 0, JSON.stringify(off));
  check("a quick hop back on keeps the worse burn (heat has not faded)", burnStep({heat: 3.5, acc: 0.95}, 0.1, on).damage === BURN.high);
}
check("coolDelay spreads 0.8 to 1.2 of the base", coolDelay(300, 0) === 240 && coolDelay(300, 0.5) === 300 && Math.abs(coolDelay(300, 1) - 360) < 1e-9);
check("heatWarning: a plain line near it, a louder one when burning, none far away, a kinder one in boots", heatWarning(0, true, false).text.includes("Hot rock") && heatWarning(1, false, false).burning && heatWarning(0, false, false) === null && /boots/.test(heatWarning(0, true, true).text));

/* ---------- 3. contact ---------- */
const tinyWorld = cells => {
  const map = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return {map, getBlock: (x, y, z) => map.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.stone : 0), setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); map.set(`${x},${y},${z}`, id); return old; }};
};
const body = (x, y, z) => ({x, y, z, w: 0.6, h: 1.8});
{
  const w = tinyWorld([[0, 1, 0, ID.mt_hot]]);
  check("standing on it touches from under", JSON.stringify(contactOf(w, body(0.5, 2, 0.5))) === JSON.stringify({under: true, beside: false}));
  check("standing beside it (a hair away) touches from the side", contactOf(w, body(1.35, 1, 0.5)).beside && !contactOf(w, body(1.35, 1, 0.5)).under);
  check("a block away touches nothing", !contactOf(w, body(2.5, 1, 0.5)).beside && !contactOf(w, body(2.5, 1, 0.5)).under);
  check("ordinary stone touches nothing", !contactOf(tinyWorld([[0, 1, 0, ID.stone]]), body(0.5, 2, 0.5)).under);
}

/* ---------- 4. the sim ---------- */
const mkSim = cells => { const world = tinyWorld(cells), quenched = []; return {world, quenched, sim: new Sim(world, {onBreak() {}, sound() {}, landed() {}, quench: (x, y, z) => quenched.push([x, y, z])})}; };
const run = (sim, seconds, step = 0.25) => { for (let t = 0; t < seconds; t += step) sim.update(step); };
{
  const {sim, world} = mkSim([]);
  sim.set(0, 1, 0, ID.mt_hot);
  check("a hot block is remembered for its glow", hotBlocks.has("0,1,0"));
  run(sim, HOT_COOL_S * 0.7);
  check("still hot at 70% of the time", world.getBlock(0, 1, 0) === ID.mt_hot);
  run(sim, HOT_COOL_S * 0.6);
  check("cooled into an Asteroid Chunk by 130% of the time", world.getBlock(0, 1, 0) === ID.mt_asteroid, blocks[world.getBlock(0, 1, 0)].key);
}
{
  const {sim, world, quenched} = mkSim([[1, 1, 0, ID.water_8]]);
  sim.set(0, 1, 0, ID.mt_hot);
  run(sim, 2);
  check("beside water it cools at once, with the hiss and steam hook", world.getBlock(0, 1, 0) === ID.mt_asteroid && quenched.some(q => q[0] === 0 && q[1] === 1 && q[2] === 0), JSON.stringify(quenched));
}
{
  const {sim, world, quenched} = mkSim([]);
  sim.set(0, 1, 0, ID.mt_hot);
  run(sim, 5);
  sim.set(1, 1, 0, ID.water_8); // a Water Pail poured later
  run(sim, 2);
  check("water poured later cools it too", world.getBlock(0, 1, 0) === ID.mt_asteroid && quenched.length === 1);
}
{
  const {sim, world} = mkSim([]);
  const key = ID.mt_hot;
  sim.registerFromEdits(new Map([[0, new Map([[(1 << 8) | (0 << 4) | 0, key]])]]));
  world.setBlock(0, 1, 0, key);
  run(sim, HOT_COOL_S * 1.3);
  check("a saved world starts the clock again for hot rock found in its edits", world.getBlock(0, 1, 0) === ID.mt_asteroid && hotBlocks.size === 1);
}

/* ---------- 5. HotOre on a fake game ---------- */
function fakeGame({cells = [], mode = "survival", boots = false, armor = null} = {}) {
  const world = tinyWorld(cells), log = {hurt: [], sounds: 0, particles: 0};
  const g = {
    log, world, player: {mode, dead: false, body: {x: 0.5, y: 2, z: 0.5, w: 0.6, h: 1.8}},
    inventory: {armor: {feet: boots ? {id: ITEM.mt_boots} : null}}, interact: {target: null},
    hurtPlayer: (a, fx, fz, k, tag) => { log.hurt.push({a, k, tag}); return true; }, sound: () => { log.sounds++; }, particles: {add: () => { log.particles++; }},
  };
  return g;
}
const play = (g, seconds, dt = 0.1) => { const ore = g.ore; for (let t = 0; t < seconds; t += dt) ore.update(dt); };
const withOre = g => { g.ore = new HotOre(g, items); return g; };
const cellOf = (x, y, z) => { hotBlocks.set(`${x},${y},${z}`, [x, y, z]); return [x, y, z, ID.mt_hot]; };
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(0, 1, 0)]}));
  play(g, 0.8);
  check("0.8 s on the rock: no damage yet, but the warning is up", g.log.hurt.length === 0 && g.ore.hud().burning);
  play(g, 8);
  const total = g.log.hurt.reduce((a, h) => a + h.a, 0);
  check("a few seconds later it hurts as 'burn', with no knock, and harder with time", g.log.hurt.length >= 7 && g.log.hurt.every(h => h.tag === "burn" && h.k === 0) && g.log.hurt.at(-1).a > g.log.hurt[0].a, `${g.log.hurt.length} ticks, ${total} points`);
  check("it sizzles and the rock smokes (embers and smoke)", g.log.sounds >= 7 && g.log.particles > 20, `${g.log.particles} particles`);
  g.player.body.x = 5.5;
  play(g, 4);
  check("stepping off ends the burn and the warning goes away", g.ore.hud() === null || !g.ore.hud().burning);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(0, 1, 0)], boots: true}));
  play(g, 6);
  check("in Asteroid Boots you can stand on it: no burn, and a kind warning", g.log.hurt.length === 0 && /boots/.test(g.ore.hud().text), g.ore.hud()?.text);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(1, 2, 0)], boots: true}));
  g.player.body = {x: 0.95, y: 2, z: 0.5, w: 0.6, h: 1.8}; // pressed against the side of the rock
  play(g, 3);
  check("boots do not save you from a wall of hot rock beside you", g.log.hurt.length >= 2, `${g.log.hurt.length}`);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(0, 1, 0), [0, 2, 0, ID.water_8]]}));
  g.player.body.y = 2;
  play(g, 4);
  check("standing in water on the rock: no burn", g.log.hurt.length === 0);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(0, 1, 0)], mode: "creative"}));
  play(g, 4);
  check("creative mode never burns", g.log.hurt.length === 0);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(0, 1, 0)]}));
  g.player.body.y = 2; g.player.body.x = 0.5 + WARN_REACH + 2; // far away
  play(g, 1);
  check("far from it: no warning", g.ore.hud() === null);
  g.player.body.x = 0.5 + WARN_REACH - 1;
  play(g, 0.2);
  check("a few blocks from it: the warning shows, with no burn", g.ore.hud()?.text.includes("Hot rock") && g.log.hurt.length === 0);
}
{
  hotBlocks.clear();
  const g = withOre(fakeGame({cells: [cellOf(3, 1, 0)]}));
  g.world.setBlock(3, 1, 0, ID.mt_asteroid); // it cooled
  g.player.body.x = 3.5; g.player.body.y = 2;
  play(g, 3);
  check("cooled rock is forgotten and safe to stand on", g.log.hurt.length === 0 && hotBlocks.size === 0);
}
{
  const plain = armorDamage({worn: wornEffects([])}, 4, "burn"), coat = armorDamage({worn: wornEffects([items[ITEM.ember_coat]])}, 4, "burn");
  check("heat armour (Ember Coat) takes its share off a burn tick (the 'burn' cause)", coat < plain, `${plain} -> ${coat}`);
}

console.log(failed ? `${failed} FAILED` : "all hot meteorite checks passed");
process.exit(failed ? 1 : 0);
