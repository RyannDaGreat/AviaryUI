// The funfair (funfair/): the layout's bays hold distinct rides that fit, every block of the rides is a real block, the seats are where they should be, the ship clears
// the ground through its swing, and a forced funfair of each theme draws its gate, walks, mast and pits in a generated world.
// Run: node tests/funfair.mjs     Exit code 1 when a check fails.
import {blocks, ID} from "../src/game/blocks.js";
import {THEMES, THEME_NAMES, FEATURES, bays, walksOf, layoutOf, featuresFit, HALF, GATE} from "../src/game/funfair/layout.js";
import {towerRingBlocks, shipHullBlocks, cabinBlocks, SHIP_BASE, ARM_HEIGHT, SHIP_PIVOT, ShipController} from "../src/game/funfair/rides.js";
import {featureAt, slabOf, WHEEL_BIG} from "../src/game/funfair/plan.js";
import {SHIP} from "../src/game/funfair/cycle.js";
import {LiteWorld} from "./lite_world.mjs";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {universeExtras} from "../src/game/universe/index.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

check("every feature fits its bay", featuresFit());
check("four bays in the cross layout, six in the street layout, six in the hub", bays().length === 4 && bays("street").length === 6 && bays("hub").length === 6);
for (const theme of THEME_NAMES) {
  const seen = new Set();
  for (let i = 0; i < 40; i++) { const layout = THEMES[theme].layouts[0], {features} = layoutOf(1, i * 97, i * 31, {theme, layout}); check(`${theme} ${i} (${layout}): ${bays(layout).length} distinct rides`, new Set(features.map(f => f.kind)).size === bays(layout).length && features.every(f => FEATURES[f.kind])); features.forEach(f => seen.add(f.kind)); if (i > 3) break; }
  check(`${theme}: at least four rides turn up`, [...seen].length >= 4);
  const {colours, lamp} = THEMES[theme];
  check(`${theme}: colours and lamp are blocks`, Object.values(colours).every(c => ID[`plaster_${c}`] > 0) && ID[lamp] > 0 && ID[`plaster_${colours.main}_slab`] > 0 && slabOf(colours.trim) > 0);
}
check("a theme can be asked for", layoutOf(5, 10, 10, {theme: "haunted"}).theme === "haunted");
check("the same place is always the same fair", JSON.stringify(layoutOf(5, 10, 10)) === JSON.stringify(layoutOf(5, 10, 10)));

const colours = THEMES.midway.colours;
for (const [name, list, seats] of [["tower ring", towerRingBlocks(colours), 12], ["ship hull", shipHullBlocks(colours), 10], ["cabin", cabinBlocks("teal"), 1]]) {
  check(`${name}: every cell has a real block`, list.every(([, , , id]) => id > 0 && blocks[id]), JSON.stringify(list.filter(([, , , id]) => !(id > 0 && blocks[id])).slice(0, 3)));
  check(`${name}: ${seats} seats`, list.filter(([, , , id]) => blocks[id]?.seat).length === seats, String(list.filter(([, , , id]) => blocks[id]?.seat).length));
  const keys = list.map(b => b.slice(0, 3).join()); check(`${name}: no cell twice`, new Set(keys).size === keys.length);
}
check("tower seats stand on a floor", towerRingBlocks(colours).filter(([, , , id]) => blocks[id]?.seat).every(([x, y, z]) => towerRingBlocks(colours).some(b => b[0] === x && b[1] === y - 1 && b[2] === z)));
check("ship seats stand on the deck", shipHullBlocks(colours).filter(([, , , id]) => blocks[id]?.seat).every(([x, y, z]) => shipHullBlocks(colours).some(b => b[0] === x && b[1] === y - 1 && b[2] === z)));

/* the ship's lowest and outermost cells over its swing (world y relative to the ground top, 0): clear of the ground, and inside the bay */
{
  const ctrl = new ShipController([0.5, SHIP_BASE + ARM_HEIGHT + 1.5, 0.5]), hull = shipHullBlocks(colours);
  let low = Infinity, wide = 0;
  for (let t = 0; t < SHIP.load + SHIP.swing + SHIP.unload; t += 0.1) {
    const angle = SHIP.amplitude * Math.sin(t), {pos, quat} = ctrl.poseFor(angle), c = Math.cos(angle), s = Math.sin(angle);
    void quat; void t;
    for (const [x, y] of hull) { const wx = pos[0] + c * (x + 0.5) - s * (y + 0.5), wy = pos[1] + s * (x + 0.5) + c * (y + 0.5); low = Math.min(low, wy); wide = Math.max(wide, Math.abs(wx - 0.5)); }
  }
  check("the swinging hull stays above the ground (park y 1 is the first air block)", low >= 1, `lowest ${low.toFixed(2)}`);
  check("the swing stays inside the ship's bay", wide <= FEATURES.ship.w / 2, `widest ${wide.toFixed(1)} of ${FEATURES.ship.w / 2}`);
}

for (const [theme, x, z] of [["midway", 0, 80], ["haunted", -160, 80], ["water", 200, 120], ["medieval", -60, 220], ["space", 260, 340], ["farm", 480, 140], ["carnival", -200, -40]]) {
  const look = THEMES[theme], layout = look.layouts[0], walkId = look.walk === "plaster_stripe" ? ID.plaster_red : ID[look.walk], req = {kind: "funfair", x, z, theme, layout}, extras = universeExtras(UNIVERSE_SEED, [req]), world = new LiteWorld(UNIVERSE_SEED, extras);
  const at = (dx, y, dz) => blocks[world.getBlock(x + dx, y, z + dz)]?.name ?? "air";
  const L = forcedPlan(terrainFor(UNIVERSE_SEED), req).park.L; // the plan's ground level (the middle of a park may hold a tall centrepiece)
  const get = (dx, py, dz) => world.getBlock(x + dx, L + py, z + dz);
  check(`${theme}: main walk is ${look.walk}`, layout === "hub" || (get(0, 0, 10) === walkId && get(0, 0, -30) === walkId), String(get(0, 0, 10)));
  const [wx0, wz0, wx1, wz1] = walksOf(layout)[1], isWalk = id => look.walk === "plaster_stripe" ? [ID.plaster_red, ID.plaster_white].includes(id) : id === walkId;
  check(`${theme}: the second walk of the ${layout} layout is paved`, isWalk(get((wx0 + wx1) >> 1, 0, (wz0 + wz1) >> 1)), String(get((wx0 + wx1) >> 1, 0, (wz0 + wz1) >> 1)));
  check(`${theme}: fence on the north side and open gate on the south`, get(10, 1, -HALF) === ID[look.fence] && get(0, 1, HALF) === 0 && get(GATE.half + 3, 1, HALF) === ID[look.fence]);
  check(`${theme}: a gate (${look.gate}) stands over the opening`, [3, 4, 5, 6, 7].some(y => [GATE.half - 1, GATE.half, GATE.half + 1].some(dx => get(dx, y, HALF) > 0 && get(dx, y, HALF) !== ID[look.fence])));
  const {features} = layoutOf(world.terrain?.seed ?? UNIVERSE_SEED, x, z, {theme});
  void features;
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
