// Shopfronts (shopfronts295; src/game/shops/fronts.js), without a browser:
//   - every role (the shop kinds and the fair roles) draws in every type without an error, with real blocks only, inside its lot, no taller than FRONT_CLEAR
//   - the keeper stands on solid floor in open air, a counter lies between the keeper and the street, and at least STRUCT_MIN building blocks stand within 3 blocks of it
//   - 200 fronts of every role: the picture (blocks and sign) repeats rarely, the signs hang at many heights, depths and angles, every type and every sign mode turns up
//   - no seller of a natural town, village, city, camp or funfair floats over 5 seeds; two funfairs of a world never overlap (era 2)
//   - the fair: booths in every layout, all fair roles over the parks, none on a ride, none on another booth; the fronts of a forced funfair, a market block and a village all have keepers with buildings round them
// Run: node tests/shopfronts.mjs     Exit code 1 when a check fails.
// structures.js first: it is the entry the game uses, and the rails import cycle (structures/kinds.js) crashes when the funfair modules load before it.
import "../src/game/structures.js";
import {blocks, ID} from "../src/game/blocks.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {frontSpec, drawFront, rolesFor, FAIR_ROLES, FAIR_ROLE_KEYS, TYPES, LOT, FRONT_CLEAR, CONTEXT_TYPES, roleOf} from "../src/game/shops/fronts.js";
import {KINDS} from "../src/game/shops/kinds.js";
import {SHOP_KEYS, SHOPS} from "../src/game/trades.js";
import {boothsOf, boothRect} from "../src/game/funfair/booths.js";
import {layoutOf, FEATURES} from "../src/game/funfair/layout.js";
import {featureAt} from "../src/game/funfair/plan.js";
import {drawShopSign} from "../src/game/shops/interiors.js";
import {LiteWorld} from "./lite_world.mjs";
import {universeExtras} from "../src/game/universe/index.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {FAIR_SITES} from "../src/game/funfair/demos.js";
import {DEMOS} from "../src/game/demos.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {plansOverlapping} from "../src/game/structures.js";
import {rectsOverlap} from "../src/game/structures/kit.js";
import {CURRENT_ERA, ERA_QUIET, ERA_SIGNS} from "../src/game/world/era.js";
import {PUB_NAMES, SHOP_SIGN_SHARE, TAVERN_SIGN_SHARE} from "../src/game/signs/rule.js";
import {goodsOf} from "../src/game/shops/fronts.js";
import {gnomeName} from "../src/game/alive/villages.js";
import {spawnKeyOf} from "../src/game/signs/rule.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** How many fronts of each role the sampling draws, how often one picture may repeat, and the share of distinct pictures required. */
const SAMPLES = 200, MAX_REPEAT = 3, MIN_DISTINCT = 0.95;
/** A seller has a structure when this many wall, post, roof or glass blocks stand within NEAR blocks (and ROOF up) round its feet (the audit's rule: agents/.scratchpad/shopfronts295/audit.mjs). */
const STRUCT_MIN = 12, NEAR = 3, ROOF = 6;
const BUILD = /(planks|_log|plaster|brick|fluff|shingle|thatch|_slab|_stair|glass|pane|wall|panel|concrete|steel|tile|marble|plank)/;
const GROUND = 60;
/** Half-width (blocks) of the square round the origin in which the natural plans for the seller check are looked up. */
const REGION = 2400;

/** A column builder that records every block and spawn (a block of air removes the cell). */
function recorder(era) {
  const cells = new Map(), spawns = [], key = (x, y, z) => `${x},${y},${z}`;
  return {era, cells, spawns, get: (x, y, z) => cells.get(key(x, y, z)) ?? 0, set(x, y, z, id) { if (id === 0) cells.delete(key(x, y, z)); else cells.set(key(x, y, z), id); }, inside: () => true, hits: () => true, mb() {},
    prop(name, x, y, z, extra) { spawns.push({kind: "@prop", prop: name, x, y, z, ...extra}); },
    spawn(kind, x, y, z, extra) { spawns.push({kind, x, y, z, ...extra}); },
    fill(x0, y0, z0, x1, y1, z1, id, only) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) if (!only || only(this.get(x, y, z))) this.set(x, y, z, id);
    }};
}

/** Draws a front on a flat floor into a recorder: returns {b, spec, out}. The floor is stone one block below the lot. */
function render(role, seed, context, type, era, keeper = true) {
  const b = recorder(era), f = makeFrame(b, 0, 0, 0), spec = frontSpec(role, seed, context, type);
  for (let u = -4; u <= 4; u++) for (let v = -4; v <= 6; v++) b.set(u, GROUND, v, ID.grass);
  const out = drawFront(f, GROUND, spec, {keeper});
  return {b, spec, out};
}

/** Pure function. A string that is the same only for the same picture: every block and every sign number. */
const picture = ({b}) => [...b.cells].map(([k, id]) => `${k}:${id}`).sort().join(";") + "|" + b.spawns.filter(s => s.prop).map(s => [s.x, s.y, s.z, s.w, s.h, s.lean, s.yaw, s.tilt, s.colors?.bg].join()).join(";");

/** Counts building blocks round a point (the audit's rule). */
function buildingBlocks(b, x, y, z) {
  let n = 0;
  for (let dx = -NEAR; dx <= NEAR; dx++) for (let dz = -NEAR; dz <= NEAR; dz++) for (let yy = y; yy <= y + ROOF; yy++) { const id = b.get(x + dx, yy, z + dz); if (id > 0 && BUILD.test(blocks[id].key)) n++; }
  return n;
}

// ---------- every role, every type ----------
const roles = [...KINDS.map(k => k.key), ...FAIR_ROLE_KEYS];
check("every fair role trades a real shop kind that SHOPS knows", FAIR_ROLE_KEYS.every(k => SHOP_KEYS.includes(FAIR_ROLES[k].shop) && SHOPS[FAIR_ROLES[k].shop]));
for (const role of roles) {
  let bad = [], noKeeperFloor = [], noStructure = [], outside = [], noCounter = [];
  for (const type of TYPES) for (let seed = 1; seed <= 12; seed++) {
    let r;
    try { r = render(role, seed * 7919 + type.length, "market", type); } catch (e) { bad.push(`${type}#${seed}: ${e.message}`); continue; }
    const {b, out} = r, [ku, ky, kv] = out.keeperAt;
    if ([...b.cells.values()].some(id => !(id > 0 && blocks[id]))) bad.push(`${type}#${seed}: unknown block`);
    for (const k of b.cells.keys()) {
      const [x, y, z] = k.split(",").map(Number);
      if (y > GROUND && (x < LOT.u0 || x > LOT.u1 || z < LOT.v0 || z > LOT.v1 || y > GROUND + FRONT_CLEAR)) outside.push(`${type}#${seed}@${k}`);
    }
    const solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
    if (!(solid(b.get(ku, ky - 1, kv)) && !solid(b.get(ku, ky, kv)) && !solid(b.get(ku, ky + 1, kv)))) noKeeperFloor.push(`${type}#${seed}`);
    if (buildingBlocks(b, ku, ky, kv) < STRUCT_MIN) noStructure.push(`${type}#${seed}:${buildingBlocks(b, ku, ky, kv)}`);
    const column = [...Array(kv + 1).keys()].map(v => solid(b.get(ku, ky, v)) || solid(b.get(ku, ky + 1, v)) || solid(b.get(ku, ky - 1 + 0, v)));
    if (!column.slice(0, kv).some(Boolean) && !solid(b.get(ku + 1, ky, kv - 1)) && !solid(b.get(ku - 1, ky, kv - 1))) noCounter.push(`${type}#${seed}`);
  }
  check(`${role}: every type draws (real blocks only)`, !bad.length, bad.slice(0, 3).join("; "));
  check(`${role}: nothing outside the lot`, !outside.length, outside.slice(0, 3).join(" "));
  check(`${role}: the keeper stands on solid floor in open air`, !noKeeperFloor.length, noKeeperFloor.slice(0, 4).join(" "));
  check(`${role}: a building stands within ${NEAR} blocks of the keeper (${STRUCT_MIN}+ blocks)`, !noStructure.length, noStructure.slice(0, 4).join(" "));
  check(`${role}: something stands between the keeper and the street`, !noCounter.length, noCounter.slice(0, 4).join(" "));
}

// ---------- uniqueness and sign variety, 200 fronts of every role ----------
const heights = new Set(), leans = new Set(), yaws = new Set(), modes = new Set(), types = new Set();
for (const role of roles) {
  const seen = new Map(), role_signs = {y: new Set(), lean: new Set(), yaw: new Set()};
  for (let i = 0; i < SAMPLES; i++) {
    const context = ["market", "village", "city", "camp", "dock", "fair"][i % 6], r = render(role, i * 2654435761 >>> 0, context), p = picture(r);
    seen.set(p, (seen.get(p) ?? 0) + 1);
    const sign = r.b.spawns.find(s => s.prop === "textplane");
    role_signs.y.add(Math.round((sign.y - GROUND) * 4)); role_signs.lean.add(sign.lean.toFixed(2)); role_signs.yaw.add(sign.yaw.toFixed(2));
    heights.add(Math.round((sign.y - GROUND) * 4)); leans.add(sign.lean.toFixed(2)); yaws.add(sign.yaw.toFixed(2)); modes.add(r.spec.sign.mode); types.add(r.spec.type);
  }
  const worst = Math.max(...seen.values());
  check(`${role}: ${SAMPLES} fronts are ${Math.round(MIN_DISTINCT * 100)}%+ distinct pictures and none repeats more than ${MAX_REPEAT} times`, seen.size >= SAMPLES * MIN_DISTINCT && worst <= MAX_REPEAT, `${seen.size} distinct, most repeated ${worst}`);
  check(`${role}: signs hang at 8+ heights, 4+ depths, 4+ swings`, role_signs.y.size >= 8 && role_signs.lean.size >= 4 && role_signs.yaw.size >= 4, `${role_signs.y.size} heights ${role_signs.lean.size} leans ${role_signs.yaw.size} swings`);
}
check("every type and every sign mode appears", TYPES.every(t => types.has(t)) && modes.size === 5, `${[...types]} ${[...modes]}`);
check("signs of all roles together use 20+ heights", heights.size >= 20, String(heights.size));

// ---------- the sign rule (signs295, signs/rule.js): fronts of a new world are rare, named, and still read as what they are ----------
{
  let signed = 0, total = 0;
  const wrongText = [], noGoods = [], oldChanged = [], keeperless = [], notKeeper = [];
  for (const role of roles) for (const type of TYPES) for (let i = 1; i <= 6; i++) {
    const seed = i * 104729 + type.length * 31 + role.length, spec = frontSpec(role, seed, "market", type);
    const now = render(role, seed, "market", type, ERA_SIGNS), old = render(role, seed, "market", type, ERA_QUIET), none = render(role, seed, "market", type, ERA_SIGNS, false);
    const signs = now.b.spawns.filter(s => s.prop === "textplane");
    total++;
    if (signs.length > 1) wrongText.push(`${role}/${type}#${i}: ${signs.length} signs`);
    if (signs.length && !PUB_NAMES.includes(signs[0].text)) { // the sign names the keeper that is spawned in this front
      const k = now.b.spawns.find(s => s.kind === "gnome");
      if (gnomeName(spawnKeyOf("gnome", k.x, k.y, k.z), 0).split(" ")[0].toUpperCase() + "'S" !== signs[0].text) notKeeper.push(`${role}/${type}#${i}: ${signs[0].text}`);
    }
    if (signs.length) { signed++; if (!(/^[A-Z]+'S$/.test(signs[0].text) || PUB_NAMES.includes(signs[0].text))) wrongText.push(`${role}/${type}#${i}: ${signs[0].text}`); }
    else { // no sign: the build must carry the trade: some of the goods of its kind (or fair role) stand in it
      const goods = goodsOf(spec), ids = new Set([...goods.top, ...goods.counter, ...(goods.corners ?? [])].map(k => ID[k])), have = new Set(now.b.cells.values());
      if (![...ids].some(id => have.has(id))) noGoods.push(`${role}/${type}#${i}`);
    }
    const oldSign = old.b.spawns.find(s => s.prop === "textplane");
    if (!oldSign || oldSign.text !== spec.title) oldChanged.push(`${role}/${type}#${i}`);
    if (none.b.spawns.some(s => s.prop === "textplane")) keeperless.push(`${role}/${type}#${i}`);
  }
  check(`era ${ERA_SIGNS}: a front has at most one sign and it is a keeper's name or a pub's name (${total} fronts)`, !wrongText.length, wrongText.slice(0, 4).join("; "));
  check(`era ${ERA_SIGNS}: signs are rare: ${signed} of ${total} fronts have one (at most SHOP_SIGN_SHARE ${SHOP_SIGN_SHARE} plus 0.10 of noise: taverns, with ${TAVERN_SIGN_SHARE}, are one role in ${roles.length})`, signed / total <= SHOP_SIGN_SHARE + 0.1 && signed > 0, String(signed / total));
  check(`era ${ERA_SIGNS}: a name on a front is the given name of the keeper who stands in it`, !notKeeper.length, notKeeper.slice(0, 4).join("; "));
  check(`era ${ERA_SIGNS}: a front without a sign still shows its trade: goods of its kind stand in it`, !noGoods.length, noGoods.slice(0, 5).join(" "));
  check(`era ${ERA_QUIET}: older worlds keep the trade label on every front (unchanged)`, !oldChanged.length, oldChanged.slice(0, 4).join(" "));
  check(`era ${ERA_SIGNS}: a front with no keeper has no sign`, !keeperless.length, keeperless.slice(0, 4).join(" "));
  check(`era ${ERA_SIGNS}: the world of a new game is of this era or later`, CURRENT_ERA >= ERA_SIGNS);
}

// ---------- the shop signs of the town houses vary too ----------
{
  const ys = new Set(), leans = new Set(), bgs = new Set();
  for (let i = 0; i < 80; i++) {
    const b = recorder(), f = makeFrame(b, i * 13, i * 7, 0);
    drawShopSign(f, GROUND, 2, KINDS[i % KINDS.length].key);
    const s = b.spawns[0]; ys.add(s.y.toFixed(2)); leans.add(s.lean.toFixed(2)); bgs.add(s.colors.bg);
  }
  check("town shop signs hang at 20+ heights and 20+ depths and in many colours", ys.size >= 20 && leans.size >= 20 && bgs.size >= 20, `${ys.size} heights ${leans.size} depths ${bgs.size} colours`);
}

// ---------- the fair ----------
{
  const overlap = (a, c) => a[0] <= c[2] && c[0] <= a[2] && a[1] <= c[3] && c[1] <= a[3], SEEDS_PER_LAYOUT = 30, MIN_CROSS_BOOTHS = 4;
  const LAYOUT_THEMES = {cross: "midway", street: "midway", hub: "medieval"}, counts = {};
  for (const [layout, theme] of Object.entries(LAYOUT_THEMES)) {
    const bad = {overlap: [], onRide: [], none: 0}, seen = new Set();
    for (let seed = 1; seed <= SEEDS_PER_LAYOUT; seed++) {
      const {features} = layoutOf(seed, 0, 80, {theme, layout}), booths = boothsOf(seed, 0, 80, layout, features), rects = booths.map(b => boothRect(b, 0, 0));
      counts[layout] = (counts[layout] ?? 0) + booths.length;
      if (!booths.length) bad.none++;
      booths.forEach(b => seen.add(b.role));
      if (!rects.every((a, i) => rects.every((c, j) => i === j || !overlap(a, c)))) bad.overlap.push(seed);
      for (const feature of features) {
        const [cx, cz] = featureAt(feature), {w, d} = FEATURES[feature.kind], ride = [cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2];
        rects.forEach((a, i) => { if (overlap(a, ride)) bad.onRide.push(`${layout} seed ${seed}: ${booths[i].role}@${booths[i].x},${booths[i].z} on ${feature.kind}`); });
      }
    }
    check(`${layout} layout: booths exist in every one of ${SEEDS_PER_LAYOUT} parks (${counts[layout]} in all)`, !bad.none, `${bad.none} parks with none`);
    check(`${layout} layout: no booth overlaps another`, !bad.overlap.length, bad.overlap.join());
    check(`${layout} layout: no booth stands on a ride`, !bad.onRide.length, bad.onRide.slice(0, 4).join("; "));
    check(`${layout} layout: ${seen.size} of ${FAIR_ROLE_KEYS.length} fair roles stand over the parks`, seen.size === FAIR_ROLE_KEYS.length);
  }
  check(`cross layout parks average ${MIN_CROSS_BOOTHS}+ booths`, counts.cross / SEEDS_PER_LAYOUT >= MIN_CROSS_BOOTHS, String(counts.cross / SEEDS_PER_LAYOUT));
  check("rolesFor gives every role before it repeats", new Set(rolesFor("fair", FAIR_ROLE_KEYS.length, 3)).size === FAIR_ROLE_KEYS.length && new Set(rolesFor("market", KINDS.length, 3)).size === KINDS.length);
  check("a fair uses only booths, tents, kiosks and carts", CONTEXT_TYPES.fair.every(t => ["booth", "tent", "kiosk", "cart"].includes(t)));
  check("no fair role names a shop kind outside the fair set", FAIR_ROLE_KEYS.every(k => ["candy", "greengrocer", "bakery", "provisions", "toys", "weaponsmith", "curio"].includes(roleOf(k).kind.key)));
}

// ---------- built in a generated world ----------
/** Query. The layout name and features of a park, as plan.js passes them to boothsOf. */
const layoutArgs = (seed, x, z, theme) => { const {layout, features} = layoutOf(seed, x, z, {theme}); return [layout, features]; };
for (const [theme, x, z] of [["midway", 0, 80], ["haunted", -160, 80]]) {
  const extras = universeExtras(UNIVERSE_SEED, [{kind: "funfair", x, z, theme}]), world = new LiteWorld(UNIVERSE_SEED, extras), spawns = [];
  for (let cz = (z - 60) >> 4; cz <= (z + 60) >> 4; cz++) for (let cx = (x - 60) >> 4; cx <= (x + 60) >> 4; cx++) spawns.push(...world.terrain.generateColumn(cx, cz, extras).spawns);
  const booths = boothsOf(world.terrain.seed, x, z, ...layoutArgs(world.terrain.seed, x, z, theme)), lots = booths.map(b => boothRect(b, x, z)), inPark = s => lots.some(r => s.x >= r[0] && s.x < r[2] + 1 && s.z >= r[1] && s.z < r[3] + 1), keepers = spawns.filter(s => s.kind === "gnome" && s.shop && inPark(s)), signs = spawns.filter(s => s.prop === "textplane" && inPark(s));
  const bare = keepers.filter(k => { let n = 0; const x0 = Math.floor(k.x), z0 = Math.floor(k.z), y0 = Math.floor(k.y); for (let dx = -NEAR; dx <= NEAR; dx++) for (let dz = -NEAR; dz <= NEAR; dz++) for (let y = y0; y <= y0 + ROOF; y++) { const id = world.getBlock(x0 + dx, y, z0 + dz); if (id > 0 && BUILD.test(blocks[id].key)) n++; } return n < STRUCT_MIN; });
  check(`${theme} funfair: ${booths.length} booths, as many keepers and signs, a building within ${NEAR} blocks of each`, booths.length > 0 && keepers.length === booths.length && signs.length >= booths.length && !bare.length, `${keepers.length} keepers ${signs.length} signs ${bare.length} bare`);
  check(`${theme} funfair: only fair roles' shops`, keepers.every(k => ["candy", "greengrocer", "bakery", "provisions", "toys", "weaponsmith", "curio"].includes(k.shop)), [...new Set(keepers.map(k => k.shop))].join());
}

// ---------- the Shopfront Street demo ----------
{
  const site = FAIR_SITES.midway, extras = universeExtras(UNIVERSE_SEED, [{kind: "shopfronts", x: site.x, z: site.z}]), world = new LiteWorld(UNIVERSE_SEED, extras), spawns = [];
  const reach = 48;
  for (let cz = (site.z - reach) >> 4; cz <= (site.z + reach) >> 4; cz++) for (let cx = (site.x - reach) >> 4; cx <= (site.x + reach) >> 4; cx++) spawns.push(...world.terrain.generateColumn(cx, cz, extras).spawns);
  const keepers = spawns.filter(s => s.kind === "gnome" && s.shop && Math.abs(s.x - site.x) < 40 && Math.abs(s.z - site.z) < 30), signs = spawns.filter(s => s.prop === "textplane" && Math.abs(s.x - site.x) < 40 && Math.abs(s.z - site.z) < 30);
  const bare = keepers.filter(k => buildingBlocks({get: (x, y, z) => world.getBlock(x, y, z)}, Math.floor(k.x), Math.floor(k.y), Math.floor(k.z)) < STRUCT_MIN);
  const expected = new Set([...KINDS.map(k => k.key), ...FAIR_ROLE_KEYS.map(k => FAIR_ROLES[k].shop)]);
  const total = KINDS.length + FAIR_ROLE_KEYS.length;
  check(`Shopfront Street: ${total} keepers (every shop kind and fair role), one sign each, a building round every keeper`, keepers.length === total && signs.length === total && !bare.length, `${keepers.length} keepers ${signs.length} signs ${bare.length} bare`);
  check("Shopfront Street: every shop kind has a keeper", [...expected].every(k => keepers.some(s => s.shop === k)), [...expected].filter(k => !keepers.some(s => s.shop === k)).join());
  check("Shopfront Street: every sign text is different", new Set(signs.map(s => s.text)).size === total, String(new Set(signs.map(s => s.text)).size));
  check("Shopfront Street: the demo is listed", DEMOS.some(d => d.id === "shopfronts"));
}

// ---------- no floating seller in a natural world (sellerfloat295) ----------
{
  const SEEDS = ["penguin", "tide", "mondrian", "meadow", "lagoon"], KINDS_WITH_SELLERS = ["town", "village", "city", "camp", "funfair"], PLANS_PER_KIND = 2, MAX_COLUMNS = 160;
  const stands = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
  /** The funfair pair of seed tide that overlapped before sellerfloat295 (era 1 keeps it, era 2 no longer makes it), and the box round it. */
  const TIDE_PAIR_BOX = [6400, 1900, 6800, 2300], FUNFAIR_OVERLAP_ERA_1 = 1;
  const floating = [];
  let sellers = 0;
  for (const seed of SEEDS) {
    const gen = createTerrain(seed, CURRENT_ERA), world = new GenWorld(gen, []);
    for (const kind of KINDS_WITH_SELLERS) for (const plan of plansOverlapping(gen, kind, [-REGION, -REGION, REGION, REGION]).slice(0, PLANS_PER_KIND)) {
      const [x0, z0, x1, z1] = plan.rect, cx0 = x0 >> 4, cz0 = z0 >> 4, cx1 = x1 >> 4, cz1 = z1 >> 4;
      if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > MAX_COLUMNS) continue;
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const spawns = gen.generateColumn(cx, cz, []).spawns;
        world.surface(cx, cz);
        for (const s of spawns.filter(s => s.kind === "gnome" && s.shop)) {
          sellers++;
          const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z), built = buildingBlocks({get: (a, b, c) => world.getBlock(a, b, c)}, x, y, z);
          if (!stands(world.getBlock(x, y - 1, z)) || built < STRUCT_MIN) floating.push(`${seed} ${kind} ${s.shop}@${x},${y},${z} (${built} blocks)`);
        }
      }
    }
  }
  check(`${SEEDS.length} seeds: none of ${sellers} sellers in ${KINDS_WITH_SELLERS.join(", ")} floats (a solid cell under it, ${STRUCT_MIN}+ building blocks within ${NEAR})`, sellers > 0 && !floating.length, floating.slice(0, 4).join("; "));

  const overlapping = era => { const plans = plansOverlapping(createTerrain("tide", era), "funfair", TIDE_PAIR_BOX); return plans.some((a, i) => plans.some((c, j) => i < j && rectsOverlap(a.rect, c.rect))); };
  check("two funfairs of one world never overlap (era 2: the later one tries another side or gives up)", !overlapping(CURRENT_ERA));
  check("old worlds keep their placement: tide still has its overlapping funfair pair in era 1", overlapping(FUNFAIR_OVERLAP_ERA_1));
}

console.log(failed ? `${failed} check(s) failed` : "all shopfront checks pass");
process.exit(failed ? 1 : 0);
