// The Spiral Hell Coaster (coasters/spiral.js; the name is not approved by the owner): helix legs, the stops and marks of Sky to Hell and Back, more places than the straight course, the plan flags.
// Run: node tests/spiralhell295.mjs     Exit code 1 when a check fails.
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {Turtle} from "../src/game/rails/turtle.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {SPIRAL_REQUEST, HELL_REQUEST} from "../src/game/coasters/demos.js";
import {arc, flySpiral, spiralCourseOf, placesAlong} from "../src/game/coasters/spiral.js";
import {hellCourseOf, stationHeight} from "../src/game/coasters/hell.js";
import {LAYERS} from "../src/game/deep/layers.js";
import {createTerrain} from "../src/game/terrain.js";
import {GRID, planHellCoaster} from "../src/game/coasters/plan.js";
import {ERA_SPIRAL} from "../src/game/world/era.js";

/** A helix of radius 100 closes on itself horizontally within this many blocks after a whole turn (the pilot cuts the circle a little and its waypoints lead). */
const CLOSE_WITHIN = 25;
/** Stops of the course: the station, the Glow Grotto, the forge hall, the arrivals (the owner allowed at most one more than the four of Sky to Hell and Back). */
const STOPS = 4;
/** The pilot follows the height of a helix to within this many blocks (its slope changes by a limited step a move). */
const Y_NEAR = 5;
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

{
  const t = new Turtle([0, 300, 0], {yaw: 0});
  t.straight(40); arc(t, {radius: 100, side: 1, sweep: 2 * Math.PI, y: 200});
  check("arc: a whole turn comes back round to its start and ends lower", Math.hypot(t.pos[0], t.pos[2] + 40) < CLOSE_WITHIN * 4 && Math.abs(t.pos[1] - 200) < Y_NEAR, `${t.pos.map(v => v.toFixed(0))}`);
  const u = new Turtle([0, 300, 0], {yaw: 0}); u.straight(40); arc(u, {radius: 100, side: -1, sweep: Math.PI, y: 300});
  check("arc: side -1 turns left (a half turn ends beside the start, to the west)", u.pos[0] < -150, `${u.pos.map(v => v.toFixed(0))}`);
}

/** How many rings of grid cells the era scan walks out before it gives up. */
const SCAN_CELLS = 12;
const NOTHING_NEAR = () => [], NO_KINDS = () => [];
const gen = terrainFor(UNIVERSE_SEED), at = {x: SPIRAL_REQUEST.x, z: SPIRAL_REQUEST.z, heading: SPIRAL_REQUEST.heading};
const spiral = spiralCourseOf(gen, at), old = hellCourseOf(gen, {...at, heading: HELL_REQUEST.heading});
check("the spiral course fits the land at the demo site", !!spiral);
const {marks} = spiral, order = ["station", "lift", "crest", "drop", "loop", "swoop", "mouth", "screw1", "grotto", "screw2", "cavern", "loop2", "screw3", "loop3", "terminal", "launch", "climb", "arrive", "end"];
check("every mark exists, in order along the track", order.every(k => marks[k]) && order.every((k, i) => !i || marks[order[i - 1]].s < marks[k].s));
check(`the same ${STOPS} stops as Sky to Hell and Back`, spiral.zones.filter(z => z.kind === "station").length === STOPS);
const ys = spiral.track.P.map(p => p[1]);
check("it starts on the tower and reaches the lava sea", ys[0] > 200 && Math.min(...ys) < -900, `y ${ys[0].toFixed(0)} down to ${Math.min(...ys).toFixed(0)}`);
const places = new Set(spiral.places), layers = LAYERS.filter(l => places.has(`l:${l.id}`));
check("it goes through every deep layer", layers.length === LAYERS.length, layers.map(l => l.id).join(" "));
const kinds = k => [...places].filter(p => p.startsWith(k)).length;
console.log(`info: ${places.size} places: ${kinds("s:")} surface biomes, ${kinds("u:")} deep biomes, ${layers.length} layers; length ${spiral.length.toFixed(0)}`);
const straightPlaces = placesAlong(gen, hellCourseOf(gen, {x: -1000, z: 600, heading: 0}).track.P);
check("it passes through more places than the straight Sky to Hell and Back at its demo site", places.size > straightPlaces.size, `${places.size} against ${straightPlaces.size}`);
check("the plan says it is the spiral; the plain request is not", forcedPlan(gen, SPIRAL_REQUEST).coaster.spiral === true && forcedPlan(gen, HELL_REQUEST).coaster.spiral === false);
{ // natural: an era ERA_SPIRAL world plans the spiral, an era ERA_SPIRAL - 1 world the straight one
  const now = createTerrain("penguin", ERA_SPIRAL), old = createTerrain("penguin", ERA_SPIRAL - 1), span = GRID.cell - 2 * GRID.margin;
  let found = null;
  for (let r = 0; r <= SCAN_CELLS && !found; r++) for (let ix = -r; ix <= r && !found; ix++) for (let iz = -r; iz <= r && !found; iz++) {
    if (Math.max(Math.abs(ix), Math.abs(iz)) !== r) continue;
    const x0 = ix * GRID.cell + GRID.margin, z0 = iz * GRID.cell + GRID.margin, box = [x0, z0, x0 + span, z0 + span];
    const plan = planHellCoaster(now, ix, iz, NOTHING_NEAR, () => 0, box, NO_KINDS);
    if (plan) found = {plan, ix, iz, box};
  }
  check("a natural hell coaster of an ERA_SPIRAL world is the spiral one", !!found?.plan.coaster.spiral, found && `cell ${found.ix},${found.iz}`);
  const before = planHellCoaster(old, found.ix, found.iz, NOTHING_NEAR, () => 0, found.box, NO_KINDS);
  check("the same cell of the era before has the straight one (or none)", !before?.coaster.spiral);
}
const flat = flySpiral({x: 0, z: 0, yaw: 0, y: stationHeight(70), ground: () => 70, side: 1, reach: 450});
check("on flat ground the legs can be flown both ways round", !!flat && !!flySpiral({x: 0, z: 0, yaw: 0, y: stationHeight(70), ground: () => 70, side: -1, reach: 450}));
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
