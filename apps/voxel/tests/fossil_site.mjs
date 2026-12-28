// Checks of the Fossil Gallery dig site (deep/biomes/fossil_site.js): the local frame, the layout of every species (hall over the bones, a chest spot, props on the floor),
// the pit and the avenues, and that the generator builds the same site in different slabs.
// Run: node tests/fossil_site.mjs     Exit code 1 when a check fails.
import {CS} from "../src/game/constants.js";
import {ID} from "../src/game/blocks.js";
import {createDeep} from "../src/game/deep/index.js";
import {createTerrain} from "../src/game/terrain.js";
import {biomeNoise} from "../src/game/deep/biomes/kit.js";
import {siteOf, toLocal, fromLocal, profileAt, siteBones, ZONE} from "../src/game/deep/biomes/fossil_site.js";
import {SPECIES} from "../src/game/deep/biomes/fossil_bones.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEED = createTerrain("penguin").seed, BLOBS = 90, RADIUS = 130, LAYOUT_SEED = 7;
const n = biomeNoise(LAYOUT_SEED, "fossil_hall");
const sites = Array.from({length: BLOBS}, (_, h) => siteOf({h: h * 7919 + 13, r: RADIUS}, [h * 3.3, h * -2.2]));

check("toLocal and fromLocal are inverse for every axis and flip", sites.every(s => { const [wx, wz] = fromLocal(s, 5, -3), [u, v] = toLocal(s, wx, wz); return u === 5 && v === -3; }));
check("a site is the same every time (memoized, pure)", siteOf({h: 13, r: RADIUS}, [0, 0]) === sites[0] && siteOf({h: 13, r: RADIUS}, [0.4, 0.9]) === sites[0]);
const count = name => sites.filter(s => s.model.name === name).length;
check("every species turns up", SPECIES.every(s => count(s.name) > 3), SPECIES.map(s => `${s.name}:${count(s.name)}`).join(" "));
check("the hall is longer than the bones; the pit is inside the hall", sites.every(s => s.A >= s.half + 12 && s.pitA < s.A && s.reach >= s.A));
check("every site has a chest spot on bare pit floor", sites.every(s => s.chest !== null), `${sites.filter(s => !s.chest).length} without`);
check("most sites have a bridge", sites.filter(s => s.bridge !== null).length > BLOBS / 2, `${sites.filter(s => s.bridge !== null).length} of ${BLOBS}`);
check("the head of the skeleton is a real voxel", sites.every(s => { const col = siteBones(s, s.head[0], s.head[2]); return col && col.includes(s.head[1]); }));

const PIT_FLOOR = -9, ROOM_ABOVE_BONES = 2;
check("the pit's flat bottom is 7 under the rim and the middle is walkable air", sites.every(s => { const p = profileAt(n, s, ...fromLocal(s, 0, 0)); return p.floor === PIT_FLOOR && p.zone === ZONE.pit && p.roof - p.floor > 20; }));
const clear = sites.every(s => {
  const model = s.model;
  for (let u = model.u[0] - s.shift; u <= model.u[1] - s.shift; u++) for (let v = model.v[0]; v <= model.v[1]; v++) {
    const col = siteBones(s, u, v);
    if (!col) continue;
    const p = profileAt(n, s, ...fromLocal(s, u, v));
    if (!p) return false;
    for (let j = 0; j < col.length; j += 2) if (PIT_FLOOR + col[j] + ROOM_ABOVE_BONES > p.roof) return false;
  }
  return true;
});
check("the roof clears every bone of every species by two blocks", clear);
check("the avenues run out of the hall along its axis, 9 wide", sites.every(s => { const out = profileAt(n, s, ...fromLocal(s, s.A + 6, 3)), side = profileAt(n, s, ...fromLocal(s, s.A + 6, 6)); return out?.zone === ZONE.avenue && side === null; }));

/* The generator: the same cells from slabs with different windows (decorate.js slab independence). */
const deep = createDeep(SEED, {}), SITE_CX = 5, SITE_CZ = 5, SPAN = 80, Y0 = -320, SHIFT = CS;
let diff = 0, cells = 0, bone = 0;
for (let cx = SITE_CX - 3; cx <= SITE_CX + 3; cx++) for (let cz = SITE_CZ - 2; cz <= SITE_CZ + 2; cz++) {
  const a = new Uint16Array(CS * CS * SPAN), b = new Uint16Array(CS * CS * SPAN);
  deep.generate(cx, cz, Y0, Y0 + SPAN, a);
  deep.generate(cx, cz, Y0 + SHIFT, Y0 + SPAN + SHIFT, b);
  const overlap = (SPAN - SHIFT) * CS * CS;
  for (let i = 0; i < overlap; i++) { cells++; if (a[SHIFT * CS * CS + i] !== b[i]) diff++; if (b[i] === ID.bone_block) bone++; }
}
check("two slabs with different windows build the same dig site", diff === 0, `${diff} of ${cells} cells differ; ${bone} bone blocks seen`);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all fossil site checks passed");
