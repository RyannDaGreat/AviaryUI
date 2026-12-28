/**
 * Demos of the field stair (liminal/index.js lists them): standing in the field by the stair head, and inside the mall at the atrium.
 * The site is the sample world's mall nearest the origin, found from the terrain when a demo starts (lazy getters).
 */
import {createTerrain} from "../../terrain.js"; // not places.js terrainFor: places.js lists these demos' rows, an import cycle
import {spots} from "./plan.js";
import {seamSpot} from "../seam.js";

const SAMPLE = "penguin";
/** A demo's subject: a point this many blocks ahead of the start at eye height, within this many blocks, this big. */
const AHEAD = 5, WITHIN = 14, SIZE = 3, EYE = 1.6;
const KIT = [["trail_loaf", 6], ["torch", 12]];

/** Query (memoised). The sample world's mall and seam nearest the origin. */
const site = (() => { let terrain, memo = {}; return kind => (memo[kind] ??= (terrain ??= createTerrain(SAMPLE)).vast.nearest(kind, 0, 0)); })();

/** Pure function. A demo start from [x, y, z, yaw]. */
function start([x, y, z, yaw], pitch = 0) {
  return {player: {x, y, z, yaw, pitch}, subject: {at: [x - Math.sin(yaw) * AHEAD, y + EYE, z - Math.cos(yaw) * AHEAD], within: WITHIN, size: SIZE}};
}
/** Pure function. A demo spec in the sample world. */
const spec = (name, s, time) => ({name, seed: SAMPLE, mode: "survival", time, give: KIT, player: s.player});
/** The sample world's field stair stands at the foot of a hill (a Dry Grass slope 5 blocks above the field hides the opening from the usual spot south of it),
 *  so its field demo starts east of the head, looking west at the opening. Found with agents/.scratchpad/wp7rare295/scratch/demofind.mjs. */
const FIELD_START = {hx: 847, start: [860.5, 53, 1204.5, 1.222], opening: [847.5, 49.6, 1205.5]};
const at = key => {
  const s = site("fieldstair");
  if (key === "field" && s.hx === FIELD_START.hx) return {player: {x: FIELD_START.start[0], y: FIELD_START.start[1], z: FIELD_START.start[2], yaw: FIELD_START.start[3], pitch: 0.18}, subject: {at: FIELD_START.opening, within: WITHIN, size: SIZE}};
  return start(spots(s)[key]);
};
const seam = () => { const s = seamSpot(site("seam")); return start([s.x, s.y, s.z, s.yaw]); };

export const DEMOS = [
  {
    id: "fieldstair", name: "Backrooms: The Stair in the Field", icon: "mdi:stairs-down",
    blurb: "An open field at evening, and in the middle of it a concrete stair going down. It is very long. At the bottom: an old door, a rusty gate, and a shopping mall nobody has opened in years. The lights wake when you reach the middle.",
    get spec() { return spec("The Stair in the Field", at("field"), 0.58); }, get subject() { return at("field").subject; },
  },
  {
    id: "deadmall", name: "Backrooms: The Dead Mall", icon: "mdi:storefront-outline",
    blurb: "The atrium of the mall under the field stair: a false skylight over a fountain that still runs, escalators, shops with their grilles half down. Find the forest shop, the yellow room and the service corridor.",
    get spec() { return spec("The Dead Mall", at("atrium"), 0.3); }, get subject() { return at("atrium").subject; },
  },
  {
    id: "yellowwall", name: "Backrooms: A Yellow Wall in a Field", icon: "mdi:wall",
    blurb: "A scrap of yellow wallpapered wall standing alone in the grass with a strip of wet carpet and a humming light. Walk into the middle of it.",
    get spec() { return spec("A Yellow Wall in a Field", seam(), 0.3); }, get subject() { return seam().subject; },
  },
];
