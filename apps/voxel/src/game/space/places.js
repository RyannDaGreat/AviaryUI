/**
 * Places rows of the belt (places.js registers them): the home world's launch yard, the edge of a cube world, a world pillar, the Moon's landing pad.
 * A cube world place can lie in another world, and a cube world's land depends on its chart (which only the running game knows), so these rows
 * hand back a spot with `travel`: the Places menu calls it and it takes the player there itself (a link to the world, or a walk within it).
 */
import {SEA} from "../constants.js";
import {yardSite} from "./yard.js";
import {PAD_HALF, padSpawn} from "./station.js";
import {cubeWorld, CUBE_WORLDS} from "./worlds.js";
import {makeChart, place, chartToExtra, chartFromExtras} from "./cube.js";
import {ageSeed} from "../ages/catalog.js";
import {SITE_KINDS, VISIT_BACK} from "./moonsites.js";
import {GATE_KIND} from "./gatesite.js";

/** Menu group of the rows. */
const GROUP = "Space";
/** Blocks short of an edge where an edge visit starts; blocks out from a pillar's foot where a pillar visit starts. */
const EDGE_RUN = 24, PILLAR_BACK = 30; // a pillar visit starts close enough to see it clear of the fog at the default view distance
/** Faces of a cube world. */
const FACES = 6;
/** The cube world a visit to an edge or a pillar goes to from a world that is not a cube world. */
const DEFAULT_CUBE = "garden";

/**
 * Pure function. A spot on a cube world in the chart's coordinates for a canonical face point, facing a direction given as a face-frame angle.
 * @returns {{x: number, z: number, yaw: number}}
 */
function chartSpot(chart, face, u, v, faceYaw) {
  const p = place(chart, face, u, v);
  return {x: p.x, z: p.z, yaw: faceYaw - p.rot * Math.PI / 2};
}

/**
 * Query. The spot that takes the player to a face point of a cube world: a link when it is another world, a walk within this one.
 *
 * @param {string} id - cube world id
 * @param {(chart: object, g: object) => {x: number, z: number, yaw: number, pitch?: number}} at - the spot in a chart's coordinates (g is the game, for a spot that needs the world's seed)
 * @param {string} label - what to tell the player
 */
function travelTo(id, at, label) {
  return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
    const here = g.world.terrain.cube?.id === id;
    if (here) {
      const s = at(g.space.chart, g);
      g.player.teleport(s.x, SEA + 40, s.z); g.player.yaw = s.yaw; g.player.pitch = s.pitch ?? 0; g.needsGround = true; g.loading = true;
      return label;
    }
    const W = cubeWorld(id);
    await g.ages.link(id, {arrive: spec => {
      const chart = chartFromExtras(spec.extras) ?? makeChart(W.N, W.arrival.face), s = at(chart, g);
      return {...spec, extras: spec.extras?.length ? spec.extras : [chartToExtra(chart)], player: {...spec.player, x: s.x, y: undefined, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0, spawn: spec.player?.spawn ?? [s.x, SEA + 40, s.z]}};
    }});
    return label;
  }};
}

/**
 * Query. A row that takes the player to the nearest-by-plan site of a kind of Moon hardware (moonsites.js; each Moon holds a few of each kind): on this Moon a jump
 * to a new chart centred on the site's face, from another world a link. Says so when this Moon has none of the kind.
 *
 * @param {string} kind - a key of SITE_KINDS
 */
const siteVisit = kind => ({x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
  const here = g.world.terrain.cube?.id === "moon", label = `The Moon: ${SITE_KINDS[kind].label}`;
  const terrain = here ? g.world.terrain : g.space.terrainOf(ageSeed("moon", g.ages.homeSeed ?? g.seed));
  const site = [...Array(FACES).keys()].flatMap(face => terrain.hardwareSites(face).map(s => ({...s, face}))).find(s => s.kind === kind);
  if (!site) return `${label}: this Moon has none`;
  await g.space.travelToSurface({body: "moon", face: site.face, u: site.u + 0.5, v: site.v + VISIT_BACK}, {yaw: 0});
  return label;
}});

/**
 * Query. A row that takes the player to an ancient ring gate (gatesite.js): the first one on the world the player stands on, else on another cube world in
 * the belt's order (the Moon last, it holds few). Says so when no world of this game holds one.
 */
const gateVisit = () => ({x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
  const here = g.world.terrain.cube?.id, ids = CUBE_WORLDS.map(w => w.id), order = [...new Set([here, ...ids.filter(id => id !== "moon"), "moon"])].filter(Boolean);
  for (const id of order) {
    const terrain = here === id ? g.world.terrain : g.space.terrainOf(ageSeed(id, g.ages.homeSeed ?? g.seed));
    const site = [...Array(FACES).keys()].flatMap(face => terrain.hardwareSites(face).map(s => ({...s, face}))).find(s => s.kind === GATE_KIND);
    if (!site) continue;
    await g.space.travelToSurface({body: id, face: site.face, u: site.u + 0.5, v: site.v + VISIT_BACK}, {yaw: 0});
    return `${cubeWorld(id).name}: an ancient ring gate`;
  }
  return "No ancient ring gate stands on any world of this universe";
}});

/** Query. The cube world the player is on, or the default one. */
const cubeOf = gen => gen.cube ?? cubeWorld(DEFAULT_CUBE);

/** One line per kind of Moon hardware for the Places menu. */
const SITE_BLURBS = {
  lander: "A crewed lander left on the Moon: gold foil legs, a small cabin with a ladder, a flag and footprints. Sometimes a moon buggy waits beside it.",
  probe: "A small probe standing on three legs, its dish turned to the sky.",
  derelict: "An old probe, tilted and half buried in the dust. Inspect it for its story.",
  dish: "A row of square dishes on plinths and the small control hut that runs them.",
  solar: "Rows of solar panels on posts, tilted to the low sun, with a junction box and a cable.",
  capsule: "A sample capsule that came down in a scorch dent. Its hatch holds what it brought back.",
  rover: "A parking pad with a six wheel moon buggy. Right click its console to drive; Space hops.",
};

export const PLACES = [
  {id: "space:launch", label: "Launch yard", group: GROUP, time: 0.2, blurb: "A concrete pad near the spawn with a shuttle waiting. Right click its console to fly. A visiting shuttle lands on the second pad now and then: pay at its passenger seat for a ride. A Space Outfitter shop stands beside the yard where the land has room.",
    locate: gen => { if (gen.age) return null; const s = yardSite(gen); return s && {x: s.x + 0.5, y: s.y + 1, z: s.z + PAD_HALF + 3.5, yaw: 0, pitch: 0.1}; }},
  {id: "space:edge", label: "Edge of a cube world", group: GROUP, time: 0.2, blurb: "Where one face of a cube world turns into the next. The ground stays flat as you walk over.",
    locate: gen => { const W = cubeOf(gen); return travelTo(W.id, edgeSpot, `${W.name}: an edge, ${EDGE_RUN} blocks ahead`); }},
  {id: "space:pillar", label: "World pillar", group: GROUP, time: 0.2, blurb: "The colossal tower at a corner of a cube world, where three faces meet.",
    locate: gen => { const W = cubeOf(gen); return travelTo(W.id, chart => pillarSpot(chart, W), `${W.name}: a world pillar`); }},
  {id: "space:moon", label: "The Moon: landing pad", group: GROUP, time: 0.25, blurb: "The landing pad on the Moon, near the great crater of the First Lantern.",
    locate: () => { const W = cubeWorld("moon"); return travelTo("moon", chart => { const [u, , v] = padSpawn(W.arrival.y); return chartSpot(chart, W.arrival.face, W.N / 2 + u, W.N / 2 + v, 0); }, "The Moon: landing pad"); }},
  {id: "space:shackleton", label: "The Moon: Shackleton Crater", group: GROUP, time: 0.25, blurb: "The big crater at the Moon's south pole. Its walls and floor never see the sun, ice lies in the dark, and a low sun skims the rim.",
    locate: () => { const W = cubeWorld("moon"); return travelTo("moon", chart => shackletonSpot(chart, W), "The Moon: Shackleton Crater, from its rim"); }},
  ...Object.entries(SITE_KINDS).map(([kind, {label}]) => ({id: `space:moon_${kind}`, label: `The Moon: ${label}`, group: GROUP, time: 0.25, blurb: SITE_BLURBS[kind], locate: () => siteVisit(kind)})),
  {id: "space:gate_site", label: "Ancient ring gate", group: GROUP, time: 0.3, blurb: "A ring of Gate Ring blocks on a worn plaza on another world, with a dialer beside it that still works. Right click the dialer and pick a world.",
    locate: () => gateVisit()},
  {id: "space:lavatube", label: "The Moon: lava tube", group: GROUP, time: 0.25, blurb: "The collapsed end of a lava tube on the Moon. Walk down the ramp: the roof is rock, so a solar flare cannot reach you inside.",
    locate: () => { const W = cubeWorld("moon"); return travelTo("moon", (chart, g) => lavaTubeSpot(chart, W, g.space.terrainOf(ageSeed("moon", g.ages.homeSeed ?? g.seed)).lavaTubes), "The Moon: a lava tube"); }},
  {id: "space:station", label: "Orbital Station", group: GROUP, time: 0.25, blurb: "Inside the station in orbit round the home world: the docking bay, the book room and the glass gallery.",
    locate: () => ({x: 0, y: 0, z: 0, yaw: 0, travel: async g => { await g.ages.link("station"); return "Orbital Station"; }})},
];

/**
 * Pure function. Spot of an edge visit: on the chart's centre face, EDGE_RUN blocks short of the middle of its east edge, facing it.
 * @example edgeSpot(makeChart(2048)).x // 1000.5
 */
export const edgeSpot = chart => ({x: chart.ox + chart.N - EDGE_RUN + 0.5, z: chart.oz + chart.N / 2 + 0.5, yaw: -Math.PI / 2, pitch: 0.02});

/**
 * Pure function. Spot of a pillar visit: on the chart's centre face, out from its south-east corner's pillar along the diagonal, looking up at it.
 * @example // pillarSpot(makeChart(2048), cubeWorld("moon")).yaw === -3 * Math.PI / 4
 */
export function pillarSpot(chart, W) {
  const d = W.pillar.half + PILLAR_BACK;
  return {x: chart.ox + chart.N - d + 0.5, z: chart.oz + chart.N - d + 0.5, yaw: -3 * Math.PI / 4, pitch: 0.42};
}

/**
 * Blocks in from Shackleton's outer edge (the crater's `r`) where a visit starts: on the inner wall just under the rim crest (the crest is 18 blocks wide), where the view
 * into the crater is open. Further out, on the plain side, the rim hides the crater (tests/demos_node.mjs: 0 of 9 view rays free). And the look down into the crater (radians, negative is down).
 */
const RIM_IN = 26, RIM_PITCH = -0.2;

/**
 * Pure function. Spot of a Shackleton Crater visit: on the pole face, on the inner wall under the rim on its +u side, facing the middle of the crater.
 * @example shackletonSpot(makeChart(2048), cubeWorld("moon")).pitch // -0.2
 */
export function shackletonSpot(chart, W) {
  const S = W.shackleton;
  return {...chartSpot(chart, S.face, W.N / 2 + S.r - RIM_IN, W.N / 2, Math.PI / 2), pitch: RIM_PITCH};
}

/** Pitch (radians, negative is down) of the look down a lava tube's ramp. */
const TUBE_PITCH = -0.15;

/**
 * Query. Spot of a lava tube visit: the top of the collapsed end nearest the landing pad, facing down the ramp into the tube.
 *
 * @param {object} chart
 * @param {object} W - the Moon's catalog row
 * @param {{entrancesOf: function(number): Array<{u: number, v: number, heading: number}>}} tubes - the Moon's lava tubes (lavatubes.js)
 * @returns {{x: number, z: number, yaw: number, pitch: number}}
 * @example // lavaTubeSpot(makeChart(2048), cubeWorld("moon"), terrain.lavaTubes).pitch === -0.15
 */
export function lavaTubeSpot(chart, W, tubes) {
  const face = W.arrival.face, mid = W.N / 2, near = e => Math.hypot(e.u - mid, e.v - mid);
  const [entrance] = tubes.entrancesOf(face).sort((a, b) => near(a) - near(b));
  if (!entrance) throw new Error("space: the Moon has no lava tube on its arrival face");
  const facing = -entrance.heading - Math.PI / 2; // game yaw 0 looks along -v and turns toward -u; the heading is an angle from +u toward +v
  return {...chartSpot(chart, face, entrance.u, entrance.v, facing), pitch: TUBE_PITCH};
}
