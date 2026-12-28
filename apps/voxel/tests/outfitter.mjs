// The Space Outfitter beside the launch yard (space/outfitter.js, yard.js outfitterFor, launch.js) without a browser: the building's blocks and its frame,
// its place (dry, level enough, clear of every structure plan, the pads, the mast, the sign and the crew's huts), its grounding on built land, a walk from the
// street to the keeper, its goods (the shop kind's list: every item exists, a price, sells above what it pays), and the World Profile (the home world only).
// Run: node tests/outfitter.mjs [seedCount]     Exit code 1 when a check fails.
import {LiteWorld} from "./lite_world.mjs";
import {createTerrain} from "../src/game/terrain.js";
import {ID, blocks, SOLID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KIND, KINDS} from "../src/game/shops/kinds.js";
import {valueOf, askFor, payFor, isForSale} from "../src/game/shops/value.js";
import {tradesFor, SHOPS} from "../src/game/trades.js";
import {jobOf, routeOf} from "../src/game/shops/chain.js";
import {yardSite, yardComplex, outfitterFor} from "../src/game/space/yard.js";
import {layPad, padRect} from "../src/game/space/launch.js";
import {PAD_HALF} from "../src/game/space/station.js";
import {outfitterCells, outfitterBlocks, outfitterRect, outfitterKeeper, outfitterSign, outfitterMarker, buildOutfitter, worldCell, facingToward, PLAN, SIGN_LINES} from "../src/game/space/outfitter.js";
import {NATURAL, plansOverlapping} from "../src/game/structures.js";
import {groundingReport, describeReport, isMostlyClean} from "../src/game/structures/grounding.js";
import {allows, worldIds, DECLARED} from "../src/game/universe/profiles.js";
import {SEA} from "../src/game/constants.js";
import {findSpawnSpot} from "../src/game/spawn.js";

const SEEDS = Number(process.argv[2] ?? 14), BUILT = Math.min(SEEDS, 5);
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const overlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** A generated world that takes block writes (as tests/grounding.mjs PaintedWorld). */
class PaintedWorld extends LiteWorld {
  constructor(seed) { super(seed); this.cells = new Map(); this.edits = new Map(); }
  key(x, y, z) { return `${x},${y},${z}`; }
  getBlock(x, y, z) { return this.cells.get(this.key(x, y, z)) ?? super.getBlock(x, y, z); }
  setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); this.cells.set(this.key(x, y, z), id); return old; }
}

/* ---------- the building in its own frame ---------- */
const cells = outfitterCells(), keys = new Set(cells.map(c => c[3]));
check("every block of the building exists", [...keys].every(k => k === "air" || ID[k] !== undefined), [...keys].filter(k => k !== "air" && ID[k] === undefined).join(" "));
check("no cell is listed twice", new Set(cells.map(c => c.slice(0, 3).join())).size === cells.length);
check("the building is the kind's own look: its floor, counter, shelf and awning", keys.has(KIND.spaceoutfit.look.floor) && keys.has(KIND.spaceoutfit.look.shelf) && KIND.spaceoutfit.look.counter.every(k => keys.has(k)) && KIND.spaceoutfit.look.awning.every(c => keys.has(`fluff_${c}`)));
const at = (u, dy, v) => cells.find(c => c[0] === u && c[1] === dy && c[2] === v)?.[3];
const walk = [[0, -1], [0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]; // from the forecourt through the door, the counter's gap, to the keeper and the shelf's gap
check("a way from the forecourt through the door and the gaps in the counter and shelves to the keeper: two blocks of air over a floor", walk.every(([u, v]) => v < 0 || (at(u, 1, v) === "air" || at(u, 1, v) === undefined) && (at(u, 2, v) === "air" || at(u, 2, v) === undefined) && at(u, 0, v) === KIND.spaceoutfit.look.floor));
check("the awning is over the forecourt, a block high at the top of the front wall, so it does not hang in the way", cells.filter(c => c[2] < 0).every(c => c[1] === PLAN.wall));
check("the room is closed: the roof covers every cell of the footprint", Array.from({length: PLAN.depth}, (_, v) => Array.from({length: 2 * PLAN.half + 1}, (_, i) => at(i - PLAN.half, PLAN.wall + 1, v))).flat().every(k => k === "hull_plate" || k === "hull_lit"));
check("shelves carry goods the shop sells", ["ship_thruster", "pilot_seat", "ship_kit"].every(k => keys.has(k) && KIND.spaceoutfit.sells.some(s => s[0] === k)));
for (const rot of [0, 1, 2, 3]) {
  const site = {x: 100, y: 50, z: 200, rot}, [fx, fz] = worldCell(site, 0, -1), [bx, bz] = worldCell(site, 0, PLAN.depth - 1), face = [[0, -1], [1, 0], [0, 1], [-1, 0]][rot];
  check(`rot ${rot}: the front faces ${"nesw"[rot]} and the body grows away from it`, fx - 100 === face[0] && fz - 200 === face[1] && bx - 100 === -face[0] * (PLAN.depth - 1) && bz - 200 === -face[1] * (PLAN.depth - 1));
  const sign = outfitterSign(site), rect = outfitterRect(site);
  check(`rot ${rot}: the sign is on the forecourt (inside the graded plot), faces the door's way, and the keeper is inside the room`, sign.face === "nesw"[rot] && sign.x >= rect[0] && sign.x <= rect[2] && sign.z >= rect[1] && sign.z <= rect[3]
    && worldCell(site, 0, 3)[0] === outfitterKeeper(site).x && worldCell(site, 0, 3)[1] === outfitterKeeper(site).z);
  check(`rot ${rot}: the blocks fill the plot's rectangle and nothing beyond`, outfitterBlocks(site).every(([x, , z]) => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3]));
}
check("facingToward picks the axis the point is farther along", facingToward([0, 0], [10, 2]) === 1 && facingToward([0, 0], [1, -9]) === 0 && facingToward([5, 5], [5, 20]) === 2 && facingToward([5, 5], [-20, 5]) === 3);
check("the sign has four plain lines that fit a sign", SIGN_LINES.length === 4 && SIGN_LINES.every(l => l.length <= 20), SIGN_LINES.join(" | "));

/* ---------- the shop kind: goods, prices, who sells them ---------- */
const kind = KIND.spaceoutfit;
check("every item the Space Outfitter sells exists, and is for sale", kind.sells.every(([key]) => ITEM[key] !== undefined && isForSale(key)), kind.sells.filter(([key]) => ITEM[key] === undefined).join());
check("every item it buys exists", kind.buys.every(key => ITEM[key] !== undefined));
check("it sells space gear: a visor, plates, a seat, fuel, cells, a keel", ["shield_visor", "radiation_shield", "vehicle_seat", "fuel_can", "power_cell", "ship_kit", "rocket_boots", "diving_helm"].every(k => kind.sells.some(s => s[0] === k)));
check("it asks more than it pays for every good it deals in, from the one price table", kind.sells.every(([key, n]) => askFor(valueOf(key), n) > payFor(valueOf(key), n)));
const offers = tradesFor("yard-keeper", "spaceoutfit", 0);
check("a keeper outside a town (this one) gets the kind's trade window: a sell offer for each good and buy offers for its wants", kind.sells.every(([key]) => offers.some(o => o.get[0] === key)) && kind.buys.every(key => offers.some(o => o.give[0] === key)) && SHOPS.spaceoutfit.name === "Space Outfitter", `${offers.length} offers`);
check("the city economy can supply the new goods: the astronaut job makes them (an import by orbit)", kind.sells.every(([key]) => jobOf("astronaut").makes[key] > 0 && routeOf(key) === "orbit"));
check("the kind is still a city shop (tier 4) and wide", kind.tier === 4 && kind.size === "wide");

/* ---------- the World Profile: home only ---------- */
check("the building is declared, and only the home world has it", DECLARED.structure.includes("structure:yard_outfitter") && allows("home", "structure:yard_outfitter") && worldIds().filter(id => id !== "home").every(id => !allows(id, "structure:yard_outfitter")));
check("its keeper's shop is in the home world and the Orbital Station's store room only (mobs.js spawn points ask the profile)", ["home", "station"].every(id => allows(id, "shop:spaceoutfit")) && worldIds().filter(id => id !== "home" && id !== "station").every(id => !allows(id, "shop:spaceoutfit")));
check("its keeper is a gnome, which lives in the home world", allows("home", "creature:gnome"));

/* ---------- the place: over many seeds ---------- */
/** Query. The structure parts that overlap a rectangle (read from the plans, not through yard.js). */
function partsIn(terrain, rect) {
  const out = [];
  for (const k of NATURAL) {
    if (["lattice", "mine", "undermere", "deepline"].includes(k.name)) continue;
    for (const plan of plansOverlapping(terrain, k.name, rect)) for (const part of plan.parts ?? []) if (part.rect && overlap(part.rect, rect)) out.push(`${k.name}[${part.rect.join(",")}]`);
  }
  return out;
}
let found = 0, bad = 0, far = 0, tried = 0;
const sites = [];
for (let i = 0; i < SEEDS; i++) {
  const seed = `clear${i}`, terrain = createTerrain(seed), site = yardSite(terrain), complex = site && yardComplex(terrain, site);
  if (!site) continue;
  tried++;
  const o = outfitterFor(terrain, site, complex);
  if (!o) continue;
  found++; sites.push({seed, terrain, site, complex, o});
  const rect = outfitterRect(o), pad = padRect(site), problems = [];
  if (overlap(rect, pad)) problems.push("on the pad");
  if (complex.show && overlap(rect, padRect(complex.show))) problems.push("on the show pad");
  if (overlap(rect, [complex.mast.x - 1, complex.mast.z - 1, complex.mast.x + 1, complex.mast.z + 1])) problems.push("on the mast");
  if (complex.sign && overlap(rect, [complex.sign.x, complex.sign.z, complex.sign.x, complex.sign.z])) problems.push("on the signpost");
  const parts = partsIn(terrain, rect); if (parts.length) problems.push(`on a structure ${parts.slice(0, 2).join(" ")}`);
  const heights = []; for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) heights.push(terrain.surfaceY(x, z));
  if (Math.min(...heights) <= SEA + 2) problems.push("wet");
  if (Math.max(...heights) - Math.min(...heights) > 8) problems.push(`steep ${Math.max(...heights) - Math.min(...heights)}`);
  const toPad = Math.hypot(o.x - site.x, o.z - site.z);
  if (toPad > PAD_HALF + 40) far++;
  if (problems.length) { bad++; console.log(`     ${seed} at ${o.x},${o.z}: ${problems.join("; ")}`); }
  check(`${seed}: the outfitter (${o.x}, ${o.z}, turned ${o.rot}) stands clear of everything, ${toPad.toFixed(0)} blocks from the pad, its front toward it`, problems.length === 0
    && facingToward([o.x, o.z], [site.x, site.z]) === o.rot);
}
check("most yards have room for the outfitter", found >= tried * 0.7, `${found} of ${tried}`);
check("it stands close to the pad it serves", far === 0, `${far} farther than ${PAD_HALF + 40} blocks`);
check("no outfitter on a bad place", bad === 0);

/* ---------- built on the land: grounded, walkable, kept once ---------- */
let built = 0;
for (const {seed, site, complex, o} of sites.slice(0, BUILT)) {
  const world = new PaintedWorld(seed), bare = new LiteWorld(seed);
  layPad(world, site); if (complex.show) layPad(world, complex.show, [site]);
  const pads = [site, complex.show].filter(Boolean).map(p => ({rect: padRect(p), level: p.y}));
  const first = buildOutfitter(world, o, pads), again = buildOutfitter(world, o, pads);
  built++;
  check(`${seed}: built once, and a second call leaves it alone`, first === true && again === false);
  const wrong = outfitterBlocks(o).filter(([x, y, z, key]) => world.getBlock(x, y, z) !== (key === "air" ? 0 : ID[key]));
  check(`${seed}: every block of the building is in the world`, wrong.length === 0, wrong.slice(0, 3).join(" "));
  const m = outfitterMarker(o);
  check(`${seed}: the marker cell is set`, world.getBlock(m.x, m.y, m.z) === m.id);
  const report = groundingReport(world, {rect: outfitterRect(o), floorY: o.y, baseline: bare, margin: 16, stride: 2});
  check(`${seed}: grounded: no floating base, wall, pit or undercut (at most 2% bad samples)`, isMostlyClean(report), describeReport(report));
  const solid = (x, y, z) => SOLID[world.getBlock(x, y, z)];
  const [dx, dz] = worldCell(o, 0, -1), [kx, kz] = [outfitterKeeper(o).x, outfitterKeeper(o).z], keeper = outfitterKeeper(o);
  const path = walk.map(([u, v]) => worldCell(o, u, v));
  check(`${seed}: the way to the keeper is walkable: floor under every step, two blocks of air over it`, path.every(([x, z]) => solid(x, o.y, z) && world.getBlock(x, o.y + 1, z) === 0 && world.getBlock(x, o.y + 2, z) === 0));
  check(`${seed}: the forecourt in front of the door has ground to stand on and open sky above the awning's reach`, solid(dx, o.y, dz) && world.getBlock(dx, o.y + 1, dz) === 0 && world.getBlock(dx, o.y + 2, dz) === 0);
  check(`${seed}: the keeper stands on the floor with room over their head`, keeper.y === o.y + 1 && keeper.x === kx && solid(kx, keeper.y - 1, kz) && world.getBlock(kx, keeper.y, kz) === 0 && world.getBlock(kx, keeper.y + 1, kz) === 0);
  const sign = outfitterSign(o);
  check(`${seed}: the sign post's cell is free above solid ground`, world.getBlock(sign.x, sign.y, sign.z) === 0 && solid(sign.x, sign.y - 1, sign.z) && blocks[ID[`sign_post_${sign.face}`]] !== undefined);
  check(`${seed}: the pads are untouched by the outfitter's grade`, world.getBlock(site.x, site.y, site.z) === ID.concrete_dark && (!complex.show || world.getBlock(complex.show.x, complex.show.y, complex.show.z) === ID.concrete_dark));
}
check("some yards were built on", built > 0, String(built));

/* ---------- the same terrain gives the same place ---------- */
const t1 = createTerrain("clear0"), s1 = yardSite(t1), c1 = yardComplex(t1, s1), a = outfitterFor(t1, s1, c1);
const t2 = createTerrain("clear0"), s2 = yardSite(t2), c2 = yardComplex(t2, s2), b = outfitterFor(t2, s2, c2);
check("the place is a pure function of the terrain", JSON.stringify(a) === JSON.stringify(b));
check("the keeper row is what mobs.addSpawnPoints reads", (k => k.kind === "gnome" && k.shop === "spaceoutfit" && [k.x, k.y, k.z].every(Number.isFinite))(outfitterKeeper(a ?? {x: 0, y: 40, z: 0, rot: 0})));

/* ---------- plain words ---------- */
const WORDS = ["delve", "tapestry", "testament", "seamless", "elevate", "leverage", "robust", "unleash", "realm", "vibrant", "showcase", "curated", "breathtaking", "immersive"];
check("no AI-sounding words on the sign or in the kind", [...SIGN_LINES, kind.say, kind.name].every(l => !WORDS.some(w => l.toLowerCase().includes(w))));
check("the shop kinds are all counted (30 with the Plague Clinic) and the Space Outfitter is one of them", KINDS.length === 30 && !!KIND.spaceoutfit);

console.log(failed ? `${failed} FAILED` : "all outfitter checks passed");
process.exit(failed ? 1 : 0);
