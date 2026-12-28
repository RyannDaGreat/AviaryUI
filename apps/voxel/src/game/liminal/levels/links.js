/**
 * Set pieces of the Yellow Rooms that lead to the other Backrooms levels (pieces.js appends them; gen.js picks them in its own pass, so the
 * pieces older worlds already have do not move). A link piece has a `portal` {to, text}: the generator's `portalAt` answers it for every
 * `lvl_portal` block inside the piece, and a level's `entry` puts a player coming back at the piece's `spot`.
 *
 *  - link_fire: a room with a heavy fire door, a flight of concrete stairs down behind it, and a portal at the foot (to the chasm's gallery).
 *    A player coming up out of the gallery's fire exit arrives in front of the door.
 *  - link_ladder: a tall room with a steel ladder up its north wall to a hatch; at the top, a portal (to the roof of the Stacks).
 *    A player coming down the Stacks' roof ladder arrives at the ladder's foot.
 */
import {B} from "../frame.js";
import {FLOOR, CEIL} from "../layout.js";

const F = FLOOR, CEILING = CEIL;
/** The fire stairs: steps (the top step is at v = STEPS, the bottom at v = 1) and where the wall with the fire door stands. */
const STEPS = 6, DOOR_WALL_V = STEPS + 1;

export const LINK_PIECES = [
  {
    id: "link_fire", label: "the fire door", weight: 0, size: [10, 10],
    blurb: "A fire door in a plain room, a sign over it, and behind it a flight of concrete stairs going down into a bare, bright stairwell. At the foot the wall is wrong.",
    spot: [4, 8, 0], focus: [4, 1],
    portal: {to: "chasm", arrive: "fire", text: "The stairs go down further than the building is tall. You come out in a white hall, in front of a fire door."},
    draw(L) {
      L.room({doors: [[2, 4, 2], [3, 4, 2]], every: 4});
      const conc = B("concrete"), stair = L.stair("stone", 2);
      L.box(1, F + 1, DOOR_WALL_V, L.W - 2, CEILING - 1, DOOR_WALL_V, conc); // the wall with the fire door
      for (let v = 1; v <= STEPS; v++) { // step at v is (STEPS - v) below the floor: the top step is level with the carpet
        const y = F - (STEPS - v);
        L.box(4, F - STEPS - 1, v, 5, y - 1, v, conc); L.box(4, y, v, 5, F, v, 0); L.box(4, y, v, 5, y, v, stair);
      }
      L.box(4, F - STEPS - 1, 0, 5, F - STEPS, 0, conc);
      L.box(4, F - STEPS + 1, 0, 5, F - STEPS + 2, 0, B("lvl_portal")); // at the foot, in the north wall
      L.set(4, CEILING, 2, B("lim_fluoro_dim")); L.set(5, CEILING, 2, B("lim_fluoro_dim")); L.set(4, CEILING, 5, B("lim_fluoro_dim")); L.set(5, CEILING, 5, B("lim_fluoro_dim"));
      L.door("door_iron", 4, F + 1, DOOR_WALL_V, 0);
      L.set(5, F + 3, DOOR_WALL_V + 1, L.axis("lim_exit_sign", 0));
    },
  },
  {
    id: "link_elevator", label: "the elevator that is already open", weight: 0, size: [14, 9],
    blurb: "A lobby of shut elevator doors, and one car standing open, lit, with brass walls. The back of the car is the wrong colour.",
    spot: [7, 6, 0], focus: [7, 2],
    portal: {to: "hotel", arrive: "elevator", text: "The doors close. The car climbs for a long time, and opens on red carpet."},
    draw(L) {
      L.room({doors: [[1, 3, 3], [3, 3, 3]], floor: "terrazzo", every: 4});
      for (const [v, f] of [[0, 2], [L.D - 1, 0]]) for (let u = 2; u < L.W - 2; u += 4) {
        if (v === 0 && u === 6) continue; // the open car is here
        L.box(u, F + 1, v, u + 1, F + 2, v, L.face("lim_elevator", f));
        L.set(u + 2, F + 2, v, L.face("lim_call", f));
      }
      const gold = B("gold_plate");
      L.box(5, F + 1, 1, 5, F + 3, 2, gold); L.box(8, F + 1, 1, 8, F + 3, 2, gold); // the car's sides
      L.box(6, F, 1, 7, F, 2, B("marble"));
      L.box(6, F + 3, 1, 7, F + 3, 2, gold); L.box(6, F + 3, 0, 7, F + 3, 0, gold);
      L.box(6, F + 1, 0, 7, F + 2, 0, B("lvl_portal")); // the back of the car
      L.set(5, F + 3, 3, B("lamp_pendant_brass"));
    },
  },
  {
    id: "link_ladder", label: "the ladder up", weight: 0, size: [10, 10],
    blurb: "A tall bare room with a steel ladder up one wall, and a hatch at the top that stands open on a grey light.",
    spot: [4, 5, 0], focus: [4, 1],
    portal: {to: "stacks", text: "The ladder goes up past the ceiling and on, through floor after floor of grey concrete. You climb out onto a roof with no walls, and a long way down on every side."},
    draw(L) {
      const top = L.room({h: 6, doors: [[2, 4, 2]], every: 4});
      for (let y = F + 1; y <= top - 3; y++) L.set(4, y, 1, L.face("ladder", 2));
      L.box(4, top - 2, 1, 4, top - 1, 1, B("lvl_portal")); // the hatch: above the ladder's top rung
      L.set(5, top - 1, 1, B("lim_fluoro_dim"));
    },
  },
];
