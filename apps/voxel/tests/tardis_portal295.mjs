// The Tardis as a same-world portal (src/game/tardis/site.js, registry.js, sites.js; world.js pins; portals.js onPass): where the insides are (no overlap with land or structures), lazy build,
// persistence, one interior per box, the round trip through the real Portals class, and that the loading state never becomes active.
// Run: node tests/tardis_portal295.mjs     Exit code 1 when a check fails.
import {CS} from "../src/game/constants.js";
import "../src/game/summon/register.js";
import {createTerrain} from "../src/game/terrain.js";
import {KINDS} from "../src/game/vast/index.js";
import {SITE_X0, SITE_Z0, GRID, STRIDE, SITE_COUNT, originOf, interiorAt, toWorld, toLocal, columnInRegion, startSlot} from "../src/game/tardis/site.js";
import {Registry} from "../src/game/tardis/registry.js";
import {worldBox as frontBox} from "../src/game/front/site.js";
import {mapPoint} from "../src/game/portals.js";
import {withInteriors, interiorColumn} from "../src/game/tardis/sites.js";
import {boxDoor, innerDoor} from "../src/game/tardis/boxes.js";
import {Portals, inHole} from "../src/game/portals.js";
import {nearestFocus} from "../src/game/world.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const REGION_END = SITE_X0 + GRID * STRIDE;

// --- site numbers
check("interiorAt and originOf agree, and toWorld/toLocal are inverses", [0, 1, 255, 256, 65535].every(k => interiorAt(originOf(k).x, originOf(k).z) === k) && toLocal(7, toWorld(7, [3, 65, -4])).join() === "3,65,-4");
check("outside the region is -1 (the home land is never an interior)", interiorAt(0, 0) === -1 && interiorAt(SITE_X0 - 1, SITE_Z0) === -1 && interiorAt(REGION_END, SITE_Z0) === -1 && !columnInRegion(0, 0));
check("the region is inside the World.columnKey reach (|cx| < 32768), the hard limit", REGION_END / CS < 32768 && SITE_Z0 + GRID * STRIDE < 32768 * CS);
{
  // the plan of one interior (its walls included) stays inside its own block: neighbours never overlap
  const FOOT = 70, o = originOf(0), x0 = SITE_X0;
  check("the plan fits inside its STRIDE block with a margin (no overlap between interiors)", o.x - 48 >= x0 && o.x + 14 < x0 + STRIDE && o.z - 14 >= SITE_Z0 && o.z + 51 < SITE_Z0 + STRIDE && FOOT < STRIDE);
}

// --- no overlap with terrain or other structures
{
  // By construction: the wrapper answers every region column itself and never asks the land generator (which is where every structure, vast/ included, is placed).
  let landCalls = 0;
  const land = {generateColumn() { landCalls++; return {blocks: new Uint16Array(0)}; }, generateDeep() { landCalls++; return {blocks: new Uint16Array(0)}; }, surfaceY: () => 5, biomeAt: () => 1, profile: () => ({})};
  const wrapped = withInteriors(land);
  for (const k of [0, 1, 777, SITE_COUNT - 1]) { const o = originOf(k); for (let dx = 0; dx < STRIDE / 2; dx += CS * 3) { wrapped.generateColumn(o.x / CS + dx / CS, o.z / CS); wrapped.generateDeep(o.x / CS, o.z / CS, -64, 0); } }
  wrapped.generateColumn(0, 0);
  check("every column of the region comes from the plan, never from the land generator (so no structure, tree or cave can be there)", landCalls === 1, `${landCalls} land calls (1 expected: the home column)`);
  const climate = withInteriors({...land, profile: () => ({biome: 4, humid: 0.2, season: 0.5, h: 70})}).profile(originOf(0).x, originOf(0).z); // a profile with no humid/season made the weather NaN inside (a frozen frame)
  check("the region profile carries the world climate numbers the weather reads (humid, season)", Number.isFinite(climate.humid) && Number.isFinite(climate.season), JSON.stringify(climate));
  const [fx0, fz0, fx1, fz1] = frontBox();
  check("the Front's fixed site lies outside the region", fx1 < SITE_X0 || fx0 >= REGION_END || fz1 < SITE_Z0 || fz0 >= SITE_Z0 + GRID * STRIDE);
  const t = createTerrain("penguin"), inner = Object.getPrototypeOf(t), o = originOf(3), cx = o.x / CS, cz = o.z / CS;
  check("a region column is the plan (not land); a home column is the terrain's own", t.generateColumn(cx, cz).blocks.some(b => b !== 0) && t.surfaceY(o.x, o.z) === 64 && t.generateColumn(0, 0).blocks.length === inner.generateColumn(0, 0).blocks.length && t.surfaceY(5, 5) === inner.surfaceY(5, 5));
  const a = t.generateColumn(cx, cz).blocks, b = createTerrain("another").generateColumn(cx, cz).blocks;
  check("lazy and pure: the same column in any world, any time (nothing stored; what a player changes is saved as an edit)", a.length === b.length && a.every((v, i) => v === b[i]) && interiorColumn(cx, cz).blocks.every((v, i) => v === a[i]));
  check("the deep band under an interior is solid (nothing hollow, no land beneath)", t.generateDeep && t.generateDeep(cx, cz, -64, 0).blocks.every(v => v === t.generateDeep(cx, cz, -64, 0).blocks[0] && v !== 0));
}

// --- registry: one interior per box, deterministic, saved, moves with the box
{
  const r = new Registry(), A = {x: 10, y: 64, z: 20}, B = {x: 11, y: 64, z: 20};
  const a = r.idOf(A), b = r.idOf(B);
  check("two boxes get two different interiors; asking again gives the same one", a !== b && r.idOf(A) === a && startSlot(A) === new Registry().idOf(A));
  const saved = JSON.parse(JSON.stringify(r.toJSON())), r2 = new Registry(saved);
  check("the registry survives a save and load (JSON round trip)", r2.idOf(A) === a && r2.idOf(B) === b && r2.placeOf(a) === "10,64,20");
  r2.move(A, {x: 99, y: 70, z: 99});
  check("a box that flies takes its interior with it", r2.idOf({x: 99, y: 70, z: 99}) === a && r2.get(A) === undefined);
  const crowded = new Registry(), id0 = startSlot(A); crowded.ids.set("x", id0); crowded.taken.add(id0);
  check("a taken slot is probed past (two boxes never share an interior)", crowded.idOf(A) === (id0 + 1) % SITE_COUNT);
}

// --- the round trip through the real Portals class, same world, with no loading state
{
  const box = {x: 100, y: 64, z: 50, f: 2}, k = new Registry().idOf(box), out = boxDoor(box), inn = innerDoor(k);
  const body = {x: out.c[0] + 0.3, y: 64, z: out.c[2] + 0.5, vx: 0, vy: 0, vz: 0};
  const world = {getBlock: () => 0, columnReady: () => true};
  const game = {world, loading: false, ages: {linking: false, link() { throw new Error("the door must not link an Age"); }}, player: {body, eye: [body.x, body.y + 1.6, body.z], dir: [0, 0, -1], teleport() {}}};
  const P = new Portals(game); let passes = 0, loadingSeen = false;
  P.onPass = () => { passes++; if (game.loading || game.ages.linking) loadingSeen = true; };
  P.list[0] = out; P.list[1] = inn; out.shut = inn.shut = false;
  check("the pair is a same-world pair: both doors are door frames, the inner one in the region, the outer one at the box", out.door && inn.door && interiorAt(inn.c[0], inn.c[2]) === k && interiorAt(out.c[0], out.c[2]) === -1);
  const before = [out.c[0] + out.n[0] * 1.2, out.c[1], out.c[2] + out.n[2] * 1.2], after = mapPoint(out, inn, before), again = mapPoint(inn, out, after);
  check("a point in front of the box door maps into the console room of its interior, and back to the same point", interiorAt(after[0], after[2]) === k && again.every((v, i) => Math.abs(v - before[i]) < 1e-9));
  check("the door leads out at the box door, 4 blocks or fewer from it", Math.hypot(out.c[0] - (box.x + 0.5), out.c[2] - (box.z + 0.5)) <= 4);
  check("the loading state never became active and no Age was linked", loadingSeen === false && passes === 0 && game.loading === false);
}

// --- the holes of a large box's door: it lies on the line between two cells, and both are open for the body
{
  const large = boxDoor({x: 100, y: 64, z: 50, f: 2, kind: "tardis_large"}), small = boxDoor({x: 100, y: 64, z: 50, f: 2}), c = large.c;
  const cells = [];
  for (let x = Math.floor(c[0]) - 2; x <= Math.floor(c[0]) + 2; x++) for (let z = Math.floor(c[2]) - 2; z <= Math.floor(c[2]) + 2; z++) for (let y = 62; y <= 68; y++) if (inHole(large, x, y, z)) cells.push(`${x},${y},${z}`);
  check("a large box's door opens both cells it straddles (2 across x 2 high, one deep), no others", cells.length === 4 && new Set(cells.map(s => s.split(",")[0])).size === 2, cells.join(" "));
  check("a small box's door (in the middle of a cell) still opens its one cell column, as before", [-1, 0, 1].map(dx => inHole(small, Math.floor(small.c[0]) + dx, 64, Math.round(small.c[2]) - 1)).join() === "false,true,false");
}

// --- pins: the focus nearest a column
check("nearestFocus: a pinned place far from the eye still holds its columns (and a column near neither is held by none)", (() => { const foci = [{cx: 0, cz: 0, r: 4}, {cx: 20480, cz: 20480, r: 2}]; return nearestFocus({cx: 20481, cz: 20479}, foci, 0) === foci[1] && nearestFocus({cx: 3, cz: -4}, foci, 0) === foci[0] && nearestFocus({cx: 500, cz: 500}, foci, 0) === null; })());

console.log(failed ? `tardis_portal295: ${failed} check(s) FAILED` : "tardis_portal295: all checks passed");
process.exit(failed ? 1 : 0);
