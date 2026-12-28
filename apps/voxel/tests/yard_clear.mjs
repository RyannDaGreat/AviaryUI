// The launch yard never lands on a structure: over many seeds, neither pad (the shuttle's and the show ship's) nor the mast overlaps any part of any
// surface structure plan (houses, walls, roads, libraries, shrines ...). The check here reads the plans itself, not through yard.js.
// Run: node tests/yard_clear.mjs [seedCount]     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {yardSite, yardComplex, structureFree} from "../src/game/space/yard.js";
import {NATURAL, plansOverlapping} from "../src/game/structures.js";
import {PAD_HALF} from "../src/game/space/station.js";
import {findSpawnSpot} from "../src/game/spawn.js";

const SEEDS = Number(process.argv[2] ?? 16);
/** Kinds drawn underground: a pad over them cuts nothing (the same list as yard.js, written out again on purpose). */
const UNDERGROUND = ["lattice", "mine", "undermere", "deepline"];
/** Half the width of the mast's footing (launch.js MAST.foot). */
const MAST_FOOT = 1;
/** The yard must stay near the spawn (blocks) in all but a few seeds. */
const NEAR = 160, MOST = 0.75;

/** Query. Descriptions of the structure parts that overlap the square of half width `half` round (x, z); empty when the ground is clear. */
function partsIn(terrain, x, z, half) {
  const out = [], [x0, z0, x1, z1] = [x - half, z - half, x + half, z + half];
  for (const kind of NATURAL) {
    if (UNDERGROUND.includes(kind.name)) continue;
    for (const plan of plansOverlapping(terrain, kind.name, [x0, z0, x1, z1])) for (const part of plan.parts ?? []) {
      const r = part.rect;
      if (r && r[0] <= x1 && x0 <= r[2] && r[1] <= z1 && z0 <= r[3]) out.push(`${kind.name}[${r.join(",")}]`);
    }
  }
  return out;
}

let failed = 0, near = 0, withShow = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };

for (let i = 0; i < SEEDS; i++) {
  const seed = `clear${i}`, terrain = createTerrain(seed), site = yardSite(terrain), complex = site && yardComplex(terrain, site);
  if (!site) { check(`${seed}: has a site`, false); continue; }
  const spawn = findSpawnSpot(terrain);
  if (Math.hypot(site.x - spawn[0], site.z - spawn[2]) <= NEAR) near++;
  const pad = partsIn(terrain, site.x, site.z, PAD_HALF);
  check(`${seed}: the shuttle's pad (${site.x}, ${site.z}) lies clear of structures`, pad.length === 0, pad.slice(0, 3).join(" "));
  check(`${seed}: structureFree agrees with the plans`, structureFree(terrain, site.x, site.z, PAD_HALF) === (pad.length === 0));
  if (complex.show) {
    withShow++;
    const show = partsIn(terrain, complex.show.x, complex.show.z, PAD_HALF);
    check(`${seed}: the show pad (${complex.show.x}, ${complex.show.z}) lies clear of structures`, show.length === 0, show.slice(0, 3).join(" "));
  }
  const mast = partsIn(terrain, complex.mast.x, complex.mast.z, MAST_FOOT);
  check(`${seed}: the mast (${complex.mast.x}, ${complex.mast.z}) lies clear of structures`, mast.length === 0, mast.slice(0, 3).join(" "));
}
check("most seeds keep the yard within 160 blocks of the spawn", near >= SEEDS * MOST, `${near} of ${SEEDS}`);
check("most seeds still have a show pad", withShow >= SEEDS * MOST, `${withShow} of ${SEEDS}`);
console.log(failed ? `${failed} FAILED` : "all yard clearance checks passed");
process.exit(failed ? 1 : 0);
