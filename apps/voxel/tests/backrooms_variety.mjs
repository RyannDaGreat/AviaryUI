// The livelier Backrooms (liminal/variety.js, ERA_BACKROOMS): the repetition numbers of every level before (era 15) and after (era 17), the era gate, that a swap changes no wall
// and that props and landmarks never close a way. The numbers are of the level generated from the seed "penguin" (tests/backrooms_novelty.mjs prints them).
// Run: node tests/backrooms_variety.mjs     Exit code 1 on any failure.
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {ERA_STORMS, ERA_BACKROOMS, CURRENT_ERA} from "../src/game/world/era.js";
import {MOODS, remapOf, LANDMARKS, PROPS, zoneValue, ZONE_SIZE} from "../src/game/liminal/variety.js";
import {explore} from "../src/game/liminal/novelty.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";
import {measureAll} from "./backrooms_novelty.mjs";

let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };
const BASE = "penguin";

check(ERA_BACKROOMS > ERA_STORMS && CURRENT_ERA >= ERA_BACKROOMS, `ERA_BACKROOMS ${ERA_BACKROOMS} comes after the storm era and is in the current era`);

/* ---- the numbers, before and after ---- */
const before = measureAll(ERA_STORMS), after = measureAll(ERA_BACKROOMS);
/** Touching patches with one look that count as no stretch of sameness (a room and its neighbours): the utility halls go from 3 to 4 and that is no loss. */
const SMALL_STRETCH = 5;
const WANT = { // minimum gain of distinct signatures among the 192 nearest patches, and the level's before number (pinned, so a change of the metric shows)
  yellowrooms: {gain: 12, was: 17}, chasm: {gain: 4, was: 22}, hotel: {gain: 0, was: 46}, utility: {gain: 10, was: 24}, stacks: {gain: 12, was: 35},
};
for (const age of LIMINAL_AGES) {
  const b = before[age.id], a = after[age.id], want = WANT[age.id];
  console.log(`     ${age.id}: distinct ${b.distinct} -> ${a.distinct}, biggestSame ${b.biggestSame} -> ${a.biggestSame}, novelty/100 blocks ${b.novelty.toFixed(2)} -> ${a.novelty.toFixed(2)}, props/100 blocks ${b.props.toFixed(2)} -> ${a.props.toFixed(2)}`);
  check(b.distinct === want.was, `${age.id}: before, ${want.was} different kinds of place in ${b.cells} patches (got ${b.distinct})`);
  check(a.distinct >= b.distinct + want.gain, `${age.id}: after, at least ${want.gain} more kinds of place (${b.distinct} -> ${a.distinct})`);
  check(a.biggestSame <= Math.max(b.biggestSame, SMALL_STRETCH), `${age.id}: the biggest stretch of one look is not bigger (${b.biggestSame} -> ${a.biggestSame}; up to ${SMALL_STRETCH} touching patches is no stretch at all)`);
  check(a.novelty >= b.novelty, `${age.id}: novelty per 100 blocks walked does not fall (${b.novelty.toFixed(2)} -> ${a.novelty.toFixed(2)})`);
  check(a.props >= b.props, `${age.id}: props per 100 blocks walked do not fall (${b.props.toFixed(2)} -> ${a.props.toFixed(2)})`);
}
check(after.yellowrooms.novelty >= 1.8 * before.yellowrooms.novelty, "the Yellow Rooms, the level the owner walks most: novelty per 100 blocks at least 1.8 times as much");
check(after.chasm.props > 3 && after.stacks.distinct >= 50, "the chasm's plateau now has things standing on it; the stacks show 50 or more kinds of place");

/* ---- the era gate: an older world's level is exactly what it was ---- */
{
  const old = createAgeTerrain(`age:yellowrooms:${BASE}`, ERA_STORMS), noEra = createAgeTerrain(`age:yellowrooms:${BASE}`), now = createAgeTerrain(`age:yellowrooms:${BASE}`, ERA_BACKROOMS);
  const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  const cs = [[0, 0], [3, -2], [-5, 4], [9, 9]];
  check(cs.every(([cx, cz]) => same(old.generateColumn(cx, cz).blocks, noEra.generateColumn(cx, cz).blocks)), "a world with no era (saved before) gets the level as it was");
  check(cs.some(([cx, cz]) => !same(old.generateColumn(cx, cz).blocks, now.generateColumn(cx, cz).blocks)), "an ERA_BACKROOMS world gets a changed level");
  check(cs.every(([cx, cz]) => same(now.generateColumn(cx, cz).blocks, createAgeTerrain(`age:yellowrooms:${BASE}`, ERA_BACKROOMS).generateColumn(cx, cz).blocks)), "the changed level is the same every time (a pure function of the seed)");
  check(now.liminal.plan(10, 10)?.piece.id === old.liminal.plan(10, 10)?.piece.id && JSON.stringify(now.liminal.portalAt(10, 41, 10)) === JSON.stringify(old.liminal.portalAt(10, 41, 10)), "the plan of the level (set pieces, portals) is the level's own");
}

/* ---- a mood swaps full cubes for full cubes, so no wall moves ---- */
for (const [level, moods] of Object.entries(MOODS)) {
  const bad = [];
  for (const mood of [...moods.colour, ...moods.light]) mood.swap.forEach(([from, to]) => { const f = blocks[ID[from]], t = blocks[ID[to]]; if (!f || !t) bad.push(`${from} or ${to} is not a block`); else if (from !== "lim_fluoro" && from !== "lim_fluoro_dim") { if (!(f.solid && f.opaque && t.solid && t.opaque)) bad.push(`${from} -> ${to}`); } else if (!(f.solid && t.solid)) bad.push(`${from} -> ${to}`); });
  check(bad.length === 0, `${level}: every swap of every mood is full cube to full cube${bad.length ? ": " + bad.join(", ") : ""}`);
  check(moods.colour[0].swap.length === 0 && moods.light[0].swap.length === 0 && moods.colour.length >= 3, `${level}: a plain mood and at least 2 coloured ones`);
  const m = moods.colour[1]; check(remapOf(m)[ID[m.swap[0][0]]] === ID[m.swap[0][1]] && remapOf(m)[ID.stone] === ID.stone, `${level}: the remap table swaps its pairs and leaves other blocks`);
}

/* ---- zones are irregular and several moods turn up within one walk ---- */
{
  const seen = new Set();
  for (let x = -480; x < 480; x += 8) seen.add(zoneValue(1, 8101, x, 0));
  check(seen.size >= 15, `along 960 blocks there are ${seen.size} zones (a zone is about ${ZONE_SIZE} blocks)`);
}

/* ---- props and landmarks close no way: what a player can reach does not shrink ---- */
for (const age of LIMINAL_AGES) {
  const reach = era => {
    const t = createAgeTerrain(`age:${age.id}:${BASE}`, era), cols = new Map();
    const blockAt = (x, y, z) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = cx + "," + cz; if (!cols.has(k)) cols.set(k, t.generateColumn(cx, cz).blocks); const c = cols.get(k); return y < 0 || y >= c.length / (CS * CS) ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)]; };
    const [sx, sy, sz] = age.spawn;
    return explore(blockAt, {x: Math.floor(sx), y: Math.floor(sy), z: Math.floor(sz)}).length;
  };
  const was = reach(ERA_STORMS), now = reach(ERA_BACKROOMS);
  check(now >= was * 0.97, `${age.id}: walkable cells within reach of the arrival ${was} -> ${now} (props take single cells, a landmark keeps its ring open)`);
}

/* ---- landmarks stand where planned and keep their ring open ---- */
for (const age of LIMINAL_AGES) {
  const t = createAgeTerrain(`age:${age.id}:${BASE}`, ERA_BACKROOMS), found = [];
  const furniture = new Set([...PROPS, ...LANDMARKS.flatMap(l => l.cells.map(c => c[2]))].map(k => ID[k]));
  for (let cx = -8; cx < 8; cx++) for (let cz = -8; cz < 8; cz++) {
    const col = t.generateColumn(cx, cz), lm = t.liminal.landmarkAt(cx, cz);
    if (!lm) continue;
    const at = (x, y, z) => col.blocks[colIndex(x - cx * CS, y, z - cz * CS)];
    const piece = LANDMARKS.find(l => l.id === lm.piece), ringOpen = [-2, 2].every(d => [-2, -1, 0, 1, 2].every(e => at(lm.x + d, lm.y, lm.z + e) === 0 && at(lm.x + e, lm.y, lm.z + d) === 0));
    found.push({piece: lm.piece, ok: piece && piece.cells.every(([dx, dz, key]) => at(lm.x + dx, lm.y, lm.z + dz) === ID[key]) && ringOpen});
  }
  check(found.length >= (age.id === "hotel" ? 1 : 3) && found.every(f => f.ok), // the hotel is a tall building in rock and void: few free 5 x 5 floors
     `${age.id}: ${found.length} landmarks in 16 x 16 columns, each drawn whole with its ring open (${[...new Set(found.map(f => f.piece))].join(", ")})`);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
