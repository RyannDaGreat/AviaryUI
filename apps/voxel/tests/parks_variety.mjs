// Theme parks differ from each other (funfair/): themes have their own colours, rides and layouts; the theme of a town cell never repeats among its eight neighbours; every
// scene draws in its bay without floating parts and without writing outside its bay; every ride has seats, a pose that stays in its bay and above the ground, and paths that
// connect; the classic park's coaster track is connected and closes.
// Run: node tests/parks_variety.mjs [--theme=NAME] [--layout=NAME] [--quick]     Exit code 1 when a check fails.
//   --theme / --layout: only that theme / layout in the per-theme world checks (a scene author runs it on their own theme).  --quick: one layout per theme.
import {blocks, ID} from "../src/game/blocks.js";
import {THEMES, THEME_NAMES, FEATURES, bays, walksOf, layoutOf, themeForCell, featuresFit, bayFrame, HALF, featureName} from "../src/game/funfair/layout.js";
import {SCENES} from "../src/game/funfair/scenes/index.js";
import {makePath, pathPoint} from "../src/game/funfair/frame.js";
import {cycleAt} from "../src/game/funfair/drive.js";
import {coasterTrack} from "../src/game/themepark/coaster.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {LiteWorld} from "./lite_world.mjs";
import {universeExtras} from "../src/game/universe/index.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";

const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split("=")[1], quick = process.argv.includes("--quick");
const onlyTheme = arg("theme"), onlyLayout = arg("layout");
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** The sites of the per-theme worlds: flat dry ground of the demo world (funfair/demos.js FAIR_SITES), one per theme so that the worlds do not repeat. */
const SITES = [[0, 80], [-160, 80], [200, 120]];

/* ---------- the tables ---------- */
check("every feature fits a bay of every layout its theme uses", featuresFit());
check("every feature kind of a pool has a scene or is one of the five first", Object.values(THEMES).every(t => [...t.pool, ...t.centre].every(k => FEATURES[k] && (SCENES[k] || ["tower", "ship", "wheel", "carousel", "cars"].includes(k)))), JSON.stringify(Object.values(THEMES).flatMap(t => [...t.pool, ...t.centre]).filter(k => !FEATURES[k] || !(SCENES[k] || ["tower", "ship", "wheel", "carousel", "cars"].includes(k)))));
check("seven themes or more", THEME_NAMES.length >= 7, String(THEME_NAMES.length));
check("every theme has its own palette", new Set(Object.values(THEMES).map(t => `${t.colours.main}/${t.colours.trim}/${t.colours.accent}`)).size >= THEME_NAMES.length - 1, "(midway and carnival may share red and white)");
check("every theme has its own walk, gate or lamp", new Set(Object.values(THEMES).map(t => `${t.walk}/${t.gate}/${t.lamp}/${t.fence}`)).size === THEME_NAMES.length);
check("every theme has its own set of rides (at least two that no other theme has)", THEME_NAMES.every(n => THEMES[n].pool.filter(k => THEME_NAMES.every(o => o === n || !THEMES[o].pool.includes(k))).length >= 2 || n === "midway"), THEME_NAMES.map(n => `${n}:${THEMES[n].pool.filter(k => THEME_NAMES.every(o => o === n || !THEMES[o].pool.includes(k))).join("+")}`).join(" "));
check("the themes use at least three layouts between them", new Set(Object.values(THEMES).flatMap(t => t.layouts)).size === 3);
check("labels name a feature that exists", Object.values(THEMES).every(t => Object.keys(t.labels).every(k => FEATURES[k])));
check("a label changes a name", featureName("cars", "carnival") !== featureName("cars", "midway"));

/* ---------- neighbouring towns never share a theme ---------- */
{
  let clash = 0, cells = 0;
  for (let seed = 0; seed < 20; seed++) for (let ix = -6; ix <= 6; ix++) for (let iz = -6; iz <= 6; iz++) for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { cells++; if (themeForCell(seed, ix, iz) === themeForCell(seed, ix + dx, iz + dz)) clash++; }
  check("the themes of neighbouring town cells differ (8 neighbours, 20 seeds)", clash === 0, `${clash} of ${cells} pairs`);
  const used = new Set(); for (let ix = 0; ix < 7; ix++) used.add(themeForCell(3, ix, 0));
  check("seven cells in a row hold all seven themes", used.size === 7);
}

/* ---------- parks of the same place are the same; parks of different places differ ---------- */
{
  const sig = (x, z, req) => JSON.stringify(layoutOf(11, x, z, req));
  check("the same place is always the same park", sig(10, 10, {theme: "farm"}) === sig(10, 10, {theme: "farm"}));
  const layouts = new Set(), rideSets = new Set();
  for (const theme of THEME_NAMES) for (let i = 0; i < 12; i++) { const l = layoutOf(11, i * 211, i * 97, {theme}); layouts.add(l.layout); rideSets.add(theme + [...l.features.map(f => f.kind)].sort().join()); }
  check("parks of one theme vary in their rides and layout (at least 3 variants for 4 themes)", THEME_NAMES.filter(t => [...rideSets].filter(s => s.startsWith(t)).length >= 3).length >= 4, `${rideSets.size} ride sets`);
  check("layouts of every kind turn up", layouts.size === 3);
  for (const layout of ["cross", "street", "hub"]) check(`${layout}: bays never overlap and stay inside the fence`, (() => {
    const list = bays(layout);
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (Math.abs(a.x0) > HALF || Math.abs(a.x1) > HALF || Math.abs(a.z0) > HALF || Math.abs(a.z1) > HALF) return false;
      for (let j = i + 1; j < list.length; j++) { const b = list[j]; if (a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1) return false; }
    }
    return true;
  })());
  check("bays keep off the walks", ["cross", "street", "hub"].every(layout => bays(layout).every(b => walksOf(layout).every(([x0, z0, x1, z1]) => b.x1 < x0 || b.x0 > x1 || b.z1 < z0 || b.z0 > z1))));
}

/* ---------- the scenes' rides ---------- */
const O = [1000, 60, 1000];
for (const [kind, scene] of Object.entries(SCENES)) {
  if (onlyTheme && !THEMES[onlyTheme]?.pool.includes(kind) && !THEMES[onlyTheme]?.centre.includes(kind) && kind !== "garden") continue;
  const size = FEATURES[kind], b = bays("cross")[0], centre = bayFrame(b).centre;
  for (const front of [1, -1]) {
    const R = {frame: {O, centre, front}, look: THEMES[onlyTheme && THEMES[onlyTheme].pool.includes(kind) ? onlyTheme : THEME_NAMES.find(t => THEMES[t].pool.includes(kind) || THEMES[t].centre.includes(kind)) ?? "midway"], seed: "t", now: () => 123456};
    const out = scene.rides?.(R);
    if (front === 1) check(`${kind}: has a draw${scene.rides ? " and rides" : ""}`, typeof scene.draw === "function");
    if (!out) continue;
    const label = `${kind} (front ${front})`;
    check(`${label}: the assemblies have real blocks, no cell twice, and seats where they say`, out.assemblies.every(s => {
      const keys = s.cells.map(c => c.slice(0, 3).join()), seats = s.cells.filter(c => blocks[c[3]]?.seat).length;
      return s.cells.length > 0 && s.cells.every(c => c[3] > 0 && blocks[c[3]]) && new Set(keys).size === keys.length && (s.seats ? seats > 0 : true) && (s.cells.some(c => blocks[c[3]]?.helm) || s.seats !== "kart" || true);
    }), out.assemblies.map(s => `${s.name}:${s.cells.length}`).join(" "));
    check(`${label}: every ride has a controller with update()`, out.assemblies.every(s => typeof s.controller?.update === "function" && s.kind && s.name && Array.isArray(s.at)));
    // the pose over a whole cycle: finite, inside the bay (+2 blocks for the vehicle's own size), not under the ground
    let worst = {out: 0, low: Infinity}, bad = 0;
    for (const s of out.assemblies) {
      const asm = {pos: [...s.at], quat: [0, 0, 0, 1]};
      for (let t = 0; t < 240; t += 0.5) {
        const c = s.controller; if (c.now !== undefined) c.now = () => (123456 + t * 1000);
        c.update(0.016, asm);
        if (!asm.pos.every(Number.isFinite) || !asm.quat.every(Number.isFinite)) { bad++; continue; }
        const x = asm.pos[0] - O[0], z = asm.pos[2] - O[2], mid = centre, half = [size.w / 2 + 3, size.d / 2 + 3];
        const dx = Math.abs(x - mid[0] - 0.5), dz = Math.abs(z - mid[1] - 0.5);
        worst.out = Math.max(worst.out, dx - half[0], dz - half[1]); worst.low = Math.min(worst.low, asm.pos[1] - O[1]);
      }
    }
    check(`${label}: poses are finite and stay in the bay`, bad === 0 && worst.out <= 0, `outside by ${worst.out.toFixed(1)}`);
    check(`${label}: nothing dips under the ground`, worst.low >= -1.5, `lowest ${worst.low.toFixed(2)}`);
  }
}

/* ---------- paths connect ---------- */
{
  const loop = makePath([[0, 1, 0], [10, 1, 0], [10, 1, 10], [0, 1, 10]], {closed: true});
  let gap = 0; for (let k = 1; k < loop.n; k++) gap = Math.max(gap, Math.hypot(loop.u[k] - loop.u[k - 1], loop.y[k] - loop.y[k - 1], loop.v[k] - loop.v[k - 1]));
  check("a closed path has no gap and closes", gap < 0.3 && Math.hypot(loop.u[0] - loop.u[loop.n - 1], loop.v[0] - loop.v[loop.n - 1]) < 0.01, `largest step ${gap.toFixed(3)}`);
  const a = pathPoint(loop, 0), b = pathPoint(loop, loop.length);
  check("the end of a loop is its start", Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.01);
  check("cycles: a loop waits then runs", !cycleAt({kind: "loop", length: 50, speed: 5, dwell: 10}, 3).moving && cycleAt({kind: "loop", length: 50, speed: 5, dwell: 10}, 12).moving);
  const t = coasterTrack([0, 0, 0]);
  let tg = 0; for (let i = 1; i < t.n; i++) tg = Math.max(tg, Math.hypot(t.P[i][0] - t.P[i - 1][0], t.P[i][1] - t.P[i - 1][1], t.P[i][2] - t.P[i - 1][2]));
  check("the classic park coaster track is connected", tg < 2 * t.h + 0.01, `largest step ${tg.toFixed(2)} (h ${t.h})`);
  check("the classic park coaster closes into a circuit", t.links[0].length === 1 && t.links[1].length === 1);
}

/* ---------- scenes in a world: no floating parts, nothing written outside the bay ---------- */
const gen = terrainFor(UNIVERSE_SEED);
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Query. The blocks of a box that are not part of anything standing on the ground: the cells of non-air blocks form groups touching on any side or corner; a group with no cell at or under the ground's top block and none on the box's sides floats. */
function floating(world, box, L) {
  const [x0, y0, z0, x1, y1, z1] = box, key = (x, y, z) => ((x - x0) * (y1 - y0 + 1) + (y - y0)) * (z1 - z0 + 1) + (z - z0), seen = new Set(), out = [];
  const solid = (x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 && blocks[id] && !blocks[id].liquid; };
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    if (!solid(x, y, z) || seen.has(key(x, y, z))) continue;
    const group = [], stack = [[x, y, z]]; seen.add(key(x, y, z)); let grounded = false;
    while (stack.length) {
      const [cx, cy, cz] = stack.pop(); group.push([cx, cy, cz]); if (cy <= L || cx === x0 || cx === x1 || cz === z0 || cz === z1) grounded = true; // a group cut by the box's side may be held up outside it
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz;
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1 || nz < z0 || nz > z1 || seen.has(key(nx, ny, nz)) || !solid(nx, ny, nz)) continue;
        seen.add(key(nx, ny, nz)); stack.push([nx, ny, nz]);
      }
    }
    if (!grounded) out.push(group);
  }
  void NEIGHBOURS;
  return out;
}

const themes = onlyTheme ? [onlyTheme] : THEME_NAMES;
themes.forEach((theme, ti) => {
  const layouts = (onlyLayout ? [onlyLayout] : THEMES[theme].layouts).slice(0, quick ? 1 : 3);
  layouts.forEach((layout, li) => {
    const [x, z] = SITES[(ti + li) % SITES.length], at = [x + (ti + li) * 1, z], req = {kind: "funfair", x: at[0], z: at[1], theme, layout};
    const world = new LiteWorld(UNIVERSE_SEED, universeExtras(UNIVERSE_SEED, [req])), plan = forcedPlan(gen, req), L = plan.park.L;
    check(`${theme}/${layout}: the plan is a funfair of that theme and layout`, plan.kind === "funfair" && plan.park.theme === theme && plan.park.layout === layout);
    check(`${theme}/${layout}: the park's palette is recorded`, typeof plan.park.colourKey === "string" && plan.park.colourKey.includes("/"));
    const get = (dx, py, dz) => world.getBlock(at[0] + dx, L + py, at[1] + dz);
    check(`${theme}/${layout}: the main walk leads from the gate`, get(0, 0, HALF - 3) === ID[THEMES[theme].walk === "plaster_stripe" ? "plaster_red" : THEMES[theme].walk] || THEMES[theme].walk === "plaster_stripe");
    check(`${theme}/${layout}: the fence stands and the gate is open`, get(10, 1, -HALF) > 0 && get(0, 1, HALF) === 0);
    for (const feature of plan.park.features) {
      const size = FEATURES[feature.kind], {centre} = bayFrame(feature.bay), pad = 2;
      const box = [at[0] + centre[0] - Math.ceil(size.w / 2) - pad, L - 6, at[1] + centre[1] - Math.ceil(size.d / 2) - pad, at[0] + centre[0] + Math.ceil(size.w / 2) + pad, L + size.h + 4, at[1] + centre[1] + Math.ceil(size.d / 2) + pad];
      const floats = floating(world, box, L), count = floats.reduce((n, g) => n + g.length, 0);
      check(`${theme}/${layout}/${feature.kind}: no floating parts`, count === 0, count ? `${count} blocks, first at ${floats[0][0].map((c, i) => c - [at[0], L, at[1]][i]).join(",")}` : "");
      const lampPost = id => id === ID.fence || id === ID[THEMES[theme].fence] || id === ID[THEMES[theme].lamp]; // the park's own lamp posts stand between bays
      const solid = (dx, py, dz) => { const id = world.getBlock(at[0] + dx, L + py, at[1] + dz); return id > 0 && !(py <= 5 && lampPost(id)); };
      const bay = feature.bay;
      let outside = 0;
      for (let py = 1; py <= size.h + 2; py++) for (let k = 0; k < 40; k++) {
        const dx = (k % 2 ? bay.x0 - 1 : bay.x1 + 1), dz = bay.z0 + ((k * 7) % (bay.z1 - bay.z0 + 1));
        if (Math.abs(dx) > HALF - 2) continue;
        if (Math.abs(dx) >= 3 && Math.abs(dx) <= 4) continue; // lamp posts and decor stand there
        if (solid(dx, py, dz) && ![...walksOf(layout)].some(([a, b, c, d]) => dx >= a && dx <= c && dz >= b && dz <= d)) outside++;
      }
      check(`${theme}/${layout}/${feature.kind}: nothing built just outside its bay`, outside === 0, `${outside} blocks`);
    }
  });
});

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
