/**
 * Places rows of the Land of Giants (places.js registers them; universe/atlas rows read them): the meadow in front of the hall, the hall, the foot of the
 * beanstalk and the cloud realm at its top, each of the nearest land to the visitor. A spot is a ready standing place (`exact`): y is the feet height.
 */
import {rotateOffset} from "../structures/kit.js";
import {hallOf} from "./kind.js";
import {faceYaw} from "./people.js";
import {STALK_AT, localToWorld} from "./site.js";

/** Menu group of the rows, and the best hour (late morning, the hall lit through its windows). */
const GROUP = "Land of Giants", MORNING = 0.2;
/** Local spots (u, v) in the hall's frame: in front of the hall looking at its door, inside by the door looking down the hall, and at the foot of the stalk. */
const FRONT = [0, -56], INSIDE = [0, -24], STALK_FOOT = [STALK_AT[0], STALK_AT[1] - 11];
/** In the realm (frame at the stalk): where the visitor lands, and the castle direction they face. */
const LANDING = [0, -7];

/**
 * Pure function. A spot at local (u, v) of a land, looking along local direction (du, dv).
 *
 * @param {{x: number, z: number, rot: number, L: number}} hall - the hall's middle (x, z), turn and floor y
 * @param {number[]} at @param {number[]} look
 * @example standAt({x: 0, z: 0, rot: 0, L: 60}, [0, -56], [0, 1]).z // -55.5
 */
export const standAt = (hall, [u, v], [du, dv]) => {
  const [x, z] = localToWorld(hall, u, v), [wx, wz] = rotateOffset(du, dv, hall.rot);
  return {x: x + 0.5, y: hall.L + 1, z: z + 0.5, yaw: faceYaw(wx, wz), exact: true};
};

/** Query. The hall frame of the nearest beanstalk site: its middle, turn and floor. */
function nearestHall(gen, from) {
  const site = gen.vast.nearest("beanstalk", from.x, from.z);
  if (!site) return null;
  const [x, z] = hallOf(site);
  return {site, hall: {x, z, rot: site.rot, L: site.L}};
}

/** Pure function. A Places row: its spot is made from the nearest land by `spot(hall, site)`. */
const row = (id, label, blurb, spot) => ({id: `giants:${id}`, label, group: GROUP, blurb, time: MORNING, locate: (gen, from) => { const n = nearestHall(gen, from); return n && spot(n.hall, n.site); }});

export const PLACES = [
  row("land", "Land of Giants", "A meadow with a hall built for giants: a door five times your height, and a pasture with a shepherd and his sheep.", hall => standAt(hall, FRONT, [0, 1])),
  row("hall", "Giants' hall", "Inside the hall: armchairs, a table, a bed and a hearth made for giants. Climb the ladders. Hide under the table.", hall => standAt(hall, INSIDE, [0, 1])),
  row("beanstalk", "The Beanstalk", "A beanstalk behind the hall that goes up through the clouds. Climb the vines, rest on the leaves.", hall => standAt(hall, STALK_FOOT, [0, 1])),
  row("realm", "Cloud realm", "A castle of cloud at the top of the beanstalk. A giant on a throne, a golden harp, and a goose that lays golden eggs.",
    (hall, site) => ({...standAt({...hall, x: site.x, z: site.z, L: site.realmY}, LANDING, [0, -1])})),
];
