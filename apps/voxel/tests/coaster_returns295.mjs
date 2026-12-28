// Every great coaster has a way back from its end station to its start (owner R297): a return gate beside each end station (coasters/returns.js), and a portal pair of the two that takes a walker from
// one to the other. Checks, for every style of coaster the game has (the demos' plans) and for a natural plan in a world of ERA_SPIRAL: the gates stand beside the stations with their horizons toward the track,
// walking into the end gate comes out at the start station and the other way round, the drawing builds the ring on a pad, and a world older than ERA_SPIRAL has no gate on a natural coaster.
// Run: node tests/coaster_returns295.mjs
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST, WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST, HELL_REQUEST} from "../src/game/coasters/demos.js";
import {returnGateOf, returnGatesOf, drawReturnGate, gateRect, RETURN_SIDE, PAD_HALF} from "../src/game/coasters/returns.js";
import {returnPair} from "../src/game/coasters/returns_runtime.js";
import {passage} from "../src/game/portals.js";
import {RING_CELLS, INSIDE_CELLS, cellOf} from "../src/game/gates/frame.js";
import {ID} from "../src/game/blocks.js";
import {STATION} from "../src/game/coasters/course.js";
import {ERA_SPIRAL} from "../src/game/world/era.js";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const now = createTerrain(UNIVERSE_SEED, ERA_SPIRAL), SCAN = 8;
/** Query. The first natural coaster of a style in a world of ERA_SPIRAL, looking at the grid cells round the origin (the natural ones have no request to force them). */
const naturalOf = style => { for (let r = 0; r <= SCAN; r++) for (let ix = -r; ix <= r; ix++) for (let iz = -r; iz <= r; iz++) { if (Math.max(Math.abs(ix), Math.abs(iz)) !== r) continue; const p = planAt(now, "greatcoaster", ix, iz); if (p?.coaster.style === style) return p; } return null; };
const gen = terrainFor(UNIVERSE_SEED), FORCED = {ridge: RIDGE_REQUEST, hyper: HYPER_REQUEST, extreme: EXTREME_REQUEST, wooden: WOODEN_REQUEST, inverted: INVERTED_REQUEST, launch: LAUNCH_REQUEST, hell: HELL_REQUEST};
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Query. The sample `i` of a packed course as [x, y, z]. */
const at = ({P}, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

for (const style of ["ridge", "hyper", "extreme", "wild", "sky", "wooden", "inverted", "launch", "hell"]) {
  const plan = FORCED[style] ? forcedPlan(gen, FORCED[style]) : naturalOf(style);
  check(`${style}: a coaster of the style to look at`, !!plan);
  if (!plan) continue;
  const {course, length} = plan.coaster, gates = plan.coaster.gates;
  check(`${style}: the plan has two return gates (start, end)`, gates?.length === 2, `${gates?.length}`);
  if (gates?.length !== 2) continue;
  const [start, end] = gates, startAt = at(course, Math.round(STATION / 2 / course.h)), endAt = at(course, Math.round((length - STATION / 2) / course.h));
  check(`${style}: each gate stands beside its station, ${RETURN_SIDE} blocks from the track`, Math.abs(dist2([start.centre[0] + 0.5, 0, start.centre[2] + 0.5], startAt) - RETURN_SIDE) < 2 && Math.abs(dist2([end.centre[0] + 0.5, 0, end.centre[2] + 0.5], endAt) - RETURN_SIDE) < 2, `${dist2([end.centre[0] + 0.5, 0, end.centre[2] + 0.5], endAt).toFixed(1)}`);
  const [endFrame, startFrame] = returnPair(gates);
  const faces = (frame, p) => (p[0] - frame.c[0]) * frame.n[0] + (p[2] - frame.c[2]) * frame.n[2] > 0;
  check(`${style}: both horizons face the track`, faces(endFrame, endAt) && faces(startFrame, startAt));
  const through = (A, B, p) => { const n = A.n, eye = [A.c[0] + n[0] * 0.01, A.c[1] - 1.5 + 1.62 - (A.c[1] - 1.5 - Math.floor(A.c[1] - 3)), A.c[2] + n[2] * 0.01]; return passage(A, B, [A.c[0] + n[0] * 0.01, A.c[1] - 1, A.c[2] + n[2] * 0.01], 1.62, [-n[0] * 3, 0, -n[2] * 3], [-n[0], 0, -n[2]]); };
  const out = through(endFrame, startFrame), back = through(startFrame, endFrame);
  check(`${style}: walking into the end gate comes out at the start station, walking away from it`, dist2(out.feet, startAt) <= RETURN_SIDE + PAD_HALF && out.v[0] * startFrame.n[0] + out.v[2] * startFrame.n[2] > 0, `${dist2(out.feet, startAt).toFixed(1)} blocks from the start, v ${out.v.map(v => v.toFixed(1))}`);
  check(`${style}: and the other way round`, dist2(back.feet, endAt) <= RETURN_SIDE + PAD_HALF && back.v[0] * endFrame.n[0] + back.v[2] * endFrame.n[2] > 0, `${dist2(back.feet, endAt).toFixed(1)} blocks from the end`);
  check(`${style}: the gate is on the level of the deck`, Math.abs(end.origin[1] - (Math.floor(endAt[1] - 0.25) - 1)) <= 1 && Math.abs(start.origin[1] - (Math.floor(startAt[1] - 0.25) - 1)) <= 1);
}

/* ---- the drawing ---- */
{
  const gate = returnGateOf(i => [100.5, 64.25, -i * 4], 4, {from: 0, to: 12}), set = new Map(), floorY = gate.origin[1];
  const b = {inside: () => true, groundAt: () => floorY - 1, set: (x, y, z, id) => set.set(`${x},${y},${z}`, id), fill: (x0, y0, z0, x1, y1, z1, id) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) set.set(`${x},${y},${z}`, id); }};
  drawReturnGate(b, gate);
  check("drawReturnGate: the thirteen ring blocks", RING_CELLS.every(([a, row]) => set.get(cellOf(gate, a, row).join(",")) === ID.gate_ring) && [...set.values()].filter(id => id === ID.gate_ring).length === 13);
  check("drawReturnGate: the inside of the ring is open and its floor is planks", INSIDE_CELLS.every(([a, row]) => !set.get(cellOf(gate, a, row).join(",")) ) && [-1, 0, 1].every(a => set.get(cellOf(gate, a, 0).join(",")) === ID.oak_planks));
  check("drawReturnGate: the pad is a square of planks round the gate", set.get(`${gate.origin[0] + PAD_HALF},${floorY},${gate.origin[2] + PAD_HALF}`) === ID.oak_planks && set.get(`${gate.origin[0] + PAD_HALF},${floorY + 1},${gate.origin[2] + PAD_HALF}`) === ID.lantern);
  const r = gateRect(gate);
  check("gateRect: covers the pad", r[0] <= gate.origin[0] - PAD_HALF && r[2] >= gate.origin[0] + PAD_HALF && r[1] <= gate.origin[2] - PAD_HALF && r[3] >= gate.origin[2] + PAD_HALF);
}

/* ---- the era ---- */
{
  const old = createTerrain(UNIVERSE_SEED, ERA_SPIRAL - 1);
  let natural = null;
  for (let ix = -6; ix <= 6 && !natural; ix++) for (let iz = -6; iz <= 6 && !natural; iz++) { const p = planAt(now, "greatcoaster", ix, iz); if (p) natural = {ix, iz, p}; }
  check("era: a natural coaster of a world of ERA_SPIRAL has the gates", natural && natural.p.coaster.gates.length === 2, natural ? `cell ${natural.ix},${natural.iz}` : "no natural coaster found");
  const before = natural && planAt(old, "greatcoaster", natural.ix, natural.iz);
  check("era: the same cell in an older world has none (no old world changes)", !before || !before.coaster.gates?.length);
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
