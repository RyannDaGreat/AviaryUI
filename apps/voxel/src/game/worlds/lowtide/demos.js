/**
 * Demos of Low Tide (demos.js lists them after its own) and its rows for the universe atlas (universe/index.js; one import line there adds
 * them): the ferry start, the Turn, the Flood rising, a Highdry village. Each starts the Low Tide world at a chosen hour of the cycle
 * (`ageState.day`, a day position 0..8: tide.js).
 */
import {ageSeed} from "../../ages/catalog.js";
import {LOWTIDE_AGE, START, FIRST_ISLAND, ISLAND_TOP, FERRY} from "./age.js";
import {CABIN} from "./features.js";

/** The sample world of every demo (the universe seed). */
const SAMPLE = "penguin";
/** Day positions of the demos: the first morning, day 6 just before the second horn, day 7 with the sea at the Shelf's height and rising, a day-3 afternoon. */
const DAY = {start: 0.22, turn: 5.44, flood: 7.12, highdry: 2.3};
/** On the ferry's open deck near the stern, looking out over the stern at the open floor (the deck is the ferry's top layer, FERRY.deck). */
const DECK = [FERRY.x - FERRY.length / 2 + 6.5, FERRY.deck + 1, 0.5];
/** In a Highdry village: just south of the cistern, looking north over it. */
const VILLAGE = [FIRST_ISLAND.x + 0.5, ISLAND_TOP + 1, FIRST_ISLAND.z + 7.5];
/** Kit: a way home, a few torches; the rest is in the ferry. */
const KIT = [["book_home", 1], ["torch", 4]];

/** Pure function. A player row at a point. @example at([1, 2, 3], 0).spawn // [1, 2, 3] */
export const at = ([x, y, z], yaw, pitch = 0) => ({x, y, z, yaw, pitch, spawn: [x, y, z]});

const seed = ageSeed(LOWTIDE_AGE.id, SAMPLE);
/** The cabin is 10 blocks long: the clock on its far wall is nearer than this from anywhere in it. */
const CLOCK_SIGHT = 12;

export const LOWTIDE_DEMOS = [
  {
    id: "lowtide", name: "Low Tide", icon: "mdi:waves",
    blurb: "You wake in the hull of a wrecked ferry on the floor of a dead ocean. A brass tide clock on the wall, a wet blanket, a logbook in your own handwriting. The sea comes back on the seventh day. Build up, or build tight.",
    spec: {name: "Low Tide", seed, mode: "survival", give: KIT, player: at(START.spawn, START.yaw), ageState: {day: DAY.start}},
    subject: {at: CABIN.clock.map(v => v + 0.5), within: CLOCK_SIGHT}, // you wake in a small cabin: the subject is the tide clock on its wall
  },
  {
    id: "lowtide_turn", name: "Low Tide: The Turn", icon: "mdi:weather-windy",
    blurb: "Day 6 on the ferry's deck. The sea is at its lowest, the wind has turned, gulls fly inland and the clock ticks. Wait: a long low note comes from past the horizon.",
    spec: {name: "Low Tide: The Turn", seed, mode: "survival", give: KIT, player: at(DECK, Math.PI / 2, 0.05), ageState: {day: DAY.turn}},
    subject: {open: true},
  },
  {
    id: "lowtide_flood", name: "Low Tide: The Flood", icon: "mdi:wave",
    blurb: "Day 7 on the ferry's deck. The sea has filled the trenches and is coming over the Shelf; it rises a block every forty seconds. Below deck, the cabin fills through the rusted breach.",
    spec: {name: "Low Tide: The Flood", seed, mode: "survival", give: KIT, player: at(DECK, Math.PI / 2, -0.06), ageState: {day: DAY.flood}},
    subject: {open: true},
  },
  {
    id: "lowtide_highdry", name: "Low Tide: Highdry Village", icon: "mdi:home-group",
    blurb: "A village on a mountain that used to be an island: white houses, green tile roofs, orange trees, a lookout over the dry sea. The Highdry trade, and never come down.",
    spec: {name: "Low Tide: Highdry Village", seed, mode: "survival", give: KIT, player: at(VILLAGE, 0, 0.1), ageState: {day: DAY.highdry}},
    subject: {open: true},
  },
];

/** Rows for the universe atlas (universe/index.js row shape): one per demo, on the Low Tide body, reached by its linking book. */
export const LOWTIDE_ROWS = LOWTIDE_DEMOS.map(d => ({
  id: d.id, name: d.name, body: LOWTIDE_AGE.id, face: "top", ring: "pocket", made: "age", reach: "book",
  start: [d.spec.player.x, d.spec.player.y, d.spec.player.z, d.spec.player.yaw, d.spec.player.pitch],
}));
