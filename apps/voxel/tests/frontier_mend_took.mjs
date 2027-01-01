// The player takes blocks out of occupied houses (the real play-test: the Gale house of Coldfield, town 1, the first house with a Gale in its household). The household must get a block by the normal ways (the drop lying at the hole,
// a crate holding one, a hand recipe from what a crate holds), a member must be SEEN going to the hole, and when nothing can be had the reason must be said where a watcher reads it (the person's card text, the house
// card line `mendWhy`, a line of the town log: rt.events). Items are counted; no store of the town pays; the sim is not asked.
// Run: node tests/frontier_mend_took.mjs [--hours 8] [--tick 0.1] [--when 0.3694] [--only name]
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {addFieldWork, tickField} from "../src/game/frontier/match/fieldhead.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {noteOf, refusalDoing, lackText, withArticle} from "../src/game/frontier/world/mendrun.js";
import {insideCell, standSpotForDrop} from "../src/game/frontier/world/actorwork.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {ITEM} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";
import {REACH} from "../src/game/blockwork.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const onlyAt = process.argv.indexOf("--only"), ONLY = onlyAt < 0 ? "" : process.argv[onlyAt + 1];
const HOURS = argOf("hours", 8), TICK = argOf("tick", 0.1), DAY_HOURS = 24, LOOK_RANGE = REACH.survival; // a member within the player's own reach (REACH.survival, blocks, flat) of the hole is "seen at it"
const WHEN = argOf("when", 0.3694); // time of day the blocks are taken out (the play-test: 08:52)
// Houses are named by what they hold, never by lot corner: every re-bake of the plan moves the lots (490,433 -> 489,434 -> gone), which made this test crash twice.
const TOWN = 1, GALE = "a Gale household", FIVE = "a household of 5", HOUSE_KINDS = {[GALE]: members => members.some(p => /Gale$/.test(p.name)), [FIVE]: (members, adults) => members.length === 5 && adults >= 2}; // two adults: a household of children and elders has nobody who can mend, and a hole in its house is told to the town instead (frontier_mend_tell)
const NO_CRATE = /cannot mend the hole in the house: no crate/;
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// pure helpers
check(withArticle("oak planks") === "oak planks" && withArticle("oak log") === "an oak log" && withArticle("crate") === "a crate", "withArticle: no article before a plural name");
check(noteOf("take crate", "crate") === "is getting a crate to mend the hole in the house" && noteOf("walk to look at the hole", "crate") === "is going to look at the hole in the house" && noteOf("set crate", "crate") === "is mending the hole in the house", "noteOf: the words follow the step the body is at");
check(refusalDoing("no crate") === "cannot mend the hole in the house: no crate" && lackText([["#plank", 6], ["stick", 2]]) === "6 plank, 2 stick", "refusalDoing, lackText");
check(insideCell({x: 5.5, y: 40, z: 5.5}, {x: 5, y: 40, z: 5}) && !insideCell({x: 6.5, y: 40, z: 5.5}, {x: 5, y: 40, z: 5}), "insideCell: the column and the height of the cell only");
{
  const solid = new Set(["5,39,5", "4,39,5", "5,39,4", "6,39,5", "5,39,6", "4,39,4", "6,39,6", "4,39,6", "6,39,4"]), world = {getBlock: (x, y, z) => solid.has(`${x},${y},${z}`) ? 1 : 0};
  const spot = standSpotForDrop(world, {x: 5.5, y: 40.3, z: 5.5}, [0.5, 40, 5.5], [{x: 5, y: 40, z: 5}]);
  check(spot && spot.x === 4.5 && spot.z === 5.5 && spot.y === 40, "standSpotForDrop: a drop lying in a hole is picked up from the side the body comes from, not from inside the hole");
}

// pickers: where the player digs (model = the house's blocks, ground = its floor level)
const wallBeside = (model, ground, door) => model.find(b => b[1] === ground + 1 && Math.abs(b[0] - door[0]) + Math.abs(b[2] - door[2]) === 1 && !/door/i.test(blocks[b[3]].name) && itemKeyOfBlock(b[3]));
const PICK = {
  crate: model => model.find(b => itemKeyOfBlock(b[3]) === "crate").slice(0, 3), // the Gale house's is 493,41,434 (GALE_CRATE)
  roof: (model, ground) => model.filter(b => b[1] === ground + 4 && itemKeyOfBlock(b[3])).sort((a, b) => a[0] - b[0] || a[2] - b[2])[0].slice(0, 3),
  besideDoor: (model, ground) => wallBeside(model, ground, model.find(b => /door/i.test(blocks[b[3]].name))).slice(0, 3),
  otherSideOfDoor: (model, ground) => { const door = model.find(b => /door/i.test(blocks[b[3]].name)), beside = wallBeside(model, ground, door), next = model.find(b => b[0] === 2 * door[0] - beside[0] && b[1] === ground + 1 && b[2] === 2 * door[2] - beside[2]); return next.slice(0, 3); }, // the wall block on the far side of the door from wallBeside's: a drop there lies against the door-step, and the stand spot the body picks it up from is a block above the ground it is told to stand on (the Gale house: 495,41,441)
  wallHigh: (model, ground) => model.find(b => b[1] === ground + 3 && itemKeyOfBlock(b[3]) === "oak_planks").slice(0, 3),
  wall: (model, ground) => model.find(b => b[1] === ground + 1 && !/door/i.test(blocks[b[3]].name) && itemKeyOfBlock(b[3]) && !blocks[b[3]].container).slice(0, 3),
};

/**
 * Command. One case in its own town: for each hole spec the player takes the block at the cell its picker chooses out of a house with a household (a drop lying at the hole, a crate holding one, a crate holding the `stock`, or nothing is
 * left), and the town runs HOURS game hours at TICK seconds a tick. Returns, for each hole, what happened.
 * @param {Array<{lot?: number[], pick: string, give: string, stock?: Array<[string, number]>}>} specs
 * @returns {Array<object>}
 */
function runHoles(specs) {
  const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId: TOWN, sim, work: true, builders: true});
  addFieldWork(head);
  const {rt, world} = head, g = rt.g;
  rt.sim = {command: async c => sim.command(c)};
  rt.clock = WHEN;
  const houses = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && s.planTown.id === TOWN && rt.mender.householdOf(s).length).sort((a, b) => a.pair.lot.x0 - b.pair.lot.x0);
  const count = name => {
    let n = 0; for (const d of g.drops.list) if (d.stack.id === ITEM[name]) n += d.stack.n;
    for (const a of rt.actors.byPerson.values()) n += a.count(name);
    for (const slots of g.containers.values()) for (const st of slots) if (st && st.id === ITEM[name]) n += st.n;
    return n;
  };
  const isLot = (s, kind) => { const members = rt.mender.householdOf(s); return HOUSE_KINDS[kind](members, members.filter(p => ofWorkingAge(rt.state.people[s.planTown.id].find(q => q.id === p.id))).length); };
  const taken = new Set(), holes = specs.map((spec, i) => { // the first hole is in the Gale house of the play-test unless it says otherwise; the others in the first houses with a household
    const lot = spec.lot ?? (i === 0 && !spec.cell ? GALE : null), s0 = spec.cell ? houses.find(s => rt.mender.covers(s, spec.cell[0], spec.cell[2])) : lot ? houses.find(s => isLot(s, lot)) : houses.find(s => !taken.has(s.key) && !isLot(s, GALE));
    taken.add(s0.key);
    const model = rt.mender.modelOf(s0), ground = Math.min(...model.map(b => b[1])), cell = spec.cell ?? PICK[spec.pick](model, ground), id = model.find(b => b[0] === cell[0] && b[1] === cell[1] && b[2] === cell[2])[3], item = itemKeyOfBlock(id);
    const was = world.getBlock(...cell); world.setBlock(...cell, 0); rt.mender.onBlock(cell[0], cell[1], cell[2], was, 0, true); // the player's own mining: the block goes into the player's pack
    const crates = rt.actors.mends.cratesOf(s0), put = (name, n) => { const k = `${crates[0].x},${crates[0].y},${crates[0].z}`, slots = g.containers.get(k) ?? Array(27).fill(null); slots[slots.findIndex(x => !x)] = {id: ITEM[name], n}; g.containers.set(k, slots); };
    if (spec.give === "drop") g.drops.spawn({id: ITEM[item], n: 1}, [cell[0] + 0.5, cell[1] + 0.3, cell[2] + 0.5], [0, 0, 0]);
    if (spec.give === "crate") put(item, 1);
    for (const [name, n] of spec.stock ?? []) put(name, n);
    return {spec, key: s0.key, cell, id, item, members: new Set(rt.mender.householdOf(s0).map(p => p.id)), closedAt: null, maxHoles: 0, nearest: Infinity, cards: new Set()};
  });
  const tracked = [...new Set(holes.flatMap(h => [h.item, ...(h.spec.stock ?? []).map(([name]) => name)]))], before = Object.fromEntries(tracked.map(name => [name, count(name)])), start = rt.clock, log0 = rt.events.length;
  const asked = {n: 0}, original = rt.sim.command; rt.sim = {command: async c => { asked.n++; return original(c); }};
  runDays(head, HOURS / DAY_HOURS, {tick: TICK, onTick: h => {
    tickField(h, TICK); rt.actors.update(TICK); rt.mender.notice().catch(e => { throw e; });
    for (const hole of holes) {
      for (const e of h.entries) if (hole.members.has(e.person.id) && e.mob) {
        const said = rt.avatars.notes.get(e.person.id); if (!said) continue; // only a member whose card says they are on the mend counts as going to the hole
        hole.cards.add(`${e.person.name} ${said}`);
        hole.nearest = Math.min(hole.nearest, Math.hypot(e.mob.body.x - (hole.cell[0] + 0.5), e.mob.body.z - (hole.cell[2] + 0.5)));
      }
      hole.maxHoles = Math.max(hole.maxHoles, rt.mender.structs.get(hole.key).holes.size);
      if (!rt.mender.structs.get(hole.key).holes.size && hole.closedAt === null) hole.closedAt = h.rt.clock;
    }
  }});
  const lines = rt.events.slice(log0).filter(e => e.kind === "stuck").map(e => e.text), after = Object.fromEntries(tracked.map(name => [name, count(name)]));
  return holes.map(h => ({...h, cards: [...h.cards], hours: h.closedAt === null ? null : (h.closedAt - start) * DAY_HOURS, block: world.getBlock(...h.cell), lines, words: rt.mender.structs.get(h.key).mendWhy ?? "", before, after, asked: asked.n}));
}

const CASES = {
  "crate of the house taken, a crate holds 6 planks": {holes: [{pick: "crate", give: "nothing", stock: [["oak_planks", 6]]}], made: true},
  "crate of the house taken, nothing in the house to make one": {holes: [{pick: "crate", give: "nothing"}], refused: true},
  "crate of the house taken, the dug crate lies at the hole": {holes: [{pick: "crate", give: "drop"}]},
  "crate of the house taken, another crate holds a crate": {holes: [{pick: "crate", give: "crate"}]},
  "a wall block beside the door, the digging dropped it": {holes: [{pick: "besideDoor", give: "drop", lot: GALE}]},
  "a wall block on the other side of the door, the digging dropped it": {holes: [{pick: "otherSideOfDoor", give: "drop", lot: GALE}]},
  "a roof block, a crate holds one": {holes: [{pick: "roof", give: "crate", lot: GALE}]},
  "a wall block two above the door sill of a house with 5 people, the crate holds 12 planks": {holes: [{pick: "wallHigh", give: "nothing", lot: FIVE, stock: [["oak_planks", 12]]}]}, // 12, not 6: a farmer of this house takes 6 planks from the house crate in the first seconds to make a hoe (toolladder, a booked use), so 6 left the mender nothing and it said so ("no oak_planks")
  "two holes in two houses on the same day": {holes: [{pick: "crate", give: "drop"}, {pick: "wall", give: "crate"}]},
};
for (const [name, spec] of Object.entries(CASES)) {
  if (ONLY && !name.includes(ONLY)) continue;
  for (const r of runHoles(spec.holes)) {
    const label = `${name} (${r.item} at ${r.cell})`;
    console.log(`  ${label}: closed ${r.hours?.toFixed(2)} h; nearest on the mend ${r.nearest.toFixed(1)}; cards ${JSON.stringify(r.cards)}; why "${r.words}"; log ${JSON.stringify(r.lines)}; ${JSON.stringify(r.before)} -> ${JSON.stringify(r.after)}`);
    check(r.maxHoles === 1, `${label}: no other block of the house goes missing while it is mended (most holes at once: ${r.maxHoles})`);
    check(r.asked === 0, `${label}: the sim was not asked (no town store pays for a household's wall)`);
    if (spec.refused) {
      check(r.hours === null && r.block === 0, `${label}: the hole stays (nothing is conjured)`);
      check(r.lines.some(l => NO_CRATE.test(l)) && NO_CRATE.test(r.words), `${label}: the reason is in the town log and on the house`);
      check(r.cards.some(c => NO_CRATE.test(c)), `${label}: the reason is on a person's card`);
    } else check(r.hours !== null && r.hours < DAY_HOURS && r.block === r.id, `${label}: the block is back within a game day`);
    check(r.cards.some(c => /is going to look at the hole/.test(c)) && r.nearest <= LOOK_RANGE, `${label}: a member was seen going to the hole (nearest ${r.nearest.toFixed(1)} blocks)`);
    if (spec.made) check(r.after.oak_planks === 0 && r.before.oak_planks === 6, `${label}: the crate was made by hand from the 6 planks (the player's recipe)`);
  }
}
console.log(failed ? failed + " FAILED" : "all frontier mend took checks pass");
process.exit(failed ? 1 : 0);
