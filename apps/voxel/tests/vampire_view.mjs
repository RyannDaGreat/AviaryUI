// The vampire castle can be seen from outside, checked on the generated world without a browser:
//  1. it is not buried: the ground on its south side (the road side), out to the foot of its crag, never reaches the wall top
//  2. from the road at its Places start, the corner towers, the bell tower and the gate are mostly in line of sight over the crag
//  3. the start look (yaw, pitch) puts the towers and the gate inside the camera's vertical field of view
// Run: node tests/vampire_view.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {blocks} from "../src/game/blocks.js";
import {VIEW_FOV} from "../src/game/arrival.js";
import {CASTLE, WALL, CORNER, TOWER} from "../src/game/vampire/place.js";
import {castleLevel} from "../src/game/vampire/site.js";
import {CASTLE_ROWS} from "../src/game/vampire/atlas.js";
import {PLAYER} from "../src/game/player.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const SEED = "penguin";
const world = new LiteWorld(SEED, [{kind: "vampire_castle", x: CASTLE.x, z: CASTLE.z, reach: CASTLE.reach}]);
const L = castleLevel(world.terrain, CASTLE);
const row = CASTLE_ROWS[0], [startX, , startZ, , startPitch] = row.start;

/** Rock, soil and grass count as ground: not the thin things on it (pike poles, trees) or the castle's own blocks. */
const isGround = id => blocks[id].solid && (blocks[id].cat === "stone" || blocks[id].cat === "nature");
const groundTop = (x, z) => { let y = world.topY(x, z); while (y > 0 && !isGround(world.getBlock(x, y, z))) y--; return y; };

/* ---------- 1. not buried ---------- */
const WALL_TOP = L + WALL.height, RING_NEAR = CASTLE.plateau[0] + CASTLE.blend, RING_FAR = RING_NEAR + 2, RING_STEP = 10;
let highest = -Infinity;
for (let dx = -RING_FAR; dx <= RING_FAR; dx += RING_STEP) for (let dz = CASTLE.plateau[1]; dz <= RING_FAR; dz += RING_STEP) { // the south side, where the road comes from
  highest = Math.max(highest, groundTop(CASTLE.x + dx, CASTLE.z + dz));
}
check("the ground south of the castle, out to the foot of its crag, stays below the wall top (hills 100+ blocks west and 260 north are a backdrop)", highest < WALL_TOP, `highest ground ${highest}, wall top ${WALL_TOP}, plateau ${L}`);

/* ---------- 2. line of sight from the start ---------- */
const eyeX = startX, eyeZ = startZ, eyeY = groundTop(Math.floor(eyeX), Math.floor(eyeZ)) + 1 + PLAYER.eye;
const RAY_STEPS = 80, RAY_END = 0.97;
/** Query. True when the straight line from the eye to `target` ([x, y, z]) stays above the ground (reads the generated world). */
const seen = ([tx, ty, tz]) => {
  for (let s = 1; s < RAY_STEPS; s++) {
    const t = s / RAY_STEPS; if (t > RAY_END) break;
    if (groundTop(Math.round(eyeX + (tx - eyeX) * t), Math.round(eyeZ + (tz - eyeZ) * t)) + 1 > eyeY + (ty - eyeY) * t) return false;
  }
  return true;
};
const southZ = CASTLE.z + WALL.half[1];
const corners = [-1, 1].flatMap(sx => range(L + 10, L + CORNER.height + CORNER.cone, 4).map(y => [CASTLE.x + sx * CORNER.at[0], y, CASTLE.z + CORNER.at[1] + CORNER.radius]));
const bell = range(L + 12, L + TOWER.height + 6, 4).map(y => [CASTLE.x + TOWER.at[0], y, CASTLE.z + TOWER.at[1] + TOWER.radius]);
const gate = [-6, -3, 0, 3, 6].flatMap(dx => range(L + 2, L + 13, 3).map(y => [CASTLE.x + dx, y, southZ + 4]));
/** Pure function. The integers from `a` up to `b` in steps of `step`: range(0, 8, 4) is [0, 4, 8]. */
function range(a, b, step) { const out = []; for (let v = a; v <= b; v += step) out.push(v); return out; }
const share = pts => pts.filter(seen).length / pts.length;
const MIN_TOWER = 0.8, MIN_BELL = 0.5, MIN_GATE = 0.3;
check("the corner towers are in sight from the start", share(corners) >= MIN_TOWER, `${(share(corners) * 100).toFixed(0)}%`);
check("the bell tower is in sight from the start", share(bell) >= MIN_BELL, `${(share(bell) * 100).toFixed(0)}%`);
check("the gatehouse is in sight from the start", share(gate) >= MIN_GATE, `${(share(gate) * 100).toFixed(0)}%`);

/* ---------- 3. the first view frames them ---------- */
/** Pure function. Angle above level (radians) of `target` ([x, y, z]) seen from the eye. */
const elevation = ([tx, ty, tz]) => Math.atan2(ty - eyeY, Math.hypot(tx - eyeX, tz - eyeZ));
const EDGE_MARGIN = 10 * Math.PI / 180; // not hugging the edge of the screen: a window may be narrower or the camera shaken
const half = VIEW_FOV / 2 * Math.PI / 180 - EDGE_MARGIN;
const inFrame = pt => Math.abs(elevation(pt) - startPitch) < half;
check("the start stands south of the castle and looks north (yaw 0 faces -z)", row.start[3] === 0 && startZ > CASTLE.z);
const towerTops = [corners[corners.length - 1], corners[corners.length / 2 - 1], bell[bell.length - 1]];
check("the tower tops are inside the vertical field of view, 10 degrees from its edge, at the start pitch", towerTops.every(inFrame));
check("the gate is inside the vertical field of view, 10 degrees from its edge, at the start pitch", gate.every(inFrame));

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
