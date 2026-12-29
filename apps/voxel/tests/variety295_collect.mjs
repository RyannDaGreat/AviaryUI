// Sameness measurement, step 1: collect raw descriptors of every repeated place kind for a range of world seeds (see variety295.mjs for the report).
// Usage: node variety295_collect.mjs <from> <to> <out.json>   seeds are "var-<n>" for n in [from, to)
// Each record is what a visitor could see as "the same": layout, footprint, roof, colours, names. Nothing here draws a block.
import fs from "node:fs";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {CURRENT_ERA} from "../src/game/world/era.js";
import {townName} from "../src/game/structures/town.js";
import {siteOfCell, SITE_CELL} from "../src/game/skyisland/layout.js";
import {gnomeAppearance} from "../src/game/people/index.js";
import {rng, hash3} from "../src/game/noise.js";

const [FROM, TO, OUT] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
/** Half width (blocks) of the scanned square per kind: wide enough for hundreds of instances over 100 seeds, small enough to plan in minutes. */
const HALF = {village: 672, town: 1200, city: 1800, camp: 480, farm: 480, homestead: 480, funfair: 1600, themepark: 1600, island: 2400};
const NAME = {village: 112, town: 300, city: 600, camp: 96, farm: 72, homestead: 96, funfair: 0, themepark: 0};
const GNOMES = 400;

const out = [];
const add = (kind, rec) => out.push({kind, ...rec});
const cells = (kind, half) => { const c = NAME[kind], n = Math.ceil(half / c), l = []; for (let ix = -n; ix < n; ix++) for (let iz = -n; iz < n; iz++) l.push([ix, iz]); return l; };

for (let s = FROM; s < TO; s++) {
  const seed = `var-${s}`, gen = createTerrain(seed, CURRENT_ERA), t0 = performance.now();
  for (const [ix, iz] of cells("village", HALF.village)) {
    const p = planAt(gen, "village", ix, iz); if (!p) continue;
    const homes = p.parts.filter(q => q.item?.kind === "home").map(q => q.item);
    add("village", {seed, style: p.style, houses: homes.length, homesList: homes.map(h => [h.shapes?.[0]?.hw ?? h.hw, h.shapes?.[0]?.d ?? h.d, h.storeys, h.roof?.kind, h.roof?.family, h.walls?.[0]]),
      landmarks: [...new Set(p.parts.filter(q => q.item && q.item.kind !== "home").map(q => q.item.kind))].sort(), other: p.parts.filter(q => q.item && q.item.kind !== "home").map(q => q.item.kind)});
  }
  for (const [ix, iz] of cells("town", HALF.town)) {
    const p = planAt(gen, "town", ix, iz); if (!p) continue;
    add("town", {seed, K: p.K, blocks: p.blocks.map(b => [b.bi, b.bj, b.kind]), culture: p.culture, shops: [...p.shopKinds].sort(), name: townName(gen, p.centre[0], p.centre[1], p.K), houses: p.parts.filter(q => q.house).map(q => [q.house.hw, q.house.d, q.house.rot])});
  }
  for (const [ix, iz] of cells("city", HALF.city)) {
    const p = planAt(gen, "city", ix, iz); if (!p) continue;
    add("city", {seed, blocks: p.blocks ?? null, shops: [...p.shopKinds].sort(), level: p.level});
  }
  for (const kind of ["camp", "farm", "homestead"]) for (const [ix, iz] of cells(kind, HALF[kind])) {
    const p = planAt(gen, kind, ix, iz); if (!p) continue;
    add(kind, {seed, type: p.type ?? kind, recipe: p.recipe ?? null, centre: p.centre, planSeed: hash3(gen.seed, p.centre[0], p.centre[1], 7500)});
  }
  for (const kind of ["funfair", "themepark"]) {
    const n = Math.ceil(HALF[kind] / 300);
    for (let ix = -n; ix < n; ix++) for (let iz = -n; iz < n; iz++) {
      const p = planAt(gen, kind, ix, iz); if (!p) continue;
      const f = kind === "funfair" ? p.park : null;
      add("park", {seed, pk: kind, theme: f?.theme ?? "classic", layout: f?.layout ?? "classic", rides: f ? f.features.map(x => x.kind).sort() : ["classic"], colours: f?.colourKey ?? f?.theme ?? "classic"});
    }
  }
  const box = [-HALF.island, -HALF.island, HALF.island, HALF.island];
  for (const i of gen.islandsIn(box)) add("island", {seed, R: i.R, top: i.top, bottom: i.bottom, thick: i.thick, ikind: i.kind, clearance: i.top - gen.surfaceY(Math.round(i.x), Math.round(i.z))});
  for (let ix = -4; ix < 4; ix++) for (let iz = -4; iz < 4; iz++) { const st = siteOfCell(gen, ix, iz); if (st) add("skysite", {seed, big: st.big, radius: st.radius, top: st.pos[1], chains: st.chains.length, clearance: st.pos[1] - gen.surfaceY(st.pos[0], st.pos[2])}); }
  for (let g = 0; g < GNOMES / 10; g++) { const a = gnomeAppearance({spawnKey: `gnome:${s}:${g}`}, false); add("gnome", {outfit: a.outfit, presentation: a.presentation, age: a.age, build: a.build, clan: a.clan, skin: a.skin, hat: a.look.hat, top: a.look.top, bottom: a.look.bottom, apron: a.look.apron, cape: a.look.cape, scarf: a.look.scarf, tool: a.look.tool, paint: a.look.paint, hair: a.hair.style, hairColour: a.hair.colour, beard: a.beard.style, topColour: a.colours.top, bottomColour: a.colours.bottom}); }
  console.log(`${seed}: ${Math.round(performance.now() - t0)} ms, ${out.length} records`);
}
fs.writeFileSync(OUT, JSON.stringify(out));
