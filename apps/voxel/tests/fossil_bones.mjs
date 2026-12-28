// Checks of the giant skeletons of the Fossil Gallery (deep/biomes/fossil_bones.js) and of the blob middle the biome field now reports (field.js biomeColumn cx, cz).
// Run: node tests/fossil_bones.mjs     Exit code 1 when a check fails.
import {SPECIES, modelOf, speciesFor, ribCurve, ribSize} from "../src/game/deep/biomes/fossil_bones.js";
import {biomeColumn, warpFor, warped, warpedOrigin, placementGroups} from "../src/game/deep/biomes/field.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const HALL_ROOF = 45; // blocks over the pit floor the hall leaves at its middle (fossil_site.js: the skeleton must fit under it with room for a light shaft)
for (const {name} of SPECIES) {
  const m = modelOf(name);
  check(`${name}: a real skeleton (over 1000 bone voxels)`, m.count > 1000, String(m.count));
  check(`${name}: fits under the hall roof`, m.height < HALL_ROOF - 6, String(m.height));
  check(`${name}: long enough to walk along (over 60 blocks)`, m.u[1] - m.u[0] > 60, `${m.u}`);
  check(`${name}: the same model every time`, modelOf(name) === modelOf(name));
  let low = Infinity, eyes = 0;
  for (let u = m.u[0]; u <= m.u[1]; u++) for (let v = m.v[0]; v <= m.v[1]; v++) { const a = m.at(u, v); if (a) for (let i = 0; i < a.length; i += 2) { low = Math.min(low, a[i]); if (a[i + 1] === 2) eyes++; } }
  check(`${name}: nothing under the floor, amber in its eye sockets`, low <= 1 && eyes >= 2, `low ${low} eyes ${eyes}`);
}
check("species by roll", speciesFor(0.1) === "rex" && speciesFor(0.5) === "longneck" && speciesFor(0.95) === "leviathan");
check("a rib curve starts at the spine and ends below it", ribCurve(4, 6)[0][0] === 0 && Math.abs(ribCurve(4, 6).at(-1)[1] + 6) < 1e-9);
check("ribs are biggest in the middle", ribSize(4, 9) === 1 && ribSize(0, 9) < 0.5);

// the biome field reports the middle of each blob, and the real middle lies where the warp says
const groups = placementGroups([{id: "g", cell: 100, none: 0.0001}], [{code: 1, id: "a", place: {group: "g", weight: 1, radius: [30, 30], half: [10, 10], y: [-50, -50], clip: [-10, -90]}}]);
const warp = warpFor(1), col = biomeColumn(1, warp, groups, 0, 0, 18);
check("every span has its blob middle", col.count > 0 && col.cx.length === col.count && col.cz.length === col.count);
const [ox, oz] = warpedOrigin(warp, col.cx[0], col.cz[0]), [wx, wz] = warped(warp, ox, oz);
check("warpedOrigin: warping the origin gives the middle back (under a tenth of a block)", Math.hypot(wx - col.cx[0], wz - col.cz[0]) < 0.1, `${wx - col.cx[0]}, ${wz - col.cz[0]}`);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all fossil bones checks passed");
