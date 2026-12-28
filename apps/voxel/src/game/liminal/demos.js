/**
 * Demos of the liminal places (vast/demos.js lists them): the Yellow Rooms from the first room, and two of its set pieces. The level is an Age
 * world ("age:yellowrooms:<home seed>"), so a demo starts straight in it; the way out leads to the home world of the same seed. The mall
 * demos are in mall/demos.js.
 */
import {seedToInt} from "../noise.js";
import {YELLOW_ROOMS} from "./catalog.js";
import {pieceSpotNear} from "./places.js";

/** The sample world of every demo. */
const SAMPLE = "penguin";
/** A demo's subject: a point this many blocks ahead of the start at eye height, within this many blocks, this big. */
const AHEAD = 4, WITHIN = 12, SIZE = 2, EYE = 1.6;
/** Kit: a little food and light. Nothing else helps here. */
const KIT = [["trail_loaf", 4], ["torch", 6]];

/** Pure function. A start {player, subject} from a spot (yaw 0 looks toward -z). */
function startAt(s) {
  const at = [s.x - Math.sin(s.yaw) * AHEAD, s.y + EYE, s.z - Math.cos(s.yaw) * AHEAD];
  return {player: {x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0, spawn: [...YELLOW_ROOMS.spawn]}, subject: {at, within: WITHIN, size: SIZE}};
}

/** Query (memoised per piece). The start of a demo at the piece of a kind nearest the first room of the sample world. */
const pieceStart = id => { const s = pieceSpotNear(seedToInt(SAMPLE), id, {x: 0, z: 0}); if (!s) throw new Error(`liminal demos: no ${id} piece near the first room`); return startAt(s); };

/** Pure function. A demo spec in the Yellow Rooms with a start. */
const spec = (name, start) => ({name, seed: `age:${YELLOW_ROOMS.id}:${SAMPLE}`, mode: "survival", time: YELLOW_ROOMS.look.time, give: KIT, player: start.player});

const FIRST = startAt({x: YELLOW_ROOMS.spawn[0], y: YELLOW_ROOMS.spawn[1], z: YELLOW_ROOMS.spawn[2], yaw: YELLOW_ROOMS.yaw});

export const DEMOS = [
  {
    id: "yellowrooms", name: "Backrooms: Level 0 (The Yellow Rooms)", icon: "mdi:lightbulb-fluorescent-tube",
    blurb: "You slipped through a wall and came out somewhere else: low yellow rooms, wet carpet and humming lights that go on without end, on floors stacked above and below you. Stair towers wind between them, a tall hall opens over a railed void, and holes drop to the floor below. More than thirty strange rooms hide in it: a pool hall, a stair into the ceiling, a party nobody came to. Two ways lead out. Places, under Liminal places, finds each room.",
    spec: spec("The Backrooms", FIRST), subject: FIRST.subject,
  },
  {
    id: "yellowrooms_pools", name: "Backrooms: Pool Halls", icon: "mdi:pool",
    blurb: "White tiled halls of still water, bright as noon, deep inside the Backrooms. Arches lead on to more of the same.",
    get spec() { return spec("Pool Halls", pieceStart("pools")); }, get subject() { return pieceStart("pools").subject; },
  },
  {
    id: "yellowrooms_vast", name: "Backrooms: The Big Room", icon: "mdi:view-grid-outline",
    blurb: "A hall far too big for its carpet, with pillars going on into a yellow haze.",
    get spec() { return spec("The Big Room", pieceStart("vast_hall")); }, get subject() { return pieceStart("vast_hall").subject; },
  },
];
