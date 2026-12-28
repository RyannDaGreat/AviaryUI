/**
 * Demos of the Cinderlands (demos.js lists them after its own): the arrival, the Emberwood, and the Keep. Each starts the Cinderlands at a chosen spot
 * (a spot with a height of its own: the roof would catch a ground search).
 */
import {ageSeed} from "../../ages/catalog.js";
import {seedToInt} from "../../noise.js";
import {CINDER_AGE, START} from "./age.js";
import {CODE} from "./fields.js";
import {cinderGenerator} from "./gen.js";
import {biomeSpot, keepSpot} from "./places.js";

/** The sample world of every demo (the universe seed). */
const SAMPLE = "penguin";
/** Kit: flint and steel, a pick, light, bread, a sword. The gate demo adds the frame blocks for one gate (14 needed, 4 corners for looks). */
const KIT = [["flint_steel", 1], ["iron_pickaxe", 1], ["iron_sword", 1], ["torch", 12], ["trail_loaf", 6]];
const GATE_KIT = [...KIT, ["cn_frame", 18]];

const seed = ageSeed(CINDER_AGE.id, SAMPLE), gen = cinderGenerator(seedToInt(SAMPLE));
/** Pure function. A player row at a spot {x, y, z, yaw, pitch}. @example playerAt({x: 1, y: 2, z: 3, yaw: 0, pitch: 0}).spawn // [1, 2, 3] */
export const playerAt = ({x, y, z, yaw, pitch = 0}) => ({x, y, z, yaw, pitch, spawn: [x, y, z]});
const KEEP = keepSpot(gen);
const ARRIVAL ={x: START.spawn[0], y: START.spawn[1], z: START.spawn[2], yaw: START.yaw, pitch: 0.05};

export const CINDER_DEMOS = [
  {
    id: "cinder", name: "The Cinderlands (Nether-style hell world)", icon: "mdi:fire",
    blurb: "A world with a stone sky: you stand at its gate on an ash plain with a sea of lava to the sides. You have a Cinder Gate's worth of frame blocks and Flint and Steel to build a second one.",
    spec: {name: "The Cinderlands (Nether-style hell world)", seed, mode: "survival", give: GATE_KIT, player: playerAt(ARRIVAL)},
    subject: {open: true},
  },
  {
    id: "cinder_emberwood", name: "Cinderlands: Emberwood", icon: "mdi:forest",
    blurb: "Fungus trees as tall as towers, glowing from inside, and slow Mossback Grazers with their own gardens on their backs. Ember Wisps drift overhead.",
    spec: {name: "Cinderlands: Emberwood", seed, mode: "survival", give: KIT, player: playerAt(biomeSpot(gen, CODE.EMBER))},
    subject: {open: true},
  },
  {
    id: "cinder_keep", name: "Cinderlands: the Keep", icon: "mdi:castle",
    blurb: "A fortress nobody finished: a ruined curtain wall, four towers, a forge pit over lava and reliquaries holding what its builders kept. Cinder Wretches walk the courtyard.",
    spec: {name: "Cinderlands: the Keep", seed, mode: "survival", give: KIT, player: playerAt(KEEP)},
    subject: {focus: KEEP.focus},
  },
];
