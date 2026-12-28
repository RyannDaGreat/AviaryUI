// A rowboat is never put on a frozen lake (it sat in the ice and could not be rowed, Warp > "Rowboat tied at the shore" in a winter place).
// Run: node tests/boat_ice.mjs     Exit code 1 when a check fails.
import {frozenShore} from "../src/game/vignettes/scenes_shore.js";
import {STEP} from "../src/game/structures/kit.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

// a lake whose ice starts at the water cell the site faces, and one that is open water
const gap = 2, site = {x: 10, z: 20, rot: 0};
const [dx, dz] = STEP[site.rot], waterCell = [site.x + dx * gap, site.z + dz * gap];
const lake = frozen => ({gen: {lodSample: (x, z) => ({frozen: frozen && x === waterCell[0] && z === waterCell[1]})}});
check("frozenShore reads the first water cell of the site", frozenShore(lake(true), site, gap) === true && frozenShore(lake(false), site, gap) === false);
process.exit(failed ? 1 : 0);
