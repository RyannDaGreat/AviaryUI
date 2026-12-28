/**
 * The funfair demos, for demos.js to list: one per theme (layout.js THEMES), each a forced funfair of the demo world on flat dry ground (the sites were found with
 * `parkLevel`, themepark/plan.js), starting outside the gate, looking up the main walk. The ground level and the start's height are the plan's: `tests/funfair_demos.mjs`
 * checks them, so a change of the terrain says which number moved.
 */
import {HALF, THEMES} from "./layout.js";

/** The kit: coins, bread and a torch (a ride needs nothing). */
const FAIR_KIT = [["gnome_coin", 6], ["trail_loaf", 4], ["torch", 8]];
/** Where the visitor stands: this many blocks south of the fence (outside the gate), and the pitch of the look up the walk. */
const OUTSIDE_GATE = 6.5, START_PITCH = 0.05;
/** The subject of the start: the main walk this many blocks inside the gate, this far above the ground, and how close the start must be to it (blocks). */
const SUBJECT_INSIDE = 14, SUBJECT_LIFT = 4, SUBJECT_WITHIN = 40;

/** The funfairs of the demo world: the theme, the middle (x, z), the ground level there (L) and, for a theme whose centrepiece needs it, the layout. */
export const FAIR_SITES = {
  midway: {x: 0, z: 80, L: 57},
  haunted: {x: -160, z: 80, L: 60},
  water: {x: 200, z: 120, L: 51},
  medieval: {x: -60, z: 220, L: 53, layout: "hub"},
  space: {x: 260, z: 340, L: 55},
  farm: {x: 480, z: 140, L: 50},
  carnival: {x: -200, z: -40, L: 46, layout: "hub"},
};

/**
 * Pure function. The start of a funfair visit: outside the gate, looking north up the main walk.
 *
 * @param {{x: number, z: number, L: number}} site
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}}
 * @example fairStart({x: 0, z: 80, L: 57}) // {x: 0.5, y: 58, z: 134.5, yaw: 0, pitch: 0.05}
 */
export const fairStart = ({x, z, L}) => ({x: x + 0.5, y: L + 1, z: z + HALF + OUTSIDE_GATE, yaw: 0, pitch: START_PITCH});

/** Pure function. The demo of one theme. */
const fairDemo = (theme, {id, name, icon, blurb}) => {
  const site = FAIR_SITES[theme], start = fairStart(site);
  return {
    id, name, icon, blurb,
    spec: {name, seed: "penguin", mode: "survival", time: THEMES[theme].time, give: FAIR_KIT, extras: [{kind: "funfair", x: site.x, z: site.z, theme, ...(site.layout && {layout: site.layout})}], player: start},
    subject: {at: [site.x + 0.5, site.L + SUBJECT_LIFT, site.z + HALF - SUBJECT_INSIDE], within: SUBJECT_WITHIN},
  };
};

export const FUNFAIR_DEMOS = [
  fairDemo("midway", {
    id: "funfair_midway", name: "Midway Funfair", icon: "mdi:ferris-wheel",
    blurb: "A funfair in red and white with four rides on either side of the main walk. The drop tower, the swing ship and the observation wheel carry you if you sit in a seat (right click it): the belt holds you while the ride moves. Bumper cars, a carousel, flying chairs, teacups and go-karts you drive yourself.",
  }),
  fairDemo("haunted", {
    id: "funfair_haunted", name: "Haunted Park", icon: "mdi:ghost",
    blurb: "A park at dusk in purple and black: a ghost train that runs through a dark building under a skull, a haunted house whose lift drops you from its tower, a graveyard maze with ghosts floating over the hedges, and a pumpkin at the foot of every lamp.",
  }),
  fairDemo("water", {
    id: "funfair_water", name: "Water Park", icon: "mdi:water",
    blurb: "A water park in teal and blue: a wave pool with swan boats, a lazy river with tubes, three water slides, a log flume, a splash pad and a beach with loungers. Swim in the pools and sit in a tube, a raft or a log boat.",
  }),
  fairDemo("medieval", {
    id: "funfair_medieval", name: "Medieval Fair", icon: "mdi:castle",
    blurb: "A fair round a castle in grey and red, with the castle drop in the middle, jousting horses on rails, a tavern, market stalls, a knights' carousel and flying chairs. Stone walls and lanterns, banners along the walk.",
  }),
  fairDemo("space", {
    id: "funfair_space", name: "Space Park", icon: "mdi:rocket-launch",
    blurb: "A park in grey, blue and purple under a night sky: a rocket drop, an orbit ride, a flying saucer that hovers and turns, a star tunnel with a slow train through the planets, and moon buggies you drive on a track.",
  }),
  fairDemo("farm", {
    id: "funfair_farm", name: "Harvest Fair", icon: "mdi:barn",
    blurb: "A harvest fair in orange and gold: a tractor train round a field, a hay maze with a lookout, a petting zoo, an observation wheel and barn swings, with scarecrows and haystacks along the walk.",
  }),
  fairDemo("carnival", {
    id: "funfair_carnival", name: "Carnival", icon: "mdi:tent",
    blurb: "A carnival round a striped big top: two trapezes swing inside the tent, a funhouse with a mirror maze under a clown's face, flying chairs, teacups, clown cars, a pirate ship and go-karts. Stilt walkers and balloons along the walk.",
  }),
];
