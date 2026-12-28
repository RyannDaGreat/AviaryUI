/**
 * Places rows of Downhold (places.js registers them): the hatch on the surface and five floors worth a visit. Each spot stands on a floor
 * of the nearest city, given as an offset from the shaft's middle, facing something to see (yaw 0 looks toward -z, PI / 2 toward -x).
 */
import {floorTop} from "./shape.js";
import {hatchOf} from "./kind.js";

const GROUP = "Downhold";
/** Yaws: looking toward -x (into the well from the +x landing) and toward -z. */
const WEST = Math.PI / 2, NORTH = 0;

/**
 * Pure function. A standing spot on floor n of a site, at offset (dx, dz) (the cell's middle), feet on the floor.
 *
 * @example spotOn({x: 100, z: 200, t0: 30}, 2, 13, 0, 1.5) // {x: 113.5, y: 21, z: 200.5, yaw: 1.5, pitch: 0, exact: true}
 */
export const spotOn = (site, n, dx, dz, yaw, pitch = 0) => ({x: site.x + dx + 0.5, y: floorTop(site.t0, n) + 1, z: site.z + dz + 0.5, yaw, pitch, exact: true});

/** Query. The nearest city to a point, or null (a search of a few cells of the site grid). */
const nearest = (gen, from) => gen.vast.nearest("silo", from.x, from.z);

/** Pure function. A Places row on floor n at (dx, dz) facing yaw. */
const floorRow = (id, label, blurb, n, dx, dz, yaw, time = 0.3) => ({id: `silo:${id}`, label: `Downhold: ${label}`, group: GROUP, blurb, time,
  locate: (gen, from) => { const s = nearest(gen, from); return s && spotOn(s, n, dx, dz, yaw); }});

/** Floors the rows below stand on (also used by the demo). */
export const MARKET_FLOOR = 24, FARM_FLOOR = 33, ENGINE_FLOOR = 129, ROOT_FLOOR = 139;

export const PLACES = [
  {id: "silo:hatch", label: "Downhold: the hatch", group: GROUP, time: 0.3,
    blurb: "A small concrete house in the grass with a heavy door. Behind it a spiral stair goes down to a buried city of 140 floors.",
    locate: (gen, from) => {
      const s = nearest(gen, from);
      if (!s) return null;
      const h = hatchOf(s);
      return {x: h.apron[0] + 0.5, y: h.apron[1], z: h.apron[2] + 0.5, yaw: NORTH, pitch: 0, exact: true, focus: {at: [h.door[0] + 0.5, h.door[1] + 1, h.door[2] + 0.5], size: 3}};
    }},
  floorRow("skylight", "the Skylight", "Floor 1, where a little daylight comes down a shaft from the grass onto a bed of sunflowers.", 1, -15, 0, WEST),
  floorRow("market", "the Exchange", "The market floors: shops with counters, stalls in the alleys, the canteen two floors up. The stair winds down the open well.", MARKET_FLOOR, 13, 0, WEST),
  floorRow("farms", "the Greens", "A farm floor under grow lamps: rows of wheat and cabbage, a seed store, farmers at work.", FARM_FLOOR, 0, -14, NORTH),
  floorRow("engines", "the Engine Halls", "Two floors high: generators with glowing cores behind glass, brass pipes, the people who keep them running.", ENGINE_FLOOR, 0, -14, NORTH),
  floorRow("root", "the Root", "The bottom of the city, 139 floors down: a tall hall with the archive, the first pump, a wall of names and a vault behind a heavy door.", ROOT_FLOOR, 13, 0, WEST),
];
