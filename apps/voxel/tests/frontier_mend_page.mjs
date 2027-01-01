// The two houses of the page check v9page_mend5 (mend3, not approved by the owner), in a near town 0 with the page's switches (packs 1, emergent all, near 1) and the builders' layer, tick 0.1 s, one game day.
// A: a hole (a log of the wall) in a house whose crate the player has put a log in: it must be known, tried and mended, or explained on the card. B: the same, crate empty: the refusal "goes to buy" and the buy errand must start the same day when a seller has wood.
// Run: node tests/frontier_mend_page.mjs [--day 1]   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {ITEM} from "../src/game/items.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {makePageTown} from "./mend_page_world.mjs";

const {rt, DS, world, houses, play, dig} = await makePageTown();
const hasKid = s => rt.mender.householdOf(s).some(p => !ofWorkingAge(rt.avatars.entries.get(p.id).person)), houseA = houses.find(hasKid), houseB = houses.find(s => s !== houseA); // house A is the nearest house with a household that holds a person too young or too old to mend (the check below needs one: it was the first house of the plaza until town7 gave the town work lots, which moved the houses and the first house now holds adults only); B is the nearest other
const CASES = {A: {house: houseA, filled: true}, B: {house: houseB, filled: false}}; // as the page check (agents/.scratchpad/v9page/mend.cjs): two houses with a household near the plaza; a wall block one above the ground (not a door) is dug
for (const c of Object.values(CASES)) { c.cell = dig(c.house); c.item = itemKeyOfBlock(world.getBlock(...c.cell)); }
for (const [name, c] of Object.entries(CASES)) {
  c.s = c.house; c.entries = rt.mender.householdOf(c.s).map(p => rt.avatars.entries.get(p.id));
  const was = world.getBlock(...c.cell); c.block = was; world.setBlock(...c.cell, 0); rt.mender.onBlock(...c.cell, was, 0, true);
  const crate = rt.actors.mends.cratesOf(c.s)[0], at = `${crate.x},${crate.y},${crate.z}`; c.crate = at;
  if (c.filled) { const slots = rt.g.crateSlots(crate.x, crate.y, crate.z); slots[0] = {id: ITEM[c.item], n: 1}; const head = c.entries[0].person.home?.head ?? c.entries[0].person.id; rt.packs.playerCrate(crate, head, ITEM[c.item], 1, true); await rt.packs.settle(); } // as the page does for the player's own crate verb: the sim books the put (crate_outside), so the sim store and the crate agree
  console.log(name, `hole ${c.cell} (block ${was}), crate ${at} ${c.filled ? "holds the block's item" : "empty"}, holes ${c.s.holes.size}, light at the hole ${rt.mender.lightAt(...c.cell).toFixed(2)}`);
}
const start = rt.clock, seen = new Set();
{ const mends = rt.actors.mends, was = mends.startTell.bind(mends); mends.startTell = (s, w, m) => { console.log(`  tell starts: ${w.person.name} at ${w.mob.body.x.toFixed(0)},${w.mob.body.z.toFixed(0)} to ${m.person.name} at ${m.mob.body.x.toFixed(0)},${m.mob.body.z.toFixed(0)} (${Math.hypot(w.mob.body.x - m.mob.body.x, w.mob.body.z - m.mob.body.z).toFixed(0)} blocks) at ${((rt.clock - start) * 24).toFixed(2)} h`); was(s, w, m); }; }
const hours = () => ((rt.clock - start) * 24).toFixed(2);
for (let t = 0; t < DS; t++) {
  await play(1);
  if (t === 1) { const kids = CASES.A.entries.filter(e => rt.actors.mends.busyWhy(e) === "is too young or too old to mend"); console.log(`  too young or too old to mend, outdoors and so able to tell: ${kids.filter(e => rt.actors.mends.talkWhy(e) === null).map(e => e.person.name)} of ${kids.map(e => e.person.name)}`); assert.ok(kids.some(e => rt.actors.mends.talkWhy(e) === null), "a child outdoors can tell the news (the page: a witness too old to mend carried it for a day)"); }
  for (const [name, c] of Object.entries(CASES)) {
    const s = c.s, wit = s.witness && rt.avatars.entries.get(s.witness.id), mem = c.entries.map(e => `${e.person.name.split(" ")[0]}:${e.mob ? "" : "nobody "}${rt.actors.mends.busyWhy(e) ?? "free"}`).join("; "), line = `${name} witness-busy ${wit ? (wit.mob ? "" : "nobody ") + (rt.actors.mends.talkWhy(wit) ?? "free") : "-"} members [${mem}] holes ${s.holes.size} told ${s.told.size} witness ${s.witness?.name ?? "-"} why "${s.mendWhy ?? ""}" wait "${s.mendWait ?? ""}" running ${c.entries.filter(e => rt.actors.mends.running.has(e.person.id)).map(e => e.person.name)} errands ${c.entries.map(e => rt.shop.errandOf(e.person.id)).filter(Boolean).map(x => x.state)}`;
    if (!seen.has(line)) { seen.add(line); console.log(`  ${hours()} h ${line}`); }
    for (const e of c.entries) { const said = rt.avatars.notes.get(e.person.id), k = `${name} ${e.person.name} ${said}`; if (said && !seen.has(k)) { seen.add(k); console.log(`  ${hours()} h ${e.person.name}: ${said}`); } }
    if (!c.s.holes.size && c.closedAt === undefined) c.closedAt = hours();
  }
}
for (const [name, c] of Object.entries(CASES)) console.log(name, "end: holes", c.s.holes.size, "block", world.getBlock(...c.cell), "closed at", c.closedAt, "h");
assert.equal(CASES.A.s.holes.size, 0, "A: the hole of a house with the block in its crate is closed within the day"); assert.equal(world.getBlock(...CASES.A.cell), CASES.A.block, "A: the model block is back");
const B = CASES.B; assert.ok(B.s.holes.size === 0 || /goes to buy|cannot be bought|needs a workbench that the house does not have/.test(B.s.mendWhy ?? ""), `B: a house with no block in its crate is mended after a buy, or the card says it cannot be bought, or (a Stone Wall is made at a workbench) that the house has no workbench (card: ${B.s.mendWhy})`);
console.log("frontier_mend_page: all checks pass");
process.exit(0);
