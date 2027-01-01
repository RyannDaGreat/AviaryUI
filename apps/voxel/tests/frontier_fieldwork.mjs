// Frontier farmers worked by actors (world/fieldwork.js, farm/land.js): land that grows, claims, refusals in words, and a real town's farmers working the real blocks.
// Run: node tests/frontier_fieldwork.mjs   Exit code 1 on a failure. The real-town part makes a head town (the sim to year 100, seconds to a minute in node).
import "../src/game/summon/register.js";
import {ID} from "../src/game/blocks.js";
import {Claims, cellsNeeded, cellsOfLot, groundAt, nextGround, refusalOf, seedGrassNear, takeGround} from "../src/game/farm/land.js";
import {holderOf, shutCells} from "../src/game/frontier/world/fieldwork.js";
import {makeFieldHead, runField, addFieldWork} from "../src/game/frontier/match/fieldhead.js";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {giveFarmerFixture} from "./farm_fixture.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const GROUND = 40;
/** Flat grass ground at y = 39 (feet at 40), plus a few set blocks: [x, y, z] -> id. */
const flat = (set = new Map()) => (x, y, z) => set.get(`${x},${y},${z}`) ?? (y === GROUND - 1 ? ID.grass : y < GROUND - 1 ? ID.dirt : 0);

// claims: a cell is held by one household
{
  const c = new Claims();
  check(c.claim("a", [{x: 1, z: 1}, {x: 2, z: 1}]).length === 0 && c.holderOf({x: 1, z: 1}) === "a" && c.countOf("a") === 2, "a household claims cells");
  const refused = c.claim("b", [{x: 2, z: 1}, {x: 3, z: 1}]);
  check(refused.length === 1 && refused[0] === "the ground at 2,1 is held by a" && c.holderOf({x: 3, z: 1}) === "b", "a cell another household holds is refused in words, the free one is taken");
}
// ground to take: next to the field, refused in words when held, shut, or not bare ground
{
  const set = new Map([["5,39,5", ID.stone], ["6,40,5", ID.fence]]), getBlock = flat(set), claims = new Claims();
  const field = cellsOfLot({x0: 2, z0: 2, x1: 5, z1: 5}, GROUND - 1); // 3 by 3 cells x 3..4 -> 2 by 2
  claims.claim("mine", field);
  claims.claim("theirs", [{x: 5, z: 3}]);
  const ctx = {getBlock, claims, holder: "mine", field, closed: cell => (cell.z === 2 ? `the ground at ${cell.x},${cell.z} is a street` : null)};
  check(refusalOf(ctx, {x: 5, y: GROUND - 1, z: 3}) === "the ground at 5,3 is held by theirs", "another household's cell is refused");
  check(refusalOf(ctx, {x: 3, y: GROUND - 1, z: 2}) === "the ground at 3,2 is a street", "a street is refused");
  check(/is not bare ground to till \(stone there\)/.test(refusalOf(ctx, {x: 5, y: GROUND - 1, z: 5}) ?? ""), "stone is not ground to till, in words");
  const got = takeGround(ctx, 10);
  check(got.took && claims.holderOf(got.took) === "mine" && field.length === 5 && /cells now/.test(got.said), "one cell next to the field is taken, claimed and added");
  check(takeGround(ctx, field.length).took === null && /is enough for now/.test(takeGround(ctx, field.length).said), "a field that feeds the household takes nothing more");
  check(nextGround({...ctx, field: []}).cell === null, "no field, no next ground");
  // no cap: the field grows as long as there is ground
  let n = 0;
  while (takeGround(ctx, 1e6).took && n < 500) n++;
  check(n > 40 && field.length > 40, `there is no limit on the size of a field: it grew by ${n} cells`);
}
{
  const set = new Map([["9,40,3", ID.grass_tall], ["30,40,3", ID.grass_tall]]), lot = {x0: 0, z0: 0, x1: 5, z1: 5}, ctx = {getBlock: flat(set), claims: new Claims(), holder: "a"};
  check(JSON.stringify(seedGrassNear(ctx, lot, GROUND - 1, {x: 1, z: 1})) === JSON.stringify({x: 9, y: GROUND, z: 3}), "a farmer with no seed finds the nearest seed grass beside the field (and not one far off)");
  ctx.claims.claim("b", [{x: 9, z: 3}]);
  check(seedGrassNear(ctx, lot, GROUND - 1, {x: 1, z: 1}) === null, "grass on ground another household holds is not cut");
}
// ground is followed up a hill and down a ditch with no span; a wall of more than one block is not a cell to take
{
  const hill = (x, y, z) => (y <= (x >= 10 ? GROUND - 1 + 9 : GROUND - 1) ? (y === (x >= 10 ? GROUND + 8 : GROUND - 1) ? ID.grass : ID.dirt) : 0), claims = new Claims();
  check(groundAt(hill, 12, 0, GROUND - 1) === GROUND + 8 && groundAt(hill, 12, 0, GROUND + 30) === GROUND + 8, "ground is found 9 blocks up a hill and 30 blocks below the asked level (no span of 4)");
  const field = [{x: 9, y: GROUND - 1, z: 0}], ctx = {getBlock: hill, claims, holder: "a", field};
  const next = nextGround(ctx);
  check(next.cell !== null && next.cell.x !== 10, "a wall of 9 blocks beside the field is not taken, flat ground is");
  check(next.refused.some(r => /is a wall of 9 blocks/.test(r)), `the wall is refused in words (${next.refused.join("; ")})`);
}
// a boxed field (every cell beside it shut) walks out to arable ground beyond the plan only when it may, and says so; with none in reach it says that and is exhausted
{
  const lot = {x0: 2, z0: 2, x1: 5, z1: 5}, field = cellsOfLot(lot, GROUND - 1), shutNear = cell => (cell.x < 20 ? `the ground at ${cell.x},${cell.z} is a lot of the town` : null);
  const ctx = {getBlock: flat(), claims: new Claims(), holder: "a", field, closed: shutNear, near: {x: 3.5, z: 3.5}, reach: 40, aroundY: GROUND - 1};
  const before = field.length;
  check(takeGround({...ctx, outside: false}, Infinity).took === null && field.length === before, "a boxed field with no leave to go outside takes nothing");
  const got = takeGround({...ctx, outside: true}, Infinity);
  check(got.took && got.took.x >= 20 && field.length === before + 1 && /^walks out and takes/.test(got.said), `a boxed field walks out and takes the nearest open ground (${got.said})`);
  const none = takeGround({...ctx, outside: true, near: {x: 3.5, z: 3.5}, reach: 5, field: cellsOfLot(lot, GROUND - 1), claims: new Claims()}, Infinity);
  check(none.took === null && none.exhausted === true && /no arable ground outside the town within a day's walk/.test(none.said), "with no open ground in reach it says so and is exhausted");
}
check(cellsNeeded() === 39 && cellsNeeded(3) === 1, "cells a household needs: 115 wheat, 1.5 a crop, 2 crops a year -> 39");
check(shutCells({lots: [{x0: 0, z0: 0, x1: 5, z1: 5}]}, new Set(["9,9"]), {x0: 20, z0: 20})({x: 2, z: 2}) === "the ground at 2,2 is a lot of the town" && shutCells({lots: []}, new Set(["9,9"]), {x0: 20, z0: 20})({x: 9, z: 9}) === "the ground at 9,9 is a street", "a lot of the town and a street are shut to a field");

// a real town: with both switches on the farmers work their fields; with the actor switch off nothing is driven
{
  const off = addFieldWork(makeHeadTown({townId: 0, work: true}), {actors: false});
  off.av.emergent.enable(true, ["farmer"]); off.rt.clock = 1;
  runField(off, 0.5);
  check(off.rt.fieldwork.fields.size === 0 && !off.rt.fieldwork.holds("field:865,320"), "the actor switch off: no field is held, no errand runs");
}
{
  const head = makeFieldHead({townId: 0});
  giveFarmerFixture(head.rt.fieldwork, "the farmers' fields held and worked");
  head.rt.clock = 1;
  runField(head, 6);
  const fw = head.rt.fieldwork, farmers = head.entries.filter(e => e.person.job === "farmer").length;
  check(fw.fields.size >= 1 && fw.fields.size <= farmers, `the farmers' fields are held (${fw.fields.size} fields, ${farmers} farmers)`);
  const held = new Map();
  for (const [k, h] of fw.claims.holders) held.set(h, (held.get(h) ?? 0) + 1);
  check([...fw.fields].every(([k, f]) => held.get(k) === f.soils.length), "every cell of a field is claimed by its field and by no other");
  check([...fw.fields.values()].filter(f => f.soils.length > f.cells0).length >= 3, `most fields smaller than the household needs took more ground (a field that ran out of seed let cells go) (${[...fw.fields.values()].map(f => `${f.cells0}->${f.soils.length}`).join(" ")}; ${[...new Set(fw.words.map(w => w.text.replace(/[0-9.,]+/g, "#")))].slice(0, 5).join(" / ")})`);
  check([...fw.fields.keys()].some(k => fw.wheatIn(k) > 0), "wheat from the real crops lies in a household's crate");
  check([...fw.fields.values()].every(f => head.world.getBlock(f.crate.x, f.crate.y, f.crate.z) === ID.crate), "the crate stands by the lot's door");
  check([...fw.fields.values()].some(f => f.soils.some(s => [ID.tilled, ID.tilled_wet].includes(head.world.getBlock(s.x, s.y, s.z)))), "the field's soil is tilled by the hoe on the real blocks");
  check(fw.holds([...fw.fields.keys()][0]) && !fw.holds("field:0,0"), "a held field is left alone by the old painter");
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
