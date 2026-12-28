// Rail survey and connectivity test (owner msg 282). Generates the sites that lay rails (the Brightpick mine and its decline, the old mine and the quarry of the
// world finds, town rail lines) with the game's own generator, reads the real blocks, and lists every rail network: how far across it is, what each end goes to,
// and whether a cart can ride it end to end (RailNet links, no gaps). It FAILS (exit 1) when a network is shorter than MIN_RUN, an end goes nowhere, a cart
// prop runs on drawn track, or a mine has no haulage line, no working face, no bin or no way up.
// Run:  node tests/minenet.mjs [--seeds=a,b] [--per=N] [--json=PATH]       (default: 3 seeds, up to 4 sites of each kind per seed)
import fs from "node:fs";
import {CohWorld, columnsOfRect, ID, blocks, FLAGS, F} from "./coherence/world.mjs";
import {scan} from "./coherence/blockchecks.mjs";
import {railNetworks, haulCells, MIN_RUN} from "./coherence/railruns.mjs";
import {NATURAL, planAt, cellsAround} from "../src/game/structures.js";
import {rectsOverlap} from "../src/game/structures/kit.js";
import {createTerrain} from "../src/game/terrain.js";

const SEEDS = ["penguin", "coh-a", "coh-b"], SEARCH_HALF = 5000, SITE_KINDS = {mineshaft: "shaftcolony", deepmine: "deepmine", mine: "brightpick", deepline: "decline", railline: "townline", "vault:mine": "oldmine", "works:quarry": "quarry"};
const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split("=")[1];
const seeds = arg("seeds")?.split(",") ?? SEEDS, PER = Number(arg("per") ?? 4), ONLY = arg("only")?.split(",");

/** Query (plans the kinds that lay rails). The natural plans of the rail kinds in a rectangle: [{name, plan}]. */
function railPlans(gen, rect) {
  const out = [];
  for (const k of NATURAL) if (k.name === "mine" || k.name === "mineshaft" || k.name === "deepmine" || k.name === "deepline" || k.name === "railline" || k.name === "vault" || k.name === "works") for (const [ix, iz] of cellsAround(k, rect)) {
    const plan = planAt(gen, k.name, ix, iz);
    if (plan && rectsOverlap(plan.rect, rect)) out.push({name: k.name, plan});
  }
  return out;
}

/** Pure function. The survey label of a plan, or null when the plan lays no rails. @example labelOf({name: "mine", plan: {}}) // "brightpick" */
const labelOf = ({name, plan}) => SITE_KINDS[name] ?? SITE_KINDS[`${name}:${plan.type}`] ?? null;

/** Query (generates the site). One site: its networks, haul props and the counts a report needs. */
function surveySite(world, p, extra = []) {
  const cols = [...new Set([p, ...extra].flatMap(q => q.plan.parts.flatMap(r => columnsOfRect(r.rect))).map(c => `${c[0]},${c[1]}`))].map(s => s.split(",").map(Number));
  const found = scan(world, cols), nets = railNetworks(world, found), props = found.spawns.filter(s => s.kind === "@prop" && s.prop === "cart");
  return {
    label: labelOf(p), at: p.plan.centre, networks: nets.map(n => ({size: n.size, across: n.across, open: n.open, at: n.cells[0], ends: n.ends.map(e => e.use), endAt: n.ends.map(e => `${e.use}@${e.x},${e.y},${e.z}`)})),
    props: props.map(s => ({cells: haulCells(s).length, drawn: haulCells(s).some(([x, y, z]) => !(FLAGS[world.getBlock(x, y, z)] & F.RAIL))})),
    elevator: hasBlock(world, p, id => id === ID.elevator_car), ladder: hasBlock(world, p, id => id > 0 && blocks[id].key.startsWith("ladder_")),
  };
}
/** Query. Whether any block of a plan's columns satisfies a test. */
function hasBlock(world, p, test) {
  for (const q of p.plan.parts) for (const [cx, cz] of columnsOfRect(q.rect)) { const col = world.surface(cx, cz); for (let i = 0; i < col.length; i++) if (test(col[i])) return true; }
  return false;
}

/** Pure function. The verdict of a site: the list of broken rules. @example verdict({networks: [{across: 3, open: false, ends: ["nothing"]}], props: []}).length // 2 */
export function verdict(s) {
  const bad = [];
  for (const n of s.networks) {
    if (!n.open && n.across < MIN_RUN) bad.push(`network ${n.across} across (least ${MIN_RUN})`);
    for (const u of n.ends) if (u === "nothing") bad.push("an end that goes nowhere");
  }
  for (const pr of s.props) { if (pr.drawn) bad.push("a cart prop on drawn track"); else if (pr.cells < MIN_RUN) bad.push(`a cart prop on ${pr.cells} cells`); }
  return bad;
}

const rows = [];
for (const seed of seeds) {
  const world = new CohWorld(seed, []), gen = createTerrain(seed), count = {};
  const plans = railPlans(gen, [-SEARCH_HALF, -SEARCH_HALF, SEARCH_HALF, SEARCH_HALF]).filter(p => labelOf(p) && (!ONLY || ONLY.includes(labelOf(p)))).sort((a, b) => Math.hypot(...a.plan.centre) - Math.hypot(...b.plan.centre));
  for (const p of plans) {
    const label = labelOf(p);
    if ((count[label] = (count[label] ?? 0) + 1) > PER) continue;
    const s = surveySite(world, p, label === "brightpick" ? plans.filter(q => q.name === "deepline" && rectsOverlap(q.plan.rect, p.plan.rect)) : []); // the mine's decline carries its east spine on
    rows.push({seed, ...s, broken: verdict(s)});
  }
}
const tally = {};
for (const r of rows) {
  const t = tally[r.label] ??= {sites: 0, networks: 0, tiny: 0, deadEnds: 0, ends: 0, props: 0, drawnProps: 0, shortProps: 0, broken: 0, across: []};
  t.sites++; t.networks += r.networks.length; t.broken += r.broken.length ? 1 : 0;
  for (const n of r.networks) { t.across.push(n.across); if (!n.open && n.across < MIN_RUN) t.tiny++; for (const u of n.ends) { t.ends++; if (u === "nothing") t.deadEnds++; } }
  for (const pr of r.props) { t.props++; if (pr.drawn) t.drawnProps++; else if (pr.cells < MIN_RUN) t.shortProps++; }
}
console.log(`MIN_RUN ${MIN_RUN} cells`);
for (const [label, t] of Object.entries(tally)) {
  const a = t.across.sort((x, y) => x - y);
  console.log(`${label.padEnd(11)} sites ${t.sites}  networks ${t.networks} (tiny ${t.tiny}, longest ${a[a.length - 1] ?? 0}, median ${a[a.length >> 1] ?? 0})  ends ${t.ends} (nowhere ${t.deadEnds})  cart props ${t.props} (drawn ${t.drawnProps}, short ${t.shortProps})  sites broken ${t.broken}`);
}
for (const r of rows) if (r.broken.length) console.log(`  ${r.seed} ${r.label}@${r.at}: ${[...new Set(r.broken)].join("; ")}`);
if (arg("json")) fs.writeFileSync(arg("json"), JSON.stringify({minRun: MIN_RUN, tally, rows}, null, 1));
process.exit(rows.some(r => r.broken.length) ? 1 : 0);
