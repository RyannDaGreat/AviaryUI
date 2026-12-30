// The first-person arm (src/game/handarm.js): its cells and its geometry. No browser.
// Run: node tests/handarm.mjs     Exit code 1 when a check fails.
import {ARM_CELLS, ARM_LENGTH_CELLS, SKIN, SLEEVE_CELLS, armCells, armGeometry, defaultSleeve, hash3, linearOf} from "../src/game/handarm.js";
import {POSES} from "../src/game/hand.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const FLOAT32_EPS = 1e-6; // vertex positions are stored as float32
const sleeve = defaultSleeve("#d04040"), bare = armCells(null), dressed = armCells(sleeve);
const keyOf = c => `${c.x},${c.y},${c.z}`;

check("no two cells share a place (bare)", new Set(bare.map(keyOf)).size === bare.length);
check("no two cells share a place (sleeve)", new Set(dressed.map(keyOf)).size === dressed.length);
check("a cell is within the arm's length", dressed.every(c => c.z >= 0 && c.z < ARM_LENGTH_CELLS));
check("the sleeve is wider than the arm", Math.max(...dressed.map(c => c.x)) - Math.min(...dressed.map(c => c.x)) + 1 === SLEEVE_CELLS && SLEEVE_CELLS > ARM_CELLS);
check("the bare arm is only as wide as the arm (thumb included)", Math.max(...bare.map(c => c.x)) - Math.min(...bare.map(c => c.x)) + 1 === ARM_CELLS + 1);
check("the sleeve starts behind the hand and the sleeve cells are the sleeve colour", dressed.filter(c => c.z >= ARM_LENGTH_CELLS - 4).every(c => Math.abs(c.rgb[0] / c.rgb[2] - linearOf(sleeve.c1)[0] / linearOf(sleeve.c1)[2]) < 0.2));
check("the cuff takes the second colour", dressed.some(c => c.rgb[0] > c.rgb[2] * 3));
check("the hand is skin: the front cells are skin-toned", dressed.filter(c => c.z === 0).every(c => Math.abs(c.rgb[0] / c.rgb[2] - SKIN[0] / SKIN[2]) < 0.2));
check("a hand has a thumb off the arm's side", dressed.some(c => c.x === 0 && c.z === 0));
check("the knuckle row is lighter than the finger gaps", Math.max(...dressed.filter(c => c.z === 2 && c.y === 4).map(c => c.rgb[0])) > Math.max(...dressed.filter(c => c.z === 0 && c.y === 3 && c.x % 2 === 0).map(c => c.rgb[0])));
check("the grain is stable", hash3(3, 4, 5) === hash3(3, 4, 5) && hash3(3, 4, 5) !== hash3(4, 3, 5));

const geo = armGeometry(dressed, 0.03), pos = geo.getAttribute("position"), idx = geo.getIndex();
check("whole quads only", pos.count % 4 === 0 && idx.count === pos.count / 4 * 6);
check("hidden faces are not built (fewer faces than six per cell)", pos.count / 4 < dressed.length * 6 / 2);
geo.computeBoundingBox();
const box = geo.boundingBox;
check("the shoulder end sits at the origin and the fist reaches forward", Math.abs(box.max.z) < FLOAT32_EPS && Math.abs(box.min.z + ARM_LENGTH_CELLS * 0.03) < FLOAT32_EPS);
check("the arm is centred across", Math.abs(box.max.x + box.min.x) < FLOAT32_EPS && Math.abs(box.max.y + box.min.y) < FLOAT32_EPS);
check("the bare hand pose has a cell size", POSES.fist.voxel > 0);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
