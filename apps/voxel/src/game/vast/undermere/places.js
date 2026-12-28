/**
 * Places rows of Undermere (DEMO RULE): the gatehouse on the surface, the balcony (the first look), and one row for each place of the story:
 * the Hearth Quarter, the Moot Hall, the Heart's stair, the Stacks, the Harbor, the Fallen Quarter's memorial, the Fen, the Lamp Court,
 * Pell's tower and the Skyglass. Each arrives at the nearest city, at a ready standing spot that faces what it is about.
 */
import {rotateOffset} from "../../structures/kit.js";
import {FLOOR, NEWEL_AT, BALCONY_FRONT, CAVERN, MOOT_R, HEART_STAIR, TERRACE_W, SECTOR_OF, groundTop, avenueTop, pointAt, sectorAxis, terraceStart, frameCell} from "./plan.js";
import {layoutFor, GATE_FRONT} from "./draw.js";
import {towerRows} from "./tower.js";

/** Local (u, v) of standing spots in the balcony's frame: on the balcony, and at the foot of the winch on the rim path. */
const ON_BALCONY = [0, 6], AT_RIM = [3, 5];
/** In front of a door or a plinth: blocks before it. */
const BEFORE = 7, CLOSE = 3;
/** Look down a little from the balcony (radians; positive looks up): the view rays clear the parapet six blocks ahead. */
const BALCONY_PITCH = -0.05;
/** In the Skyglass: stand this far to the side of the middle (the stair comes up through the floor there). */
const SKYGLASS_STAND = 4;
/** At the memorial: where to stand (local u, v of its frame) and what to look at (the middle of the cairns). */
const FALLEN_STAND = [-5, -3], FALLEN_LOOK = [0, 6];
/** Down the Hearth avenue: on the avenue just inside this terrace's edge (clear of its stair flight), looking a little down at the city. */
const VIEW_TERRACE = 5, FLIGHT_CLEAR = 8, VIEW_PITCH = -0.05;
/** On the Fen's avenue: how far up the terraces (octagon radius past the second terrace's edge). */
const FEN_UP = 6;

/** Pure function. Yaw that looks from (x, z) toward (tx, tz) (yaw 0 looks toward -z). @example yawToward(0, 0, 0, -5) // 0 */
export const yawToward = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)) || 0;

/** Query. The nearest city to a point, or null. */
const cityNear = (gen, from) => gen.vast?.nearest("undermere", from.x, from.z) ?? null;

/** Pure function. World cell of a point of a frame at (ox, oz) turned rot. @example frameAt0(10, 10, 0, 1, 2) // [11, 12] */
const frameAt0 = (ox, oz, rot, u, v) => { const [dx, dz] = rotateOffset(u, v, rot); return [ox + dx, oz + dz]; };

/** Query. A spot `{x, y, z, yaw, pitch, exact}` at a cell (feet one over the top y), looking at (tx, tz). */
const spot = (x, top, z, tx, tz, pitch = 0) => ({x: x + 0.5, y: top + 1, z: z + 0.5, yaw: yawToward(x + 0.5, z + 0.5, tx + 0.5, tz + 0.5), pitch, exact: true});

/** Query. A spot in a frame `f` at local (u, v) on ground `top`, looking at local (tu, tv). */
const inFrame = (f, u, v, top, tu, tv, pitch = 0) => { const [x, z] = frameCell(f, u, v), [tx, tz] = frameCell(f, tu, tv); return spot(x, top, z, tx, tz, pitch); };

/** Command. A Places row of the nearest city: `at(site, layout)` gives its spot. */
const row = (id, label, blurb, at) => ({id, label, group: "Undermere", blurb, locate: (gen, from) => { const s = cityNear(gen, from); return s ? at(s, layoutFor(s)) : null; }});

export const PLACES = [
  row("ages:undermere", "Undermere", "A gatehouse over a stair that goes down for four hundred blocks, to a buried city round a glowing lake.", (s, L) => {
    const b = L.balcony, nv = NEWEL_AT - BALCONY_FRONT, [x, z] = frameAt0(b.x, b.z, b.rot, 0, nv - GATE_FRONT), [gx, gz] = frameAt0(b.x, b.z, b.rot, 0, nv);
    return spot(x, s.surface, z, gx, gz);
  }),
  row("undermere:balcony", "Undermere: the balcony", "The ledge high in the cavern wall where the stair comes out: the dark city below you, the island's hall in the middle of the lake.", (s, L) => {
    const b = L.balcony, [x, z] = frameAt0(b.x, b.z, b.rot, ...ON_BALCONY);
    return spot(x, b.y, z, s.x, s.z, BALCONY_PITCH);
  }),
  row("undermere:rim", "Undermere: the Hearth Quarter", "The homes by the stair, under the balcony. Every table is set for supper, and one window is still lit.", (s, L) => {
    const b = L.balcony, [x, z] = frameAt0(b.x, b.z, b.rot, ...AT_RIM);
    return spot(x, groundTop(CAVERN), z, s.x, s.z);
  }),
  row("undermere:view", "Undermere: down the Hearth avenue", "Halfway down the avenue under the balcony: the terraces stepping down to the lake, and the Moot Hall on its island.", s => {
    const d = terraceStart(VIEW_TERRACE) - FLIGHT_CLEAR, [x, z] = pointAt(s.x, s.z, s.thetaE, d);
    return spot(x, avenueTop(d), z, s.x, s.z, VIEW_PITCH);
  }),
  row("undermere:spindle", "Undermere: the Moot Hall", "The hall on the island round the stone column that holds up the roof. Eight painted walls, and two bowls of tokens.", s => inFrame(s, 0, MOOT_R - 4, FLOOR, 0, 0)),
  row("undermere:heart", "Undermere: the stair to the Heart", "In the Moot Hall, at the top of the stair down to the machine under the island. The stair goes down into water.", s => inFrame(s, HEART_STAIR[0], HEART_STAIR[1] - 3, FLOOR, HEART_STAIR[0], HEART_STAIR[1])),
  row("undermere:stacks", "Undermere: the Stacks", "The hall of books under its glass dome, and the three reading stands by its locked door.", (s, L) => {
    const h = L.halls.find(q => q.type === "stacks");
    return inFrame(h, 0, -BEFORE, h.L, 0, 0);
  }),
  row("undermere:harbor", "Undermere: the Harbor", "The Haulers' piers out over the lake, boats still tied up, and the wheel of the water gate.", (s, L) => {
    const p = L.piers[1];
    return inFrame(p, 0, -2, FLOOR, 0, -p.reach);
  }),
  row("undermere:fallen", "Undermere: the Fallen Quarter", "The memorial at the foot of the heap where the roof came down, and the small cairns behind it.", (s, L) => {
    const m = L.memorial;
    return inFrame(m, ...FALLEN_STAND, m.L, ...FALLEN_LOOK); // off to one side of the plinth: the stele, the rows of cairns and the heap behind them
  }),
  row("undermere:fen", "Undermere: the Fen Terraces", "Fungus beds and fish ponds on the terraces, gone dead, and the granary at the top.", s => {
    const d = terraceStart(2) + FEN_UP, theta = sectorAxis(SECTOR_OF.fen, s.theta0), [x, z] = pointAt(s.x, s.z, theta, d), [tx, tz] = pointAt(s.x, s.z, theta, d + TERRACE_W * 4);
    return spot(x, avenueTop(d), z, tx, tz);
  }),
  row("undermere:court", "Undermere: the Lamp Court", "The court of the Lampwrights, who kept the light and the law, and the cell where they kept Pell.", (s, L) => inFrame(L.court, 0, -CLOSE, L.court.L, 0, 0)),
  row("undermere:tower", "Undermere: Pell's tower", "The tower that climbs the cavern wall to the roof, in the Measure Hall's district.", (s, L) => inFrame(L.tower, 0, -BEFORE - 1, L.tower.L, 0, 0)),
  row("undermere:skyglass", "Undermere: the Skyglass", "The room at the top of Pell's tower, under the roof, with the sealed hatch in its ceiling and a page that reads blank.", (s, L) => {
    const {floor} = towerRows(s, L.tower);
    return inFrame(L.tower, SKYGLASS_STAND, 0, floor, -BEFORE, 0); // beside the stair's hole, looking across the hatch's light at the lever
  }),
];
