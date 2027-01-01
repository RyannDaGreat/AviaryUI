// The player takes blocks out of workshops (Coldfield, town 1). The people who work there must mend the hole from the crates of the workshop with the player's verbs, the same way a household mends its house
// (tests/frontier_mend_took.mjs): a worker is SEEN going to the hole, the sim is NOT asked (no town stock pays), items are counted, and when nothing can be had (a trade with no crate, an empty crate) the reason is said
// where a watcher reads it (the person's card, the workshop card line `mendWhy`, a line of the town log).
// Run: node tests/frontier_mend_work.mjs [--hours 12] [--tick 0.1] [--only name]
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {addFieldWork, tickField} from "../src/game/frontier/match/fieldhead.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {atWork} from "../src/game/frontier/world/tradeerrands.js";
import {MendErrands, placeWords, mendWords, fittingKeys, goodOfItem} from "../src/game/frontier/world/mendrun.js";
import {ITEM, recipes} from "../src/game/items.js";
import {craftPlan} from "../src/game/actor/craftplan.js";
import {blocks, ID} from "../src/game/blocks.js";
import {REACH} from "../src/game/blockwork.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const onlyAt = process.argv.indexOf("--only"), ONLY = onlyAt < 0 ? "" : process.argv[onlyAt + 1];
const HOURS = argOf("hours", 12), TICK = argOf("tick", 0.1), DAY_HOURS = 24; // a worker within the player's own reach (REACH.survival, 5 blocks, flat) of the hole is "seen at it"
const TOWN = 1, HALF_CELL = Math.SQRT1_2; // the reach is to the nearest point of the block, which is up to half a cell diagonal nearer than its centre
const LUNCH = 0.3, MORNING = 0.1694; // times of day (fraction of a day): the lunch break of a worker's day (tradeerrands.js atWork: 0.3 is lunch), and a morning hour before the first stretch is over
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// buying (job 2): the last resort of a mend that has no block, against a fake shop desk that records what the mend asks of it (the real desk is market9's, tests/frontier_errand.mjs)
check(goodOfItem("oak_planks") === "plank" && goodOfItem("cobble") === "stone" && goodOfItem("oak_log") === "wood" && goodOfItem("stone_brick") === null, "goodOfItem: planks are the good plank, cobble stone, logs wood; a stone brick has no good");
check(goodOfItem("rubble") === "stone" && goodOfItem("#plank") === "plank", "goodOfItem: the raw stone of a recipe, rubble, is the quarrier's good; a tag spec is its good");
{ // a block no good stands for (a stone wall) is made by the player's recipes: rubble -> stone (by hand) -> stone brick (bench) -> stone wall (bench)
  const held = n => spec => (spec === "rubble" ? n : 0), full = craftPlan("stone_wall", 1, recipes, held(8)), none = craftPlan("stone_wall", 1, recipes, held(0));
  check(JSON.stringify(full.crafts.map(c => [c.recipe.out, c.recipe.station, c.times])) === '[["stone","hand",4],["stone_brick","bench",1],["stone_wall","bench",1]]' && full.short.length === 0 && full.stations.join() === "bench" && JSON.stringify(full.take) === '[["rubble",8]]', "craftPlan: a stone wall from 8 rubble is 4 stone by hand, 1 craft of bricks and 1 of walls at a bench");
  check(JSON.stringify(none.short) === '[["rubble",8]]' && none.stations.join() === "bench", "craftPlan: with nothing held the raw input short is 8 rubble, and a bench is still named");
  check(craftPlan("stone_wall", 1, recipes, spec => (spec === "stone_wall" ? 1 : 0)).crafts.length === 0, "craftPlan: what is held needs no craft");
}
{ // the tell at the door: with nobody of the household out of doors the witness walks to the door and tells whoever comes home first; he gives up when he may no longer stand there
  const s = {pair: {name: "house", lot: {kind: "house", x0: 0, z0: 0, x1: 8, z1: 8, face: "s"}}}, at = x => ({person: {id: x, name: `P${x}`}, mob: {body: {x, y: 41, z: 9}}}), witness = at(1);
  let members = [], why = null;
  const desk = {work: {rt: {g: {world: {}}}}, entriesOf: () => members, listeners: MendErrands.prototype.listeners, tellWhy: (m, onTheTell) => (m === witness ? why : null)}, [walk, wait] = MendErrands.prototype.doorSteps.call(desk, s, witness);
  check(walk.walk().x === 4.5 && walk.walk().z === 9.5 && /walk to the door of the house/.test(walk.label), "doorSteps: the witness walks to the cell in front of the door (face s: z one past the lot)");
  const looks = wait.steps();
  check(looks.length === 2 && looks[0].label === "look for someone coming home" && looks[1].steps, "doorSteps: nobody about: one look, then the wait again");
  members = [at(30), at(3)];
  const told = wait.steps();
  check(told.length === 1 && told[0].label === "tell P3" && told[0].job().finish().told === 3, "doorSteps: the first member within talking range is told (not the one far off)");
  members = []; why = "is asleep";
  check((() => { try { wait.steps(); return false; } catch (e) { return /gave up waiting at the door of the house: is asleep/.test(e.message); } })(), "doorSteps: a witness who may not stand there says so in words and gives up");
}
{
  const asked = [], desk = {said: ["Edda Fry did not buy: too dear"], errands: new Map(), activeErrand(id) { return this.errands.get(id); }, errand(id, good, units) { asked.push([id, good, units]); this.errands.set(id, {good, units}); }};
  const rt = {shoppingOn: true, shop: desk}, mends = {work: {rt}}, e = {person: {id: 7, name: "Edda Fry"}}, buy = key => MendErrands.prototype.buy.call(mends, e, key);
  check(/goes to buy plank with their own coin/.test(buy("oak_planks")) && JSON.stringify(asked) === '[[7,"plank",1]]', "buy: the person is sent to buy 1 plank with their own coin (the shop errand is asked once)");
  check(/already buying plank \(Edda Fry did not buy: too dear\)/.test(buy("oak_planks")) && asked.length === 1, "buy: a person already on the errand is not sent twice; what the shop said is repeated");
  check(/no good of the town stands for stone brick/.test(buy("stone_brick")), "buy: a block no good stands for says so");
  rt.shoppingOn = false;
  check(/this world has no shops/.test(buy("oak_planks")), "buy: a world without shops says so");
}

// pure helpers
check(placeWords({pair: {name: "smith", lot: {kind: "workplace:smith"}}}) === "the smith workshop" && placeWords({pair: {name: "house", lot: {kind: "house"}}}) === "the house" && placeWords({pair: {name: "tavern", lot: {kind: "venue:tavern"}}}) === "the tavern", "placeWords: house, workshop by trade, venue by name");
check(JSON.stringify(fittingKeys(["oak_planks", "pine_planks", "oak_log"], "oak_planks")) === '["pine_planks"]' && fittingKeys(["oak_planks", "oak_log"], "oak_planks").length === 0 && fittingKeys(["stone_brick", "cobble"], "stone_brick").length === 0, "fittingKeys: another plank the building shows fits; none shown, none offered; stone has no family");
check(mendWords("Odo", "no crate", "the smith workshop") === "Odo cannot mend the hole in the smith workshop: no crate", "mendWords names the place");

const wallOf = (model, ground, only) => model.find(b => b[1] === ground + 1 && (!only || itemKeyOfBlock(b[3]) === only) && !/door/i.test(blocks[b[3]].name) && itemKeyOfBlock(b[3]) && !blocks[b[3]].container).slice(0, 3);

/**
 * Command. One case in its own town: the player takes a wall block out of the workshop of `lot` (a drop lying at the hole, a crate of the workshop holding one, or nothing), and the town runs HOURS game hours at TICK seconds a tick.
 * @param {{place: string, give: string, when: number}} spec @returns {object} what happened
 */
function runHole(spec) {
  const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId: TOWN, sim, work: true, builders: true});
  addFieldWork(head);
  const {rt, world} = head, g = rt.g;
  rt.clock = spec.when;
  const s = [...rt.mender.structs.values()].find(t => t.kind === "lot" && t.planTown.id === TOWN && t.pair.name === spec.place); // a place is named by its kind, never by lot corner: every re-bake of the plan moves the lots
  const model = rt.mender.modelOf(s), ground = Math.min(...model.map(b => b[1])), cell = wallOf(model, ground, spec.item), id = model.find(b => b[0] === cell[0] && b[1] === cell[1] && b[2] === cell[2])[3], item = itemKeyOfBlock(id);
  const was = world.getBlock(...cell); world.setBlock(...cell, 0); rt.mender.onBlock(cell[0], cell[1], cell[2], was, 0, true); // the player's own mining
  const crates = rt.actors.mends.cratesOf(s);
  if (spec.give === "other") { // a plank of another wood: only a stand-in when the building shows it somewhere, so one block of it is added to the model (no generated town shows two woods)
    model.push([cell[0], cell[1] + 8, cell[2], ID.pine_planks]);
    const c = crates[0], k = `${c.x},${c.y},${c.z}`, slots = g.containers.get(k) ?? Array(27).fill(null); slots[slots.findIndex(x => !x)] = {id: ITEM.pine_planks, n: 1}; g.containers.set(k, slots);
  }
  if (spec.give === "drop") g.drops.spawn({id: ITEM[item], n: 1}, [cell[0] + 0.5, cell[1] + 0.3, cell[2] + 0.5], [0, 0, 0]);
  if (spec.give === "crate") { const c = crates[0], k = `${c.x},${c.y},${c.z}`, slots = g.containers.get(k) ?? Array(27).fill(null); slots[slots.findIndex(x => !x)] = {id: ITEM[item], n: 1}; g.containers.set(k, slots); }
  const lotNear = s.pair.lot, nearLot = (x, z) => x >= lotNear.x0 - 3 && x <= lotNear.x1 + 3 && z >= lotNear.z0 - 3 && z <= lotNear.z1 + 3;
  const count = name => { // the drops around the lot and the crates of the structure: the town's woodcutters and carriers add and take logs elsewhere by themselves, so a town-wide count moves with no mending
    let n = 0; for (const d of g.drops.list) if (d.stack.id === ITEM[name] && nearLot(d.body.x, d.body.z)) n += d.stack.n;
    for (const c of crates) for (const st of g.containers.get(`${c.x},${c.y},${c.z}`) ?? []) if (st && st.id === ITEM[name]) n += st.n;
    return n;
  };
  const members = new Set(rt.mender.householdOf(s).map(p => p.id)), used = spec.used ?? item, before = count(used), start = rt.clock, log0 = rt.events.length, cards = new Set(), asked = {n: 0}, original = rt.sim?.command;
  rt.sim = {command: async c => { asked.n++; return original ? original(c) : sim.command(c); }};
  let nearest = Infinity, closedAt = null, firstTask = null, firstAt = null, knowAt = null;
  runDays(head, HOURS / DAY_HOURS, {tick: TICK, onTick: h => {
    tickField(h, TICK); rt.actors.update(TICK); rt.mender.notice().catch(e => { throw e; });
    for (const e of h.entries) if (members.has(e.person.id) && e.mob) {
      const said = rt.avatars.notes.get(e.person.id); if (!said) continue;
      if (!cards.size) firstAt = (h.rt.clock - start) * DAY_HOURS, firstTask = `${e.person.name} at work: ${atWork(e.person, h.rt.clock % 1)} at ${(h.rt.clock % 1 * DAY_HOURS).toFixed(2)} h`; // what the day had them doing when the mend began
      cards.add(`${e.person.name} ${said}`);
      nearest = Math.min(nearest, Math.hypot(e.mob.body.x - (cell[0] + 0.5), e.mob.body.z - (cell[2] + 0.5)));
    }
    if (knowAt === null && s.told.size) knowAt = (h.rt.clock - start) * DAY_HOURS; // the hole entered the told set: the place knows (main's ruling: the bar counts from here)
    if (!s.holes.size && closedAt === null) closedAt = h.rt.clock;
  }});
  return {s, knowAt, firstAt, cell, item, id, members, nearest, cards: [...cards], firstTask, hours: closedAt === null ? null : (closedAt - start) * DAY_HOURS, block: world.getBlock(...cell), crates: crates.length, used, before, after: count(used), asked: asked.n,
    lines: rt.events.slice(log0).filter(e => e.kind === "stuck").map(e => e.text), words: s.mendWhy ?? ""};
}

const CASES = {
  "baker workshop, a crate of it holds the block, at lunch": {place: "baker", give: "crate", when: LUNCH},
  "baker workshop, a crate of it holds the block, in the working morning": {place: "baker", give: "crate", when: 0.14},
  "woodcutter workshop, its chest holds the block, at the first work stretch": {place: "woodcutter", give: "crate", when: 0.14},
  "baker workshop, the digging dropped the block at the hole, at lunch": {place: "baker", give: "drop", when: LUNCH},
  "woodcutter workshop, its chest holds the block, at lunch": {place: "woodcutter", give: "crate", when: LUNCH},
  "baker workshop, an oak planks block is gone, a crate holds a pine planks block that the building shows": {place: "baker", give: "other", item: "oak_planks", used: "pine_planks", when: LUNCH},
  "tavern, nobody works there: the people who use it mend it from a crate of it": {place: "tavern", give: "crate", when: LUNCH},
  "smith workshop, no crate of its own, nothing to be had": {place: "smith", give: "nothing", when: LUNCH, refused: /no crate of the smith workshop or the house they live in holds one.*this world has no shops/},
  "baker workshop, its crate is empty and the block is nowhere": {place: "baker", give: "nothing", when: LUNCH, refused: /no crate of the baker workshop or the house they live in holds one.*this world has no shops|lack.*this world has no shops/},
};
for (const [name, spec] of Object.entries(CASES)) {
  if (ONLY && !name.includes(ONLY)) continue;
  const r = runHole(spec), label = `${name} (${r.item} at ${r.cell})`, place = placeWords(r.s);
  console.log(`  ${label}: workers ${r.members.size}, crates ${r.crates}, t_know ${r.knowAt?.toFixed(2)} h, t_start ${r.firstAt?.toFixed(2)} h (start minus know ${r.knowAt === null || r.firstAt === null ? "-" : (r.firstAt - r.knowAt).toFixed(2)}), t_close ${r.hours?.toFixed(2)} h (the mend began: ${r.firstTask}); nearest on the mend ${r.nearest.toFixed(1)}; cards ${JSON.stringify(r.cards)}; why "${r.words}"; log ${JSON.stringify(r.lines)}; ${r.used} ${r.before} -> ${r.after}`);
  check(r.members.size > 0, `${label}: the workshop has workers`);
  check(r.asked === 0, `${label}: the sim was not asked (no town stock pays for a workshop's wall)`);
  if (spec.refused) {
    check(r.hours === null && r.block === 0, `${label}: the hole stays (nothing is conjured)`);
    check(r.lines.some(l => spec.refused.test(l)) && spec.refused.test(r.words) && r.words.includes(`cannot mend the hole in ${place}`), `${label}: the reason is in the town log and on the workshop card`);
    check(r.cards.some(c => spec.refused.test(c)), `${label}: the reason is on a person's card`);
  } else {
    check(r.hours !== null && r.hours < HOURS && r.block === (spec.used ? ID[spec.used] : r.id), `${label}: the block is back within ${HOURS} game hours (${r.hours?.toFixed(2)} h)`);
    check(r.after === r.before - 1, `${label}: exactly the one block left the crate or the ground for the wall (${r.before} -> ${r.after})`);
    check(r.cards.some(c => c.includes(`in ${place}`)), `${label}: the card names the place (${place})`);
    if (spec.used) check(r.cards.some(c => c.includes(`in place of ${r.item.replace(/_/g, " ")}, which is lacking`)), `${label}: the card says what was chosen and what was lacking`);
  }
  check(![...r.cards, r.words, ...r.lines].some(t => /\d:\d\d|\d h\b|o.clock/.test(t)), `${label}: no word cites a clock hour`);
  check(r.cards.some(c => /is going to look at the hole/.test(c)) && r.nearest <= REACH.survival + HALF_CELL, `${label}: a worker was seen going to the hole (nearest ${r.nearest.toFixed(1)} blocks)`);
}
console.log(failed ? failed + " FAILED" : "all frontier mend work checks pass");
process.exit(failed ? 1 : 0);
