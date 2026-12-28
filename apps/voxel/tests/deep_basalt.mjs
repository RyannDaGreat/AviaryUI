// Checks of the Basalt Deep biomes (deep/biomes/ember_orchard.js, column_hall.js; bestiary/underground/orchard.js, hall.js) with the real registry:
//  - registration, blocks, items, beds, icons;
//  - the generated world: a warm cave of ash soil round small lava pools with lilies in it; a hall of six-sided columns of every height with gaps between;
//  - the Places spots and demo starts, the spawn rows and kinds, the drops.
// Run: node tests/deep_basalt.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {hexOf, columnHeight, templeFrame} from "../src/game/deep/biomes/column_hall.js";
import {fromUV, BOX} from "../src/game/deep/biomes/hall_geom.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {mediumOf} from "../src/game/deep/biomes/spawns.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const orchard = BIOMES.find(b => b.id === "ember_orchard"), hall = BIOMES.find(b => b.id === "column_hall");
check("registered", !!orchard && !!hall);
check("both are Basalt Deep biomes with a danger and a blurb", orchard?.layer === "basalt" && hall?.layer === "basalt" && !!orchard.blurb && !!hall.blurb);
check("the Hall is more dangerous than the Orchard", hall.danger > orchard.danger, `${orchard.danger} ${hall.danger}`);

/* blocks, items, beds, pure helpers */
check("blocks exist", ID.ashsoil !== undefined && ID.hexstone !== undefined);
check("hex stone takes a slag pick (tier 4)", blocks[ID.hexstone]?.tier === 4 && blocks[ID.hexstone]?.tool === "pick");
check("items exist", ["slag_nugget", "glow_antler"].every(k => ITEM[k] !== undefined));
check("beds exist", !!BEDS[orchard.bed] && !!BEDS[hall.bed], `${orchard.bed} ${hall.bed}`);
check("hexOf: the middle of a hexagon is far from its edge, the border is near it", hexOf(0, 0).edge < 0.01 && hexOf(2.5, 0).edge > 0.4);
check("hexOf: the same hexagon holds nearby points", hexOf(0, 0).q === hexOf(0.5, 0.2).q && hexOf(0, 0).r === hexOf(0.5, 0.2).r);
check("columnHeight: deterministic and within the span", columnHeight(1, 6101, 3, -2, 6) === columnHeight(1, 6101, 3, -2, 6) && columnHeight(1, 6101, 3, -2, 6) <= 6);

/* the generated world */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const oSpot = findBiomeSpot(gen, 0, 0, orchard), hSpot = findBiomeSpot(gen, 0, 0, hall);
const inside = (s, b) => !!s && biomeAt(gen.seed, Math.floor(s.x), s.y, Math.floor(s.z))?.biome === b;
check("places: a spot in the Ember Orchard", inside(oSpot, orchard), JSON.stringify(oSpot));
check("places: a spot in the Column Hall", inside(hSpot, hall), JSON.stringify(hSpot));
for (const [b, spot] of [[orchard, oSpot], [hall, hSpot]]) {
  const demo = UNDERGROUND_DEMOS.find(d => d.id === b.id), p = demo?.spec.player;
  check(`demo ${b.id}: starts at the Places spot`, !!p && !!spot && p.x === spot.x && p.y === spot.y && p.z === spot.z, JSON.stringify([p?.x, p?.y, p?.z]) + " vs " + JSON.stringify(spot));
}

/** Count of each block id in a box of columns around a point, over a height range. */
const census = (cx, cz, half, y0, y1, step = 1) => {
  const n = new Map();
  for (let x = cx - half; x <= cx + half; x += step) for (let z = cz - half; z <= cz + half; z += step) for (let y = y0; y <= y1; y++) { const id = world.getBlock(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  return n;
};
const share = (n, pred) => [...n].filter(([id]) => pred(id)).reduce((s, [, c]) => s + c, 0);
const feetFree = (s, up) => { const feet = world.getBlock(Math.floor(s.x), s.y, Math.floor(s.z)); return (feet === 0 || blocks[feet].solid === false) && world.getBlock(Math.floor(s.x), s.y + up, Math.floor(s.z)) === 0; };
if (oSpot) {
  const n = census(Math.floor(oSpot.x), Math.floor(oSpot.z), 50, oSpot.y - 12, oSpot.y + 30, 1);
  check("orchard: ash soil underfoot", share(n, id => id === ID.ashsoil) > 300, `${share(n, id => id === ID.ashsoil)}`);
  check("orchard: lava pools", share(n, id => blocks[id].key.startsWith("lava")) > 30, `${share(n, id => blocks[id].key.startsWith("lava"))}`);
  check("orchard: ember lilies", share(n, id => id === ID.flower_emberlily) > 5, `${share(n, id => id === ID.flower_emberlily)}`);
  check("orchard: an open cave of air", share(n, id => id === 0) > 5000, `${share(n, id => id === 0)}`);
  check("orchard: no hex stone (that is the Hall's)", share(n, id => id === ID.hexstone) === 0);
  check("orchard: the spot has headroom", feetFree(oSpot, 5));
}
if (hSpot) {
  const n = census(Math.floor(hSpot.x), Math.floor(hSpot.z), 50, hSpot.y - 12, hSpot.y + 30, 1);
  check("hall: hex stone columns", share(n, id => id === ID.hexstone) > 800, `${share(n, id => id === ID.hexstone)}`);
  check("hall: no ash soil (that is the Orchard's)", share(n, id => id === ID.ashsoil) === 0);
  check("hall: air between and above the columns", share(n, id => id === 0) > 3000, `${share(n, id => id === 0)}`);
  // columns differ in height: the floor height over a row of hexagon centres (in the old column field beside the temple, past the temple's box) takes more than two values
  const blob = blobsOfBiome(gen.seed, BIOMES.indexOf(hall) + 1, hSpot.x, hSpot.z, 1).sort((a, b) => Math.hypot(a.x - hSpot.x, a.z - hSpot.z) - Math.hypot(b.x - hSpot.x, b.z - hSpot.z))[0], frame = templeFrame(gen.seed, blob), heights = new Set(), mid = Math.round(blob.y);
  for (let k = 0; k < 40; k++) { const [x, z] = fromUV(frame, k * 2 - 40, BOX.v + 12); let y = mid + 12; while (y > mid - 12 && world.getBlock(x, y, z) === 0) y--; heights.add(y); }
  check("hall: the columns have different heights", heights.size > 2, `${heights.size} distinct`);
  check("hall: the spot has headroom", feetFree(hSpot, 4));
}

/* spawn rows and kinds */
check("spawn rows: floor rows", [orchard, hall].every(b => b.spawns.every(r => mediumOf(r) === "floor")));
for (const b of [orchard, hall]) for (const [kind] of b.spawns) check(`kind ${kind} exists`, !!KINDS[kind]);
check("orchard kinds: the moth and the elk are passive", !KINDS.lily_moth?.hostile && !KINDS.ember_elk?.hostile);
check("hall kinds: the grub is passive, the adder hostile", !KINDS.slag_grub?.hostile && !!KINDS.column_adder?.hostile);
check("drops: slag nugget from the grub, glow antler from the elk", !!KINDS.slag_grub?.drops.some(d => d[0] === "slag_nugget") && !!KINDS.ember_elk?.drops.some(d => d[0] === "glow_antler"));

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["slag_nugget", "glow_antler", "ashsoil", "hexstone"]) if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k);
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Basalt biome checks passed");
process.exit(failed ? 1 : 0);
