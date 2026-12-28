// The Backrooms guide, in node: every level reachable from the home level and a way back from each; the exit catalogue and the code agree in both
// directions; every level has hint marks that stand on real walls next to cells a player can walk to; the notebook logs levels and exits, draws
// its map with stubs, and survives a save; every level has a title card.
// Run: node tests/backrooms_guide.mjs     Exit code 1 on any failure.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {seedToInt} from "../src/game/noise.js";
import {LEVELS, entryOf} from "../src/game/liminal/levels/registry.js";
import {edgesOf, reachable} from "../src/game/liminal/levels/graph.js";
import {PIECES} from "../src/game/liminal/pieces.js";
import {HOME, LEVEL_IDS, LEVEL_INFO, EXITS, exitKeyOf, exitByKey, levelCard} from "../src/game/liminal/guide/levels.js";
import {Notebook, mapOf, pageOf, summaryOf, SEEN, TAKEN, UNKNOWN} from "../src/game/liminal/guide/notebook.js";
import {spotsNear, PIECE_EXIT, PORTAL_EXIT} from "../src/game/liminal/guide/spots.js";
import {planMarks, standable, FACING, REACH} from "../src/game/liminal/guide/marks.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";

const HOME_SEED = "penguin", START = "yellowrooms";
let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };
const seed = seedToInt(HOME_SEED);

/* ---- the world, as the marks see it ---- */
const worlds = new Map(), columns = new Map();
const terrainOf = id => { if (!worlds.has(id)) worlds.set(id, createTerrain(`age:${id}:${HOME_SEED}`)); return worlds.get(id); };
const blockAt = (id, x, y, z) => {
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = `${id}:${cx},${cz}`;
  if (!columns.has(k)) columns.set(k, terrainOf(id).generateColumn(cx, cz).blocks);
  const c = columns.get(k);
  return y < 0 || y >= c.length / (CS * CS) ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
};
const solidIn = id => (x, y, z) => { const b = blocks[blockAt(id, x, y, z)]; return !!b && !!b.solid; };

/* ---- 1. the graph: the catalogue's own, and the code's ---- */
const catalogueEdges = EXITS.map(e => ({from: e.from, to: e.to, portal: e}));
const seen = reachable(catalogueEdges, HOME);
for (const id of LEVEL_IDS) check(seen.includes(id), `${id} can be reached from the home world (catalogue path: ${seen.indexOf(id)} steps in order)`);
for (const id of LEVEL_IDS) check(reachable(catalogueEdges, id).includes(HOME), `${id} has a way back to the home world`);
for (const id of LEVEL_IDS) check(reachable(catalogueEdges, id).includes(START) && reachable(catalogueEdges, START).includes(id), `${id} and ${START} can each be reached from the other`);
check(seen.length === LEVEL_IDS.length + 1, `the walk from home reaches exactly the ${LEVEL_IDS.length} levels and home`);

const codeEdges = edgesOf(LEVELS, seed);
const codeKeys = new Set();
for (const e of codeEdges) {
  let key; try { key = exitKeyOf(e.from, e.portal); } catch (err) { check(false, `portal ${e.from}.${e.portal.id} is in the catalogue: ${err.message}`); continue; }
  codeKeys.add(key);
  check(exitByKey(key).to === e.to, `${e.from}.${e.portal.id} -> ${e.to}: catalogue key ${key} leads to ${exitByKey(key).to}`);
}
const knownByCode = new Set([...codeKeys, "home>yellowrooms", "yellowrooms>home", "stacks>home"]); // the seams, the white light and the stacks' fall: not `portals()` entries
for (const e of EXITS) check(knownByCode.has(e.key), `catalogue exit ${e.key} exists in the code (a portal, the seam, the white light or a fall)`);
for (const l of LEVELS) if (l.fall) check(EXITS.some(e => e.from === l.id && e.to === l.fall.to && e.how === "fall"), `${l.id}: its fall exit to ${l.fall.to} is in the catalogue`);
check(PIECES.some(p => p.id === "way_out") && Object.keys(PIECE_EXIT).every(id => PIECES.some(p => p.id === id)), "every piece in PIECE_EXIT is a Yellow Rooms piece");
for (const [lvl, map] of Object.entries(PORTAL_EXIT)) for (const [pid, key] of Object.entries(map)) check(LEVELS.find(l => l.id === lvl).portals(seed).some(p => p.id === pid) && exitByKey(key), `${lvl}.${pid} is a portal of the level and ${key} a catalogue exit`);

/* ---- 2. hint marks: at least one in every level, on real walls ---- */
for (const level of LEVELS) {
  const solid = solidIn(level.id), gen = terrainOf(level.id).liminal;
  const spots = level.id === START ? [...new Map(
    [[0, 0], [64, 0], [-64, 0], [0, 64], [0, -64], [200, 200], [-200, -200], [300, -150], [-300, 150], [500, 0], [0, 500], [-500, 0], [0, -500]].flatMap(([x, z]) => spotsNear(START, gen, seed, x, z)).map(s => [`${s.key}@${s.x},${s.z}`, s])).values()] : spotsNear(level.id, gen, seed, 0, 0);
  check(spots.length >= 1, `${level.id}: ${spots.length} exit spots near the arrival`);
  let total = 0, bad = 0, arrows = 0, tallies = 0;
  for (const s of spots) {
    const marks = planMarks({key: s.key, x: s.x, y: s.y, z: s.z, seed}, solid);
    if (!marks) { check(false, `${level.id}: ${s.key} marks could not be planned (area not loaded)`); continue; }
    for (const m of marks) {
      total++; m.glyph === "arrow" ? arrows++ : tallies++;
      const [dx, dz] = FACING[m.facing], fx = m.x + dx, fz = m.z + dz;
      const onWall = solid(m.x, m.y, m.z) && !solid(fx, m.y, fz) && !solid(fx, m.y - 1, fz) === !solid(fx, m.y - 1, fz); // the wall cell is solid and the cell in front of it is free
      const walkable = [m.y - 1, m.y - 2, m.y].some(fy => standable(solid, fx, fy, fz)); // the front cell is a floor cell (feet one below the mark, or a step off)
      const near = Math.hypot(m.x - s.x, m.z - s.z) <= REACH + 1;
      if (!onWall || !walkable || !near) { bad++; console.log("  bad mark", level.id, s.key, JSON.stringify(m), {onWall, walkable, near}); }
    }
  }
  check(total >= 1, `${level.id}: ${total} hint marks near its exits (${tallies} tally, ${arrows} arrow)`);
  check(bad === 0, `${level.id}: every mark is on a solid wall face beside a cell you can stand in, within reach of its exit`);
}

/* ---- 3. the notebook ---- */
{
  const nb = new Notebook();
  check(nb.reach("yellowrooms", 0) === true && nb.reach("yellowrooms", 1) === false, "reach: true the first time only");
  check(nb.levels.get("yellowrooms").day === 0 && nb.levels.get("yellowrooms").visits === 2, "reach: keeps the first day, counts visits");
  check(nb.stateOf("yellowrooms>chasm:fire") === UNKNOWN && nb.see("yellowrooms>chasm:fire", 1) && nb.stateOf("yellowrooms>chasm:fire") === SEEN && !nb.see("yellowrooms>chasm:fire", 2), "see: unknown to seen, once");
  check(nb.take("yellowrooms>chasm:fire", 3) && nb.stateOf("yellowrooms>chasm:fire") === TAKEN && !nb.take("yellowrooms>chasm:fire", 4), "take: seen to taken, once");
  check(nb.exits.get("yellowrooms>chasm:fire").day === 1, "take: keeps the day the exit was first seen");
  let threw = false; try { nb.take("nowhere>else", 0); } catch { threw = true; }
  check(threw, "an exit that is not in the catalogue throws, never logs silently");
  const m0 = mapOf(new Notebook());
  check(m0.nodes.length === 0 && m0.links.length === 0 && m0.stubs.length === 0, "an empty notebook has an empty map");
  const m1 = mapOf(nb);
  check(m1.nodes.map(n => n.id).join() === "yellowrooms", "the map holds only the reached level (the chasm is not reached yet)");
  check(m1.stubs.length === 4 && m1.stubs.filter(s => s.seen).length === 0, "the reached level has a stub for each exit not taken (5 exits, 1 taken)");
  nb.see("yellowrooms>stacks", 5);
  check(mapOf(nb).stubs.find(s => s.key === "yellowrooms>stacks").seen === true, "a seen exit is a seen stub");
  nb.reach("chasm", 6);
  const m2 = mapOf(nb);
  check(m2.links.length === 1 && m2.links[0].taken === 1 && m2.links[0].total === 3, "one link between the two levels: 1 of 3 exits between them taken");
  check(m2.nodes.length === 2 && m2.stubs.filter(s => s.from === "chasm").length === 2, "the chasm is on the map with its 2 exits as stubs");
  const p = pageOf(nb, "yellowrooms");
  check(p.taken.length === 1 && p.taken[0].name === "The fire door" && p.notes.length === 4 && p.notes.filter(n => n.seen).length === 1, "the level page lists the way taken, and a margin note for each way not taken");
  check(pageOf(nb, "hotel") === null, "no page for a level not reached");
  nb.take("yellowrooms>home", 7);
  check(mapOf(nb).nodes.some(n => n.id === HOME && n.title === "Outside"), "the outside is on the map once a way to it was taken");
  nb.given = true;
  const back = new Notebook(JSON.parse(JSON.stringify(nb.toJSON())));
  check(JSON.stringify(back.toJSON()) === JSON.stringify(nb.toJSON()), "save roundtrip: the notebook survives JSON");
  check(back.given === true && back.stateOf("yellowrooms>stacks") === SEEN && back.levels.get("chasm").day === 6, "save roundtrip: states, days and the given flag come back");
  check(new Notebook(null).levels.size === 0 && new Notebook({}).exits.size === 0, "an old save with no notebook loads as an empty one");
  threw = false; try { new Notebook({exits: [["bad>key", {state: "seen", day: 0}]]}); } catch { threw = true; }
  check(threw, "a saved exit that is not in the catalogue throws on load");
  const all = new Notebook(); for (const e of EXITS) all.take(e.key, 0); for (const id of LEVEL_IDS) all.reach(id, 0);
  const s = summaryOf(all);
  check(s.levels === 5 && s.exits === EXITS.length && mapOf(all).stubs.length === 0 && mapOf(all).nodes.length === 6, "a full notebook: every level, every exit, no stubs left");
  check(summaryOf(new Notebook()).exitsTotal === EXITS.length, `${EXITS.length} exits in the catalogue`);
}

/* ---- 4. title cards ---- */
for (const age of LIMINAL_AGES) {
  const card = levelCard(age.id);
  check(card && /^Backrooms: Level \d$/.test(card.kicker) && card.name === LEVEL_INFO[age.id].title && card.blurb.length > 10 && card.blurb.length < 90, `${age.id}: title card "${card?.kicker}: ${card?.name}" with a one-line feel`);
}
check(levelCard(HOME) === null, "the home world has no title card");
check(new Set(LEVEL_IDS.map(id => LEVEL_INFO[id].number)).size === LEVEL_IDS.length, "level numbers are all different");

/* ---- 5. entries exist for every catalogue exit that is a portal (the arrival in the target is standable): the graph test covers the blocks ---- */
for (const e of codeEdges) { try { entryOf(e.to, e.from, seed, e.portal); } catch (err) { check(false, `${e.from} -> ${e.to} has an entry: ${err.message}`); } }

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
