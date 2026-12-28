/**
 * Demos of the belt (demos.js lists them after its own): the spaceship launch, the flight to the Moon, the Moon's landing pad, walking over a cube
 * edge, a world pillar. Specs are lazy getters: the launch yard is found from the sample world's terrain, and the Moon is wherever its orbit has
 * it when the demo starts.
 */
import {SEA} from "../constants.js";
import {terrainFor} from "../places.js";
import {yardSite, restingY} from "./yard.js";
import {HOME_BODY, STATION, cubeWorld} from "./worlds.js";
import {bodyById, bodyCentre, worldToBelt, qfromBasis, sub, norm, scale} from "./belt.js";
import {padSpawn} from "./station.js";
import {makeChart, place, chartToExtra} from "./cube.js";
import {VISIT_BACK} from "./moonsites.js";
import {shackletonSpot, lavaTubeSpot} from "./places.js";
import {DECK_Y, BAY_HALF} from "./orbitalPlan.js";

/** The solar flare demo: seconds after the world starts that the first warning begins (long enough to read the toast and see the meter before it climbs). */
const FLARE_DEMO_LEAD = 10;
/** The sample world of every demo. */
const SAMPLE = "penguin";
/** A morning light for the views. */
const MORNING = 0.2;
/** Height over the sea of the start of the Moon flight: just over the top of the home world's air. */
const MOON_FLIGHT_HEIGHT = HOME_BODY.entry + 150;
/** Kit for the belt: food, light, a pick, and the linking books of the belt (a way home from any world without the ship). */
const BELT_KIT = [["trail_loaf", 8], ["torch", 16], ["iron_pickaxe", 1], ["book_home", 1], ["book_moon", 1], ["book_garden", 1]];
/** The edge demo: blocks short of the east edge of the Garden Cube's arrival face where the walk starts. */
const EDGE_RUN = 24;
/** The docking demo: blocks behind the station along its orbit where the ship starts, at the station's own speed (dock within STATION.dockRange). */
const CHASE_BACK = 500;
/** Seconds over which the station's velocity is measured (its orbit is smooth). */
const VEL_STEP = 0.5;
/** The pillar demo: blocks out from the pillar's foot (diagonally) where the view starts, and the look up (radians). */
const PILLAR_BACK = 30, PILLAR_PITCH = 0.42; // close enough to see it clear of the fog at the default view distance

/** Query (memoised). The launch yard of the sample world. */
const yard = (() => { let memo; return () => (memo ??= yardSite(terrainFor(SAMPLE))); })();

/**
 * Query. The ship row of a demo at the yard: in the air mode, or out in space with its nose toward a belt point (from over the yard, or from
 * where `at` puts it, with `at`'s velocity).
 */
function yardShip(height, toward, at) {
  const s = yard(), y = height ?? restingY(s.y);
  if (!toward) return {x: s.x, y, z: s.z, yaw: 0, pilot: true, state: {type: "shuttle"}};
  const anchor = [s.x, s.z], t = Date.now() / 1000, {pos, vel} = at ? at(t) : {pos: worldToBelt(HOME_BODY, null, s.x, y, s.z, anchor, t), vel: [0, 0, 0]};
  const quat = qfromBasis(norm(sub(toward(t), pos)), [0, 1, 0]);
  return {x: s.x, y, z: s.z, yaw: 0, pilot: true, state: {type: "shuttle", mode: "space", space: {pos, vel, quat, from: "home"}, anchor}};
}

/** Query. Behind the station on its orbit at its speed (the docking demo's start). */
function chase(t) {
  const c = bodyCentre(STATION, t), vel = scale(sub(bodyCentre(STATION, t + VEL_STEP), c), 1 / VEL_STEP);
  return {pos: sub(c, scale(norm(vel), CHASE_BACK)), vel};
}

/** Query. A start on foot on a cube world (the ground height is found when the column loads). */
const onFoot = (x, z, yaw, pitch = 0) => ({x, z, yaw, pitch, spawn: [x, SEA + 20, z]});

const garden = cubeWorld("garden"), moon = cubeWorld("moon");

/** Faces of a cube world. */
const FACES = 6;

/**
 * Query. A start on foot VISIT_BACK blocks south of the first site of a kind of Moon hardware (moonsites.js) in the sample world, looking at it, on a chart
 * centred on the site's face.
 *
 * @param {string} kind - a key of SITE_KINDS
 */
function moonSite(kind) {
  const seed = `age:moon:${SAMPLE}`, terrain = terrainFor(seed);
  for (let face = 0; face < FACES; face++) {
    const site = terrain.hardwareSites(face).find(s => s.kind === kind);
    if (!site) continue;
    const chart = makeChart(moon.N, face), p = place(chart, face, site.u + 0.5, site.v + VISIT_BACK);
    return {seed, extras: [chartToExtra(chart)], player: onFoot(p.x, p.z, 0, 0.05)};
  }
  throw new Error(`demos: the sample Moon has no ${kind} site`);
}

export const DEMOS = [
  {
    id: "launch", name: "Spaceship Launch", icon: "mdi:rocket-launch",
    blurb: "You stand at the console of a shuttle on the launch pad near the spawn. Hold Space to climb, W to fly on. Keep climbing: the sky turns black, the stars come out and your world becomes a cube below you.",
    get spec() { return {name: "Spaceship Launch", seed: SAMPLE, mode: "survival", time: MORNING, give: BELT_KIT, spaceship: yardShip()}; },
    subject: {open: true},
  },
  {
    id: "moon_flight", name: "Flight to the Moon", icon: "mdi:rocket",
    blurb: "Out in space over the home world, the nose of your shuttle on the Moon. Hold W and the sprint key to cross, let go near it, and sink below its height marker to come down on its grey dust.",
    get spec() { return {name: "Flight to the Moon", seed: SAMPLE, mode: "survival", time: MORNING, give: BELT_KIT, spaceship: yardShip(SEA + MOON_FLIGHT_HEIGHT, t => bodyCentre(bodyById("moon"), t))}; },
    subject: {open: true},
  },
  {
    id: "moon", name: "The Moon", icon: "mdi:moon-waning-crescent",
    blurb: "The landing pad on the Moon: grey dust, round craters with ragged rims, a black sky with your world in it. Jumps go high. The great crater to the north holds the First Lantern and moon glass.",
    spec: {name: "The Moon", seed: `age:moon:${SAMPLE}`, mode: "survival", time: moon.look.time, give: BELT_KIT, player: {x: padSpawn(moon.arrival.y)[0], y: padSpawn(moon.arrival.y)[1], z: padSpawn(moon.arrival.y)[2], yaw: 0, pitch: 0.05, spawn: padSpawn(moon.arrival.y)}},
    subject: {open: true},
  },
  {
    id: "moon_flare", name: "Solar Flare Warning", icon: "mdi:radioactive",
    blurb: "The Moon's landing pad, a few seconds before a solar flare warns. The meter at the bottom right climbs. Dig down three blocks, or take cover, and the static clears.",
    spec: {name: "Solar Flare Warning", seed: `age:moon:${SAMPLE}`, mode: "survival", time: moon.look.time, flare: FLARE_DEMO_LEAD, give: [...BELT_KIT, ["radiation_shield", 4], ["shield_visor", 1]],
      player: {x: padSpawn(moon.arrival.y)[0], y: padSpawn(moon.arrival.y)[1], z: padSpawn(moon.arrival.y)[2], yaw: 0, pitch: 0.05, spawn: padSpawn(moon.arrival.y)}},
    subject: {open: true},
  },
  {
    id: "lava_tube", name: "Lunar Lava Tube", icon: "mdi:tunnel",
    blurb: "The collapsed end of a lava tube on the Moon. Walk down the ramp into a long dark tunnel: the roof is thick rock, skylights let in the sun, and ice and crystals lie on the floor. Take a lamp.",
    get spec() { const s = lavaTubeSpot(makeChart(moon.N, moon.arrival.face), moon, terrainFor(`age:moon:${SAMPLE}`).lavaTubes); return {name: "Lunar Lava Tube", seed: `age:moon:${SAMPLE}`, mode: "survival", time: moon.look.time, give: [...BELT_KIT, ["glow_stick", 8]], player: onFoot(s.x, s.z, s.yaw, s.pitch)}; },
    subject: {open: true},
  },
  {
    id: "shackleton", name: "Shackleton Crater", icon: "mdi:moon-new",
    blurb: "The rim of the big crater at the Moon's south pole. A low sun skims the rim and the walls and floor below are black: take a lamp down. Ice lies in the dark, and things that like the dark come out of it.",
    get spec() { const s = shackletonSpot(makeChart(moon.N, moon.arrival.face), moon); return {name: "Shackleton Crater", seed: `age:moon:${SAMPLE}`, mode: "survival", time: moon.look.time, give: BELT_KIT, player: onFoot(s.x, s.z, s.yaw, s.pitch)}; },
    subject: {open: true},
  },
  {
    id: "moon_lander", name: "Moon Lander", icon: "mdi:rocket-launch-outline",
    blurb: "A crewed lander left on the Moon: climb its ladder to the cabin, look for the footprints and the instrument case. Sometimes a moon buggy waits beside it: right click its console to drive, and press Space to hop.",
    get spec() { return {name: "Moon Lander", mode: "survival", time: moon.look.time, give: BELT_KIT, ...moonSite("lander")}; },
    subject: {open: true},
  },
  {
    id: "moon_dishes", name: "Dish Array", icon: "mdi:satellite-uplink",
    blurb: "A row of square dishes on the Moon and the small hut that runs them. Go in by the door on the cable path: a bench, a lamp and a console.",
    get spec() { return {name: "Dish Array", mode: "survival", time: moon.look.time, give: BELT_KIT, ...moonSite("dish")}; },
    subject: {open: true},
  },
  {
    id: "cube_edge", name: "Cube Edge", icon: "mdi:cube-outline",
    blurb: "The Garden Cube, near the edge of its blossom face. Walk on east: the ground stays flat and the meadow face begins. Turn round: the blossom face lies flat behind you, though on the cube it now hangs straight down.",
    spec: {name: "Cube Edge", seed: `age:garden:${SAMPLE}`, mode: "survival", time: 0.18, give: BELT_KIT, player: onFoot(garden.N / 2 - EDGE_RUN + 0.5, 0.5, -Math.PI / 2, 0.02)},
    subject: {open: true},
  },
  {
    id: "world_pillar", name: "World Pillar", icon: "mdi:pillar",
    blurb: "A stepped tower at a corner of the Garden Cube, sixteen hundred blocks tall, where three faces of the world meet. Nothing breaks it and nobody climbs it.",
    spec: {name: "World Pillar", seed: `age:garden:${SAMPLE}`, mode: "survival", time: 0.2, give: BELT_KIT,
      player: {...onFoot(garden.N / 2 - garden.pillar.half - PILLAR_BACK + 0.5, garden.N / 2 - garden.pillar.half - PILLAR_BACK + 0.5, -3 * Math.PI / 4, PILLAR_PITCH)}},
    subject: {open: true},
  },
  {
    id: "docking", name: "Docking", icon: "mdi:space-station",
    blurb: "Out in space behind the Orbital Station, flying at its speed. Thrust gently toward it: close and slow enough, you are taken into its docking bay.",
    get spec() { return {name: "Docking", seed: SAMPLE, mode: "survival", time: MORNING, give: BELT_KIT, spaceship: yardShip(SEA + MOON_FLIGHT_HEIGHT, t => bodyCentre(STATION, t), chase)}; },
    subject: {open: true},
  },
  {
    id: "station", name: "Orbital Station", icon: "mdi:satellite-variant",
    blurb: "Inside the Orbital Station, beside a shuttle in the docking bay. The book room holds a lectern for every world of the belt; the glass gallery looks out on your world.",
    spec: {name: "Orbital Station", seed: `age:station:${SAMPLE}`, mode: "survival", time: 0.25, give: BELT_KIT,
      spaceship: {x: 0, y: restingY(DECK_Y), z: 0, yaw: 0, state: {type: "shuttle"}}, player: {x: 0.5, y: DECK_Y + 1, z: BAY_HALF + 3.5, yaw: 0, pitch: 0.05, spawn: [0.5, DECK_Y + 1, BAY_HALF + 3.5]}},
    subject: {open: true},
  },
];
