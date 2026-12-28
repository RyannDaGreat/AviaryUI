// Amateria playtest with real input: links in, walks the pier and the boardwalks, solves the three machines by right clicking their blocks (and fails each once on
// purpose), walks up the tower's spiral stair, sets the dials (first wrong, then right) and rides the orb to the Far Light.
// Run from agents/.scratchpad/tools through the browser slot (see tests/ages/harness.mjs); VOXEL_URL points at a running dev server.
import {runAgeTest} from "./ages/harness.mjs";
import {tumbleSolutions} from "../src/game/worlds/amateria/puzzles.js";
import {layout, MACHINES} from "../src/game/worlds/amateria/machines.js";
import {TOWER, FAR_LIGHT, DECK_Y, DIAL_AT} from "../src/game/worlds/amateria/age.js";
import {finder} from "./amateria_bfs.mjs";

/** Waypoints of the tower's stair: points on the middle of the stair ring, one every 30 degrees, from the door round and up (3.75 turns). */
const STAIR_R = 4.7, STAIR_TURNS = 3.75, POINTS_PER_TURN = 12;
/** The last stretch of the stair is walked point by point (a straight line from the ring cuts across a full block of the cupola floor): the ring of steps ends here, then the floor. */
const STAIR_TOP = [[3.5, -4.5], [4.5, -3.5], [5.5, -2.5], [5.5, -1.0], [2.5, 0.5]], STAIR_RING_POINTS = 44;
const stairWaypoints = () => Array.from({length: Math.round(STAIR_TURNS * POINTS_PER_TURN) + 1}, (_, i) => { const phi = Math.PI / 2 + i / POINTS_PER_TURN * 2 * Math.PI + 0.12; return [TOWER.x - 0.5 + STAIR_R * Math.cos(phi) + 0.5, TOWER.z - 0.5 + STAIR_R * Math.sin(phi) + 0.5]; });

await runAgeTest("amateria_solve", async ({page, shot, step}) => {
  await step("link into Amateria", () => A.link("amateria"));
  const info = await page.evaluate(() => { const r = A.runtime(); return {seed: __voxel.game.world.terrain.amateria.seed, phrase: r.seeds.phrase, target: r.seeds.target, route: r.route}; });
  console.log("seeded:", JSON.stringify(info));
  const L = Object.fromEntries(MACHINES.map(m => [m, layout(m, info.seed)]));
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(A.runtime().state)));
  const use = (pos, spots, label) => step(label, (pos, spots, label) => A.useVia(spots, pos, {label}), pos, spots, label);
  const toast = () => page.evaluate(() => A.say());
  const press = async (pos, spots, times, label) => { for (let i = 0; i < times; i++) await use(pos, spots, `${label} (${i + 1}/${times})`); };
  const walk = (label, points, opts = {}) => step(label, (points, opts) => A.walkPath(points, {label: "walk", ...opts}), points, opts);
  const finding = finder(info.seed);
  /** Walks to a point by the cells the generator says are free (round the tower and its stilts), then to the point itself. */
  const goTo = async (label, [x, z], opts = {}) => { const p = await page.evaluate(() => A.pos()); await walk(label, [...finding.path([Math.floor(p[0]), Math.floor(p[2])], [Math.floor(x), Math.floor(z)]), [x, z]], opts); };
  const xz = ([x, , z]) => [x + 0.5, z + 0.5];

  await shot("landing");
  // ---- Weighbridge (north): first a wrong setting, then the answer: notch 2, bronze, bronze, wood
  const W = L.weighbridge, front = (m, lx, lz) => { const [x, , z] = L[m].at(lx, DECK_Y + 1, lz); return [x + 0.5, z + 0.5]; };
  await walk("walk the pier to the plaza", [[0.5, 60.5], [0.5, 20.5]]);
  await goTo("walk the north boardwalk to the Weighbridge", front("weighbridge", 0, -6), {sprint: true});
  await shot("weighbridge");
  const stand = (m, lx, lz) => [front(m, lx, lz)];
  await use(W.slots[0], stand("weighbridge", -4, -5), "slot 1: wood");
  console.log("toast:", await toast());
  await shot("weigh_wrong");
  await press(W.slots[1], stand("weighbridge", -2, -5), 2, "slot 2: bronze");
  await press(W.slots[0], stand("weighbridge", -4, -5), 1, "slot 1: bronze");
  await use(W.hook, stand("weighbridge", 3, -5), "hook to notch 2");
  await step("settle the beam", () => A.sim(2));
  await use(W.slots[2], stand("weighbridge", 0, -5), "slot 3: wood");
  await step("wait for the solved line", () => A.until(() => A.runtime().state.solved[0], 4));
  const s1 = await state();
  console.log("state:", JSON.stringify(s1));
  if (!s1.solved[0]) throw new Error("the Weighbridge did not solve");
  await shot("weighbridge_solved");

  // ---- Chime Run (east): a wrong tuning first, then the drum's phrase
  await goTo("walk the east boardwalk to the Chime Run", front("chime", 0, -6), {sprint: true});
  const C = L.chime, chimeStand = i => [front("chime", 3, C.hoopZ[i] - 1)];
  await use(C.lever, [front("chime", 3, -5)], "pull the lever with every peg in the middle");
  await step("watch the orb", () => A.until(() => !A.runtime().busy.chime, 30));
  console.log("toast:", await toast());
  await shot("chime_wrong");
  for (let i = 0; i < 5; i++) { const times = (info.phrase[i] - 1 + 3) % 3; if (times) await press(C.pegs[i], [front("chime", 4, C.hoopZ[i])], times, `peg ${i + 1} to note ${info.phrase[i]}`); }
  await use(C.lever, [front("chime", 3, -5)], "pull the lever with the right tuning");
  await step("watch the orb pass five hoops", () => A.until(() => A.runtime().state.solved[1], 40));
  if (!(await state()).solved[1]) throw new Error("the Chime Run did not solve");
  await shot("chime_solved");

  // ---- Tumble Board (west): the answer from the solver
  await goTo("walk the west boardwalk to the Tumble Board", front("tumble", 0, -6), {sprint: true});
  const T = L.tumble, flips = tumbleSolutions(info.target)[0];
  console.log("flippers to set:", JSON.stringify(flips));
  await use(T.lever, [front("tumble", 3, -5)], "pull the lever with every flipper left");
  await step("watch the orbs", () => A.until(() => !A.runtime().busy.tumble, 40));
  console.log("toast:", await toast());
  await shot("tumble_wrong");
  for (let i = 0; i < flips.length; i++) if (flips[i]) await use(T.flippers[i], [front("tumble", T.flippers[i] ? 0 : 0, 3)], `flipper ${i} to the right`);
  await use(T.lever, [front("tumble", 3, -5)], "pull the lever with the answer");
  await step("watch the orbs land", () => A.until(() => A.runtime().state.solved[2], 40));
  if (!(await state()).solved[2]) throw new Error("the Tumble Board did not solve");
  await shot("tumble_solved");

  // ---- the tower
  await goTo("walk back to the tower door", [0.5, 12.5], {sprint: true});
  await shot("tower_door_open");
  console.log("stair trail:", await step("up the spiral stair", async points => {
    const trail = [];
    for (const p of points) { await A.walkTo(p, {tol: 0.9, maxSec: 20, label: "stair"}); trail.push(A.pos().map(v => +v.toFixed(1)).join(",")); }
    return trail.join(" | ");
  }, [[0.5, 11.5], [0.5, 8.0], ...stairWaypoints().slice(0, STAIR_RING_POINTS), ...STAIR_TOP]));
  const up = await page.evaluate(() => A.pos());
  console.log("at the top:", JSON.stringify(up));
  if (up[1] < TOWER.cupolaFloor + 0.9) throw new Error("did not reach the cupola");
  await shot("cupola");

  // ---- the switchboard: dial 1 wrong, ride, come back; then the right dials
  const dials = DIAL_AT.map(([dx, dz], k) => ({pos: [TOWER.x + dx, TOWER.cupolaFloor + 1, TOWER.z + dz], k}));
  const current = [1, 1, 1]; // every dial starts at "straight"
  const setDials = async route => { for (const d of dials) { const times = (route[d.k] - current[d.k] + 3) % 3; current[d.k] = route[d.k]; if (times) await press(d.pos, [[d.pos[0] + 0.5, TOWER.z + 1.5]], times, `dial ${d.k}`); } };
  const wrongRoute = info.route.map((r, k) => k === 0 ? (r + 1) % 3 : r);
  await setDials(wrongRoute);
  await walk("onto the pad", [[0.5, 0.5]], {tol: 0.4});
  await use([2, TOWER.cupolaFloor + 1, -1], [[0.5, 0.5]], "touch the lamp (a wrong dial)");
  await shot("ride_start");
  await step("ride to the first dead end", () => A.until(() => !A.runtime().riding, 60));
  console.log("toast:", await toast());
  await shot("ride_dead_end");
  const back = await page.evaluate(() => A.pos());
  console.log("after the wrong ride:", JSON.stringify(back));
  await setDials(info.route); // dial 0 goes from wrong back to right
  await walk("onto the pad", [[0.5, 0.5]], {tol: 0.4});
  await use([2, TOWER.cupolaFloor + 1, -1], [[0.5, 0.5]], "touch the lamp (the right dials)");
  await step("ride for a while", () => A.sim(12));
  await shot("ride_helix");
  await step("ride on", () => A.sim(18));
  await shot("ride_mid");
  await step("ride to the Far Light", () => A.until(() => !A.runtime().riding, 80));
  const end = await page.evaluate(() => A.pos());
  console.log("after the ride:", JSON.stringify(end), "toast:", await toast());
  if (Math.hypot(end[0] - FAR_LIGHT.x, end[2] - FAR_LIGHT.z) > 8) throw new Error("did not end at the Far Light");
  await step("let the sky ease", () => A.sim(5));
  await shot("far_light");
  await walk("into the Far Light", [[FAR_LIGHT.x + 0.5, FAR_LIGHT.z + 5.5], [FAR_LIGHT.x + 0.5, FAR_LIGHT.z + 1.5]], {tol: 0.6});
  await shot("far_light_inside");
  console.log("final state:", JSON.stringify(await state()));
});
